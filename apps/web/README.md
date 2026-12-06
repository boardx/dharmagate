# Web application recovery and integration

This directory is the source home for the existing dharmagate-web project inside the single boardx/dharmagate repository. It is not a new Cloudflare project or a complete recovered original application.

`src/create-router.mjs` is commissioned integration code. It serves a supplied landing document on `/`, `/bodi`, `/bodi/` and delegates all other requests to an injected legacy Worker without changing request, bindings or execution context. Root mutations and React Server Component requests remain on the legacy implementation. Platform asset routing happens before this code: passing unit tests does not establish that the production platform will invoke it.

Run `npm test` here with Node 22+. Tests use synthetic data, no external packages, credentials, network calls, database or Durable Objects. `ops/release-gate.mjs` is an offline decision helper, not an uploader. Its input must be populated from reviewed, candidate-specific official API evidence. Tests of its pass branch are explicitly synthetic.

## Protected compatibility dependency

The old deployed Worker is retained only in the owner's protected local workspace. It is a deployment bundle, not original TypeScript/React source, and includes dependencies whose redistribution has not been cleared. Do not add it to this public repository. Private recovery records contain integrity checks and provenance; they are deliberately excluded here.

Recovery must use Cloudflare's official script download endpoints with separately approved temporary access. Save the export privately, validate paths before unpacking and verify integrity against the private baseline. Never extract browser cookies or copy credentials into Git. Keep the verified compatibility module under ignored `recovered/` only for an authorized local build. Preserve existing exports, resources and lifecycle; no migration is part of this work.

No production Wrangler config or deploy command is provided: the retain-assets routing issue is unresolved. In particular, do not deploy the prior local empty-database configuration, inferred SQL or local DO migrations. Do not replace the unknown full remote asset collection with the partially recovered local files. No Cloudflare Stream is used or planned.

## Publication and rights boundary

Only the original integration code, synthetic tests and redacted engineering records in this directory are submitted. No third-party full text, old minified bundle, production data, account/resource binding values or credentials are included. Repository-level COPYRIGHT.md remains authoritative; this addition does not relicense existing mixed research materials.

See [public recovery inventory](RECOVERY-INVENTORY.md) and [round-one engineering checkpoint](../../docs/project/releases/round-01-engineering.md). Parent-maintained Issues and iteration mapping remain the planning source of truth; this checkpoint does not mark any DG acceptance criteria complete.

### Reconcile an interrupted upload locally

After an interrupted upload, capture a fresh, authorized read-only version inventory, the separately read-back code fingerprint, and the active deployment's traffic weights for the same account and Worker. Keep the original attempted upload time, unique attempt tag and frozen code digest. A timeout or an absent result leaves the upload unresolved. Reconcile the evidence before considering a retry or traffic change.

Run `node ops/reconcile-upload-receipt.mjs EXPECTED.json READBACK.json` from this directory. The helper consumes normalized records. The independently retained expected record supplies `account`, `worker`, `attemptTag`, `attemptedAt`, `artifactSha256` and `previous`. The readback supplies those scope identifiers, `observedAt`, `versions`, `traffic`, and the provenance fields exercised in the fixture. Each version identifies its code and lifecycle contract. Derive contract digests from consistently normalized binding identities, Durable Object class mappings and ordered migration history. Source labels describe the operator's evidence. Preserve the original receipts separately.

The output distinguishes a stored candidate, split traffic and fully active candidate code. Exit status 2 means the readback remains unresolved. For a separately authorized rollback, retain the pre-switch readback and compare a fresh post-switch readback with the original frozen baseline. Recheck registered routes, room binding and application records in isolation. Code routing and business-data recovery have separate scopes. A version switch leaves subsequent D1 and Durable Object writes in place. An empty local database, inferred SQL or a new migration cannot supply a recovery point.

Run `node --test test/reconcile-upload-receipt.test.mjs` for the synthetic rehearsal.

离线核对可恢复的旧版本时，使用同一回执入口：
```sh
node ops/reconcile-upload-receipt.mjs EXPECTED.json READBACK.json --check-rollback PRIOR_DIRECTORY REVIEWED_INVENTORY.json
```
独立保留的 `previous.archiveInventorySha256` 固定复核清单的完整 UTF-8 文件字节。清单含旧版本 `version`、`workerFile`、`runtimeConfigFile` 及完整 `files` 路径到 SHA-256 的映射，须包括依赖的静态资产。回执的 `previous.artifactSha256` 对应旧 Worker 文件，生命周期契约另含 `runtimeConfigSha256`，对应无秘密的运行配置文件。此模式要求前后版本的绑定、配置、迁移与 DO 类契约一致，并逐个核对隔离目录中的文件；额外文件、资产缺失或摘要不符都会阻止通过。上传回执的匹配状态单独保留。恢复业务数据需要独立的数据备份和授权。
