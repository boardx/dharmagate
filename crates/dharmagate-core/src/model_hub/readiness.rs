//! Cheap local prerequisites only. Never launch a discovered binary or load weights here.
use std::path::{Path, PathBuf};

pub(crate) const TTS_DIRS: [&str; 2] = ["qwen3-tts-0.6b-customvoice", "qwen3-tts-q5-k"];
const SPEECH: &str = if cfg!(windows) {
    "speech.exe"
} else {
    "speech"
};

fn nonempty_file(path: &Path) -> bool {
    path.metadata().is_ok_and(|m| m.is_file() && m.len() > 0)
}

pub(crate) fn speech_files(dir: &Path) -> Option<(PathBuf, PathBuf)> {
    let bin = dir.join(SPEECH);
    let weights = dir.join("model.gguf");
    if !nonempty_file(&bin) || !nonempty_file(&weights) {
        return None;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if bin.metadata().ok()?.permissions().mode() & 0o111 == 0 {
            return None;
        }
    }
    // Read the fixed GGUF header only. Reject renamed JSON, truncated headers and
    // metadata-only files (no tensors), without mapping a multi-GB model.
    use std::io::Read;
    let mut header = [0u8; 24];
    let mut file = std::fs::File::open(&weights).ok()?;
    file.read_exact(&mut header).ok()?;
    if &header[..4] != b"GGUF" || header[8..16] == [0; 8] || file.metadata().ok()?.len() <= 24 {
        return None;
    }
    Some((bin, weights))
}

pub(crate) fn single_weight(runtime: &str, filename: &str) -> bool {
    runtime == "onnx" && matches!(filename, "u2netp.onnx" | "model.safetensors")
}

pub(crate) fn find_package(
    roots: &[(&Path, &'static str)],
    names: &[impl AsRef<str>],
    runtime: &str,
    filename: &str,
) -> Option<(PathBuf, &'static str)> {
    for &(root, source) in roots {
        for name in names {
            let dir = root.join(name.as_ref());
            let present = match runtime {
                "speech_cpp" => speech_files(&dir).is_some(),
                _ if single_weight(runtime, filename) => nonempty_file(&dir.join(filename)),
                // Ollama needs a registered tag. A config/index URL alone doesn't
                // describe the required files for a multi-artifact model.
                _ => false,
            };
            if present {
                return Some((dir, source));
            }
        }
    }
    None
}

pub(crate) fn ollama_tag<'a>(expected: &[String], actual: &'a [String]) -> Option<&'a str> {
    expected
        .iter()
        .find_map(|tag| actual.iter().find(|m| *m == tag).map(String::as_str))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::sync::atomic::{AtomicUsize, Ordering};

    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let dir = std::env::temp_dir().join(format!(
                "dg-ready-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir(&dir).unwrap();
            Self(dir)
        }
        fn find(&self) -> Option<(PathBuf, &'static str)> {
            find_package(
                &[
                    (self.0.as_path(), "local"),
                    (&self.0.join("shared"), "shared"),
                ],
                &TTS_DIRS,
                "speech_cpp",
                "config.json",
            )
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.0).unwrap();
        }
    }

    fn pair(dir: &Path) {
        fs::create_dir_all(dir).unwrap();
        let bin = dir.join(SPEECH);
        fs::write(&bin, b"synthetic test file, never executed").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&bin, fs::Permissions::from_mode(0o700)).unwrap();
        }
        let mut header = [0u8; 32];
        header[..4].copy_from_slice(b"GGUF");
        header[4] = 3;
        header[8] = 1;
        fs::write(dir.join("model.gguf"), header).unwrap();
    }

    #[test]
    fn configs_and_unrelated_files_do_not_install_models() {
        let tmp = Fixture::new();
        let dir = tmp.0.join(TTS_DIRS[0]);
        fs::create_dir(&dir).unwrap();
        for file in ["config.json", "model_index.json", "notes", "model.part"] {
            fs::write(dir.join(file), b"{}").unwrap();
        }
        for runtime in ["ollama", "speech_cpp", "onnx", "diffusers", "unknown"] {
            assert!(
                find_package(&[(&tmp.0, "local")], &TTS_DIRS, runtime, "config.json").is_none()
            );
        }
    }

    #[test]
    fn missing_empty_or_non_file_component_blocks_speech() {
        let tmp = Fixture::new();
        let dir = tmp.0.join(TTS_DIRS[0]);
        for name in [SPEECH, "model.gguf"] {
            pair(&dir);
            assert!(tmp.find().is_some());
            let file = dir.join(name);
            fs::write(&file, []).unwrap();
            assert!(speech_files(&dir).is_none());
            assert!(tmp.find().is_none());
            fs::remove_file(&file).unwrap();
            assert!(tmp.find().is_none());
            fs::create_dir(&file).unwrap();
            assert!(tmp.find().is_none());
            fs::remove_dir(&file).unwrap();
        }
    }

    #[test]
    fn invalid_or_tensorless_weights_are_rejected() {
        let tmp = Fixture::new();
        pair(&tmp.0);
        for invalid in [
            &b"GGUF"[..],
            &[1; 32],
            &b"GGUF0000\0\0\0\0\0\0\0\0metadata only"[..],
        ] {
            fs::write(tmp.0.join("model.gguf"), invalid).unwrap();
            assert!(speech_files(&tmp.0).is_none());
        }
    }

    #[cfg(unix)]
    #[test]
    fn missing_execute_permission_blocks_speech() {
        use std::os::unix::fs::PermissionsExt;
        let tmp = Fixture::new();
        pair(&tmp.0);
        fs::set_permissions(tmp.0.join(SPEECH), fs::Permissions::from_mode(0o600)).unwrap();
        assert!(speech_files(&tmp.0).is_none());
    }

    #[test]
    fn local_then_shared_alias_and_recheck_after_removal() {
        let tmp = Fixture::new();
        let local = tmp.0.join(TTS_DIRS[0]);
        let shared = tmp.0.join("shared").join(TTS_DIRS[1]);
        pair(&shared);
        pair(&local);
        assert_eq!(tmp.find(), Some((local.clone(), "local")));
        fs::remove_file(local.join(SPEECH)).unwrap();
        assert_eq!(tmp.find(), Some((shared.clone(), "shared")));
        fs::remove_file(shared.join("model.gguf")).unwrap();
        assert!(tmp.find().is_none());
    }

    #[test]
    fn single_file_download_requires_named_nonempty_weight() {
        let tmp = Fixture::new();
        for name in ["u2netp.onnx", "model.safetensors"] {
            let dir = tmp.0.join("model");
            fs::create_dir_all(&dir).unwrap();
            let detect = || find_package(&[(&tmp.0, "local")], &["model"], "onnx", name);
            fs::write(dir.join("model.part"), b"in progress").unwrap();
            assert!(detect().is_none());
            fs::write(dir.join(name), []).unwrap();
            assert!(detect().is_none());
            fs::write(dir.join(name), b"fixture").unwrap();
            assert!(detect().is_some());
        }
    }

    #[test]
    fn ollama_requires_exact_registered_tag() {
        let tags = ["qwen3.5:4b".to_owned(), "qwen3.5:4b-mlx".to_owned()];
        assert!(ollama_tag(&tags, &[]).is_none());
        assert!(ollama_tag(&tags, &["qwen3.5:4b-extra".into()]).is_none());
        assert_eq!(ollama_tag(&tags, &tags[1..]), Some("qwen3.5:4b-mlx"));
    }
}
