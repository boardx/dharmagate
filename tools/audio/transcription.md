# 本机转写与逐段校订

在仓库根目录运行。原媒体、权利台账、模型、草稿和逐段校订表保存在操作者的工作目录。工具读取明确指定的文件，新产物使用独占文件名写入。所有命令只在本机运行。

## 输入任务

任务文件使用如下结构。路径相对于任务 JSON。用实际 SHA-256、审阅信息、原件及字幕出处替换示意值。

```json
{
  "ledger": "rights.json",
  "asr": "asr.json",
  "media": {
    "file": "original.wav", "id": "my-source", "assetId": "original-asset",
    "digest": "<原文件 SHA-256>", "durationMs": 12000, "mime": "audio/wav",
    "source": "https://example.org/original", "title": "原件标题",
    "author": "原作者", "license": "实际许可"
  },
  "track": {
    "assetId": "my-caption", "source": "https://example.org/transcript",
    "label": "校订字幕", "lang": "en-US"
  }
}
```

台账是 JSON 数组，每条记录使用站内 `rights-policy.mjs` 的字段，额外用 `contentSha256` 固定获准的文件字节。原件条目的 `assetId` 匹配 `media.assetId`，示意如下。

```json
[{
  "assetId": "original-asset", "contentSha256": "<原文件 SHA-256>",
  "status": "approved", "rightsVersion": 1, "expiresAt": null,
  "evidence": {"snapshotSha256": "<权利证据 SHA-256>", "reviewedBy": "<权利审核人>"},
  "permissions": {"derive": "allowed", "public_display": "allowed"}
}]
```

## 转写和校订

```sh
node tools/audio/transcribe.mjs recognize job.json asr.json
node tools/audio/transcribe.mjs draft job.json draft.json
node tools/audio/transcribe.mjs review-form draft.json review.json
# 打开 review.json，逐段对照原件校订并署名，再运行下一行。
node tools/audio/transcribe.mjs approve job.json draft.json review.json captions-v1.json
```

`recognize` 使用 Python 3.11+ 的本机 PocketSphinx 和已有英语模型，输入为原始 MP3 或单声道 16 kHz、16 位 PCM WAV。MP3 在本机以 FFmpeg 解码为临时 PCM，任务、字幕及审校台仍绑定原 MP3 的 SHA-256 和时间轴，语言为 `en` 或 `en-US`。需要时可用 `PYTHONPATH` 指定安装目录，用 `DG_POCKETSPHINX_EN_MODEL_DIR` 指定含 `en-us/`、`cmudict-en-us.dict`、`en-us.lm.bin` 的模型目录。引擎输出逐词时间码、分数、引擎版本和模型指纹。不会安装模型、推断说话人身份或请求托管服务。

也可跳过 `recognize`，直接提供已有的本机 ASR JSON。可用语言由原 ASR 引擎决定。`start` 和 `end` 为相对原媒体起点的秒数。省略 `confidence` 表示分数未知。该结果包含实际使用的引擎、模型和媒体哈希。

```json
{
  "format": "dharmagate-local-asr-v1", "mediaSha256": "<原文件 SHA-256>",
  "language": "en-US", "engine": "本机引擎", "engineVersion": "版本",
  "model": "模型名", "modelVersion": "精确版本或模型 SHA-256",
  "segments": [{"start": 1.2, "end": 2.3, "text": "转写草稿", "confidence": 0.7}]
}
```

审核表每段含时间、文字、序号、`reviewFlag` 和 `checked`。分数低于 0.8 或未知会标出；这个分数由引擎提供，不同模型之间不可直接比较。审核人逐段核听人名、术语和边界，修改文字或时间后填 `reason`，确认后设置该段 `checked: true`，并填入 `reviewer` 和带时区的 `reviewedAt`。校订前后文本、原始 ASR 哈希、模型版本、原件哈希、来源及派生许可版本会随结果保留。重新运行同名输出会报错；后续版本在任务里增加 `"previous": "captions-v1.json"`，使用新的校订表和输出路径，保留原有版本。

## 接入本地播放器

审核命令会返回字幕文件的 SHA-256。权利审核人确认用途后，在台账中为 `track.assetId` 登记该文件的 `contentSha256`、许可版本和证据。`public_display` 允许播放页展示字幕，`metadata_index` 允许检索。媒体仍需有效的展示与派生许可。

```sh
node tools/audio/transcribe.mjs preview job.json captions-v1.json
```

打开输出的 loopback URL。命令向站内播放器注入 `additionalMedia`、`tracks`、`ledger`、`loadCues` 和 `readMedia`，每次读取都会核对当前许可。搜索结果链接可定位到毫秒，字幕轨为 WebVTT，媒体经过同源 Range 路由。预览在内存中固定一份已校验的原文件，当前上限为 256 MiB。变更台账可撤回旧字幕，改版后为新字幕指纹授权并重启预览。停止进程即结束预览。站内已有六条器物录音继续使用其自身来源和字幕状态。

## 浏览器逐段核听

```sh
node tools/audio/transcribe.mjs listen job.json draft.json reviewed-form.json
node tools/audio/transcribe.mjs approve job.json draft.json reviewed-form.json captions-v1.json
```

在同一电脑打开第一行打印的地址。逐段点击“核听此段”，可调整起止毫秒后重听，核对文字并填写修改原因。抽样时可选择“术语”或“听到的人名”，记录独立听到的用词。如姓名或术语跨越相邻 ASR 片段，把“抽样结束段”设为该词最后一段，点击“核听抽样区间”。抽样从首段起点播至所选各段中最晚的终点，保留时间重叠的片段，各段字幕仍可单独修正。抽样结果随最终字幕保留段号与原音时间。校订页只在回环地址运行，保存时复查原件的派生许可并新建校订表。关闭终端即可结束核听。

《Keeping the Buddha in Mind》的原站文字列出 right mindfulness、right effort、right view 和 Dhamma。取得台账登记的原 MP3 后，可在任务中将 `reviewTargets` 设为 `tools/audio/review-targets/keeping-the-buddha-in-mind.json` 的实际路径（相对于任务文件）。草稿会校验文件指纹，核听台可展开术语及出处；时间与独立听得的词仍由校订人逐段填写。术语表随校订版保存。该资料适用原台账所载的 CC BY-NC 4.0 条件。见 [原讲页面](https://www.dhammatalks.org/audio/evening/2025/250106-keeping-the-buddha-in-mind.html)。
