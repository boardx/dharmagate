# DharmaGate 本地客户端

DharmaGate Desktop 复用仓库中的修学与道场功能。应用通过 Electron 的内建协议服务本地页面。练习记录写入当前系统用户的应用数据目录，备份与导入使用原有修学工具。道场检索调用随应用打包的 Rust 程序，可按中英文地点名和 DG 编号搜索。

| 本地可用 | 在线入口 |
|---|---|
| 打坐计时、诵持、练习记录及备份、随应用提供的录音 | 主站登录、跨设备同步、多人活动、语音 |
| 双语道场目录、地点档案和观察文字、已有三维步道 | 依赖托管数据或服务的完整典藏、资料搜索及管理 |
| 81 项道场中英文检索 | 外部参考出处和流媒体由默认浏览器打开 |

## 开发

需要 Node.js 22.12 或更新版本和 Rust stable。以下命令在 `apps/desktop` 目录运行。

```sh
npm ci
npm start
```

首次启动会下载并校验 Electron。需要 HTTP 代理的 Node.js 24 环境可设置 `NODE_USE_ENV_PROXY=1`。项目根目录默认提供共享网页源码。可用 `DG_DESKTOP_WEB_ROOT` 指向另一个完整的 DharmaGate 工作树，例如带已集成补丁的候选工作树。

```sh
npm run prepare:desktop
npm test
cargo test --locked --manifest-path native/Cargo.toml
```

## 构建安装包

在目标系统和目标处理器架构上执行 `npm run package`。构建先打包共享网页运行时，再编译本机 Rust 搜索程序，最后由 Electron Builder 输出到 `dist/`。

- macOS 输出 DMG。Apple Silicon 和 Intel 分开构建。
- Windows 输出用户可选择安装位置的 NSIS EXE。
- Linux 输出 AppImage。使用 `npm run package -- --linux dir` 生成便于自检的解包产物。

GitHub Actions 的 **DharmaGate desktop installers** 工作流可手动构建候选安装包。签名、公证及正式发布按项目发布流程执行。
