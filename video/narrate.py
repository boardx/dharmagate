# 旁白生成闭环：纯文本合成 → 百炼全模态模型按实际发音写拼音 → 与目标拼音比对 → 仅对读错的词整词注音 → 重合成复核
import json, re, os, sys, time, difflib
import film
from bailian import tts, asr, diff, omni_pinyin
from tts_pinyin import annotate, LEXICON

OUTD = 'tts2'; os.makedirs(OUTD, exist_ok=True)
llm = {d['id']: d for d in json.load(open(f'{OUTD}/llm_pinyin.json'))} if os.path.exists(f'{OUTD}/llm_pinyin.json') else {}

def syl_base(s): return re.sub(r'[0-9]', '', s.lower()).replace('ü', 'v').replace('u:', 'v')

def risky_words(i):
    text = film.NARR[i - 1]; ws = {w: LEXICON[w] for w in LEXICON if w in text}
    for r in llm.get(i, {}).get('risky', []):
        w = r['word']; p = ' '.join(r['pinyin'].lower().split())
        if w in text and len(p.split()) == len(w) and not any(w in k for k in ws) and valid(w, p): ws[w] = p
    return ws

from pypinyin import pinyin as _py, Style as _St
def readings(ch): return set(_py(ch, style=_St.TONE3, heteronym=True, neutral_tone_with_five=True)[0])
def valid(w, p):
    return all(s in readings(c) for c, s in zip(w, p.split()))
def tone_only(ch):
    r = readings(ch); return len(r) > 1 and len({syl_base(x) for x in r}) == 1

def target_syllables(i):
    a = annotate(film.NARR[i - 1]); return [(k, c, p) for k, (c, p, s) in enumerate(a) if p]

def check(i, path):
    heard = re.findall(r'[a-zü:]+[1-5]?', omni_pinyin(path).lower())
    tgt = target_syllables(i)
    A = [syl_base(p) for _, _, p in tgt]; B = [syl_base(h) for h in heard]
    idx_map = {}
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
        if op == 'equal':
            for d in range(i2 - i1): idx_map[i1 + d] = (heard[j1 + d], True)
        elif op == 'replace' and i2 - i1 == j2 - j1:
            for d in range(i2 - i1): idx_map[i1 + d] = (heard[j1 + d], False)
    text = film.NARR[i - 1]; pos2t = {k: n for n, (k, _, _) in enumerate(tgt)}; bad = {}
    for w, p in risky_words(i).items():
        want = p.split()
        for m in re.finditer(re.escape(w), text):
            got = []
            for d in range(len(w)):
                n = pos2t.get(m.start() + d)
                got.append(idx_map.get(n, ('?', False))[0] if n is not None else '?')
            ok = True
            for c, g, x in zip(w, got, want):
                if g == '?': continue
                if syl_base(g) != syl_base(x): ok = False
                elif tone_only(c) and g[-1:].isdigit() and g[-1] != x[-1]: ok = False
            if not ok: bad[w] = (p, ' '.join(got))
    return bad

def run(ids, rounds=3):
    report = {}
    for i in ids:
        ph = {}; hist = []
        for r in range(rounds):
            out = f'{OUTD}/n{i}_r{r}.mp3'
            for a in range(3):
                try: tts(film.NARR[i - 1], out, phonemes=ph or None); break
                except Exception as e: print('retry', e); time.sleep(2)
            bad = check(i, out); hyp = asr(out); d = diff(film.NARR[i - 1], hyp)
            hist.append({'round': r, 'phonemes': dict(ph), 'pinyin_bad': bad, 'asr_diff': d, 'file': out})
            print(f'[{i}] round {r} 注音={list(ph)} 读音错={bad} ASR差异={d}', flush=True)
            new = {w: p for w, (p, got) in bad.items() if w not in ph}
            if not new: break
            ph.update(new)
        best = hist[-1]; report[i] = hist
        os.replace(best['file'], f'{OUTD}/n{i}.mp3')
    json.dump(report, open(f'{OUTD}/report.json', 'w'), ensure_ascii=False, indent=1)
    return report

if __name__ == '__main__':
    ids = [int(x) for x in sys.argv[1:]] or list(range(1, 11))
    run(ids)
