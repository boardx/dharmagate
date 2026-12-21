import subprocess, os, glob, random, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = os.path.abspath('..'); ART = ROOT+'/crates/dharmagate-core/assets/art'
import re,dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer
_env=open(os.environ.get('DG_ENV','/Users/shenyanbin/.gemini/antigravity/brain/18e0dde0-f516-4fca-98a6-d84641be838c/.user_uploaded/media_1797781907632_482b7b28.env')).read()
dashscope.api_key=re.search(r'^DASHSCOPE_API_KEY="?([^"\n\r]+)',_env,re.M).group(1)
def tts(txt,out,voice='longshu_v2',rate=1.0):
    if os.path.exists(out): return
    a=SpeechSynthesizer(model='cosyvoice-v2',voice=voice,speech_rate=rate).call(txt)
    open(out,'wb').write(a)
W,H = 1920,1080
FONT='/System/Library/Fonts/STHeiti Medium.ttc'
def F(s): return ImageFont.truetype(FONT, s)
GOLD=(232,196,120); INK=(18,28,24); PAPER=(245,238,222)
os.makedirs('build',exist_ok=True)

def cover(path, size=(W,H)):
    im=Image.open(path).convert('RGB'); r=max(size[0]/im.width,size[1]/im.height)
    im=im.resize((int(im.width*r)+1,int(im.height*r)+1),Image.LANCZOS)
    l=(im.width-size[0])//2; t=(im.height-size[1])//2
    return im.crop((l,t,l+size[0],t+size[1]))
def bg(path, dark=0.62, blur=0):
    im=cover(path)
    if blur: im=im.filter(ImageFilter.GaussianBlur(blur))
    ov=Image.new('RGB',(W,H),INK); return Image.blend(im,ov,dark)
def text(d,xy,s,size,fill=PAPER,anchor='la',spacing=14):
    d.multiline_text(xy,s,font=F(size),fill=fill,anchor=anchor,spacing=spacing)
def title(im,tag,t):
    d=ImageDraw.Draw(im); text(d,(100,70),tag,34,GOLD); text(d,(100,120),t,76)
    d.rectangle((100,222,260,226),fill=GOLD)
def card(im,box,head,body,img=None):
    x0,y0,x1,y1=box
    ov=Image.new('RGBA',(W,H),(0,0,0,0)); od=ImageDraw.Draw(ov)
    od.rounded_rectangle(box,24,fill=(10,20,16,190),outline=GOLD+(255,),width=2)
    im.paste(Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB'))
    d=ImageDraw.Draw(im); ty=y0+30
    if img is not None:
        ph=img.copy(); ph=cover_img(ph,(x1-x0-40,int((y1-y0)*0.5)))
        im.paste(ph,(x0+20,y0+20)); ty=y0+20+ph.height+24
    text(d,(x0+30,ty),head,44,GOLD); text(d,(x0+30,ty+70),body,32,PAPER,spacing=12)
def cover_img(im,size):
    r=max(size[0]/im.width,size[1]/im.height); im=im.resize((int(im.width*r)+1,int(im.height*r)+1),Image.LANCZOS)
    l=(im.width-size[0])//2;t=(im.height-size[1])//2; return im.crop((l,t,l+size[0],t+size[1]))
A=lambda n:Image.open(f'{ART}/{n}').convert('RGB')
scenes=[]
# 1 opening
im=bg(ART+'/hero-dharma-gate.jpg',0.15); d=ImageDraw.Draw(im)
text(d,(110,380),'DHARMAGATE',130,PAPER); text(d,(116,540),'达摩之门',88,GOLD)
text(d,(116,670),'全球佛学联合目录 · 可信学习服务',42,PAPER)
scenes.append((im,"你好，欢迎来到达摩之门，DharmaGate。接下来三分钟，我们回答三个问题：为什么要做它，它能做什么，以及它是怎么做的。"))
# 2 why
im=bg(ART+'/wen-sutra-scroll.jpg',0.7,6); title(im,'01 为什么','佛学资料很多，却很难「可信」地用起来')
items=[('散落','经典、译本、注疏、\n研究与讲授，\n分布在无数站点'),('难比对','同一部经有多个译本，\n版本与出处\n容易被混在一起'),('权利不清','能否下载、转载、\n用于AI，\n往往无人说明'),('AI会编造','缺少出处的回答，\n看似流畅，\n却无法核查')]
for i,(h,b) in enumerate(items): card(im,(100+i*440,330,500+i*440,860),h,b)
d=ImageDraw.Draw(im); text(d,(100,920),'目标：让每一条内容都有出处、有版本、有许可。',46,GOLD)
scenes.append((im,"为什么要做？因为佛学资料虽然很多，却散落各处。同一部经有不同译本，版本和出处容易混淆；能不能下载、转载、交给AI处理，常常没有人说清楚；而没有出处的AI回答，听上去流畅，却无法核查。达摩之门想解决的，就是让每一条内容，都有出处、有版本、有许可。"))
# 3 positioning
im=bg(ART+'/brain-lotus-path.jpg',0.6); title(im,'01 为什么 · 定位','全球佛学联合目录与可信学习服务')
L=[('联合目录','书目、摘要、\n馆藏与原站链接'),('开放内容库','公版或明确许可的\n全文、音视频与下载'),('合作授权库','按身份、用途、期限\n书面合作后开放'),('受限资源目录','只展示允许的描述，\n不绕过任何限制')]
for i,(h,b) in enumerate(L): card(im,(100+i*440,330,500+i*440,700),h,b)
d=ImageDraw.Draw(im); text(d,(100,770),'AI 帮你理解、比较、反思\n——不评定觉悟，不替代真人师长',50,PAPER)
text(d,(100,930),'「全球最全」是长期愿景，不是现在的承诺',34,GOLD)
scenes.append((im,"它的定位，是全球佛学联合目录，加上可信的学习服务。内容按权利分成四层：联合目录、开放内容库、合作授权库，以及只展示允许信息的受限资源目录。AI只帮助你理解、比较和反思，不评定觉悟，也不替代真人师长。全球最全，是长期愿景，而不是现在的承诺。"))
# 4 research archive
im=bg(ART+'/wen-sutra-scroll.jpg',0.55); title(im,'02 能做什么 · 研究档案','可核来源的佛学研究成果')
st=[('771','目录来源记录'),('102','恢复的研究成果路径'),('20','近现代人物目录'),('18','音频包（已校验）')]
for i,(n,l) in enumerate(st):
    x=100+i*440; ov=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(ov).rounded_rectangle((x,320,x+400,560),24,fill=(10,20,16,190),outline=GOLD+(255,),width=2)
    im.paste(Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB')); d=ImageDraw.Draw(im)
    text(d,(x+200,400),n,100,GOLD,'mm'); text(d,(x+200,500),l,32,PAPER,'mm')
d=ImageDraw.Draw(im)
text(d,(100,640),'• 鸠摩罗什多语种证据版深度研究\n• 全球佛教研究总纲（十轮清理版）\n• 20 人检索总目录（Excel / JSON）\n• 逐文件清单与 SHA-256，覆盖与缺失一并公开',46,PAPER,spacing=22)
text(d,(100,960),'目录记录不等于已下载文件数——如实标注。',34,GOLD)
scenes.append((im,"它能做什么？第一，是一套可核查的研究档案：鸠摩罗什的多语种深度研究，全球佛教研究总纲，二十位近现代人物的检索目录，一共七百七十一条来源记录。每个文件都有哈希清单，覆盖了什么、缺了什么，全部公开，目录记录不会被包装成已经下载的全文。"))
# 5 reader
im=bg(ART+'/wen-sutra-scroll.jpg',0.8,10); title(im,'02 能做什么 · 阅读与检索','异译并列，版本差异不被抹平')
shot=Image.open(ROOT+'/docs/project/assets/03-reader.png').convert('RGB').resize((1300,737),Image.LANCZOS)
im.paste(shot,(100,300)); d=ImageDraw.Draw(im); d.rectangle((96,296,1404,1041),outline=GOLD,width=3)
text(d,(1460,320),'• 每段带版本与页码',40,PAPER); text(d,(1460,400),'• 引用回答必附出处',40,PAPER)
text(d,(1460,480),'• 注释与原文分开',40,PAPER); text(d,(1460,560),'• 私人笔记仅本人可见',40,PAPER)
text(d,(1460,700),'UI 低保真设计稿',32,GOLD)
scenes.append((im,"第二，是阅读与检索。多个译本并列展示，保留版本差异，不强行合并；每个回答都附上出处和页码；注释与原文分开；你的私人笔记，只有你自己看得到。"))
# 6 sanctuaries
im=bg(ART+'/xiu-3d-sanctuary.jpg',0.7,8); title(im,'02 能做什么 · 81 处道场','把圣地走成一条可以漫游的路')
sites=sorted(glob.glob(ART+'/sites/*.jpg')); random.seed(7); pick=random.sample(sites,8)
for i,p in enumerate(pick):
    x=100+(i%4)*440; y=300+(i//4)*270; t=cover_img(Image.open(p).convert('RGB'),(400,240)); im.paste(t,(x,y))
    ImageDraw.Draw(im).rectangle((x,y,x+400,y+240),outline=GOLD,width=2)
d=ImageDraw.Draw(im); text(d,(100,860),'81 处中外道场 · 中英文检索 · DG 编号定位\n三维步道与 3D 坐佛殿堂，可语音导览',46,PAPER,spacing=20)
scenes.append((im,"第三，是八十一处佛教道场。你可以按中英文地名或者DG编号检索，进入三维步道，在三维的佛殿里漫游，并配有语音导览。"))
# 7 practice + AI
im=bg(ART+'/si-zen-meditation.jpg',0.6); title(im,'02 能做什么 · 修学与向导','学习之外，还有每天的修行')
card(im,(100,320,660,930),'修学工具','打坐计时、诵持\n练习记录与备份\n随应用附带录音',A('card-notes-brush.jpg'))
card(im,(700,320,1260,930),'AI 向导','基于出处回答\n语音输入，朗读经文\n不评价证悟',A('ai-xuanzang-guide.jpg'))
card(im,(1300,320,1860,930),'社群与反馈','一条邀请链接\n自动选择桌面端或网页\n内置反馈闭环',A('moments-tea-incense.jpg'))
scenes.append((im,"第四，是修学与向导。有打坐计时、诵持和练习记录；有基于出处回答的AI向导，支持语音输入和朗读；还有一条邀请链接，就能自动进入桌面版或者网页版，并且内置用户反馈闭环。"))
# 8 architecture
im=bg(ART+'/hero-dharma-gate.jpg',0.85,12); title(im,'03 怎么做 · 架构','从来源到回答，每一步都留出处')
arch=Image.open(ROOT+'/docs/project/assets/architecture.png').convert('RGB'); arch=arch.resize((int(arch.width*800/arch.height*1.0),800),Image.LANCZOS)
im.paste(arch,((W-arch.width)//2,250)); ImageDraw.Draw(im).rectangle(((W-arch.width)//2-3,247,(W+arch.width)//2+3,1053),outline=GOLD,width=3)
scenes.append((im,"那么，它是怎么做的？整体架构分层：用户入口之上是全球接入与应用层；下面是目录与内容、搜索与引用、模型服务三块；再往下是异步处理管线，来源登记、获准获取、隔离检查、派生索引，全程保留出处和许可，并且可以撤回。"))
# 9 stack
im=bg(ART+'/planet-soul-cosmos.jpg',0.7); title(im,'03 怎么做 · 技术','本地优先，云端协同')
cols=[('Rust 本地核心','Axum 网关 · SQLite 知识库\n本地 MCP 服务 · Ollama\n中英文道场检索'),('桌面与 3D','Electron / Tauri 客户端\nWebGL 三维道场\ndharmagate:// 深度链接'),('Cloudflare 云端','Workers · D1 · R2\n队列与工作流编排\n自有播放器，不用 Stream')]
for i,(h,b) in enumerate(cols): card(im,(100+i*600,320,660+i*600,760),h,b)
d=ImageDraw.Draw(im); text(d,(100,830),'原则：逐项核权 · 隐私默认不共享 · AI 先检查证据与权限再生成',44,GOLD)
text(d,(100,920),'每个阶段都有测试、版本发布与人工审阅。',36,PAPER)
scenes.append((im,"技术上，本地核心用Rust编写，包括Axum网关、SQLite知识库和本地MCP服务；桌面端支持Electron和Tauri，并用WebGL渲染三维道场；云端基于Cloudflare的Workers、D1和R2。原则很明确：逐项核对权利，隐私默认不共享，AI先检查证据和权限，再生成回答。"))
# 10 closing
im=bg(ART+'/hero-dharma-gate.jpg',0.25); d=ImageDraw.Draw(im)
text(d,(110,300),'诚实的现状',60,GOLD)
text(d,(110,400),'首个闭环：一条许可清楚的来源\n10–30 部代表资料\n检索 → 引用回答 → 阅读书签 → 纠错',46,PAPER,spacing=22)
text(d,(110,700),'DHARMAGATE',100,PAPER); text(d,(116,830),'推开这扇门，从可信的出处开始。',48,GOLD)
scenes.append((im,"需要说明的是，达摩之门仍在持续建设。首个闭环，是一条许可清楚的来源、十到三十部代表资料，走通检索、引用回答、阅读书签和纠错。达摩之门，推开这扇门，从可信的出处开始。谢谢观看。"))

# audio + clips
segs=[]
for i,(im,txt) in enumerate(scenes,1):
    im.save(f'build/s{i}.png')
    tts(txt,f'build/a{i}.mp3')
    subprocess.run([FF,'-y','-loglevel','error','-i',f'build/a{i}.mp3','-ar','44100','-ac','2',f'build/a{i}.wav'],check=True)
    out=subprocess.run([FF,'-i',f'build/a{i}.wav'],capture_output=True,text=True).stderr
    t=out.split('Duration: ')[1].split(',')[0]; h,m,s=t.split(':'); dur=int(h)*3600+int(m)*60+float(s)
    L=dur+0.5; print(i,round(dur,1)); fr=int(L*25)
    subprocess.run([FF,'-y','-loglevel','error','-loop','1','-i',f'build/s{i}.png','-i',f'build/a{i}.wav','-filter_complex',
      f"[0:v]scale=2400:-1,zoompan=z='1+0.05*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s={W}x{H}:fps=25,fade=in:0:10,fade=out:st={L-0.4}:d=0.4[v];[1:a]apad=pad_dur=0.5,afade=in:d=0.1[a]",
      '-map','[v]','-map','[a]','-t',str(L),'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k',f'build/c{i}.mp4'],check=True)
    segs.append(L)
open('build/list.txt','w').write(''.join(f"file 'c{i}.mp4'\n" for i in range(1,len(scenes)+1)))
subprocess.run([FF,'-y','-loglevel','error','-f','concat','-i','build/list.txt','-c','copy','dharmagate_intro.mp4'],check=True)
print('total',sum(segs))
