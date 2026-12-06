# DharmaGate cloud development handoff

This branch collects reviewed project source from the latest development work on top of public main at `59386002c2c8817e3561eee464219c44b34d99c1`. Use it as a starting point for cloud development.

| Area | Included source |
| --- | --- |
| Entry and accounts | Monastery map redirect and account access recovery |
| Digital monasteries | Three Emei text guides, map preview client, builder room and voice clients |
| Practice | Chant page, controls, storage model and client styles |
| Operations | Workbench queue, application, model and store |
| Library | Evidence-search citation invalidation, canon intake checks and private study UI |

The citation change runs through the existing public search client and retains the existing HTTP routes. The other modules are available as source for integration. The complete application build, production Worker wiring, generated media, map datasets and deployment configuration are outside this branch. The map, chant and room clients require their corresponding host routes and assets.

Run these local checks from the repository root.

```sh
node --test \
  apps/web/test/earth-globe-voice-peer-lifecycle.test.mjs \
  apps/web/test/earth-huazang-guide-adapter.test.mjs \
  apps/web/test/earth-huazang-guide.test.mjs \
  apps/web/test/evidence-search-citation-state.test.mjs \
  apps/web/test/evidence-search-client-mode.test.mjs \
  apps/web/test/evidence-search-http.test.mjs \
  apps/web/test/evidence-search-phrase.test.mjs \
  apps/web/test/operations-queue-workflow.test.mjs \
  apps/web/test/practice-chant-delete-cancel.test.mjs \
  iterations-20261029/private-study-ui/page.test.mjs

python3 -m unittest discover -s tools/canon -p test_intake_operations.py
```
