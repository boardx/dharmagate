# DharmaGate《般若 · AGI》3 分钟动画电影 —— 本地逐帧渲染（PIL + numpy + ffmpeg），不调用任何视频生成接口
# 用法：
#   python3 film.py tts                 拼音优先合成全部旁白（含逐字时间戳）
#   python3 film.py preview 4 6.5       预览第 4 场第 6.5 秒的画面 → film/preview_s4_6.5.png
#   python3 film.py render [场号...]    渲染（默认全部，多进程）
#   python3 film.py assemble            合成配乐 + 旁白 + 画面 → dharmagate_prajna_film.mp4
import os, sys, json, math, re, subprocess, random
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ART = ROOT + '/crates/dharmagate-core/assets/art'; ART2 = HERE + '/art2'
OUT = HERE + '/film'; os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H, FPS = 1920, 1080, 25
LEAD, TAIL = 0.4, 0.6
GOLD = (232, 196, 120); PAPER = (245, 238, 222); INK = (14, 22, 19); DIM = (190, 182, 160)
HEI = '/System/Library/Fonts/STHeiti Medium.ttc'; SONG = '/System/Library/Fonts/Supplemental/Songti.ttc'

@lru_cache(None)
def F(size, song=False):
    if song:
        for idx in (1, 0, 2, 3):
            try:
                f = ImageFont.truetype(SONG, size, index=idx)
                if 'Bold' in ' '.join(f.getname()) or idx == 0: return f
            except Exception: pass
    return ImageFont.truetype(HEI, size)

# ---------------- 旁白（与故事板 v3 定稿一致） ----------------
NARR = [
 "观自在菩萨，行深般若波罗蜜多时，照见五蕴皆空，度一切苦厄。在AGI到来的时代，这句经文，指向我们最需要的一种能力：照见。",
 "AI能生成文字、图像、声音，甚至逼真的人格，真假越来越难分辨。《金刚经》说：凡所有相，皆是虚妄；若见诸相非相，即见如来。不是拒绝万相，而是看穿它，不被它牵着走。",
 "《心经》说：色不异空，空不异色。AI的每个回答，都是数据、算法、算力和提问因缘和合而成，没有独立不变的自性。佛陀教导中道：不把它奉为神明，也不视为猛兽。教育最该培养的，正是这种照见的眼光。",
 "一千多年前，不识字的樵夫慧能，听人诵《金刚经》而开悟；后来听到应无所住而生其心，言下大悟。智慧不取决于知识多少，而是从自性中生起。面对工作的剧变，不困于职位与旧技能，同时全心投入、利益他人，这就是无住而生心。",
 "焦虑，多来自对未来的执取。《金刚经》说：过去心不可得，现在心不可得，未来心不可得。放下攀缘，便如《心经》所说：心无挂碍，无挂碍故，无有恐怖，远离颠倒梦想。",
 "佛陀把教法比作渡河的筏子：法尚应舍，何况非法。AI也是一只筏，帮我们渡河，却不该扛在肩上。六祖说：迷时师度，悟了自度。善用工具而不依赖工具，彼岸终究要自己走到。",
 "怎么修？闻，是读诵《心经》《金刚经》；思，是遇到得失起伏时，想一想：一切有为法，如梦幻泡影；修，是静坐观照念头。六祖提醒：口念心不行，如幻如化；佛法在世间，不离世间觉。课堂和工位，就是道场。",
 "达摩之门为般若学习创造条件：对照阅读鸠摩罗什译的《金刚经》和玄奘译的《心经》，每段标明出处和版本；研究档案连学术争议都如实标出；AI向导依据出处讲解，但不替代真人师长。依法不依人，也不依AI。",
 "每天打坐、诵持《心经》，记录功课，与同修共学；还能在八十一处中外道场的三维空间里，走近古德译经、修行的地方。",
 "一切有为法，如梦幻泡影，如露亦如电，应作如是观。揭谛揭谛，波罗揭谛，去吧，到彼岸去。达摩之门，愿你在AGI时代，以般若为舟，照见自性，得大自在。",
]

def apath(i): return f'{OUT}/n{i}.mp3'

def audio_len(p):
    t = subprocess.run([FF, '-i', p], capture_output=True, text=True).stderr.split('Duration: ')[1].split(',')[0]
    h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + float(s)

def char_times(i):
    """旁白每个字的开始时间（秒，相对旁白起点）。用服务返回的逐字时间戳对齐，缺失处线性插值。"""
    from spoken import spoken
    text = spoken(NARR[i - 1]); n = len(text); T = [None] * n
    try: words = json.load(open(apath(i) + '.json'))
    except Exception: words = []
    p = 0
    for w in words:
        s = (w.get('text') or '').strip()
        if len(s) == 1 and not s.isascii():
            k = text.find(s, p, p + 12)
            if k >= 0: T[k] = (w['begin'] or 0) / 1000; p = k + 1
    L = audio_len(apath(i)) if os.path.exists(apath(i)) else n * 0.2
    if T[0] is None: T[0] = 0.0
    known = [k for k in range(n) if T[k] is not None] + [n]
    tl = T + [L - 0.3]
    for a, b in zip(known, known[1:]):
        for k in range(a + 1, b): tl[k] = tl[a] + (tl[b] - tl[a]) * (k - a) / (b - a)
    return tl[:n]

def scene_dur(i):
    return LEAD + audio_len(apath(i)) + TAIL + (1.2 if i == 10 else 0)

# ---------------- 工具 ----------------
def ease(x): x = min(1, max(0, x)); return 1 - (1 - x) ** 3
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)

def fit(im, size):
    r = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((int(im.width * r) + 1, int(im.height * r) + 1), Image.LANCZOS)
    l = (im.width - size[0]) // 2; t = (im.height - size[1]) // 2
    return im.crop((l, t, l + size[0], t + size[1]))

def pick(name, fallback):
    for ext in ('png', 'jpg'):
        if os.path.exists(f'{ART2}/{name}.{ext}'): return f'{ART2}/{name}.{ext}'
    return f'{ART}/{fallback}'

def prep_bg(path, dark=0.3, blur=0, left_grad=False, scale=1.18):
    BW, BH = int(W * scale), int(H * scale)
    im = fit(Image.open(path).convert('RGB'), (BW, BH))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im = Image.blend(im, Image.new('RGB', (BW, BH), INK), dark)
    a = np.asarray(im).astype(np.float32)
    yy, xx = np.mgrid[0:BH, 0:BW]
    v = 1 - 0.55 * (((xx / BW - 0.5) * 1.6) ** 2 + ((yy / BH - 0.5) * 1.9) ** 2)
    a *= np.clip(v, 0.35, 1)[..., None]
    if left_grad:
        g = np.clip(1 - xx / (BW * 0.62), 0, 1) * 0.88
        a = a * (1 - g[..., None]) + np.array(INK, np.float32) * g[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def camera(bg, t, dur, z0=1.0, z1=1.08, cx0=0.5, cy0=0.5, cx1=0.5, cy1=0.5):
    p = smooth(t / dur); z = z0 + (z1 - z0) * p
    cx = cx0 + (cx1 - cx0) * p; cy = cy0 + (cy1 - cy0) * p
    BW, BH = bg.size; vw = BW / z; vh = BH / z
    vw = min(vw, BW); vh = min(vh, BH)
    x0 = min(max(cx * BW - vw / 2, 0), BW - vw); y0 = min(max(cy * BH - vh / 2, 0), BH - vh)
    return bg.transform((W, H), Image.EXTENT, (x0, y0, x0 + vw, y0 + vh), Image.BILINEAR)

@lru_cache(None)
def glow_sprite(r, color=GOLD, soft=0.45):
    s = r * 2 + 1; yy, xx = np.mgrid[0:s, 0:s]; d = np.sqrt((xx - r) ** 2 + (yy - r) ** 2) / r
    a = np.clip(np.exp(-(d / soft) ** 2) * (d < 1), 0, 1)
    arr = np.zeros((s, s, 4), np.uint8); arr[..., :3] = color; arr[..., 3] = (a * 255).astype(np.uint8)
    return Image.fromarray(arr, 'RGBA')

@lru_cache(None)
def faded(img_id, q):
    img = REG[img_id]
    if q >= 20: return img
    a = img.getchannel('A').point(lambda v: v * q // 20); out = img.copy(); out.putalpha(a); return out

REG = {}
def reg(img):
    k = len(REG); REG[k] = img; return k

def blit(frame, img_id, x, y, alpha=1.0):
    q = int(round(min(1, max(0, alpha)) * 20))
    if q <= 0: return
    frame.alpha_composite(faded(img_id, q), dest=(int(x), int(y)))

class Particles:
    def __init__(self, n, seed, region=(0, 0, W, H), vy=(-20, -60), vx=(-8, 8), r=(2, 6), color=GOLD, tw=True):
        R = random.Random(seed); self.p = []
        for _ in range(n):
            self.p.append((R.uniform(region[0], region[2]), R.uniform(region[1], region[3]), R.uniform(*vx), R.uniform(*vy),
                           R.randint(*r), R.uniform(0, 6.28), R.uniform(0.5, 1.6)))
        self.region = region; self.color = color; self.tw = tw
        self.spr = {rr: [reg(glow_sprite(rr, color)) for _ in range(1)][0] for rr in range(r[0], r[1] + 1)}
    def draw(self, frame, t, alpha=1.0):
        x0, y0, x1, y1 = self.region
        for (x, y, vx, vy, r, ph, sp) in self.p:
            px = x0 + (x - x0 + vx * t + 14 * math.sin(t * 0.5 * sp + ph)) % (x1 - x0)
            py = y0 + (y - y0 + vy * t) % (y1 - y0)
            a = alpha * (0.35 + 0.65 * (0.5 + 0.5 * math.sin(t * 2.2 * sp + ph)) if self.tw else 1)
            blit(frame, self.spr[r], px - r, py - r, a)

def noise_tex(w, h, seed, scales=((12, 1.0), (40, 0.5), (110, 0.25))):
    R = np.random.default_rng(seed); acc = np.zeros((h, w), np.float32)
    for s, amp in scales:
        small = Image.fromarray((R.random((max(2, h // s), max(2, w // s))) * 255).astype(np.uint8))
        acc += np.asarray(small.resize((w, h), Image.BICUBIC), np.float32) / 255 * amp
    acc -= acc.min(); acc /= acc.max(); return acc

_INK = None
def ink_mask():
    global _INK
    if _INK is None: _INK = noise_tex(W, H, 7, ((300, 1.0), (120, 0.5), (45, 0.18)))
    return _INK

def ink_apply(frame_rgb, p):
    """p: 0=全黑 → 1=全显，水墨晕开"""
    if p >= 1: return frame_rgb
    m = np.clip((p * 1.35 - ink_mask()) / 0.18, 0, 1)
    a = np.asarray(frame_rgb).astype(np.float32) * m[..., None]
    return Image.fromarray(a.astype(np.uint8))

_FOG = {}
def fog_layer(seed, alpha=60, color=(200, 210, 200)):
    if seed not in _FOG:
        n = noise_tex(W, H // 2, seed, ((135, 1.0), (54, 0.55), (22, 0.25)))
        n = np.clip((n - 0.35) / 0.65, 0, 1) ** 1.6
        arr = np.zeros((H // 2, W, 4), np.uint8); arr[..., :3] = color; arr[..., 3] = (n * alpha).astype(np.uint8)
        img = Image.fromarray(arr, 'RGBA').resize((W * 2, H), Image.BICUBIC)
        _FOG[seed] = img
    return _FOG[seed]

def draw_fog(frame, t, seed=3, speed=18, alpha=60, y=0):
    fog = fog_layer(seed, alpha); off = int(t * speed) % W
    frame.alpha_composite(fog.crop((off, 0, off + W, H)), dest=(0, y))

# ---------- 文字块：逐字显现（与旁白逐字同步） ----------
class TextBlock:
    def __init__(self, text, x, y, size, color=PAPER, song=False, anchor='l', spacing=0.35, glow=True):
        self.f = F(size, song); lines = text.split('\n'); lh = int(size * (1 + spacing))
        widths = [self.f.getlength(l) for l in lines]; bw = int(max(widths)) + 40; bh = lh * len(lines) + 40
        img = Image.new('RGBA', (bw, bh), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
        self.boxes = []; self.chars = []
        for li, l in enumerate(lines):
            ox = 20 + ((bw - 40 - widths[li]) / 2 if anchor == 'm' else 0); oy = 20 + li * lh
            d.text((ox, oy), l, font=self.f, fill=color)
            cx = ox
            for ch in l:
                cw = self.f.getlength(ch); self.chars.append(ch); self.boxes.append((int(cx), oy - 6, int(cx + cw) + 1, oy + int(size * 1.25)))
                cx += cw
        self.img = img
        if glow:
            g = Image.new('RGBA', (bw, bh), (0, 0, 0, 0)); ImageDraw.Draw(g).multiline_text((0, 0), '', font=self.f)
            gl = img.getchannel('A').filter(ImageFilter.GaussianBlur(size * 0.18))
            garr = np.zeros((bh, bw, 4), np.uint8); garr[..., :3] = GOLD; garr[..., 3] = np.asarray(gl)
            self.glow = Image.fromarray(garr, 'RGBA')
        else: self.glow = None
        self.x = x - (bw / 2 if anchor == 'm' else 20); self.y = y - 20; self.times = None
    def sync(self, narr_idx, hint, ct):
        """把每个显示字对齐到旁白中对应字的时间；hint=旁白中开始搜索的子串"""
        text = NARR[narr_idx - 1]; p = max(0, text.find(hint)); T = []; last = None
        for ch in self.chars:
            if ch.strip() and ch not in '，。、：；《》—「」 ':
                k = text.find(ch, p, p + 8)
                if k >= 0: last = ct[k] + LEAD; p = k + 1
            T.append(last)
        first = next((v for v in T if v is not None), 0); self.times = [v if v is not None else first for v in T]; return self
    def at(self, t0, per=0.06):
        self.times = [t0 + k * per for k in range(len(self.chars))]; return self
    def draw(self, frame, t, alpha=1.0, fade=0.45):
        mask = Image.new('L', self.img.size, 0); md = ImageDraw.Draw(mask); any_on = False; hot = 0
        for b, tt in zip(self.boxes, self.times):
            a = ease((t - tt) / fade)
            if a > 0: md.rectangle(b, fill=int(255 * a * alpha)); any_on = True
            if 0 < t - tt < 1.2: hot = max(hot, 1 - (t - tt) / 1.2)
        if not any_on: return
        img = self.img.copy(); img.putalpha(ImageChops.multiply(img.getchannel('A'), mask))
        if self.glow is not None:
            g = self.glow.copy(); g.putalpha(ImageChops.multiply(g.getchannel('A'), mask.point(lambda v: int(v * (0.25 + 0.75 * hot)))))
            frame.alpha_composite(g, dest=(int(self.x), int(self.y)))
        frame.alpha_composite(img, dest=(int(self.x), int(self.y)))

def panel_img(w, h, alpha=190, outline=True, r=22):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=(10, 20, 16, alpha), outline=(GOLD + (255,)) if outline else None, width=2)
    return img

def card(w, h, head=None, body=None, img=None, big=None, head_size=42, body_size=30, center=False):
    c = panel_img(w, h); d = ImageDraw.Draw(c); ty = 28
    if img:
        ph = fit(Image.open(img).convert('RGB'), (w - 40, int(h * 0.5))); c.paste(ph, (20, 20)); ty = 20 + ph.height + 22
    if big:
        d.text((w // 2, ty + 60), big, font=F(110, True), fill=GOLD, anchor='mm'); ty += 140
    if center:
        if head: d.text((w // 2, ty), head, font=F(head_size), fill=PAPER if big else GOLD, anchor='ma')
        if body: d.multiline_text((w // 2, ty + head_size + 22), body, font=F(body_size), fill=PAPER, anchor='ma', spacing=10, align='center')
    else:
        if head: d.text((30, ty), head, font=F(head_size), fill=GOLD)
        if body: d.multiline_text((30, ty + head_size + 22), body, font=F(body_size), fill=PAPER, spacing=11)
    return c

def label(s, size=34, color=GOLD, song=False):
    f = F(size, song); w = int(f.getlength(s)) + 8
    img = Image.new('RGBA', (w, int(size * 1.4)), (0, 0, 0, 0)); ImageDraw.Draw(img).text((4, 0), s, font=f, fill=color); return img

class El:
    """普通元素：在 t0 淡入（可带位移/缩放），可选 t1 淡出"""
    def __init__(self, img, x, y, t0, dur=0.7, dx=0, dy=30, t1=None, out=0.8, odx=0, ody=0, amin=0.0):
        self.id = reg(img); self.x, self.y, self.t0, self.dur, self.dx, self.dy = x, y, t0, dur, dx, dy
        self.t1, self.out, self.odx, self.ody, self.amin = t1, out, odx, ody, amin; self.w, self.h = img.size
    def state(self, t):
        a = ease((t - self.t0) / self.dur); ox = (1 - a) * self.dx; oy = (1 - a) * self.dy
        if self.t1 is not None and t > self.t1:
            b = ease((t - self.t1) / self.out); a = a * (1 - b) + self.amin * b; ox += b * self.odx; oy += b * self.ody
        return a, ox, oy
    def draw(self, frame, t, mul=1.0):
        a, ox, oy = self.state(t); blit(frame, self.id, self.x + ox, self.y + oy, a * mul)

def tag_img(s):
    img = Image.new('RGBA', (900, 70), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.text((0, 0), s, font=F(34), fill=GOLD); d.rectangle((0, 52, 120, 55), fill=GOLD); return img

def arrow_img(length, thick=4):
    img = Image.new('RGBA', (length + 4, 30), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.line((0, 15, length - 16, 15), fill=GOLD + (255,), width=thick); d.polygon([(length, 15), (length - 20, 4), (length - 20, 26)], fill=GOLD + (255,))
    return img

def wipe(frame, img_id, x, y, p, alpha=1.0):
    """从左向右擦出（画线动画）"""
    if p <= 0: return
    img = faded(img_id, int(round(alpha * 20)))
    w = max(1, int(img.width * min(1, p))); frame.alpha_composite(img.crop((0, 0, w, img.height)), dest=(int(x), int(y)))

def screen_add(frame, glow_rgba_id, x, y, alpha):
    blit(frame, glow_rgba_id, x, y, alpha)

# ---------- 字幕 ----------
class Subs:
    def __init__(self, i, ct):
        text = NARR[i - 1]; self.items = []; start = 0
        for m in re.finditer(r'[，。；：？！]', text):
            seg = text[start:m.end()].strip('，。；：？！ ')
            if seg: self.items.append((ct[start] + LEAD, seg))
            start = m.end()
        if start < len(text): self.items.append((ct[start] + LEAD, text[start:]))
        self.end = LEAD + audio_len(apath(i)); self.cache = {}
    def img(self, s):
        if s not in self.cache:
            f = F(36); w = int(f.getlength(s)) + 80
            im = Image.new('RGBA', (w, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
            d.rounded_rectangle((0, 0, w - 1, 63), 30, fill=(0, 0, 0, 120))
            d.text((w // 2, 32), s, font=f, fill=(250, 246, 236), anchor='mm'); self.cache[s] = reg(im)
        return self.cache[s]
    def draw(self, frame, t):
        for k, (t0, s) in enumerate(self.items):
            t1 = self.items[k + 1][0] if k + 1 < len(self.items) else self.end + 0.3
            if t0 - 0.05 <= t < t1:
                a = min(ease((t - t0 + 0.05) / 0.2), ease((t1 - t) / 0.2)); iid = self.img(s)
                blit(frame, iid, (W - REG[iid].width) // 2, 1000, a); return

# ================= 各场 =================
def build_scene(i):
    ct = char_times(i); D = scene_dur(i)
    cue = lambda s, k=0: (ct[[m.start() for m in re.finditer(re.escape(s), NARR[i - 1])][k]] + LEAD)
    S = {'dur': D, 'subs': Subs(i, ct), 'els': [], 'texts': []}
    E = S['els']; T = S['texts']

    if i == 1:
        S['bg'] = prep_bg(pick('agi-era', 'planet-soul-cosmos.jpg'), 0.15, left_grad=True)
        S['cam'] = dict(z0=1.0, z1=1.12, cx0=0.55, cy0=0.55, cx1=0.62, cy1=0.62)
        S['pt'] = [Particles(70, 1, (1000, 0, W, H), vy=(-40, -120), vx=(-6, 6), r=(2, 5), color=(230, 220, 170)),
                   Particles(40, 2, vy=(-6, -18), r=(2, 4))]
        S['glow'] = [(1450, 520, 520, 0.55, 0.8)]
        E.append(El(label('《般若波罗蜜多心经》', 40, GOLD), 110, 220, cue('观自在') - 0.2))
        T.append(TextBlock('照见五蕴皆空\n度一切苦厄', 110, 300, 104, PAPER, song=True).sync(1, '照见五蕴', ct))
        E.append(El(label('AGI 时代，最需要的能力：照见', 46, PAPER), 116, 640, cue('在AGI')))
        E.append(El(label('DHARMAGATE  达摩之门', 38, GOLD), 116, 840, cue('照见。') - 0.3))
    elif i == 2:
        S['bg'] = prep_bg(pick('agi-era', 'planet-soul-cosmos.jpg'), 0.72, blur=8)
        S['cam'] = dict(z0=1.06, z1=1.0, cx0=0.6, cx1=0.45)
        S['pt'] = [Particles(50, 3, vy=(-10, -30), r=(2, 4), color=(170, 220, 200))]
        E.append(El(tag_img('万相生成'), 100, 70, 0.3))
        T.append(TextBlock('凡所有相\n皆是虚妄', 100, 230, 96, PAPER, song=True).sync(2, '凡所有相', ct))
        E.append(El(label('—— 《金刚经》', 32, GOLD), 100, 560, cue('凡所有相') + 0.8))
        T.append(TextBlock('若见诸相非相，即见如来', 100, 650, 46, GOLD, song=True).sync(2, '若见诸相', ct))
        E.append(El(label('不是拒绝万相', 40, PAPER), 100, 760, cue('不是拒绝')))
        E.append(El(label('而是看穿它，不被它牵着走', 40, PAPER), 100, 818, cue('而是看穿')))
        dis = cue('若见诸相')
        S['tiles'] = []
        for k, (h, img, c) in enumerate([('AI 生成的文字', A('card-notes-brush.jpg'), '文字'), ('AI 生成的影音', A('card-media-cinema.jpg'), '图像'),
                                         ('AI 生成的「人格」', A('card-avatar-robe.jpg'), '人格')]):
            t = fit(Image.open(img).convert('RGB'), (760, 260)).convert('RGBA'); y = 120 + k * 300
            p = panel_img(760, 70, 200, False); t.alpha_composite(p, (0, 190)); ImageDraw.Draw(t).text((30, 225), h, font=F(36), fill=GOLD, anchor='lm')
            el = El(t, 1060, y, cue(c) - 0.3, dx=200, dy=0, t1=dis + k * 0.25, out=1.6, amin=0.12)
            E.append(el); S['tiles'].append((el, cue(c) - 0.3))
        S['burst'] = (dis, [(1440, 250 + k * 300) for k in range(3)])
    elif i == 3:
        S['bg'] = prep_bg(A('planet-soul-cosmos.jpg'), 0.62, blur=3)
        S['cam'] = dict(z0=1.0, z1=1.1)
        S['pt'] = [Particles(90, 4, vy=(-2, -6), vx=(-3, 3), r=(1, 3), color=(220, 230, 255))]
        E.append(El(tag_img('缘起性空'), 100, 70, 0.3))
        T.append(TextBlock('色不异空   空不异色', W // 2, 170, 88, PAPER, song=True, anchor='m').sync(3, '色不异空', ct))
        E.append(El(label('—— 《心经》', 32, GOLD), W // 2 - 90, 300, cue('色不异空') + 1.5))
        for k, s in enumerate(['数据', '算法', '算力', '提问']):
            c = panel_img(210, 120); ImageDraw.Draw(c).text((105, 60), s, font=F(44), fill=PAPER, anchor='mm')
            E.append(El(c, 140 + k * 250, 470, cue(s) - 0.15, dy=0, dx=0, dur=0.5))
        ans = panel_img(520, 200); d = ImageDraw.Draw(ans); d.text((260, 60), 'AI 的一个回答', font=F(44), fill=GOLD, anchor='mm')
        E.append(El(ans, 1280, 430, cue('AI的每个') - 0.1, dx=60, dy=0))
        E.append(El(label('因缘和合 · 无独立自性', 34, PAPER), 1365, 545, cue('没有独立')))
        S['arrow'] = (reg(arrow_img(110)), 1150, 515, cue('因缘和合'))
        S['flow'] = (cue('因缘和合'), [(245 + k * 250, 530) for k in range(4)], (1300, 530))
        E.append(El(label('中道：不奉为神明，也不视为猛兽', 50, GOLD), W // 2 - 380, 720, cue('佛陀教导')))
        S['balance'] = cue('佛陀教导')
        E.append(El(label('教育的根本 —— 培养照见的眼光', 42, PAPER), W // 2 - 300, 820, cue('教育最该')))
    elif i == 4:
        S['bg'] = prep_bg(pick('huineng', 'card-sites-mountain.jpg'), 0.12, left_grad=True)
        S['cam'] = dict(z0=1.12, z1=1.02, cx0=0.62, cy0=0.5, cx1=0.55, cy1=0.5)
        S['pt'] = [Particles(45, 5, (1150, 200, 1700, 900), vy=(-8, -25), vx=(-30, -6), r=(2, 5))]
        S['glow'] = [(1430, 470, 420, 0.5, 1.3)]
        S['flash'] = cue('言下大悟')
        E.append(El(tag_img('六祖慧能 · 《坛经》'), 100, 70, 0.3))
        T.append(TextBlock('应无所住\n而生其心', 100, 190, 100, PAPER, song=True).sync(4, '应无所住', ct))
        E.append(El(label('—— 《金刚经》· 六祖闻此言下大悟', 32, GOLD), 100, 520, cue('言下大悟')))
        E.append(El(label('不识字的樵夫，闻经开悟：', 38, PAPER), 100, 600, cue('不识字')))
        E.append(El(label('智慧不在知识多少，从自性中生起', 38, PAPER), 100, 655, cue('智慧不取决')))
        E.append(El(panel_img(900, 170), 100, 750, cue('面对工作') - 0.2))
        E.append(El(label('无所住  不困于职位、身份、旧技能', 36, PAPER), 140, 785, cue('不困于')))
        E.append(El(label('生其心  全心投入，利益他人', 36, GOLD), 140, 850, cue('同时全心')))
    elif i == 5:
        S['bg'] = prep_bg(A('brain-lotus-path.jpg'), 0.6, blur=3)
        S['cam'] = dict(z0=1.0, z1=1.08, cy0=0.5, cy1=0.42)
        S['pt'] = [Particles(40, 6, vy=(-6, -16), r=(2, 4))]
        E.append(El(tag_img('焦虑从何而来'), 100, 70, 0.3))
        let_go = cue('放下攀缘')
        for k, s in enumerate(['过去心', '现在心', '未来心']):
            c = panel_img(540, 290); ImageDraw.Draw(c).text((270, 110), s, font=F(72, True), fill=GOLD, anchor='mm')
            t0 = cue(s); E.append(El(c, 100 + k * 590, 180, t0 - 0.2, t1=let_go + k * 0.2, out=1.4, odx=(-120, 0, 120)[k], ody=(0, -40, 0)[k]))
            E.append(El(label('不可得', 48, PAPER), 100 + k * 590 + 198, 360, cue('不可得', k), t1=let_go + k * 0.2, out=1.4, odx=(-120, 0, 120)[k], ody=(0, -40, 0)[k]))
        E.append(El(label('—— 《金刚经》', 32, GOLD), W - 330, 500, cue('过去心') + 0.5, t1=let_go, out=1.2))
        T.append(TextBlock('心无挂碍，无有恐怖\n远离颠倒梦想', W // 2, 560, 74, PAPER, song=True, anchor='m').sync(5, '心无挂碍', ct))
        E.append(El(label('—— 《心经》', 32, GOLD), W // 2 - 90, 820, cue('远离颠倒')))
        S['ripple'] = (cue('心无挂碍'), (W // 2, 660))
    elif i == 6:
        S['bg'] = prep_bg(pick('raft', 'arch/arch-lotus-moat.jpg'), 0.12, left_grad=True)
        S['cam'] = dict(z0=1.0, z1=1.08, cx0=0.55, cy0=0.55, cx1=0.62, cy1=0.6)
        S['water'] = 0.62
        S['pt'] = [Particles(30, 7, (900, 300, W, 800), vy=(-4, -10), r=(2, 4))]
        S['fog'] = (11, 70)
        E.append(El(tag_img('筏喻'), 100, 70, 0.3))
        T.append(TextBlock('法尚应舍\n何况非法', 100, 190, 92, PAPER, song=True).sync(6, '法尚应舍', ct))
        E.append(El(label('—— 《金刚经》', 32, GOLD), 100, 505, cue('何况非法') + 0.6))
        T.append(TextBlock('迷时师度，悟了自度', 100, 575, 56, PAPER, song=True).sync(6, '迷时师度', ct))
        E.append(El(label('—— 《坛经》', 32, GOLD), 100, 665, cue('悟了自度') + 0.6))
        ny = 740; S['raft_nodes'] = []
        for k, (h, b, c) in enumerate([('此岸', '迷 · 焦虑', 'AI也是'), ('筏', 'AI · 工具 · 方法', '一只筏'), ('彼岸', '智慧 · 自在', '彼岸终究')]):
            cimg = panel_img(270, 150); d = ImageDraw.Draw(cimg); d.text((135, 50), h, font=F(46), fill=GOLD, anchor='mm'); d.text((135, 110), b, font=F(28), fill=PAPER, anchor='mm')
            t1 = cue('彼岸终究') + 0.5 if k == 1 else None
            E.append(El(cimg, 100 + k * 330, ny, cue(c) - 0.2, dy=20, t1=t1, out=1.2, amin=0.3))
        S['raft_arrows'] = [(reg(arrow_img(44)), 100 + k * 330 + 276, ny + 60, cue(('一只筏', '彼岸终究')[k]) - 0.2) for k in range(2)]
        S['raft_glow'] = (cue('彼岸终究'), (100 + 2 * 330 + 135, ny + 75))
    elif i == 7:
        S['bg'] = prep_bg(A('si-zen-meditation.jpg'), 0.7, blur=5)
        S['cam'] = dict(z0=1.04, z1=1.0)
        S['smoke'] = Particles(26, 8, (1100, 250, 1500, 1100), vy=(-30, -50), vx=(-6, 6), r=(28, 46), color=(200, 200, 190), tw=False)
        E.append(El(tag_img('怎么修般若'), 100, 70, 0.3))
        for k, (h, b, img, c) in enumerate([('闻', '读诵《心经》\n《金刚经》', A('wen-sutra-scroll.jpg'), '闻，'),
                                             ('思', '得失起伏时观想：\n一切有为法，如梦幻泡影', A('card-notes-brush.jpg'), '思，'),
                                             ('修', '静坐观照念头\n定慧一体', A('si-zen-meditation.jpg'), '修，')]):
            E.append(El(card(540, 600, h, b, img), 100 + k * 590, 160, cue(c) - 0.2, dy=60, dur=0.9))
        T.append(TextBlock('口念心不行，如幻如化', 100, 810, 44, PAPER, song=True).sync(7, '口念心不行', ct))
        T.append(TextBlock('佛法在世间，不离世间觉', 100, 880, 44, GOLD, song=True).sync(7, '佛法在世间', ct))
        E.append(El(label('—— 课堂与工位，就是道场', 44, GOLD), 640, 880, cue('课堂和工位')))
        E.append(El(label('—— 《坛经》', 30, GOLD), W - 290, 950, cue('六祖提醒') + 0.3))
    elif i == 8:
        S['bg'] = prep_bg(A('wen-sutra-scroll.jpg'), 0.8, blur=10)
        S['cam'] = dict(z0=1.0, z1=1.06)
        S['pt'] = [Particles(30, 9, vy=(-6, -14), r=(2, 3))]
        E.append(El(tag_img('DharmaGate 如何帮助 · 闻与思'), 100, 70, 0.3))
        shot = Image.open(ROOT + '/docs/project/assets/03-reader.png').convert('RGB').resize((1160, 657), Image.LANCZOS).convert('RGBA')
        ImageDraw.Draw(shot).rectangle((0, 0, 1159, 656), outline=GOLD + (255,), width=4)
        E.append(El(shot, 100, 180, 0.4, dx=-120, dy=0, dur=1.0))
        S['hl'] = [(cue('鸠摩罗什'), (100 + 0.036 * 1160, 180 + 0.288 * 657, 0.316 * 1160, 0.315 * 657)),
                   (cue('玄奘'), (100 + 0.365 * 1160, 180 + 0.288 * 657, 0.316 * 1160, 0.315 * 657)),
                   (cue('每段标明'), (100 + 0.036 * 1160, 180 + 0.635 * 657, 0.645 * 1160, 0.09 * 657)),
                   (cue('研究档案') - 0.2, None)]
        for k, (s, c) in enumerate([('鸠摩罗什译《金刚经》', '鸠摩罗什'), ('玄奘译《心经》', '玄奘'), ('异译并列 · 标明出处与版本', '每段标明'),
                                    ('研究档案：学术争议如实标注', '研究档案'), ('AI 向导依出处讲解', 'AI向导'), ('不替代真人师长', '但不替代')]):
            E.append(El(label(('• ' if k != 5 else '   ') + s, 36, PAPER), 1320, 200 + k * 95, cue(c) - 0.1, dx=40, dy=0))
        E.append(El(label('阅读界面为设计稿', 26, DIM), 1320, 800, 1.5))
        T.append(TextBlock('依法不依人，也不依 AI', 100, 890, 52, GOLD, song=True).sync(8, '依法不依人', ct))
    elif i == 9:
        S['bg'] = prep_bg(A('xiu-3d-sanctuary.jpg'), 0.72, blur=8)
        S['cam'] = dict(z0=1.0, z1=1.05)
        S['pt'] = [Particles(30, 10, vy=(-6, -14), r=(2, 4))]
        E.append(El(tag_img('DharmaGate 如何帮助 · 修'), 100, 70, 0.3))
        S['tiles9'] = []
        for k, p in enumerate(['DG-03', 'DG-08', 'DG-47', 'DG-53']):
            src = Image.open(f'{ART}/sites/{p}.jpg').convert('RGB'); x = 100 + (k % 2) * 560; y = 170 + (k // 2) * 330
            S['tiles9'].append((fit(src, (640, 360)), x, y, cue('八十一处') - 1.2 + k * 0.25 if k else 0.5))
        S['lab9'] = reg(Image.alpha_composite(panel_img(530, 60, 200, False), Image.new('RGBA', (530, 60), (0, 0, 0, 0))))
        E.append(El(label('DG-03 终南竹林', 30, GOLD), 120, 425, 1.2))
        E.append(El(label('81 处中外道场 · 三维漫游', 40, PAPER), 100, 860, cue('八十一处')))
        E.append(El(panel_img(520, 630), 1300, 170, 0.3, dx=60, dy=0))
        for k, (h, b, c) in enumerate([('每日功课', '打坐计时\n诵持《心经》', '每天打坐'), ('修行记录', '练习记录与备份', '记录功课'), ('同修共学', '一条链接即可邀请', '与同修')]):
            im = Image.new('RGBA', (480, 160), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
            d.text((0, 0), h, font=F(46), fill=GOLD); d.multiline_text((0, 66), b, font=F(32), fill=PAPER, spacing=10)
            E.append(El(im, 1350, 210 + k * 200, cue(c) - 0.1, dx=30, dy=0))
    elif i == 10:
        S['bg'] = prep_bg(pick('freedom', 'hero-dharma-gate.jpg'), 0.12, left_grad=True)
        S['cam'] = dict(z0=1.0, z1=1.12, cx0=0.55, cy0=0.55, cx1=0.7, cy1=0.6)
        S['pt'] = [Particles(60, 11, vy=(-10, -30), r=(2, 5))]
        S['fog'] = (13, 80)
        S['glow'] = [(1380, 560, 520, 0.45, 0.6)]
        T.append(TextBlock('一切有为法，如梦幻泡影\n如露亦如电，应作如是观', 110, 150, 60, PAPER, song=True).sync(10, '一切有为法', ct))
        T.append(TextBlock('揭谛揭谛  波罗揭谛', 110, 340, 54, GOLD, song=True).sync(10, '揭谛揭谛', ct))
        T.append(TextBlock('以般若为舟，照见自性，得大自在', 110, 430, 44, PAPER).sync(10, '以般若为舟', ct))
        logo_t = cue('达摩之门')
        E.append(El(label('DHARMAGATE', 96, PAPER), 110, 690, logo_t, dy=0, dur=1.4))
        E.append(El(label('达摩之门 · AGI 时代的般若之门', 42, GOLD), 116, 815, logo_t + 0.6))
        S['sweep'] = (logo_t + 0.4, 110, 690, 700, 130)
        S['fadeout'] = 1.6
    return S

A = lambda n: f'{ART}/{n}'

def render_frame(S, t, i):
    D = S['dur']
    frame = camera(S['bg'], t, D, **S.get('cam', {}))
    if 'water' in S:   # 水面波光：下部按行正弦位移
        a = np.asarray(frame); y0 = int(H * S['water']); out = a.copy()
        ys = np.arange(y0, H); amp = 2 + 6 * (ys - y0) / (H - y0)
        shift = (amp * np.sin(ys * 0.09 + t * 2.4)).astype(int)
        for k, y in enumerate(ys): out[y] = np.roll(a[y], shift[k], axis=0)
        frame = Image.fromarray(out)
    frame = frame.convert('RGBA')
    for (gx, gy, gr, ga, gs) in S.get('glow', []):
        sid = reg_glow(gr); a = ga * (0.75 + 0.25 * math.sin(t * gs))
        if 'flash' in S and t > S['flash']: a += 0.9 * max(0, 1 - (t - S['flash']) / 1.8)
        blit(frame, sid, gx - gr, gy - gr, min(1, a))
    if 'fog' in S: draw_fog(frame, t, S['fog'][0], 22, S['fog'][1])
    for p in S.get('pt', []): p.draw(frame, t)
    if 'smoke' in S: S['smoke'].draw(frame, t, 0.10)
    if 'flash' in S and t > S['flash']:
        k = max(0, 1 - (t - S['flash']) / 1.4)
        if k > 0: frame = Image.blend(frame, Image.new('RGBA', (W, H), (255, 236, 190, 255)), 0.28 * k)
    # 场景特效
    if 'tiles' in S:
        for el, t0 in S['tiles']:
            if t0 < t < t0 + 0.7 and int(t * 25) % 3 == 0:   # 生成时的“故障闪烁”
                a, ox, oy = el.state(t); img = REG[el.id]
                r = random.Random(int(t * 100)); y = r.randint(0, img.height - 30); sl = img.crop((0, y, img.width, y + r.randint(8, 30)))
                frame.alpha_composite(sl, dest=(int(el.x + ox + r.randint(-40, 40)), int(el.y + oy + y)))
    for el in S['els']: el.draw(frame, t)
    if 'tiles' in S:
        for el, t0 in S['tiles']:
            a, ox, oy = el.state(t)
            if t > t0 + 0.7: pass
    if 'burst' in S:
        tb, centers = S['burst']
        if t > tb:
            sid = reg_glow(5); R = random.Random(42)
            for (cx, cy) in centers:
                for _ in range(40):
                    ang = R.uniform(0, 6.28); sp = R.uniform(80, 320); dt = t - tb - R.uniform(0, 0.8)
                    if 0 < dt < 2.2:
                        blit(frame, sid, cx + math.cos(ang) * sp * dt + R.uniform(-300, 300) * 0.5 - 5, cy + math.sin(ang) * sp * dt * 0.6 - 5, (1 - dt / 2.2))
    if 'arrow' in S:
        aid, ax, ay, at = S['arrow']; wipe(frame, aid, ax, ay, ease((t - at) / 0.6))
    if 'flow' in S:
        tf, srcs, dst = S['flow']
        if t > tf:
            sid = reg_glow(7)
            for k, (sx, sy) in enumerate(srcs):
                for j in range(3):
                    u = ((t - tf) * 0.6 + j / 3 + k * 0.08) % 1
                    x = sx + (dst[0] - sx) * u; y = sy - 60 * math.sin(u * math.pi) + (dst[1] - sy) * u
                    blit(frame, sid, x - 7, y - 7, 0.8 * min(1, (t - tf) / 0.5))
    if 'balance' in S:
        tb = S['balance']; p = ease((t - tb) / 1.0)
        if p > 0:
            d = ImageDraw.Draw(frame); L = 700 * p; d.line((W // 2 - L / 2, 800, W // 2 + L / 2, 800), fill=GOLD + (200,), width=2)
            d.ellipse((W // 2 - 7, 793, W // 2 + 7, 807), fill=GOLD + (255,))
    if 'ripple' in S:
        tr, (rx, ry) = S['ripple']
        if t > tr:
            d = ImageDraw.Draw(frame)
            for j in range(4):
                u = ((t - tr) / 3.2 + j / 4) % 1; r = 80 + u * 700; a = int(120 * (1 - u) * min(1, (t - tr) / 0.6))
                d.ellipse((rx - r, ry - r * 0.35, rx + r, ry + r * 0.35), outline=GOLD + (a,), width=2)
    if 'raft_arrows' in S:
        for aid, ax, ay, at in S['raft_arrows']: wipe(frame, aid, ax, ay, ease((t - at) / 0.5))
        tg, (gx, gy) = S['raft_glow']
        if t > tg: blit(frame, reg_glow(160), gx - 160, gy - 160, 0.5 * ease((t - tg) / 1.0) * (0.8 + 0.2 * math.sin(t * 2)))
    if 'hl' in S:
        seq = S['hl']; cur = None
        for k, (th, box) in enumerate(seq):
            if t >= th: cur = (k, th, box)
        if cur and cur[2] is not None:
            k, th, box = cur; prev = seq[k - 1][1] if k > 0 and seq[k - 1][1] else box; u = ease((t - th) / 0.6)
            bx = [prev[j] + (box[j] - prev[j]) * u for j in range(4)]
            d = ImageDraw.Draw(frame); pulse = int(180 + 60 * math.sin(t * 5))
            d.rounded_rectangle((bx[0] - 6, bx[1] - 6, bx[0] + bx[2] + 6, bx[1] + bx[3] + 6), 10, outline=GOLD + (pulse,), width=5)
    if 'tiles9' in S:
        for k, (img, x, y, t0) in enumerate(S['tiles9']):
            a = ease((t - t0) / 0.9)
            if a <= 0: continue
            u = (t - t0) / 12; cx = int(55 * u) % 100; crop = img.crop((cx, 30, cx + 530, 330))
            tile = crop.convert('RGBA'); ImageDraw.Draw(tile).rectangle((0, 0, 529, 299), outline=GOLD + (255,), width=2)
            if a < 1: tile.putalpha(int(255 * a))
            frame.alpha_composite(tile, dest=(x, int(y + (1 - a) * 50)))
            if k == 0 and t > 1.2: blit(frame, S['lab9'], x, y + 240, ease((t - 1.2) / 0.6))
    for tb in S['texts']: tb.draw(frame, t)
    if 'sweep' in S:
        ts, sx, sy, sw, sh = S['sweep']; u = (t - ts) / 1.6
        if 0 < u < 1:
            band = reg_band(); blit(frame, band, sx - 200 + (sw + 200) * u, sy - 10, 0.7)
    S['subs'].draw(frame, t)
    rgb = frame.convert('RGB')
    # 入场水墨晕开；出场渐隐
    if t < LEAD + 0.5: rgb = ink_apply(rgb, (t + 0.05) / (LEAD + 0.5))
    fo = S.get('fadeout', 0.5)
    if t > D - fo:
        k = max(0, (D - t) / fo); rgb = Image.blend(Image.new('RGB', (W, H)), rgb, k)
    return rgb

_GL = {}
def reg_glow(r):
    if r not in _GL: _GL[r] = reg(glow_sprite(r, (255, 226, 160), 0.5))
    return _GL[r]
_BAND = []
def reg_band():
    if not _BAND:
        w, h = 200, 150; arr = np.zeros((h, w, 4), np.uint8); arr[..., :3] = 255
        x = np.linspace(-1, 1, w); arr[..., 3] = (np.exp(-(x / 0.35) ** 2) * 120).astype(np.uint8)[None, :]
        _BAND.append(reg(Image.fromarray(arr, 'RGBA').rotate(-12, expand=False)))
    return _BAND[0]

def render_scene(i):
    S = build_scene(i); D = S['dur']; n = int(round(D * FPS))
    out = f'{OUT}/v{i}.mp4'
    p = subprocess.Popen([FF, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
    for f in range(n):
        p.stdin.write(render_frame(S, f / FPS, i).tobytes())
    p.stdin.close(); p.wait(); return i, n

# ---------------- 配乐：本地合成（颂钵 + 低频持续音），无外部素材 ----------------
SR = 44100
def bowl(dur=9.0, f0=196.0, amp=0.5):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for ratio, a, dec in [(1, 1, 0.35), (2.71, 0.55, 0.5), (5.15, 0.3, 0.8), (8.43, 0.12, 1.2)]:
        s += a * np.sin(2 * np.pi * f0 * ratio * t + 0.3 * np.sin(2 * np.pi * 4.5 * t)) * np.exp(-dec * t)
    s *= np.minimum(1, t / 0.004); return amp * s / np.abs(s).max()

def drone(dur):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for f, a in [(73.42, 0.5), (110.0, 0.35), (146.83, 0.25), (220.0, 0.12), (110.6, 0.2)]:
        s += a * np.sin(2 * np.pi * f * t) * (0.7 + 0.3 * np.sin(2 * np.pi * t / (11 + f % 7)))
    rng = np.random.default_rng(1); nz = rng.standard_normal(len(t))
    k = 400; nz = np.convolve(nz, np.ones(k) / k, mode='same') * 6
    s += nz * (0.5 + 0.5 * np.sin(2 * np.pi * t / 17))
    fade = np.minimum(1, t / 4) * np.minimum(1, (dur - t) / 5)
    return s / np.abs(s).max() * fade

def decode(p):
    raw = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32)

def assemble():
    durs = [scene_dur(i) for i in range(1, 11)]; total = sum(durs); n = int(total * SR) + SR
    voice = np.zeros(n, np.float32); off = 0.0; starts = []
    for i, d in enumerate(durs, 1):
        v = decode(apath(i)); s = int((off + LEAD) * SR); voice[s:s + len(v)] += v; starts.append(off); off += d
    music = drone(total + 1)[:n] * 0.09
    for when, f0, a in [(0.15, 196.0, 0.35), (starts[3] + 0.2, 174.6, 0.22), (starts[5] + 0.2, 220.0, 0.18), (starts[9] + 0.2, 196.0, 0.3)]:
        b = bowl(9, f0, a); s = int(when * SR); music[s:s + len(b)] += b[:max(0, n - s)]
    # 旁白时压低配乐（侧链式闪避）
    env = np.abs(voice); k = int(0.3 * SR); env = np.convolve(env, np.ones(k) / k, mode='same')
    duck = 1 - 0.45 * np.clip(env / (env.max() * 0.15 + 1e-6), 0, 1)
    mix = voice * 1.0 + music * duck
    mix = mix / max(1e-6, np.abs(mix).max()) * 0.92
    wav = f'{OUT}/mix.wav'
    import wave
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
    open(f'{OUT}/list.txt', 'w').write(''.join(f"file 'v{i}.mp4'\n" for i in range(1, 11)))
    subprocess.run([FF, '-y', '-loglevel', 'error', '-f', 'concat', '-i', f'{OUT}/list.txt', '-i', wav, '-map', '0:v', '-map', '1:a',
                    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-shortest', HERE + '/dharmagate_prajna_film.mp4'], check=True)
    print('film', round(total, 1), 's ->', HERE + '/dharmagate_prajna_film.mp4')

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'render'
    if cmd == 'tts':
        from tts_pinyin import synth
        from concurrent.futures import ThreadPoolExecutor
        import time
        for i in range(1, 11):
            for attempt in range(4):
                try:
                    if not os.path.exists(apath(i)): synth(NARR[i - 1], apath(i))
                    break
                except Exception as e:
                    print('retry', i, str(e)[:120], flush=True); time.sleep(3)
            print(i, round(audio_len(apath(i)), 1), flush=True)
        print('total film', round(sum(scene_dur(i) for i in range(1, 11)), 1))
    elif cmd == 'preview':
        i = int(sys.argv[2]); S = build_scene(i)
        for ts in sys.argv[3:]:
            render_frame(S, float(ts), i).save(f'{OUT}/preview_s{i}_{ts}.png')
    elif cmd == 'render':
        from multiprocessing import Pool
        ids = [int(x) for x in sys.argv[2:]] or list(range(1, 11))
        with Pool(min(len(ids), max(1, os.cpu_count() - 1))) as pool:
            for i, n in pool.imap_unordered(render_scene, ids): print('scene', i, n, 'frames', flush=True)
    elif cmd == 'assemble':
        assemble()
