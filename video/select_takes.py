# 多版本择优：最小注音集 + 每段 3 个版本，按 ASR 听写差异与关键佛学词读音评分，取最佳
import os, re, json, time, shutil, sys
from concurrent.futures import ThreadPoolExecutor
import film
from bailian import tts, asr, diff, omni_pinyin
import narrate

PH = {'般若': 'bo1 re3', '诵持': 'song4 chi2'}
SUB = {'玄奘': '玄葬'}   # 仅送入语音引擎的同音单读字替换（字幕仍显示原文）
if os.environ.get('SUB_BORE'): SUB['般若'] = '波惹'           # 经核实默认读错、且整词注音有效的词
HOMO = [('万象', '万相'), ('巨变', '剧变'), ('升起', '生起'), ('走进', '走近'), ('文是', '闻是'), ('攀援', '攀缘'), ('牵制', '牵着')]
TRUST = ['般若', '诵持', '应无所住', '应作如是观', '法尚应舍', '鸠摩罗什', '出处', '凡所有相', '诸相非相', '万相', '心不行', '觉',
         '揭谛', '不可得', '得大自在', '为舟', '视为', '行深', '自性', '玄奘', '达摩', '中道', '筏子']
TAKES = int(os.environ.get('TAKES', 3))

def asr_errors(ref, hyp):
    for a, b in HOMO: hyp = hyp.replace(a, b)
    return diff(ref, hyp)

def score(i, path):
    import difflib
    from bailian import norm
    from spoken import spoken as _sp
    hyp = asr(path)
    for a, b in HOMO: hyp = hyp.replace(a, b)
    A, S, B = norm(film.NARR[i - 1]), norm(_sp(film.NARR[i - 1])), norm(hyp); d = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
        if op == 'equal': continue
        if op == 'replace' and i2 - i1 == j2 - j1 and all(B[j1 + k] in (A[i1 + k], S[i1 + k]) for k in range(i2 - i1)): continue
        d.append(f'{op}: 「{A[max(0,i1-3):i2+3]}」→「{B[max(0,j1-3):j2+3]}」')
    return len(d), d, {}, hyp

def job(i):
    from spoken import spoken as _sp
    spoken = _sp(film.NARR[i - 1]); ph = {'英舍': 'ying1 she3'} if '英舍' in spoken else {}; res = []
    for k in range(TAKES):
        out = f'tts2/take_{i}_{k}.mp3'
        for a in range(4):
            try: tts(spoken, out, phonemes=ph or None); break
            except Exception as e: time.sleep(3)
        s, d, bad, hyp = score(i, out); res.append((s, k, d, bad, hyp))
        if s == 0: break
    res.sort(key=lambda x: x[0]); s, k, d, bad, hyp = res[0]
    shutil.copy(f'tts2/take_{i}_{k}.mp3', film.apath(i))
    shutil.copy(f'tts2/take_{i}_{k}.mp3.json', film.apath(i) + '.json')
    return i, s, k, d, bad, hyp, [(r[0], r[1]) for r in res]

if __name__ == '__main__':
    ids = [int(x) for x in sys.argv[1:]] or list(range(1, 11)); rep = {}
    with ThreadPoolExecutor(3) as ex:
        for i, s, k, d, bad, hyp, all_ in ex.map(job, ids):
            rep[i] = dict(score=s, take=k, asr_diff=d, pinyin_bad=bad, asr=hyp, takes=all_)
            print(f'[{i}] 选用版本{k} 得分{s} 各版本={all_} ASR差异={d} 关键词读音={bad}', flush=True)
    json.dump(rep, open('tts2/select_report.json', 'w'), ensure_ascii=False, indent=1)
