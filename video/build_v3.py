# DharmaGate 视频 v3：以《心经》《金刚经》般若智慧切入 AGI 时代
# 用法：python3 build_v3.py --frames-only   仅出分镜画面
#       python3 build_v3.py --tts-only      仅生成配音并统计时长
#       python3 build_v3.py                 完整渲染
import subprocess, os, glob, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ART = ROOT + '/crates/dharmagate-core/assets/art'; ART2 = HERE + '/art2'
OUT = HERE + '/build3'; os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
VOICE = os.environ.get('DG_VOICE', 'longshu_v2'); RATE = float(os.environ.get('DG_RATE', '0.94'))
W, H = 1920, 1080
FONT = '/System/Library/Fonts/STHeiti Medium.ttc'
GOLD = (232, 196, 120); INK = (18, 28, 24); PAPER = (245, 238, 222); DIM = (190, 182, 160)
F = lambda s: ImageFont.truetype(FONT, s)
A = lambda n: f'{ART}/{n}'

def tts(txt, out):
    if os.path.exists(out): return
    import dashscope
    from dashscope.audio.tts_v2 import SpeechSynthesizer
    env = open(os.environ.get('DG_ENV', '/Users/shenyanbin/.gemini/antigravity/brain/18e0dde0-f516-4fca-98a6-d84641be838c/.user_uploaded/media_1797781907632_482b7b28.env')).read()
    dashscope.api_key = re.search(r'^DASHSCOPE_API_KEY="?([^"\n\r]+)', env, re.M).group(1)
    open(out, 'wb').write(SpeechSynthesizer(model='cosyvoice-v2', voice=VOICE, speech_rate=RATE).call(txt))

def pick(name, fallback):
    for ext in ('png', 'jpg', 'jpeg', 'webp'):
        p = f'{ART2}/{name}.{ext}'
        if os.path.exists(p): return p
    return A(fallback)

def fit(im, size):
    r = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((int(im.width * r) + 1, int(im.height * r) + 1), Image.LANCZOS)
    l = (im.width - size[0]) // 2; t = (im.height - size[1]) // 2
    return im.crop((l, t, l + size[0], t + size[1]))

def bg(path, dark=0.62, blur=0, left_grad=False):
    im = fit(Image.open(path).convert('RGB'), (W, H))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im = Image.blend(im, Image.new('RGB', (W, H), INK), dark)
    if left_grad:
        g = Image.new('L', (W, 1))
        for x in range(W): g.putpixel((x, 0), int(max(0, 225 * (1 - x / (W * 0.62)))))
        im.paste(Image.new('RGB', (W, H), INK), (0, 0), g.resize((W, H)))
    return im

def text(d, xy, s, size, fill=PAPER, anchor='la', spacing=14):
    d.multiline_text(xy, s, font=F(size), fill=fill, anchor=anchor, spacing=spacing)

def tag(im, s, y=70):
    d = ImageDraw.Draw(im); text(d, (100, y), s, 34, GOLD); d.rectangle((100, y + 52, 220, y + 55), fill=GOLD)

def panel(im, box, alpha=190, outline=True):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle(box, 22, fill=(10, 20, 16, alpha), outline=(GOLD + (255,)) if outline else None, width=2)
    im.paste(Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB'))

def quote(im, xy, s, src, size=84, anchor='la'):
    d = ImageDraw.Draw(im); text(d, xy, s, size, PAPER, anchor, spacing=int(size * 0.35))
    bb = d.multiline_textbbox(xy, s, font=F(size), anchor=anchor, spacing=int(size * 0.35))
    text(d, (bb[0], bb[3] + 28), '—— ' + src, 32, GOLD)
    return bb[3] + 80

def imgcard(im, box, head, body, img):
    x0, y0, x1, y1 = box; panel(im, box); d = ImageDraw.Draw(im)
    ph = fit(Image.open(img).convert('RGB'), (x1 - x0 - 40, int((y1 - y0) * 0.5))); im.paste(ph, (x0 + 20, y0 + 20))
    ty = y0 + 20 + ph.height + 22
    text(d, (x0 + 30, ty), head, 42, GOLD); text(d, (x0 + 30, ty + 64), body, 30, PAPER, spacing=11)

def arrow(d, x0, x1, y):
    d.line((x0, y, x1, y), fill=GOLD, width=4); d.polygon([(x1, y), (x1 - 18, y - 11), (x1 - 18, y + 11)], fill=GOLD)

scenes = []  # (编号, 标题, 画面说明, 图, 旁白)

# 01 开场 · 照见
im = bg(pick('agi-era', 'planet-soul-cosmos.jpg'), 0.25, left_grad=True); d = ImageDraw.Draw(im)
text(d, (110, 220), '《般若波罗蜜多心经》', 40, GOLD)
text(d, (110, 300), '照见五蕴皆空\n度一切苦厄', 104, PAPER, spacing=34)
text(d, (116, 620), 'AGI 时代，最需要的能力：照见', 46, PAPER)
text(d, (116, 840), 'DHARMAGATE  达摩之门', 38, GOLD)
scenes.append(('01', '开场 · 照见', '全屏 AGI 插画（人立于数据洪流前），左侧经文大字', im,
  "观自在菩萨，行深般若波罗蜜多时，照见五蕴皆空，度一切苦厄。在AGI到来的时代，这句经文，指向我们最需要的一种能力：照见。"))

# 02 万相 · 凡所有相皆是虚妄（左经文 / 右三联图）
im = bg(pick('agi-era', 'planet-soul-cosmos.jpg'), 0.8, 10); tag(im, '万相生成')
quote(im, (100, 230), '凡所有相\n皆是虚妄', '《金刚经》', 96)
text(ImageDraw.Draw(im), (100, 660), '若见诸相非相，即见如来', 46, GOLD)
text(ImageDraw.Draw(im), (100, 760), '不是拒绝万相\n而是看穿它，不被它牵着走', 40, PAPER, spacing=18)
for i, (h, img) in enumerate([('AI 生成的文字', A('card-notes-brush.jpg')), ('AI 生成的影音', A('card-media-cinema.jpg')), ('AI 生成的「人格」', A('card-avatar-robe.jpg'))]):
    y = 120 + i * 300; im.paste(fit(Image.open(img).convert('RGB'), (760, 260)), (1060, y))
    panel(im, (1060, y + 190, 1820, y + 260), 200, False); text(ImageDraw.Draw(im), (1090, y + 225), h, 36, GOLD, 'lm')
scenes.append(('02', '万相 · 凡所有相', '左：《金刚经》大字；右：三联竖排图（文字 / 影音 / 人格）', im,
  "AI能生成文字、图像、声音，甚至逼真的人格，真假越来越难分辨。《金刚经》说：凡所有相，皆是虚妄；若见诸相非相，即见如来。不是拒绝万相，而是看穿它，不被它牵着走。"))

# 03 缘起 · 色不异空（因缘流程图）
im = bg(A('planet-soul-cosmos.jpg'), 0.7, 4); tag(im, '缘起性空')
quote(im, (W // 2, 170), '色不异空  空不异色', '《心经》', 88, 'ma')
d = ImageDraw.Draw(im)
for i, s in enumerate(['数据', '算法', '算力', '提问']):
    x = 140 + i * 250; panel(im, (x, 470, x + 210, 590)); text(ImageDraw.Draw(im), (x + 105, 530), s, 44, PAPER, 'mm')
d = ImageDraw.Draw(im); arrow(d, 1150, 1260, 530)
panel(im, (1280, 430, 1800, 630)); d = ImageDraw.Draw(im)
text(d, (1540, 490), 'AI 的一个回答', 44, GOLD, 'mm'); text(d, (1540, 565), '因缘和合 · 无独立自性', 34, PAPER, 'mm')
text(d, (W // 2, 730), '中道：不奉为神明，也不视为猛兽', 50, GOLD, 'ma')
text(d, (W // 2, 820), '教育的根本 —— 培养照见的眼光', 42, PAPER, 'ma')
scenes.append(('03', '缘起 · 色不异空', '上：《心经》居中大字；中：四个因缘方块 → AI 回答；下：中道结论', im,
  "《心经》说：色不异空，空不异色。AI的每个回答，都是数据、算法、算力和提问因缘和合而成，没有独立不变的自性。佛陀教导中道：不把它奉为神明，也不视为猛兽。教育最该培养的，正是这种照见的眼光。"))

# 04 六祖 · 应无所住而生其心
im = bg(pick('huineng', 'card-sites-mountain.jpg'), 0.22, left_grad=True); tag(im, '六祖慧能 · 《坛经》')
nb = quote(im, (100, 190), '应无所住\n而生其心', '《金刚经》· 六祖闻此言下大悟', 100)
d = ImageDraw.Draw(im)
text(d, (100, nb + 10), '不识字的樵夫，闻经开悟：\n智慧不在知识多少，从自性中生起', 38, PAPER, spacing=16)
panel(im, (100, nb + 160, 1000, nb + 330)); d = ImageDraw.Draw(im)
text(d, (140, nb + 200), '无所住  不困于职位、身份、旧技能', 36, PAPER)
text(d, (140, nb + 265), '生其心  全心投入，利益他人', 36, GOLD)
scenes.append(('04', '六祖 · 无住生心', '全屏慧能樵夫插画，左侧经文 + 工作启示面板', im,
  "一千多年前，不识字的樵夫慧能，听人诵《金刚经》而开悟；后来听到应无所住而生其心，言下大悟。智慧不取决于知识多少，而是从自性中生起。面对工作的剧变，不困于职位与旧技能，同时全心投入、利益他人，这就是无住而生心。"))

# 05 三心不可得 → 心无挂碍（三联 + 结论）
im = bg(A('brain-lotus-path.jpg'), 0.66, 4); tag(im, '焦虑从何而来')
for i, s in enumerate(['过去心', '现在心', '未来心']):
    x = 100 + i * 590; panel(im, (x, 180, x + 540, 470)); d = ImageDraw.Draw(im)
    text(d, (x + 270, 290), s, 72, GOLD, 'mm'); text(d, (x + 270, 390), '不可得', 48, PAPER, 'mm')
text(ImageDraw.Draw(im), (W - 100, 500), '—— 《金刚经》', 32, GOLD, 'ra')
quote(im, (W // 2, 620), '心无挂碍，无有恐怖\n远离颠倒梦想', '《心经》', 70, 'ma')
scenes.append(('05', '三心不可得 · 心无挂碍', '上：过去/现在/未来三联；下：《心经》结论', im,
  "焦虑，多来自对未来的执取。《金刚经》说：过去心不可得，现在心不可得，未来心不可得。放下攀缘，便如《心经》所说：心无挂碍，无挂碍故，无有恐怖，远离颠倒梦想。"))

# 06 筏喻 · AI 是筏
im = bg(pick('raft', 'arch/arch-lotus-moat.jpg'), 0.25, left_grad=True); tag(im, '筏喻')
nb = quote(im, (100, 190), '法尚应舍\n何况非法', '《金刚经》', 92)
nb = quote(im, (100, nb), '迷时师度，悟了自度', '《坛经》', 56)
d = ImageDraw.Draw(im)
for i, (h, b) in enumerate([('此岸', '迷 · 焦虑'), ('筏', 'AI · 工具 · 方法'), ('彼岸', '智慧 · 自在')]):
    x = 100 + i * 330; panel(im, (x, nb, x + 270, nb + 150)); d = ImageDraw.Draw(im)
    text(d, (x + 135, nb + 50), h, 46, GOLD, 'mm'); text(d, (x + 135, nb + 110), b, 28, PAPER, 'mm')
    if i < 2: arrow(d, x + 278, x + 322, nb + 75)
scenes.append(('06', '筏喻 · AI 是筏', '全屏渡河插画（筏留此岸，人上彼岸），左侧经文 + 此岸→筏→彼岸', im,
  "佛陀把教法比作渡河的筏子：法尚应舍，何况非法。AI也是一只筏，帮我们渡河，却不该扛在肩上。六祖说：迷时师度，悟了自度。善用工具而不依赖工具，彼岸终究要自己走到。"))

# 07 怎么修般若
im = bg(A('si-zen-meditation.jpg'), 0.74, 6); tag(im, '怎么修般若')
for i, (h, b, img) in enumerate([('闻', '读诵《心经》\n《金刚经》', A('wen-sutra-scroll.jpg')),
                                 ('思', '得失起伏时观想：\n一切有为法，如梦幻泡影', A('card-notes-brush.jpg')),
                                 ('修', '静坐观照念头\n定慧一体', A('si-zen-meditation.jpg'))]):
    imgcard(im, (100 + i * 590, 160, 640 + i * 590, 760), h, b, img)
d = ImageDraw.Draw(im)
text(d, (100, 810), '口念心不行，如幻如化', 44, PAPER); text(d, (100, 880), '佛法在世间，不离世间觉 —— 课堂与工位，就是道场', 44, GOLD)
text(d, (W - 100, 960), '—— 《坛经》', 30, GOLD, 'ra')
scenes.append(('07', '怎么修 · 闻思修', '三卡：闻 / 思 / 修；下方《坛经》两句', im,
  "怎么修？闻，是读诵《心经》《金刚经》；思，是遇到得失起伏时，想一想：一切有为法，如梦幻泡影；修，是静坐观照念头。六祖提醒：口念心不行，如幻如化；佛法在世间，不离世间觉。课堂和工位，就是道场。"))

# 08 DharmaGate · 闻与思
im = bg(A('wen-sutra-scroll.jpg'), 0.82, 10); tag(im, 'DharmaGate 如何帮助 · 闻与思')
shot = Image.open(ROOT + '/docs/project/assets/03-reader.png').convert('RGB').resize((1160, 657), Image.LANCZOS)
im.paste(shot, (100, 180)); d = ImageDraw.Draw(im); d.rectangle((96, 176, 1264, 841), outline=GOLD, width=3)
for i, s in enumerate(['鸠摩罗什译《金刚经》', '玄奘译《心经》', '异译并列 · 标明出处与版本', '研究档案：学术争议如实标注', 'AI 向导依出处讲解\n不替代真人师长']):
    text(d, (1320, 200 + i * 105), '• ' + s, 36, PAPER, spacing=10)
text(d, (100, 900), '依法不依人，也不依 AI', 52, GOLD)
text(d, (1320, 800), '阅读界面为设计稿', 26, DIM)
scenes.append(('08', 'DharmaGate · 闻与思', '左：阅读界面设计稿（异译并列）；右：功能要点；下：依法不依人', im,
  "达摩之门为般若学习创造条件：对照阅读鸠摩罗什译的《金刚经》和玄奘译的《心经》，每段标明出处和版本；研究档案连学术争议都如实标出；AI向导依据出处讲解，但不替代真人师长。依法不依人，也不依AI。"))

# 09 DharmaGate · 修
im = bg(A('xiu-3d-sanctuary.jpg'), 0.74, 8); tag(im, 'DharmaGate 如何帮助 · 修')
for i, (p, lab) in enumerate([('DG-03', 'DG-03 终南竹林'), ('DG-08', 'DG-08'), ('DG-47', 'DG-47'), ('DG-53', 'DG-53')]):
    x = 100 + (i % 2) * 560; y = 170 + (i // 2) * 330
    im.paste(fit(Image.open(f'{ART}/sites/{p}.jpg').convert('RGB'), (530, 300)), (x, y))
    ImageDraw.Draw(im).rectangle((x, y, x + 530, y + 300), outline=GOLD, width=2)
    if i == 0: panel(im, (x, y + 240, x + 530, y + 300), 200, False); text(ImageDraw.Draw(im), (x + 20, y + 270), lab, 30, GOLD, 'lm')
text(ImageDraw.Draw(im), (100, 860), '81 处中外道场 · 三维漫游', 40, PAPER)
panel(im, (1300, 170, 1820, 800)); d = ImageDraw.Draw(im)
for i, (h, b) in enumerate([('每日功课', '打坐计时\n诵持《心经》'), ('修行记录', '练习记录与备份'), ('同修共学', '一条链接即可邀请')]):
    text(d, (1350, 210 + i * 200), h, 46, GOLD); text(d, (1350, 275 + i * 200), b, 32, PAPER, spacing=10)
scenes.append(('09', 'DharmaGate · 修', '左：道场四宫格（含终南竹林）；右：功课 / 记录 / 共学', im,
  "每天打坐、诵持《心经》，记录功课，与同修共学；还能在八十一处中外道场的三维空间里，走近古德译经、修行的地方。"))

# 10 结尾
im = bg(pick('freedom', 'hero-dharma-gate.jpg'), 0.2, left_grad=True); d = ImageDraw.Draw(im)
text(d, (110, 150), '一切有为法，如梦幻泡影\n如露亦如电，应作如是观', 60, PAPER, spacing=24)
text(d, (110, 340), '揭谛揭谛  波罗揭谛', 52, GOLD)
text(d, (110, 430), '以般若为舟，照见自性，得大自在', 44, PAPER)
text(d, (110, 690), 'DHARMAGATE', 96, PAPER); text(d, (116, 815), '达摩之门 · AGI 时代的般若之门', 42, GOLD)
scenes.append(('10', '结尾 · 到彼岸', '全屏山巅禅坐插画，金刚经偈 + 心经咒 + 品牌', im,
  "一切有为法，如梦幻泡影，如露亦如电，应作如是观。揭谛揭谛，波罗揭谛，去吧，到彼岸去。达摩之门，愿你在AGI时代，以般若为舟，照见自性，得大自在。"))

def dur(p):
    t = subprocess.run([FF, '-i', p], capture_output=True, text=True).stderr.split('Duration: ')[1].split(',')[0]
    h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + float(s)

mode = sys.argv[1] if len(sys.argv) > 1 else ''
PAD = 1.1; total = 0
for i, (no, ttl, desc, im, txt) in enumerate(scenes, 1):
    im.save(f'{OUT}/s{i}.png')
    if mode == '--frames-only': continue
    tts(txt, f'{OUT}/a{i}.mp3'); L = dur(f'{OUT}/a{i}.mp3') + PAD
    print(f'{no} {total:6.1f} {L:5.1f} {len(txt)}字 {ttl}', flush=True); total += L
    if mode == '--tts-only': continue
    fr = int(L * 25)
    subprocess.run([FF, '-y', '-loglevel', 'error', '-loop', '1', '-i', f'{OUT}/s{i}.png', '-i', f'{OUT}/a{i}.mp3', '-filter_complex',
        f"[0:v]scale=2400:-1,zoompan=z='1+0.05*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s={W}x{H}:fps=25,fade=in:0:10,fade=out:st={L-0.4}:d=0.4[v];"
        f"[1:a]aresample=44100,aformat=channel_layouts=stereo,apad=pad_dur={PAD},afade=in:d=0.1[a]",
        '-map', '[v]', '-map', '[a]', '-t', str(L), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', f'{OUT}/c{i}.mp4'], check=True)
if mode != '--frames-only': print('total', round(total, 1))
if mode == '--frames-only':
    ims = [Image.open(f'{OUT}/s{i}.png').resize((640, 360)) for i in range(1, len(scenes) + 1)]
    c = Image.new('RGB', (1280, 360 * ((len(ims) + 1) // 2)))
    for i, x in enumerate(ims): c.paste(x, ((i % 2) * 640, (i // 2) * 360))
    c.save(f'{OUT}/contact.png')
if mode == '':
    open(f'{OUT}/list.txt', 'w').write(''.join(f"file 'c{i}.mp4'\n" for i in range(1, len(scenes) + 1)))
    subprocess.run([FF, '-y', '-loglevel', 'error', '-f', 'concat', '-i', f'{OUT}/list.txt', '-c', 'copy', HERE + '/dharmagate_prajna.mp4'], check=True)
    print('done', HERE + '/dharmagate_prajna.mp4')
