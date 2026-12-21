# 百炼工具：LLM 标拼音、ASR 听写校验
import os, re, json, base64, difflib
import dashscope
ENV = os.environ.get('DG_ENV', '/Users/shenyanbin/.gemini/antigravity/brain/18e0dde0-f516-4fca-98a6-d84641be838c/.user_uploaded/media_1797781907632_482b7b28.env')
_e = open(ENV).read()
def ev(k): m = re.search(rf'^{k}="?([^"\n\r]+)', _e, re.M); return m.group(1) if m else None
dashscope.api_key = ev('DASHSCOPE_API_KEY')
BASE = ev('DASHSCOPE_BASE_URL'); LLM = ev('DASHSCOPE_MODEL') or 'qwen-max'

def asr(path, model='qwen3-asr-flash'):
    from dashscope import MultiModalConversation
    r = MultiModalConversation.call(model=model, messages=[{'role': 'system', 'content': [{'text': ''}]},
                                                          {'role': 'user', 'content': [{'audio': 'file://' + os.path.abspath(path)}]}],
                                    asr_options={'enable_lid': False, 'language': 'zh', 'enable_itn': False})
    try: return r.output.choices[0].message.content[0]['text']
    except Exception: raise RuntimeError(str(r))

def chat(prompt, system='', model=None, temperature=0.0, base=None):
    import urllib.request
    body = json.dumps({'model': model or LLM, 'temperature': temperature,
                       'messages': ([{'role': 'system', 'content': system}] if system else []) + [{'role': 'user', 'content': prompt}]}).encode()
    req = urllib.request.Request((base or BASE).rstrip('/') + '/chat/completions', data=body,
                                 headers={'Authorization': 'Bearer ' + ev('DASHSCOPE_API_KEY'), 'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(req, timeout=120).read())['choices'][0]['message']['content']

def norm(s): return re.sub(r'[^\u4e00-\u9fffA-Za-z0-9]', '', s).upper()

def diff(ref, hyp):
    a, b = norm(ref), norm(hyp); out = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b).get_opcodes():
        if op != 'equal': out.append(f'{op}: 「{a[max(0,i1-3):i2+3]}」→「{b[max(0,j1-3):j2+3]}」')
    return out

def tts(text, out, voice='longshu_v2', model='cosyvoice-v2', rate=0.94, phonemes=None):
    """纯文本合成；phonemes={词: 拼音} 时仅对这些词做整词 SSML 注音"""
    from dashscope.audio.tts_v2 import SpeechSynthesizer
    if phonemes:
        esc = text
        for w in sorted(phonemes, key=len, reverse=True):
            esc = esc.replace(w, '\x00%d\x01' % list(phonemes).index(w))
        for k, w in enumerate(phonemes):
            esc = esc.replace('\x00%d\x01' % k, f'<phoneme alphabet="py" ph="{phonemes[w]}">{w}</phoneme>')
        text = '<speak>' + esc + '</speak>'
    import threading
    from dashscope.audio.tts_v2 import ResultCallback, AudioFormat
    buf = bytearray(); words = []; done = threading.Event(); err = []
    class CB(ResultCallback):
        def on_data(self, data): buf.extend(data)
        def on_event(self, message):
            try:
                m = json.loads(message) if isinstance(message, str) else message
                sent = (m.get('payload', {}).get('output', {}) or {}).get('sentence') or {}
                for w in sent.get('words', []) or []:
                    words.append({'text': w.get('text'), 'begin': w.get('begin_time'), 'end': w.get('end_time')})
            except Exception as e: err.append(str(e))
        def on_complete(self): done.set()
        def on_error(self, message): err.append(str(message)); done.set()
    s = SpeechSynthesizer(model=model, voice=voice, speech_rate=rate, format=AudioFormat.MP3_22050HZ_MONO_256KBPS,
                          callback=CB(), additional_params={'word_timestamp_enabled': True})
    s.call(text); done.wait(120)
    if not buf: raise RuntimeError('tts empty: ' + '; '.join(err))
    open(out, 'wb').write(bytes(buf))
    seen = {}
    for w in words: seen[(w['begin'], w['text'])] = w
    json.dump(sorted(seen.values(), key=lambda w: (w['begin'] or 0)), open(out + '.json', 'w'), ensure_ascii=False)
    return out

def omni_pinyin(path, model='qwen3-omni-flash'):
    """让百炼全模态模型“听”音频，按实际发音输出带声调拼音"""
    import urllib.request
    b64 = base64.b64encode(open(path, 'rb').read()).decode()
    body = {'model': model, 'stream': True, 'modalities': ['text'],
            'messages': [{'role': 'user', 'content': [
                {'type': 'input_audio', 'input_audio': {'data': 'data:audio/mp3;base64,' + b64, 'format': 'mp3'}},
                {'type': 'text', 'text': '请严格按音频中实际听到的发音，逐字写出带数字声调的汉语拼音（如 ban1 ruo4），每个音节用空格分隔，标点保留。不要纠正，不要写汉字，只输出拼音。'}]}]}
    req = urllib.request.Request('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', data=json.dumps(body).encode(),
                                 headers={'Authorization': 'Bearer ' + ev('DASHSCOPE_API_KEY'), 'Content-Type': 'application/json'})
    out = []
    for line in urllib.request.urlopen(req, timeout=180):
        line = line.decode().strip()
        if line.startswith('data:') and line != 'data: [DONE]':
            try:
                d = json.loads(line[5:]); c = d['choices'][0]['delta'].get('content')
                if c: out.append(c)
            except Exception: pass
    return ''.join(out)
