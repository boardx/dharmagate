# 受邀院落的化身与语音

法鼓山受邀院落从 `/monastery/earth/build?site=DG-23#invite=…` 进入。加入前展示邀请，点击加入后，只有同一房间的可信入房回执声明支持形象和语音时才显示相关控件。青绿、金色、梅紫三个预设对应 `sage`、`gold`、`plum`，身体、腰带、衣摆和四肢在 `builder-scene.mjs` 中由项目代码组合几何体并着色。本站开发使用这些项目原创预设，未导入第三方人物、动作捕捉、皮肤或真人肖像。Three.js 渲染库使用其 MIT 许可。化身对外分发及再许可决定由项目权利人保留。

开始收听和启用麦克风是两个独立操作。启用麦克风需要成员主动操作和浏览器授权，获准后默认静音。拒绝授权仍可移动、挥手和收听。语音通过同房 WebRTC 连接传输，离开房间会停止本地音轨、远端音轨和播放。主持禁音会停轨并锁定当前房间会话的麦克风。当前客户端提供实时音频通话，不提供录音或录音上传。

开发回放使用编译后的院落页面、两个独立 Chromium 登录上下文、本机 WebSocket 信令和浏览器生成的测试音源。运行 `DG_SOCIAL04_EVIDENCE=/tmp/dg-social04 python tools/cloud-practice/test_yard_voice.py`，需要安装 Playwright、Chromium、aiohttp 和院落现有构建依赖。真人话筒/扬声器、物理手机权限交互、托管房间授权与主持身份、跨 NAT 的 TURN 和中国网络连通性需分别核实。

对限制直连的网络，宿主可在已认证的入房 JSON 回执中提供可选的 `voiceRelay`。它含 `urls`（TURN/TCP 或 TURN/TLS 地址数组）、短期 `username`、`credential` 和毫秒时间戳 `expiresAt`，仅在对应房间确认语音能力后使用。该配置采用 relay-only。过期或配置错误时保留文字与化身。未配置中继时沿用房间的直连模式。

复跑 TCP 中继样本需要本机 coturn，可用 `DG_SOCIAL04_COTURN` 指定程序路径。测试为本次运行生成临时凭据，中继只监听回环 TCP 并仅允许回环媒体对端。报告保留接收端 RTP 包数与音频能量统计，音频内容不落盘。
