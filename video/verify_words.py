# 逐词定向读音核查：按逐字时间戳切出目标词附近音频，向百炼全模态模型提二选一问题（已用强制错读/正读样本校准）
import json, base64, urllib.request, subprocess, re, sys
import imageio_ffmpeg
import film
from bailian import ev
from spoken import spoken
FF = imageio_ffmpeg.get_ffmpeg_exe()

# (段, 原文词, 词内第几个字, 问题选项: (正确, 错误), 描述)
CHECKS = [
 (1, '行深', 0, ('xíng', 'háng')), (1, '般若', 0, ('bō', 'bān')), (1, '般若', 1, ('rě', 'ruò')), (1, '观自在', 0, ('guān', 'guàn')),
 (2, '凡所有相', 3, ('xiàng', 'xiāng')), (2, '诸相非相', 1, ('xiàng', 'xiāng')),
 (3, '视为', 1, ('wéi', 'wèi')), (3, '奉为', 1, ('wéi', 'wèi')),
 (4, '应无所住', 0, ('yīng', 'yìng')),
 (5, '颠倒', 1, ('dǎo', 'dào')),
 (6, '法尚应舍', 2, ('yīng', 'yìng')), (6, '法尚应舍', 3, ('shě', 'shè')), (6, '迷时师度', 3, ('dù', 'duó')),
 (7, '有为法', 1, ('wéi', 'wèi')), (7, '世间觉', 2, ('jué', 'jiào')), (7, '道场', 1, ('chǎng', 'cháng')),
 (8, '般若', 0, ('bō', 'bān')), (8, '鸠摩罗什', 3, ('shí', 'shén')), (8, '玄奘', 1, ('zàng', 'zhuǎng')), (8, '出处', 1, ('chù', 'chǔ')),
 (8, '师长', 1, ('zhǎng', 'cháng')),
 (9, '还能', 0, ('hái', 'huán')), (9, '道场', 1, ('chǎng', 'cháng')),
 (10, '应作如是观', 0, ('yīng', 'yìng')), (10, '应作如是观', 4, ('guān', 'guàn')), (10, '如露', 1, ('lù', 'lòu')),
 (10, '般若', 0, ('bō', 'bān')), (10, '为舟', 0, ('wéi', 'wèi')),
]

def ask(path, q, model='qwen3-omni-flash'):
    b64 = base64.b64encode(open(path, 'rb').read()).decode()
    body = {'model': model, 'stream': True, 'modalities': ['text'], 'messages': [{'role': 'user', 'content': [
        {'type': 'input_audio', 'input_audio': {'data': 'data:audio/mp3;base64,' + b64, 'format': 'mp3'}}, {'type': 'text', 'text': q}]}]}
    req = urllib.request.Request('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', data=json.dumps(body).encode(),
          headers={'Authorization': 'Bearer ' + ev('DASHSCOPE_API_KEY'), 'Content-Type': 'application/json'})
    out = []
    for line in urllib.request.urlopen(req, timeout=120):
        line = line.decode().strip()
        if line.startswith('data:') and line != 'data: [DONE]':
            try:
                c = json.loads(line[5:])['choices'][0]['delta'].get('content')
                if c: out.append(c)
            except Exception: pass
    return ''.join(out).strip()

def run(ids=None, votes=3, src=None):
    fails = []; rows = []
    for (i, w, k, (good, bad)) in CHECKS:
        if ids and i not in ids: continue
        text = film.NARR[i - 1]; ct = film.char_times(i); path = src(i) if src else film.apath(i)
        for m in re.finditer(re.escape(w), text):
            c = m.start() + k; t0 = max(0, ct[max(0, m.start() - 2)] - 0.2); t1 = ct[min(len(text) - 1, m.end() + 1)] + 0.3
            clip = f'tts2/chk_{i}_{c}.mp3'
            subprocess.run([FF, '-y', '-loglevel', 'error', '-ss', f'{t0:.2f}', '-to', f'{t1:.2f}', '-i', path, clip])
            seg = text[max(0, m.start() - 2): m.end() + 2]
            opts = [good, bad] if (c % 2) else [bad, good]   # 打乱选项顺序，避免位置偏好
            q = (f'这段音频朗读的是「{seg}」。只根据实际听到的声音判断「{text[c]}」这个字的读音（不要依据常识或词义推断）：'
                 f'是 {opts[0]} 还是 {opts[1]}？只回答拼音本身。')
            ans = [ask(clip, q) for _ in range(votes)]
            ok = sum(good in a for a in ans); verdict = ok * 2 > votes
            rows.append((i, w, text[c], good, bad, ans, verdict)); print(i, w, text[c], f'应读{good}', ans, '✓' if verdict else '✗ 需重录', flush=True)
            if not verdict: fails.append(i)
    return sorted(set(fails)), rows

if __name__ == '__main__':
    ids = [int(x) for x in sys.argv[1:]] or None
    f, rows = run(ids); print('需重录段：', f)
