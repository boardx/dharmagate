# DharmaGate 产品与体验 Backlog（持续追踪清单）

> 所有用户提出的体验、功能、架构与视觉问题均在此统一登记，按优先级持续迭代并附实机截图验收证据，绝不遗漏。

## 一、已完成并实机验收（Verified & Pushed to `origin/main`）

| ID | 模块 | 用户需求 / 问题 | 状态 | Commit / 验收证据 |
| :--- | :--- | :--- | :---: | :--- |
| BG-01 | 首页 | 简化首页：展示个人修习路径图、进展、待做定课、下一步直达入口 | ✅ 已完成 | `79c54d5` / `f0a0498` |
| BG-02 | 首页 & 大脑 | 所有数据必须 100% 实时（移除写死 7 日假数组与假点亮），支持每日(7日)/每周(4周)切换 | ✅ 已完成 | `f0a0498` (`audit_home_real_viz_daily.png`, `audit_brain_real_7day.png`) |
| BG-03 | App 图标 | 使用官网拱门 Logo + 透明背景保持一致 | ✅ 已完成 | `f0a0498` (`icon.png`, `icon.icns`) |
| BG-04 | 正见经藏 | 唐代古籍封面放大 ~50%；修复宗派/近现代/研究文献排版错乱；清理 `catalogue_record_authorship...` 原始字段 | ✅ 已完成 | `f0a0498` (`audit_canon_large_books.png`, `audit_masters_deep_grid.png`, `audit_research_clean_list.png`) |
| BG-05 | 祖师大德 | 扩充 30+ 历代祖师与近现代高僧深度生平、法脉、名言与关联经典 | ✅ 已完成 | `f0a0498` (`masters_deep.js`) |
| BG-06 | ✦ 灵犀社交 | 升级为全视口全景动画 3D 因陀罗网星海 + 可折叠右侧玻璃抽屉 + 纯净全景模式 | ✅ 已完成 | `f0a0498` (`audit_planet_panorama.png`) |
| BG-07 | 学佛大脑轨迹 | 默认显示 12 条 + 自动 Scroll-to-Load-More + 类型/时间快捷筛选 | ✅ 已完成 | `a14e903` (`audit_lancedb_scroll_filter.png`) |
| BG-08 | 全藏检索 | 修复「应无所住，而生其心」查不到《金刚经》：接入 3,048 字双向繁简归一 + 去标点 + 全藏 4,885 部检索 + 金色高亮 | ✅ 已完成 | `cc73d40` (`audit_search_yingwusuozhu.png`) |
| BG-09 | 静坐定课 & Timer | 静坐定课跳去 Timer 应用（非 3D 共修）；Timer 与 3D 共修静坐均自动写入本机静坐记录 | ✅ 已完成 | `f3e02a1` |
| BG-10 | 全屏 Timer | 圆环放大至占满全屏（774×774px），隐藏多余按钮，底部半透明悬浮控制条 | ✅ 已完成 | `f3e02a1` (`audit_timer_fullscreen_huge.png`) |
| BG-11 | 81 道场 3D 地球 | 悬停卡片锚定在圆点旁随地球转动，不随鼠标移动 | ✅ 已完成 | `f3e02a1` |
| BG-12 | 3D 空间文字 | 3D 挂轴升级为真实中国毛笔书法艺术字（内置志莽行书 `ZhiMangXing-Regular.ttf`） | ✅ 已完成 | `f3e02a1` (`audit_3d_hud_and_calligraphy.png`) |
| BG-13 | 3D 顶部 HUD | 禁止顶部按钮竖排换行，单行横排清爽展示 | ✅ 已完成 | `f3e02a1` (`audit_3d_hud_and_calligraphy.png`) |

## 二、正在执行（Active Sprint — Apple UI/UX 10 轮深度打磨）

| ID | 模块 | 目标 | 当前进度 |
| :--- | :--- | :--- | :---: |
| BG-14 | 3D 共修左侧面板 & HUD | 以 Apple VisionOS / macOS HIG 标准完成 **10 轮 UI/UX 深度重构**（3/10 → 9.2/10），含 3 态实机截图验收 | ✅ 已完成（`audit_apple_3d_sidebar_default.png`, `incense.png`, `mandala.png`） |
| BG-19 | 3D 地球高清与本地缓存 | 升级 Retina 高清卫星影像（`World_Imagery z16` + `pixelRatio: 2`）+ Rust 磁盘永久瓦片缓存代理（`MISS → HIT`，零重复加载） | ✅ 已完成（`audit_globe_hd_cached.png`） |
| BG-20 | 佛教宗派传承图谱 & 大德详传 | 将「宗派」与「历代祖师 / 近现代大德」彻底分离；新增 ReactFlow 风格可拖拽缩放 18 宗派法脉传承图谱与大德全屏详传阅读页（支持语音朗读） | ✅ 已完成（`audit_schools_flow.png`, `audit_master_detail_reader.png`） |
| BG-21 | 3D 真实纯语音打坐与念佛共修 | 彻底移除全部假 NPC（默认仅真实在席者）；完成 10 轮围绕「打坐共修 / 念佛共修」的纯语音连麦（`video: false`）、入定自动闭麦 + 空格发言、同步木鱼节拍共念与自动功课落库 | ✅ 已完成（`audit_3d_real_only_sit.png`, `audit_3d_real_only_chant.png`） |
| BG-22 | 全量隔离 E2E 自动化测试套件 | 落地 `scripts/e2e-desktop-audit.mjs` + 29 项 Rust 契约单测（隔离临时目录/随机端口/死端口 Ollama）；首轮实测 29/29 + 9/9 全绿（0 错），并当场捕获修复 SQLite UTC 跨日时区 Bug | ✅ 已完成（`e2e_baseline_report.json`） |
| BG-23 | 多人共修统一 UI + WebRTC 纯语音实测 | 修复邀请/受邀不同界面、同席重叠、ICE 丢包与已有同修未主动发 Offer 等 5 大 Bug；2-Peer Playwright 实测双人同房（`2/1000`）、双向聊天/上香/同步静坐与 WebRTC `connected`（`audioTracks: 1, videoTracks: 0`） | ✅ 已完成（`audit_multiuser_2peer_sync.png`） |
| BG-24 | 81 道场 10 轮千人空间建筑总纲与接线 | 产出 `docs/81-SANCTUARIES-ARCHITECTURE-1000P.md` 与 `sites_arch_81.js`，81/81 座道场均具独特历史地标、毛笔题字、专属声景与 `1,110–1,908` 人三圈层容量并接入客户端 | ✅ 已完成（`81/81`, `minCap: 1110`） |

## 三、下一阶段技术与体验 Backlog（Queued）

| ID | 模块 | 需求描述 | 优先级 |
| :--- | :--- | :--- | :---: |
| BG-15 | 全藏毫秒检索 | 为 4,885 部缓存经文建立 SQLite FTS5 `trigram` 归一化倒排索引，将原句检索从 ~7s 降至 `< 30ms` | P1 |
| BG-16 | LanceDB 语义搜经 | 核心 50 部经典 + 30 位祖师语录预建 `Qwen3-Embedding 0.6B` 向量入库 LanceDB，实现白话意念搜经与原句双路 RRF 融合 | P1 |
| BG-17 | 经藏多维过滤 | 增加藏别 / 朝代 / 译者 / 原经 vs 注疏组合筛选胶囊，输入 ≥4 字自动异步联动原句结果 | P2 |
| BG-18 | 线上/客户端同步发布 | 完成 Mac DMG & Windows 安装包构建并上传 R2 供官网首页一键下载升级 | P2 |
