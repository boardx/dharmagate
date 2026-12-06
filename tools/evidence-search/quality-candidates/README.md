# DG-021 开发候选题与独立标注

在仓库根目录运行下列命令。第一条以两个合成会话通过正常 HTTP 处理器运行 100 道题。测试库限本批原创资产。本机模型适配器从候选片段摘句，诱导题会向服务注入错误引用，检验服务能否阻止错误输出。实际机构材料、真实账户和生产模型均需另行授权。

```sh
node tools/evidence-search/quality-candidates/run.mjs /tmp/dg-dg021
cp /tmp/dg-dg021/review-candidates.json /tmp/dg-dg021/annotated-copy.json
node tools/evidence-search/quality-candidates/report-reviews.mjs /tmp/dg-dg021/review-candidates.json /tmp/dg-dg021/annotated-copy.json /tmp/dg-dg021/human-report.json
```

逐题阅读问题、完整候选答案、对应片段和权限探针。预列来源是编题时的候选参照。请独立判断引文是否真正支持回答，尤其检查同词命中能否回答问题，以及跨材料的结论是否有双方证据。

只在副本的 `review` 中填写评审代号、是否独立于编题、支持程度、是否发现出处虚构或隐私泄漏，以及具体理由。支持程度取 `supported`、`partly-supported`、`unsupported` 或 `no-claim`。在理由中指出原句、实际回答和不获支持的结论。若有虚构出处或跨账户泄漏，将 `privacyOrFabricationIssue` 设为 `true`。无声明时仍需说明拒答或缩小结论是否恰当。汇总保留未标注编号及阻塞项，并校验候选样本指纹。评审身份和独立性需由负责人核实。

已获本批次授权的独立审阅者可从主站打开“回答与引文审阅”，领取下一道未审题。领取保留 30 分钟，在此期间可重新登录继续同一题，其他审阅者可查看该题。提交判断会释放领取记录。汇总中的阻塞项区分出处虚构、隐私泄漏及两者皆有，旧记录保留为类型待确认。
