# DharmaGate 视频 v2：AGI 时代为什么学佛、学什么、怎么学、DharmaGate 如何帮助
import subprocess, os, glob, random, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg, dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

ENV = os.environ.get('DG_ENV', '/Users/shenyanbin/.gemini/antigravity/brain/18e0dde0-f516-4fca-98a6-d84641be838c/.user_uploaded/media_1797781907632_482b7b28.env')
dashscope.api_key = re.search(r'^DASHSCOPE_API_KEY="?([^"\n\r]+)', open(ENV).read(), re.M).group(1)
VOICE = os.environ.get('DG_VOICE', 'longshu_v2'); RATE = float(os.environ.get('DG_RATE', '1.0'))
FF = imageio_ffmpeg.get_ffmpeg_exe()
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ART = ROOT + '/crates/dharmagate-core/assets/art'; ART2 = HERE + '/art2'
OUT = HERE + '/build2'; os.makedirs(OUT, exist_ok=True)
W, H = 1920, 1080
FONT = '/System/Library/Fonts/STHeiti Medium.ttc'
GOLD = (232, 196, 120); INK = (18, 28, 24); PAPER = (245, 238, 222)
F = lambda s: ImageFont.truetype(FONT, s)

def tts(txt, out):
    if os.path.exists(out): return
    a = SpeechSynthesizer(model='cosyvoice-v2', voice=VOICE, speech_rate=RATE).call(txt)
    open(out, 'wb').write(a)

def pick(name, fallback):
    for ext in ('png', 'jpg', 'jpeg', 'webp'):
        p = f'{ART2}/{name}.{ext}'
        if os.path.exists(p): return p
    return f'{ART}/{fallback}'

def fit(im, size):
    r = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((int(im.width * r) + 1, int(im.height * r) + 1), Image.LANCZOS)
    l = (im.width - size[0]) // 2; t = (im.height - size[1]) // 2
    return im.crop((l, t, l + size[0], t + size[1]))

def bg(path, dark=0.62, blur=0, left_grad=False):
    im = fit(Image.open(path).convert('RGB'), (W, H))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im = Image.blend(im, Image.new('RGB', (W, H), INK), dark)
    if left_grad:  # 左侧渐暗，便于压字
        g = Image.new('L', (W, 1))
        for x in range(W): g.putpixel((x, 0), int(max(0, 220 * (1 - x / (W * 0.62)))))
        im.paste(Image.new('RGB', (W, H), INK), (0, 0), g.resize((W, H)))
    return im

def text(d, xy, s, size, fill=PAPER, anchor='la', spacing=14):
    d.multiline_text(xy, s, font=F(size), fill=fill, anchor=anchor, spacing=spacing)

def title(im, tag, t):
    d = ImageDraw.Draw(im); text(d, (100, 70), tag, 34, GOLD); text(d, (100, 120), t, 72)
    d.rectangle((100, 218, 260, 222), fill=GOLD)

def panel(im, box, alpha=190):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle(box, 24, fill=(10, 20, 16, alpha), outline=GOLD + (255,), width=2)
    im.paste(Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB'))

def card(im, box, head, body, img=None, big=None):
    x0, y0, x1, y1 = box; panel(im, box); d = ImageDraw.Draw(im); ty = y0 + 30
    if img:
        ph = fit(Image.open(img).convert('RGB'), (x1 - x0 - 40, int((y1 - y0) * 0.48)))
        im.paste(ph, (x0 + 20, y0 + 20)); ty = y0 + 20 + ph.height + 24
    if big:
        text(d, ((x0 + x1) // 2, ty + 60), big, 110, GOLD, 'mm'); ty += 140
        text(d, ((x0 + x1) // 2, ty), head, 40, PAPER, 'ma')
        text(d, ((x0 + x1) // 2, ty + 64), body, 30, PAPER, 'ma', 10); return
    text(d, (x0 + 30, ty), head, 44, GOLD); text(d, (x0 + 30, ty + 68), body, 31, PAPER, spacing=12)

def banner(im, s, y=930, size=46):
    text(ImageDraw.Draw(im), (100, y), s, size, GOLD)

scenes = []
A = lambda n: f'{ART}/{n}'

# 1 开场
im = bg(pick('agi-era', 'planet-soul-cosmos.jpg'), 0.25, left_grad=True); d = ImageDraw.Draw(im)
text(d, (110, 300), 'AGI 时代', 64, GOLD)
text(d, (110, 400), '人最珍贵的\n是什么？', 110, PAPER, spacing=30)
text(d, (116, 720), '为什么学佛 · 学什么 · 怎么学', 44, PAPER)
text(d, (116, 800), 'DHARMAGATE  达摩之门', 40, GOLD)
scenes.append((im, "当人工智能走向通用智能，AGI的时代已经到来。机器能写作、编程、回答问题，甚至替我们做决定。那么，人最珍贵的，还剩下什么？"))

# 2 时代之问
im = bg(pick('agi-era', 'planet-soul-cosmos.jpg'), 0.72, 8); title(im, '时代之问', '答案越来越多，心却越来越乱')
for i, (h, b) in enumerate([('知识变廉价', '答案随手可得，\n记忆与技能\n正被机器接手'),
                            ('注意力被牵引', '信息过载，\n算法推送\n占据每一刻'),
                            ('焦虑与不安', '担心被替代，\n方向迷茫，\n内心难以安住')]):
    card(im, (100 + i * 590, 300, 640 + i * 590, 740), h, b)
banner(im, '知识可以外包给机器，智慧无法外包。', 810, 56)
banner(im, '看清自己的心、做出清明的判断——这正是佛法两千五百年来的教导。', 910, 34)
scenes.append((im, "知识越来越便宜，答案随手可得。可信息过载、注意力被算法牵引、对被替代的焦虑，却让很多人更加不安。知识可以外包给机器，智慧却无法外包。看清自己的心，做出清明的判断，这正是佛法两千五百年来所教导的。"))

# 3 教育
im = bg(pick('education', 'wen-sutra-scroll.jpg'), 0.66, 4); title(im, '为什么 · 教育', '从「装进知识」到「开启智慧」')
for i, (big, h, b) in enumerate([('戒', '自律与伦理', '让技术\n用在善处'), ('定', '专注与安住', '在纷扰中\n心不散乱'), ('慧', '如实观察', '分辨真伪\n看清因果')]):
    card(im, (100 + i * 590, 290, 640 + i * 590, 800), h, b, big=big)
banner(im, '戒 · 定 · 慧三学，是 AGI 时代学生最需要的底层素养。', 880, 46)
scenes.append((im, "对教育来说，重点正在从装进知识，转向开启智慧。佛法讲戒、定、慧三学：戒是自律与伦理，让技术用在善处；定是专注，在纷扰中安住；慧是如实观察，分辨真伪，看清因果。这三种能力，正是AGI时代每个学生最需要的底层素养。"))

# 4 工作
im = bg(pick('work', 'moments-tea-incense.jpg'), 0.3, left_grad=True); title(im, '为什么 · 工作', 'AI 接手重复，人回归判断与关怀')
d = ImageDraw.Draw(im)
for i, (h, b) in enumerate([('正见', '看清方向与因果，不随波逐流'), ('正念', '当下清醒，不被焦虑驱动'), ('正命', '以正当方式谋生，利益他人')]):
    y = 300 + i * 170; panel(im, (100, y, 1000, y + 140)); d = ImageDraw.Draw(im)
    text(d, (140, y + 70), h, 52, GOLD, 'lm'); text(d, (320, y + 70), b, 36, PAPER, 'lm')
banner(im, '八正道：把工作本身，变成修行。', 860, 56)
scenes.append((im, "对工作来说，AI会接手大量重复劳动，人的价值在于判断、创造与关怀。八正道中的正见、正念、正命，帮助我们在压力中保持清醒，不被焦虑驱动，以利他之心与AI协作，把工作本身变成修行。"))

# 5 学佛要做什么
im = bg(A('brain-lotus-path.jpg'), 0.62); title(im, '学佛要做什么', '不是迷信，不是逃避，而是认识自己的心')
for i, (big, h, b) in enumerate([('苦', '看清烦恼', '直面不满足\n与不安'), ('集', '找到原因', '贪、嗔、痴\n与执著'),
                                 ('灭', '苦可止息', '内心的\n平静自在'), ('道', '走上正道', '八正道\n日日实践')]):
    card(im, (100 + i * 440, 290, 500 + i * 440, 790), h, b, big=big)
banner(im, '四圣谛：放下执著，培养慈悲与智慧，走向自在与解脱。', 870, 44)
scenes.append((im, "那么，学佛究竟要做什么？它不是迷信，也不是逃避，而是认识自己的心。佛陀讲四圣谛：看清苦，找到苦的原因，明白苦可以止息，并走上止息之道。放下执著，培养慈悲与智慧，最终获得内心的自在与解脱。"))

# 6 怎么学
im = bg(A('si-zen-meditation.jpg'), 0.72, 6); title(im, '怎么学佛', '闻 · 思 · 修，次第而行')
for i, (h, b, img) in enumerate([('闻', '读经典、听法\n从可靠出处入手', A('wen-sutra-scroll.jpg')),
                                 ('思', '反复思考、比较、提问\n把道理想明白', A('card-notes-brush.jpg')),
                                 ('修', '每日打坐、诵持\n在生活中观照自心', A('si-zen-meditation.jpg'))]):
    card(im, (100 + i * 590, 280, 640 + i * 590, 860), h, b, img)
banner(im, '亲近善知识 · 与同修同行', 920, 46)
scenes.append((im, "怎么学？传统的方法是闻、思、修。闻，是读经典、听法，从可靠的出处入手；思，是反复思考、比较、提问，把道理想明白；修，是每天打坐、诵持，在生活中观照自己。同时亲近真正的善知识，与同修互相砥砺。"))

# 7 DharmaGate · 闻
im = bg(A('wen-sutra-scroll.jpg'), 0.8, 10); title(im, 'DharmaGate 如何帮助 · 闻', '可信的经典，就在手边')
shot = Image.open(ROOT + '/docs/project/assets/03-reader.png').convert('RGB').resize((1240, 703), Image.LANCZOS)
im.paste(shot, (100, 300)); d = ImageDraw.Draw(im); d.rectangle((96, 296, 1344, 1007), outline=GOLD, width=3)
for i, s in enumerate(['• 连接全球经典、译本与研究', '• 每段标明出处、版本、许可', '• 多个异译并列对照', '• 私人笔记仅本人可见']):
    text(d, (1400, 330 + i * 90), s, 36, PAPER)
text(d, (1400, 740), '界面为设计稿', 28, GOLD)
scenes.append((im, "达摩之门，就是为闻、思、修创造条件。在闻的方面，它连接散落全球的经典、译本与研究，每段内容都标明出处、版本与许可，异译并列，让你读到可信的原典。"))

# 8 DharmaGate · 思
im = bg(A('brain-lotus-path.jpg'), 0.75, 6); title(im, 'DharmaGate 如何帮助 · 思', 'AI 帮你想明白，而不是替你想')
card(im, (100, 290, 660, 900), 'AI 向导', '基于出处回答\n帮助理解、比较与反思\n不评定觉悟', A('ai-xuanzang-guide.jpg'))
card(im, (700, 290, 1260, 900), '研究档案', '鸠摩罗什多语种研究\n全球佛教研究总纲\n人物目录，有据可依', A('wen-sutra-scroll.jpg'))
card(im, (1300, 290, 1860, 900), '真人师长', 'AI 不替代善知识\n保留真人指导入口\n隐私默认不共享', A('card-avatar-robe.jpg'))
scenes.append((im, "在思的方面，AI向导基于出处回答你的问题，帮助你理解、比较与反思，但它不评定觉悟，也不替代真人师长。多语种的研究档案和人物目录，让每一次思考都有据可依。"))

# 9 DharmaGate · 修
im = bg(A('xiu-3d-sanctuary.jpg'), 0.72, 8); title(im, 'DharmaGate 如何帮助 · 修', '把修行，融进每一天')
random.seed(11); sites = random.sample(sorted(glob.glob(ART + '/sites/*.jpg')), 6)
for i, p in enumerate(sites):
    x = 100 + (i % 3) * 370; y = 290 + (i // 3) * 250
    im.paste(fit(Image.open(p).convert('RGB'), (350, 230)), (x, y)); ImageDraw.Draw(im).rectangle((x, y, x + 350, y + 230), outline=GOLD, width=2)
text(ImageDraw.Draw(im), (100, 800), '81 处中外道场 · 三维漫游 · 语音导览', 38, PAPER)
panel(im, (1240, 290, 1820, 860)); d = ImageDraw.Draw(im)
for i, (h, b) in enumerate([('每日功课', '打坐计时 · 诵持'), ('修行记录', '练习记录与备份'), ('同修共学', '一条链接即可邀请')]):
    text(d, (1290, 330 + i * 175), h, 46, GOLD); text(d, (1290, 400 + i * 175), b, 34, PAPER)
scenes.append((im, "在修的方面，打坐计时、诵持与练习记录，帮你养成每天的功课；八十一处中外道场的三维漫游，让圣地近在眼前；一条邀请链接，就能和同修一起学习。"))

# 10 结尾
im = bg(pick('freedom', 'hero-dharma-gate.jpg'), 0.2, left_grad=True); d = ImageDraw.Draw(im)
text(d, (110, 200), 'AI 给我们力量\n佛法教我们善用', 72, PAPER, spacing=26)
for i, s in enumerate(['不被念头牵引', '不被算法左右', '不被焦虑捆绑']):
    text(d, (116, 450 + i * 70), '· ' + s, 44, GOLD)
text(d, (110, 720), 'DHARMAGATE', 96, PAPER)
text(d, (116, 845), '在 AGI 时代，做一个有智慧、得自在的人。', 44, GOLD)
scenes.append((im, "AI给了我们前所未有的力量，佛法教我们如何善用这份力量。不被念头牵引，不被算法左右，不被焦虑捆绑，这就是智慧，也是自由。达摩之门，推开这扇门，在AGI时代，做一个有智慧、得自在的人。"))

def dur(p):
    t = subprocess.run([FF, '-i', p], capture_output=True, text=True).stderr.split('Duration: ')[1].split(',')[0]
    h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + float(s)

ONLY_TTS = '--tts-only' in sys.argv
total = 0
for i, (im, txt) in enumerate(scenes, 1):
    tts(txt, f'{OUT}/a{i}.mp3'); L = dur(f'{OUT}/a{i}.mp3') + 0.6; total += L
    print(i, round(L, 1), flush=True)
    if ONLY_TTS: continue
    im.save(f'{OUT}/s{i}.png'); fr = int(L * 25)
    subprocess.run([FF, '-y', '-loglevel', 'error', '-loop', '1', '-i', f'{OUT}/s{i}.png', '-i', f'{OUT}/a{i}.mp3', '-filter_complex',
                    f"[0:v]scale=2400:-1,zoompan=z='1+0.05*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s={W}x{H}:fps=25,fade=in:0:10,fade=out:st={L-0.4}:d=0.4[v];"
                    f"[1:a]aresample=44100,aformat=channel_layouts=stereo,apad=pad_dur=0.6,afade=in:d=0.1[a]",
                    '-map', '[v]', '-map', '[a]', '-t', str(L), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', f'{OUT}/c{i}.mp4'], check=True)
print('total', round(total, 1))
if not ONLY_TTS:
    open(f'{OUT}/list.txt', 'w').write(''.join(f"file 'c{i}.mp4'\n" for i in range(1, len(scenes) + 1)))
    subprocess.run([FF, '-y', '-loglevel', 'error', '-f', 'concat', '-i', f'{OUT}/list.txt', '-c', 'copy', HERE + '/dharmagate_agi.mp4'], check=True)
    print('done', HERE + '/dharmagate_agi.mp4')
