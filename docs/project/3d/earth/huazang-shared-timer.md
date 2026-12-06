# 金顶华藏寺固定房共修

访问峨眉山金顶山门的 `huazang-preview` 房间邀请后，访客点击加入才占用席位。固定房最多四人，各席位默认静音。受托管的主持身份可开始、暂停、继续或结束共修。参与者离开再加入会取得当前计时，主持离开时暂停，剩余访客保留原进度，最后一人退出后清空房间。

`createFixedPracticeRoom` 使用练习区现有计时引擎。房间宿主为每条连接传入服务器确定的成员 ID、主持资格和回送函数。客户端只能提交操作及所见修订，不能指定其他成员或修改房间。状态广播带固定房名、修订、服务端剩余时间和能力标识 `huazang-timer-v1`。现有地球页面识别该能力后显示同房计时，按浏览器单调时钟更新倒数。旧宿主沿用自己的共修协议。

从仓库根目录运行真实 WebSocket 和 Chromium 的开发回放。以下变量指向本机已安装的 Node `ws` 包和结果目录。

```sh
DG_FIXED_ROOM_WS=/path/to/node_modules/ws/wrapper.mjs DG_SOCIAL03_EVIDENCE=/tmp/dg-social03 \
  python tools/cloud-practice/test_fixed_practice_room.py
node --test apps/web/test/earth-fixed-practice-room.test.mjs
```

浏览器使用真实地球客户端、开发 HTML 外壳及金顶固定房数据。回环服务生成临时访客会话和开发主持凭据。此样本证明当前进程内的五个隔离浏览器上下文能执行四席限制、离房与重入。生产需由宿主提供单房间串行权威、真实主持授权、可信 WebSocket 会话及进程重启恢复策略。开发回放未测物理设备、外部网络与生产宿主。

### 个人静坐与私人笔记

金顶页面的个人静坐可设置 1 至 180 分钟，支持开始、暂停、继续、结束，以及主动选择文字引导。个人计时和房间主持计时独立，都沿用静坐计时引擎。在同一页切换二维与三维时，个人计时和笔记继续保留。笔记仅放在当前标签页内存中，访客可随时清除；离开页面、重新加载或宿主通知身份变化时会清空。笔记不写入浏览器共享存储，也不交给房间、活动记录或统计回调。

本地复跑需要 Cesium 的 `Build/Cesium` 目录和 Node `ws` 模块。设置 `DG_SOCIAL02_CESIUM`、`DG_FIXED_ROOM_WS` 及可选的 `DG_SOCIAL02_EVIDENCE` 后运行 `python tools/cloud-practice/test_globe_private_practice.py`。测试使用独立 Chromium 会话、真实 WebGL Viewer 和本机 WebSocket，检查模式切换、个人计时、笔记清除及传输内容。

地图列表或标记进入金顶后，可以直接开个人静坐。选择「安静退出并返回入口」会结束本次私人计时、清除本次笔记，并恢复进入前的地图地址和列表或标记焦点。直接打开金顶分享或房间邀请后选择单人体验，会保持该分享位置，退出时焦点返回启动按钮。两条单人路径均不自动入房，也不请求登录、麦克风或播放声音。

运行 `DG_SOCIAL02_CESIUM=/path/to/Build/Cesium DG_SOCIAL01_EVIDENCE=/tmp/dg-social01 python tools/cloud-practice/test_globe_solo_return.py` 可用真实地球客户端和本机静坐模块复跑。提供 SDK 时会同时检查真实软件 WebGL 三维分享入口。

### 活动链接、主持手册与双端彩排

在有 Chromium 图形界面的开发机上，从仓库根目录运行以下命令，可分别打开主持手册和一名独立访客的活动入口。启动器为主持窗口取得本机临时资格。另一窗口保留普通访客身份。两个地址仅在本机服务运行期间有效，主持凭据只在启动器与回环服务间使用。

```sh
DG_FIXED_ROOM_WS=/path/to/node_modules/ws/wrapper.mjs python tools/cloud-practice/open_hall_rehearsal.py
```

主持手册位于 `/development/quiet-hall/rehearsal`，含中英切换、活动入口、原创主持稿与来源卡。手册列出入场、核对权限、自愿活动、重连和散场顺序。默认使用合成地图外壳和仓库中的地球客户端，可用 `--shell /path/to/owned-globe.html` 指定已有本地外壳。

以下命令在两个独立 Chromium 会话中运行一次开发彩排，用系统 FFmpeg 将主持视口的浏览器帧按原时间戳保存为 MP4。输出记录该次演练观察到的操作。真实组织者联系、演示安排和公开活动须有另行授权及实际记录。

```sh
DG_FIXED_ROOM_WS=/path/to/node_modules/ws/wrapper.mjs DG_REHEARSAL_VIDEO=/tmp/quiet-hall-rehearsal.mp4 \
  python tools/cloud-practice/test_hall_rehearsal.py
```
