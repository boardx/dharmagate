# 首次访客的地球至首个地标试走

两个组都使用同一台开发设备、同一个浏览器版本、同一份本地 Cesium 构建、相同语言、视窗、输入方式与目标场景。每名首次访客只参加一组；主持人预先分组，不告知具体路线。同一人重试沿用已分配的参与码，完全相同的文件副本只计一次，同码的不同观察记录会阻止汇总。主持人负责核实一人一码。仅把一项研究的原始记录放入同一目录。

为每次试走建立本地计划文件。study 和 participant 分别使用独立生成的 32 位十六进制随机码；同一研究共用 study，参与码跨两组唯一。sourceRoot 填写此组实际源代码快照的绝对路径，其中应有兼容的 tools/cloud-practice/globe-preview.mjs。arm 取 baseline 或 candidate。示例结构如下。

```json
{"study":"<32位研究码>","participant":"<32位参与码>","arm":"baseline","sourceRoot":"/absolute/path/to/baseline"}
```

设置已有的 DG_FIRST_ARRIVAL_GLOBE_BUILD 指向本地 Cesium Build/Cesium，运行 `node tools/cloud-practice/observe_first_arrival.cjs --comparison PLAN.json --lang zh DG-23 RECORDS/NEW.json`。仅在本人同意并确认此前未试过两版任务后开始。本人仍可撤回。工具从所选快照启动地球和步道，记录开发源码与地图宿主摘要、Cesium.js 摘要、研究内设备标识、浏览器版本和视窗。输出中无设备原始编号。

计时从第一次地球文档的导航起点到人在目标步道实际进入首个地标边界。启动步道、首次位移、打开地点档案均单独记录。本人请求帮助可标 help，观察员给出提示须标 assist。自动导览、跳至前后站和回到安全点记捷径。观察员确认无提示到达后输入 unprompted。未完成输入 stop，未确认无提示时可输入 done；两者均保留样本。

运行 `node tools/cloud-practice/first-landmark-report.cjs RECORDS`。报告按版本分别列参与人数、无提示完成率、完成者耗时中位数和不超过 180000 毫秒的人数。受提示、未到、退出及未获观察员确认者留在分母。本人撤回已删除的文件不参与统计。候选恰有十位有效首次访客且旧版有对照样本时才给出 8/10 目标判断。不同设备、两组同一构建、组内混版、重复参与码及缺少必要元数据均需先解决。自动演练单列，不增加真人样本。旧记录缺少分组或地标时刻时无法补造为有效对照。
