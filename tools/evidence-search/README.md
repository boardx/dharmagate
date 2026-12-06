# Explicit-source evidence search integration

This increment implements keyword BM25, optional scoped hybrid RRF and exact citation validation. It does not configure a model, grant content rights, discover private files or certify semantic relevance.

Use `createPublicCanonSearch` with at most 32 explicitly admitted existing Chinese reader units, an existing `readVerifiedUnit` service and independent live `readRights`. Each admission pins source commit, raw SHA and the existing `readingModel` SHA. The caller must supply an audited TEI parser/verified reader; the structured preview renderer is not an interchangeable flattening service. The adapter independently verifies original bytes and reading SHA, reconstructs existing juan-local pagination, and grants only display/search. Publication eligibility alone never implies search, embedding or RAG permission.

Compose `createEvidenceSearchHandler({service,enabled:true,scopeLabel})` before the legacy fallback for exact `/resources/search`, `/api/evidence-search/*` and owned asset routes. All other routes return null. Serve the existing shared site navigation stylesheet. The production origin remains `https://dharmagate.us`; do not weaken CSRF checks for previews. Do not enable the page until a real admitted source service is connected. Scope text must name the actual bounded subset, never claim whole-canon indexing.

The lexical repository performs resource eligibility before BM25 corpus statistics and rereads every eligible source before returning. Generic repositories must implement `scopedRetrieval:true`, invoke `isEligible`, and return the pinned source fingerprint. An actual vector provider must independently partition/filter its retrieval and statistics before candidate generation; the marker alone is not proof of tenant safety. Cache hits recheck current actor, rights, source hashes, index/model versions. No query text is placed in browser URLs/local storage.

Model answers need separately approved RAG sources, an explicit answer policy, real versioned provider and budget reservation/settlement. Attempts charge budget even on rejected output or timeout. Timeout cannot prove a third party stopped execution. Exact quoted citations establish provenance, not semantic entailment; human relevance/support review and real provider latency/cost evaluation remain pending. No private first-ten corpus is admitted.

Validation: `node --test apps/web/test/evidence-search-core.test.mjs apps/web/test/evidence-search-http.test.mjs apps/web/test/evidence-search-canon.test.mjs`. All text in these tests is synthetic, not scripture or private account data. The separate `evidence-search-loopback.test.mjs` exercises real synthetic loopback HTTP; sandbox listening initially failed EPERM and the same command passed after normal approved escalation. Neither HTTP mode establishes physical mobile/browser or production acceptance. DG016–023/027/040 remain subject to actual source integration, rights, human benchmark and production evidence.

The R2 runtime reads the existing catalogue and the complete literal-search approval fresh at request entry and exit. All lines of the single edition use that request's immutable, validated approval snapshot; changed flags, status, revision or pins at exit discard the response. No authorizing record is cached across requests. This avoids hundreds of serial R2 reads without increasing the 8-second provider timeout. Artifact-byte TTL caching never authorizes access. The private full-site/delayed-R2 harnesses remain in `.local`; the public source tree does not include their private backup-schema dependencies.

### 专用模型与 RAG 对照开发

`node tools/evidence-search/model-study-fixture.mjs` 使用现有问答入口和合成提供方生成同题基线，并用合成候选结果演练审计、评分和撤回。结果中的收益仅用于检查计算。运行 `node --test tools/evidence-search/model-study.test.mjs` 可复核许可缺失、来源变化、撤回、重授权和错配评分。

宿主使用 `createModelStudy` 注入当前资产、逐用途许可账本和模型到训练集的来源登记。登记逐件固定内容版本、完整摘要、许可版本、证据摘要和依赖版本。RAG 与候选共用问题及评分规则指纹，每个评分由宿主按输出和模型版本读取。已评分问题的净通过数增加时可转人工评估，持平或下降时保留 RAG。授权或证据缺失时暂停比较。该入口只处理元数据，不传送训练文本。

宿主评分如包含状态，须为 `active`。可用 `review: {taskId, revision, evidenceSha256}` 提供当前任务编号、正整数修订号和评分证据摘要。对照回执在各题两侧保留这些字段，复核期间替换任务、修订或证据会暂停比较。旧接口返回的无回执评分仍可回放，其结果缺少人工评分来源证明。

撤回后可对指定世代的检查点、适配器、导出副本和服务端点生成逐项待执行记录。宿主须提供完整来源登记、当前权威账本、独立评分及产物清册，实际停服、隔离和后续回执由持有产物的服务执行。

### 本地索引的重建与回退

从仓库根目录运行下列命令。`SOURCE_XML`、`READING_JSON` 与独立的 `APPROVAL_JSON` 须与已登记的 T08n0251 原件、阅读模型及字面检索许可相符。`build` 返回内容指纹，可指定首批行数，也可省略行数构建整册。`select` 要求提供当前版本，第一次选用时传入 `none`。用同一命令选择先前版本即可回退。撤回许可后查询及回退都会重新检查权限。

```sh
node tools/evidence-search/canon-index-history.mjs index.sqlite SOURCE_XML READING_JSON APPROVAL_JSON build 12
node tools/evidence-search/canon-index-history.mjs index.sqlite SOURCE_XML READING_JSON APPROVAL_JSON select GENERATION none
node tools/evidence-search/canon-index-history.mjs index.sqlite SOURCE_XML READING_JSON APPROVAL_JSON query 罣礙
```

SQLite 只保存版本指针、分段标识、来源和构建指纹，重新打开时重建内存词法索引。当前经典适配器仅支持核准的非商业字面检索。向量版本兼容和生成缓存撤权可用原创合成资料复跑。

```sh
node --test tools/evidence-search/index-history.test.mjs
```

### 原件、逐行文档与索引的联合恢复

对已准入的 T08n0251 本地非商业逐字检索，可将原 XML、逐行 JSON 与当前 SQLite 索引一起保存。活动索引须已经通过 `select` 选定。新建私有目录，将打印的收据保存在独立可信位置。以下命令均从仓库根目录运行。

```sh
node tools/evidence-search/canon-index-history.mjs INDEX.sqlite SOURCE.xml READING.json CURRENT-APPROVAL.json locate 罣礙
node tools/evidence-search/canon-index-history.mjs snapshot-set INDEX.sqlite SOURCE.xml READING.json CURRENT-APPROVAL.json NEW-SNAPSHOT > RECEIPT.json
node tools/evidence-search/canon-index-history.mjs restore-set NEW-SNAPSHOT RECEIPT.json CURRENT-APPROVAL.json NEW-RESTORE
node tools/evidence-search/canon-index-history.mjs query-set NEW-RESTORE RECEIPT.json CURRENT-APPROVAL.json 罣礙
node tools/evidence-search/canon-index-history.mjs citation-set NEW-RESTORE RECEIPT.json CURRENT-APPROVAL.json "/resources/search/citation/<key>"
```

收据绑定原 XML、逐行 JSON、SQLite 映像字节和活动代际。恢复会使用只读索引重新核对可检索片段与现行许可。任一对象不符或当前许可撤回，命令会失败；失败的恢复目录会移除，可修正输入后重试。许可文件由当前授权来源单独提供，快照内不保存历史授权。此入口覆盖该版本的一部经及其索引，本地开发数据无法确定生产恢复目标、提供方复制进度或跨库写入的实际负载。

将示例中的 <key> 换为快照前 locate 返回的引用键。citation-set 通过站内引用读取器返回状态码及页面。旧快照缺少该引用时返回 404。撤权后恢复失败，再次准入同一原件需要新的授权版本，此时旧引用仍不可读。
