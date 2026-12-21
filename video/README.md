# DharmaGate 介绍视频

本目录保存三版介绍视频的**生成脚本与美术素材**。渲染出的视频与中间文件不入 Git(见 `.gitignore` 与仓库根目录 [STORAGE_PLAN.md](../STORAGE_PLAN.md)),需要时作为 Release 附件发布。

| 版本 | 脚本 | 输出 | 形式 |
|---|---|---|---|
| 产品介绍(为什么/做什么/怎么做) | `build.py` | `dharmagate_intro.mp4` | 图文幻灯 + 配音 |
| AGI 时代为什么学佛 | `build_v2.py` | `dharmagate_agi.mp4` | 图文幻灯 + 配音 |
| 《般若 · AGI》(心经 / 金刚经 / 六祖) | `build_v3.py`(静态分镜)、`film.py`(动画电影) | `dharmagate_prajna.mp4`、`dharmagate_prajna_film.mp4` | 3 分钟逐帧动画 |

## 动画电影 `film.py`

本地逐帧渲染(PIL + numpy + ffmpeg),不调用视频生成接口:镜头推拉、粒子与雾、经文逐字显现(与旁白逐字时间戳同步)、示意图动画、水墨转场、字幕;配乐(颂钵 + 低频持续音)由代码合成。

```sh
python3 film.py preview 4 6.5   # 预览第 4 场第 6.5 秒
python3 film.py render          # 多进程渲染 10 场
python3 film.py assemble        # 混音并合成成片
```

## 旁白配音(阿里云百炼 CosyVoice `longshu_v2`)

1. `spoken.py`:送读文本。把易读错的多音字替换为**读音唯一且正确**的同音字(如 行深→形深、般若→波惹、应→英、相→象),字幕仍显示原文。
2. `select_takes.py`:每段合成多个版本,用百炼 ASR 听写比对择优。
3. `verify_words.py`:按逐字时间戳切出关键词,向百炼全模态模型提二选一读音问题(声母/韵母类已用强制错读样本校准;纯声调区分不可靠,需人工试听)。
4. `bailian.py`:百炼 TTS / ASR / LLM 调用封装;`tts_pinyin.py`:人工校对读音表与 SSML 注音(早期方案,逐字注音会引入错读,现仅作读音参考)。

凭据:脚本从环境变量 `DG_ENV` 指向的 env 文件读取 `DASHSCOPE_API_KEY`,仓库内不保存任何密钥。

## 素材

`art2/`:为本片生成的插画(AGI 洪流、学生、工作者、六祖樵夫、渡河筏、山巅禅坐)。其余画面复用 `crates/dharmagate-core/assets/art/` 与 `docs/project/assets/` 中的既有素材。
