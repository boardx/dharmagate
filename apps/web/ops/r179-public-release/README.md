# Workers Builds for the R179 public pages

The production adapters here add the public portal, reading controls, account recovery UI and the reviewed single-edition evidence search to `dharmagate-web`. They also add public monastery routes to `dharmagate-earth-ux20`. The release command reads the serving base from Cloudflare and verifies the retained code against the approved digest before creating a version. The compatibility bundle, runtime credentials and asset files stay in Cloudflare.

Connect each Worker to `boardx/dharmagate` on `main` with preview builds disabled. Set the build-time variables `NODE_VERSION` to `22.23.1` and `CLOUDFLARE_ACCOUNT_ID` to the ID of the account hosting the Worker. Set the build command to `npm ci --prefix apps/web && npm test --prefix apps/web`. Use one Worker-scoped Editor build token per Worker.

Use these deploy commands from the repository root:

| Worker | Command |
| --- | --- |
| `dharmagate-web` | `npm exec --yes --package wrangler@4.155.0 -- node apps/web/ops/r179-public-release/deploy-cloud.mjs main` |
| `dharmagate-earth-ux20` | `npm exec --yes --package wrangler@4.155.0 -- node apps/web/ops/r179-public-release/deploy-cloud.mjs earth` |

The deploy command checks that the build still represents `main`, checks the staged Worker contract against the serving version, and switches traffic only after those checks pass. Production route checks follow the switch. A failed check restores the previous version if the candidate still serves all traffic.
