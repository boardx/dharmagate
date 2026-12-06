"""Recognize one already authorized, hash-pinned local WAV or MP3. Writes ASR JSON to stdout."""
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave


def pcm_blocks(media, mime):
    if mime == "audio/wav":
        with wave.open(media, "rb") as audio:
            if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate(), audio.getcomptype()) != (1, 2, 16000, "NONE"):
                raise ValueError("UNSUPPORTED_ASR_WAV: expected mono 16 kHz 16-bit PCM")
            while block := audio.readframes(8192):
                yield block
        return
    if mime != "audio/mpeg":
        raise ValueError("UNSUPPORTED_ASR_MEDIA")
    with tempfile.TemporaryFile() as pcm:
        if not shutil.which("ffmpeg"):
            raise ValueError("OFFLINE_MP3_DECODER_MISSING: install FFmpeg locally")
        # The demuxer reads a seekable local fd so it can trim MP3 encoder padding.
        # Limit input protocols to file and pass only the already hash-verified fd.
        result = subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file",
             "-f", "mp3", "-i", "/dev/fd/" + str(media.fileno()), "-map", "0:a:0",
             "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"],
            pass_fds=(media.fileno(),), stdout=pcm, stderr=subprocess.PIPE,
        )
        if result.returncode:
            raise ValueError("INVALID_MP3: local FFmpeg could not decode this source")
        pcm.seek(0)
        while block := pcm.read(16384):
            yield block


def recognize(expected_hash, language, mime="audio/wav"):
    if language.lower() not in {"en", "en-us"}:
        raise ValueError("ENGLISH_MODEL_ONLY: expected en or en-US")
    try:
        from pocketsphinx import Decoder, get_model_path
    except ImportError as error:
        raise RuntimeError("OFFLINE_ASR_ENGINE_MISSING: install PocketSphinx locally or supply a saved ASR result") from error
    directory = Path(os.environ.get("DG_POCKETSPHINX_EN_MODEL_DIR", Path(get_model_path()) / "en-us"))
    acoustic = directory / "en-us"
    lm = directory / "en-us.lm.bin"
    dictionary = directory / "cmudict-en-us.dict"
    if not (acoustic / "mdef").is_file() or not lm.is_file() or not dictionary.is_file():
        raise ValueError("OFFLINE_ENGLISH_MODEL_MISSING: set DG_POCKETSPHINX_EN_MODEL_DIR to the local en-us model directory")
    model_hash = hashlib.sha256()
    for path in sorted([p for p in acoustic.rglob("*") if p.is_file()] + [lm, dictionary]):
        with path.open("rb") as stream:
            model_hash.update(path.relative_to(directory).as_posix().encode() + b"\0")
            model_hash.update(hashlib.file_digest(stream, "sha256").digest())
    with tempfile.TemporaryFile() as media:
        shutil.copyfileobj(sys.stdin.buffer, media)
        media.seek(0)
        if hashlib.file_digest(media, "sha256").hexdigest() != expected_hash:
            raise ValueError("MEDIA_CHANGED_DURING_READ")
        media.seek(0)
        try:
            decoder = Decoder(hmm=str(acoustic), lm=str(lm), dict=str(dictionary), samprate=16000)
        except RuntimeError as error:
            raise RuntimeError("OFFLINE_MODEL_LOAD_FAILED: check local PocketSphinx models and dictionary") from error
        decoder.start_utt()
        frames = 0
        for chunk in pcm_blocks(media, mime):
            decoder.process_raw(chunk, False, False)
            frames += len(chunk) // 2
        decoder.end_utt()
    duration = frames / 16000
    fps = decoder.config["frate"]
    segments = []
    for token in decoder.seg() or []:
        word = token.word
        if word.startswith(("<", "[")):
            continue
        start = token.start_frame / fps
        end = min((token.end_frame + 1) / fps, duration)
        if end > start:
            segments.append({"start": start, "end": end, "text": word, "confidence": token.prob})
    if not segments:
        raise ValueError("NO_SPEECH_SEGMENTS: the local English model returned no words")
    return {"format": "dharmagate-local-asr-v1", "mediaSha256": expected_hash, "language": language,
            "engine": "PocketSphinx", "engineVersion": importlib.metadata.version("pocketsphinx"),
            "model": "PocketSphinx en-US", "modelVersion": "sha256:" + model_hash.hexdigest(), "segments": segments}


if __name__ == "__main__":
    try:
        print(json.dumps(recognize(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "audio/wav"), ensure_ascii=False))
    except (OSError, ValueError, RuntimeError, wave.Error, EOFError) as error:
        sys.exit(str(error))
