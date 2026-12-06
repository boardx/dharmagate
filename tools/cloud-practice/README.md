# 可移植的静坐与声音应用预览

此目录是零第三方运行依赖的 Node.js 22+ runner，直接导入本仓库的实际自有应用代码。它不需要根目录的 `node_modules`、`.local`、Wrangler、Cloudflare 登录、数据库或私有运行时。

从仓库根目录执行：

```sh
node --version
npm --prefix tools/cloud-practice ci --ignore-scripts --no-audit --no-fund --offline
npm --prefix tools/cloud-practice run build
npm --prefix tools/cloud-practice test
npm --prefix tools/cloud-practice run verify
npm --prefix tools/cloud-practice run preview
```

默认仅监听 `127.0.0.1:8787`，打开 `http://127.0.0.1:8787/practice/timer` 或 `/practice/sounds`。`verify` 使用真实临时 loopback HTTP 服务检查 GET、HEAD、405、JS、CSP 和路由范围，完成或失败都会关闭服务。`build` 只核对已生成资源与当前实际源逐字一致，不写源文件。`test` 自动运行根目录 `apps/web/test/practice*.test.mjs`，包括 portal 和实际客户端生命周期的合成回归。

只有云预览平台确实需要监听所有网卡时，才显式指定：

```sh
HOST=0.0.0.0 PORT=8787 npm --prefix tools/cloud-practice run preview
```

这会扩大监听范围；公网访问控制、HTTPS 与代理由所用云环境负责，不会在这里创建权限、凭据或自动发布。按 Ctrl+C 停止预览。

## 必须一同保全的源文件

- 本目录全部文件。
- `apps/web/src/practice/` 中的应用、计时模型、音频引擎、客户端、生成资源与资源构建脚本。
- `apps/web/src/practice-portal.mjs`。
- `apps/web/data/practice-research.json`。
- `apps/web/test/practice*.test.mjs`。

本地预览的 `/` 跳转到静坐计时页。访问 `/monastery?lang=zh&view=text` 可从道场文字目录进入峨眉山三寺导览，切换中英并返回。该目录使用已恢复的 DG-01 地点与三份文字导览。完整地球地图、其余站点和三维资产仍依赖原宿主。`/zh`、账户、管理后台、藏经、旧业务与任何生产绑定均不在预览范围，不会以示例页面冒充完整网站。全站生产整合仍需受保护运行时及独立部署验收。

## 验证边界

没有外部网络 API、音频下载或账户操作。声音由浏览器 Web Audio 合成，必须由用户点击才能播放；后台/缓存恢复行为已做实际客户端脚本的合成测试，但自动测试不等于真实 iOS 锁屏、听感或手机排版验收。网页不保证后台提示音准时播放，不收集或上传健康数据。

### 道场主理人申请开发预览

在仓库根运行 `node tools/accounts/steward-development-credentials.mjs /tmp/dg-local-accounts`，使用一个尚不存在的私有目录。将 local-demo.key 和 local-reviewer.key 分别交给对应的本地开发测试者。需要检查两个普通申请人互相隔离时，在生成命令末尾加 `--second-applicant`，将 local-second.key 单独交给第二个普通申请人。以 `DG_STEWARD_DEV_CREDENTIALS=/tmp/dg-local-accounts/bindings.json DG_STEWARD_DEV_DB=/tmp/dg-authenticated-site.sqlite node tools/cloud-practice/steward-preview.mjs` 启动环回服务。打开主站首页，在登录表单输入分配的个人凭据。服务端通过摘要确定主体，从 SQLite 判定当前授权。已有自动化演练使用独立的预览夹具；仅运行此类演练可显式指定 `--fixture-accounts`。两个模式的数据库不可混用。

中英文申请说明共用服务端规则，去掉首尾空白后按 Unicode 码点计数，接受 20 至 1000 个。申请写入待审队列。运营绑定需要当前会话的读取和提交授权、事务内校验会话的存储，以及服务端签发的 `stewardFormTokens`。本地预览使用进程内的签名密钥，表单有效期 15 分钟，换账号、换会话、换地点或重启后需重新打开。


申请人的草稿在当前标签页加密暂存，使用服务端按账号和地点派生的密钥。重新登录本人账号可继续编辑。申请人刷新后可读取待审、通过或未通过。审核决定使用独立审核员的全站 `operations.review` 授权，向 `/api/operations/stewards/{taskId}/review` 提交 `requestId`、`expectedRevision` 和 `approved` 或 `rejected` 状态。使用与其他运营写操作相同的来源和请求头检查。决定仅更新申请及其审核记录。

运行 `node tools/cloud-practice/steward-browser.cjs` 重跑 Chromium 开发回归。需要 Playwright、Chromium 及支持 `node:sqlite` 的 Node。可用 `CHROMIUM_PATH` 指定浏览器路径。用例使用临时 SQLite、开发身份和实际地图客户端的合成地图外壳。

在本机登录页选择开发审核员，进入 `/admin/workbench` 的「道场主理人审核队列」。`/admin/stewards` 可查看全站或指定地点。全站只显示地点汇总。逐点页显示申请说明，按提交时间及申请 ID 升序，每批 25 条。地点摘要显示地区、待审数量和最早提交时间。普通申请人没有审核队列读取权限。

运行 `node tools/cloud-practice/steward-queue-browser.cjs` 检查两个申请人的隔离、33 条记录的逐点与全站排序、空队列、查询故障恢复，以及两名审核员同时决定后的回读。所有数据写入临时开发数据库。

状态读取路径为 `/api/operations/stewards/status`，可选 `?site=DG-01`。授权后的响应每处仅含公开地点 ID、待审数量和最早时间。审核界面在标签页隐藏时清除已显示的数据，恢复后重新读取当前地址。可见页面在窗口聚焦以及每 15 秒复核，复核请求超时 5 秒。当前登录到期时主动清除。宿主登录、登出或变更权限时可触发 `dg:session-changed` 窗口事件或发送 `dg-steward-auth` 同源广播，开发登录页已接入。线上宿主与权限变更通知待绑定。

本地回归使用临时 SQLite 会话、独立审核授权、事务内权限断言。覆盖 401、403、并发修订冲突、迟到状态响应、审批页权限恢复与同账号在原标签页恢复申请草稿。正式匿名门槛和线上 D1 绑定均留待获准后的正式验收。

### 私有 R2 影音开发回放（DG-031）

调用 `createPracticeApplication({media:{privateR2:{assets,identity},ledger,tracks,loadCues}})`，在请求环境传入私有桶绑定 `PRIVATE_MEDIA`。每条服务端资产提供 `id/title/author/license/assetId/tenantId/ownerId/sourceId/contentVersion/digest/bytes/mime`。对象键由目录的 `storageKey` 生成，产物类型为 `normalized`，R2 对象需要对应 SHA-256 校验信息。媒体和字幕继续使用当前授权账本。身份适配器使用已有会话与租户成员查询。页面展示来源编号、版本和受保护的站内播放地址。源站只接受同源媒体访问。

可在仓库根目录重跑开发样本，要求 FFmpeg、Chromium、Python Playwright，以及独立目录中的 Miniflare 4 和 esbuild。运行 `node tools/cloud-practice/private-media-runtime.mjs /absolute/path/to/node_modules /tmp/dg031-private-result`。命令在回环地址运行实际 workerd 和本地 R2，以 FFmpeg 生成测试图，循环、转码 jonopodmore 的 CC0 木鱼录音。桌面和 Pixel 7 触屏配置使用同一 Chromium 引擎。输出目录留有 MP4、两张播放截图及含 HTTP 与解码结果的 JSON。开发身份和字幕只存在于本机样本。托管环境接入需要现有会话、私有桶、审核通过的媒体清单及字幕。物理 iOS/Safari、Android/Chrome 与托管 R2 网络回放需分别核实。

### 同负载房间连接对照

在仓库根目录运行 `python tools/cloud-practice/compare_yard_capacity.py BASELINE_FIXTURE_DIR OUTPUT.json`。基线目录须含历史本地报告 `baselines/earth-room-capacity-local.json` 所固定的 `measure_yard_capacity.py`、`yard_room_fixture.py` 和 `yard_social.py`。当前版使用完全相同的客户负载。脚本在新进程中交替运行基线和当前版，各两次；每次均实连 48/72 个 WebSocket，覆盖两房/三房、满房竞争、换房与重连。

每档报告保留三阶段实际分房、在线人数、发送与预期投递数、p95、缺失/重复/跨房数、实际时长及错误率。三次预期满房 409 单列。比较给出每次 p95 的中位数差和两次的累计分母。中断或超时档位保留失败状态。输出衡量同机回环开发宿主，未测生产网关、配额和长时间负载。
