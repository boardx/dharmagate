# 拼音优先 TTS：先为每句旁白生成全文拼音（经人工校对的读音表覆盖），再以 SSML <phoneme> 注音合成。
# 同时请求逐字时间戳，供字幕与动画同步。
import os, re, json
import jieba
from pypinyin import pinyin, Style

jieba.setLogLevel(60)
HAN = re.compile(r'[\u4e00-\u9fff]')

# ---- 人工校对读音表（词 → 拼音，空格分隔，数字为声调，5=轻声）----
# 依据：通行佛教读诵音 + 现代汉语规范；已逐条复核。
LEXICON = {
    '般若': 'bo1 re3', '波罗蜜多': 'bo1 luo2 mi4 duo1', '波罗揭谛': 'bo1 luo2 jie1 di4', '揭谛': 'jie1 di4',
    '菩萨': 'pu2 sa4', '观自在': 'guan1 zi4 zai4', '行深': 'xing2 shen1', '五蕴': 'wu3 yun4', '苦厄': 'ku3 e4',
    '度一切': 'du4 yi2 qie4', '照见': 'zhao4 jian4',
    '凡所有相': 'fan2 suo3 you3 xiang4', '诸相非相': 'zhu1 xiang4 fei1 xiang4', '万相': 'wan4 xiang4',
    '虚妄': 'xu1 wang4', '如来': 'ru2 lai2', '金刚经': 'jin1 gang1 jing1', '心经': 'xin1 jing1',
    '色不异空': 'se4 bu2 yi4 kong1', '空不异色': 'kong1 bu2 yi4 se4', '因缘和合': 'yin1 yuan2 he2 he2',
    '自性': 'zi4 xing4', '中道': 'zhong1 dao4', '奉为': 'feng4 wei2', '视为': 'shi4 wei2', '教导': 'jiao4 dao3',
    '慧能': 'hui4 neng2', '樵夫': 'qiao2 fu1', '不识字': 'bu4 shi2 zi4', '应无所住': 'ying1 wu2 suo3 zhu4',
    '而生其心': 'er2 sheng1 qi2 xin1', '言下大悟': 'yan2 xia4 da4 wu4', '无住': 'wu2 zhu4', '多少': 'duo1 shao3',
    '执取': 'zhi2 qu3', '不可得': 'bu4 ke3 de2', '攀缘': 'pan1 yuan2', '挂碍': 'gua4 ai4', '恐怖': 'kong3 bu4',
    '颠倒': 'dian1 dao3', '梦想': 'meng4 xiang3', '便如': 'bian4 ru2',
    '筏子': 'fa2 zi5', '一只筏': 'yi4 zhi1 fa2', '法尚应舍': 'fa3 shang4 ying1 she3', '何况非法': 'he2 kuang4 fei1 fa3',
    '教法': 'jiao4 fa3', '比作': 'bi3 zuo4', '渡河': 'du4 he2', '扛': 'kang2', '迷时师度': 'mi2 shi2 shi1 du4',
    '悟了自度': 'wu4 le5 zi4 du4', '六祖': 'liu4 zu3', '彼岸': 'bi3 an4',
    '读诵': 'du2 song4', '得失': 'de2 shi1', '有为法': 'you3 wei2 fa3', '梦幻泡影': 'meng4 huan4 pao4 ying3',
    '观照': 'guan1 zhao4', '心不行': 'xin1 bu4 xing2', '如幻如化': 'ru2 huan4 ru2 hua4', '觉': 'jue2',
    '道场': 'dao4 chang3', '工位': 'gong1 wei4',
    '达摩': 'da2 mo2', '为般若': 'wei4 bo1 re3', '鸠摩罗什': 'jiu1 mo2 luo2 shi2', '玄奘': 'xuan2 zang4',
    '出处': 'chu1 chu4', '师长': 'shi1 zhang3', '依法不依人': 'yi1 fa3 bu4 yi1 ren2',
    '诵持': 'song4 chi2', '功课': 'gong1 ke4', '同修': 'tong2 xiu1', '八十一处': 'ba1 shi2 yi1 chu4',
    '古德': 'gu3 de2', '修行': 'xiu1 xing2', '如露亦如电': 'ru2 lu4 yi4 ru2 dian4', '应作如是观': 'ying1 zuo4 ru2 shi4 guan1',
    '为舟': 'wei2 zhou1', '得大自在': 'de2 da4 zi4 zai4', '牵着': 'qian1 zhe5', '还能': 'hai2 neng2',
}
# 只因变调而“多音”的字，交给 TTS 自然处理；助词亦不强注
SKIP = set('一不的了们么吧啊呢子头')

def _auto(text):
    # 按 jieba 分词逐词取拼音（pypinyin 的词组读音）
    out = []
    for w in jieba.cut(text):
        if HAN.search(w):
            ps = [p[0] for p in pinyin(w, style=Style.TONE3, neutral_tone_with_five=True)]
            out += ps if len(ps) == len(w) else [None] * len(w)
        else:
            out += [None] * len(w)
    return out

def annotate(text):
    """返回 [(char, pinyin|None, source)]；source: lex=人工读音表, auto=自动, ''=非汉字"""
    py = _auto(text); src = ['auto' if HAN.match(c) else '' for c in text]
    for w in sorted(LEXICON, key=len, reverse=True):
        syl = LEXICON[w].split(); assert len(syl) == len(w), w
        for m in re.finditer(re.escape(w), text):
            for k in range(len(w)):
                if src[m.start() + k] != 'lex':
                    py[m.start() + k] = syl[k]; src[m.start() + k] = 'lex'
    return list(zip(text, py, src))

def is_ambiguous(ch):
    return len({p for p in pinyin(ch, style=Style.TONE3, heteronym=True)[0]}) > 1

def to_ssml(text):
    parts = []
    ann = annotate(text)
    wrap = [bool(p and HAN.match(ch) and ch not in SKIP and (s == 'lex' or is_ambiguous(ch))) for ch, p, s in ann]
    # 三声连读变调：相邻两个被注音的上声字，前字改读阳平（如 所有 suo2 you3）
    ann = [list(x) for x in ann]
    for i in range(len(ann) - 1):
        if wrap[i] and wrap[i + 1] and ann[i][1].endswith('3') and ann[i + 1][1].endswith('3'):
            ann[i][1] = ann[i][1][:-1] + '2'
    for (ch, p, s), w in zip(ann, wrap):
        if w:
            parts.append(f'<phoneme alphabet="py" ph="{p}">{ch}</phoneme>')
        else:
            parts.append(ch.replace('&', '&amp;').replace('<', '&lt;'))
    return '<speak>' + ''.join(parts) + '</speak>'

def full_pinyin(text):
    return ' '.join(p if p else ch for ch, p, s in annotate(text) if ch.strip())

def synth(text, out_mp3, voice='longshu_v2', rate=0.94, env_path=None):
    """合成并保存 mp3，同时保存逐字时间戳 out_mp3.json（若服务返回）"""
    import dashscope
    from dashscope.audio.tts_v2 import SpeechSynthesizer, ResultCallback, AudioFormat
    env = open(env_path or os.environ.get('DG_ENV', '/Users/shenyanbin/.gemini/antigravity/brain/18e0dde0-f516-4fca-98a6-d84641be838c/.user_uploaded/media_1797781907632_482b7b28.env')).read()
    dashscope.api_key = re.search(r'^DASHSCOPE_API_KEY="?([^"\n\r]+)', env, re.M).group(1)
    import threading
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
    s = SpeechSynthesizer(model='cosyvoice-v2', voice=voice, speech_rate=rate, format=AudioFormat.MP3_22050HZ_MONO_256KBPS,
                          callback=CB(), additional_params={'word_timestamp_enabled': True})
    s.call(to_ssml(text)); done.wait(120)
    if not buf: raise RuntimeError('TTS failed: ' + '; '.join(err))
    open(out_mp3, 'wb').write(bytes(buf))
    # 去重（流式可能重复推送同一句）
    seen = {}; 
    for w in words: seen[(w['begin'], w['text'])] = w
    json.dump(sorted(seen.values(), key=lambda w: (w['begin'] or 0)), open(out_mp3 + '.json', 'w'), ensure_ascii=False)
    return out_mp3
