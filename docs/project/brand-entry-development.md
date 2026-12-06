# 双图文首页开发接入

本轮检查了项目 Git 历史、累计开发源码、Mac 补丁、已有首页设计稿及可读的交付目录。设计说明和低保真图仍在 `docs/project/uiux-design.zh-CN.md` 与 `docs/project/assets/01-home.svg`。历史品牌主图的原件、其许可清单和当前托管首页的完整 HTML 尚未核实。

本地开发入口采用本次为达摩之门生成的两幅插画。用一张新生成的木刻风格画面表现虚构的山门山水与庭院，分别裁切两个画幅并输出 WebP。未使用第三方寺院照片或商标素材。使用范围为本项目的开发与演练；历史品牌原件、正式发布授权及最终品牌核准另行确认。

| 交付物 | SHA-256 |
| --- | --- |
| 原始生成图 | af3a71aa521d7f9fb89bfb26a032524cb160b5e14920b9b242916fe44d66f74d |
| world.webp | 7e3804416168ac7520275a57edc3557d1de11ca9703f809586c187314e24f75d |
| monastery.webp | 3df96d6ea39137c113ee190e6e5c7a1957ca71ba6150188aea6f132345247285 |

运行已有开发宿主，指定有权使用的本地 HTML：

```sh
DG_WORLD_LANDING_HTML=./home.html DG_HOME_BRAND_ENTRY=1 node tools/cloud-practice/preview.mjs
```

访问预览主机根路径。项目路由器接受 `worldEntry: true`、`brandEntry: true` 和同源静态文件绑定 `env.ASSETS.fetch`。设置 `BRAND_ENTRY_ENABLED=0` 或关闭世界入口可恢复既有路由行为。没有两个可达的 HTML 目的地、缺少任一静态文件、已有 CSP 元标签、独立 base 或未知页面结构时，保留未启用双入口时的内容。静态图片只作为可见文字链接的装饰，键盘与无脚本浏览器可直接使用两个入口。

已有凭据的本地主站也可启用同一开关。将 `DG_STEWARD_DEV_CREDENTIALS` 指向开发账户的 `bindings.json`，运行 `DG_HOME_BRAND_ENTRY=1 node tools/cloud-practice/steward-preview.mjs`，从同一回环主机的 `/` 或 `/?lang=en` 打开首页。图片和样式由项目内的品牌资产绑定提供。登录后，首页会同时显示当前账户可用的导航。
