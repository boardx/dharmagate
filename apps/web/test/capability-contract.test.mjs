import test from "node:test";
import assert from "node:assert/strict";

import {
  CAPABILITY_CONTRACT_VERSION,
  DEFAULT_ROUTING_POLICY,
  DHARMAGATE_CAPABILITIES,
  LEXICAL_FALLBACK_MODEL_ID,
  OFFLINE_MODEL_CATALOG,
  ROUTING_REASON_CODES,
  ROUTING_SLOTS,
  ROUTING_TARGETS,
  getCapabilitiesForRuntime,
  resolveModelRoute,
} from "../src/capability-contract.mjs";

test("capability contract exports version and exact 8-model offline catalog", () => {
  assert.equal(typeof CAPABILITY_CONTRACT_VERSION, "string");
  assert.ok(CAPABILITY_CONTRACT_VERSION.length > 0);
  assert.equal(ROUTING_SLOTS.length, 8);
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(OFFLINE_MODEL_CATALOG).map(([slot, entry]) => [
        slot,
        entry.model_id,
      ])
    ),
    {
      chat: "qwen3.5-4b-q4",
      embedding: "qwen3-embedding-0.6b-q8",
      tts: "qwen3-tts-0.6b-customvoice",
      asr: "qwen3-asr-0.6b-int8",
      ocr: "pp-ocrv5-mobile",
      vision_seg: "u2netp",
      image_gen: "flux2-klein-4b-q4",
      depth: "depth-anything-v2-small",
    }
  );
});

test("default routing policy enforces privacy lock and disables cloud fallback", () => {
  assert.deepEqual(DEFAULT_ROUTING_POLICY, {
    privacy_lock: true,
    allow_cloud_fallback: false,
    is_offline: false,
  });
});

test("installed local models always route locally without cloud exfiltration", () => {
  const allInstalled = Object.values(OFFLINE_MODEL_CATALOG).map(
    (entry) => entry.model_id
  );

  for (const slot of ROUTING_SLOTS) {
    for (const is_offline of [false, true]) {
      for (const privacy_lock of [false, true]) {
        for (const allow_cloud_fallback of [false, true]) {
          const decision = resolveModelRoute(slot, allInstalled, {
            is_offline,
            privacy_lock,
            allow_cloud_fallback,
          });
          assert.equal(decision.target, ROUTING_TARGETS.LOCAL);
          assert.equal(decision.model_id, OFFLINE_MODEL_CATALOG[slot].model_id);
          assert.equal(decision.reason_code, ROUTING_REASON_CODES.LOCAL_READY);
          assert.equal(decision.required_model_id, null);
          assert.equal(decision.exfiltrates_to_cloud, false);
        }
      }
    }
  }
});

test("INVARIANT: offline, privacy_lock, or allow_cloud_fallback=false NEVER exfiltrates to cloud", () => {
  for (const slot of ROUTING_SLOTS) {
    for (const is_offline of [false, true]) {
      for (const privacy_lock of [false, true]) {
        for (const allow_cloud_fallback of [false, true]) {
          const decision = resolveModelRoute({
            slot,
            installedModels: [],
            policy: { is_offline, privacy_lock, allow_cloud_fallback },
          });
          if (is_offline || privacy_lock || !allow_cloud_fallback) {
            assert.equal(
              decision.exfiltrates_to_cloud,
              false,
              `Exfiltration violation for slot=${slot} offline=${is_offline} privacy=${privacy_lock} cloud=${allow_cloud_fallback}`
            );
            assert.notEqual(decision.target, ROUTING_TARGETS.CLOUD_AUTHORIZED);
          }
        }
      }
    }
  }
});

test("TTS strictly requires local qwen3-tts-0.6b-customvoice and never falls back to cloud or OS say", () => {
  for (const is_offline of [false, true]) {
    for (const privacy_lock of [false, true]) {
      for (const allow_cloud_fallback of [false, true]) {
        const decision = resolveModelRoute("tts", [], {
          is_offline,
          privacy_lock,
          allow_cloud_fallback,
        });
        assert.equal(
          decision.target,
          ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED
        );
        assert.equal(
          decision.reason_code,
          ROUTING_REASON_CODES.MODEL_NOT_INSTALLED
        );
        assert.equal(
          decision.required_model_id,
          "qwen3-tts-0.6b-customvoice"
        );
        assert.equal(decision.exfiltrates_to_cloud, false);
        assert.match(decision.user_message, /qwen3-tts-0\.6b-customvoice/);
      }
    }
  }
});

test("Chat and Embedding degrade explicitly to BM25 lexical evidence search when missing", () => {
  for (const [slot, requiredModel] of [
    ["chat", "qwen3.5-4b-q4"],
    ["embedding", "qwen3-embedding-0.6b-q8"],
  ]) {
    const decision = resolveModelRoute(slot, [], DEFAULT_ROUTING_POLICY);
    assert.equal(decision.target, ROUTING_TARGETS.DEGRADED_LOCAL);
    assert.equal(decision.model_id, LEXICAL_FALLBACK_MODEL_ID);
    assert.equal(
      decision.reason_code,
      ROUTING_REASON_CODES.DEGRADED_LEXICAL_ONLY
    );
    assert.equal(decision.required_model_id, requiredModel);
    assert.equal(decision.exfiltrates_to_cloud, false);
    assert.match(decision.user_message, /BM25/);
    assert.match(decision.user_message, new RegExp(requiredModel.replace(".", "\\.")));
  }
});

test("non-degradable slots return exact policy-specific block reason codes", () => {
  const offlineBlocked = resolveModelRoute("ocr", [], {
    is_offline: true,
    privacy_lock: false,
    allow_cloud_fallback: true,
  });
  assert.equal(
    offlineBlocked.target,
    ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED
  );
  assert.equal(
    offlineBlocked.reason_code,
    ROUTING_REASON_CODES.OFFLINE_NO_CLOUD_EXFIL
  );
  assert.equal(offlineBlocked.required_model_id, "pp-ocrv5-mobile");
  assert.equal(offlineBlocked.exfiltrates_to_cloud, false);

  const privacyBlocked = resolveModelRoute("asr", [], {
    is_offline: false,
    privacy_lock: true,
    allow_cloud_fallback: true,
  });
  assert.equal(
    privacyBlocked.target,
    ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED
  );
  assert.equal(
    privacyBlocked.reason_code,
    ROUTING_REASON_CODES.PRIVACY_LOCK_BLOCKED
  );
  assert.equal(privacyBlocked.required_model_id, "qwen3-asr-0.6b-int8");
  assert.equal(privacyBlocked.exfiltrates_to_cloud, false);

  const missingDefault = resolveModelRoute("depth", [], DEFAULT_ROUTING_POLICY);
  assert.equal(
    missingDefault.target,
    ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED
  );
  assert.equal(
    missingDefault.reason_code,
    ROUTING_REASON_CODES.MODEL_NOT_INSTALLED
  );
  assert.equal(missingDefault.required_model_id, "depth-anything-v2-small");
  assert.equal(missingDefault.exfiltrates_to_cloud, false);
});

test("explicit cloud authorization succeeds only when online, unlocked, opted-in, and non-TTS", () => {
  const authorizedPolicy = {
    is_offline: false,
    privacy_lock: false,
    allow_cloud_fallback: true,
  };

  for (const slot of ROUTING_SLOTS) {
    const decision = resolveModelRoute(slot, [], authorizedPolicy);
    if (slot === "tts") {
      assert.equal(decision.target, ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED);
      assert.equal(decision.exfiltrates_to_cloud, false);
    } else {
      assert.equal(decision.target, ROUTING_TARGETS.CLOUD_AUTHORIZED);
      assert.equal(
        decision.reason_code,
        ROUTING_REASON_CODES.CLOUD_EXPLICITLY_AUTHORIZED
      );
      assert.equal(
        decision.required_model_id,
        OFFLINE_MODEL_CATALOG[slot].model_id
      );
      assert.equal(decision.exfiltrates_to_cloud, true);
    }
  }
});

test("desktop vs browser capability matrix covers all 9 required domains with accurate parity", () => {
  const expectedDomains = [
    "canon",
    "search",
    "practice",
    "media",
    "monastery",
    "ai_chat",
    "tts",
    "lancedb_memory",
    "updater",
  ];

  assert.deepEqual(Object.keys(DHARMAGATE_CAPABILITIES).sort(), [...expectedDomains].sort());

  const desktop = getCapabilitiesForRuntime("desktop");
  const browser = getCapabilitiesForRuntime("browser");

  for (const domain of expectedDomains) {
    assert.ok(desktop[domain], `desktop missing ${domain}`);
    assert.ok(browser[domain], `browser missing ${domain}`);
    assert.equal(desktop[domain].status, "full");
  }

  // Desktop-only native capabilities must be unsupported in browser
  assert.equal(browser.tts.status, "unsupported");
  assert.equal(browser.lancedb_memory.status, "unsupported");
  assert.equal(browser.updater.status, "unsupported");

  // Browser search and ai_chat must explicitly degrade to lexical evidence search
  assert.equal(browser.search.status, "degraded");
  assert.equal(browser.search.fallback, LEXICAL_FALLBACK_MODEL_ID);
  assert.equal(browser.ai_chat.status, "degraded");
  assert.equal(browser.ai_chat.fallback, LEXICAL_FALLBACK_MODEL_ID);

  // Canon and practice remain full and offline-ready in both desktop and browser
  assert.equal(desktop.canon.offline_ready, true);
  assert.equal(browser.canon.offline_ready, true);
  assert.equal(desktop.practice.offline_ready, true);
  assert.equal(browser.practice.offline_ready, true);
});

test("invalid slot or runtime throws descriptive errors", () => {
  assert.throws(() => resolveModelRoute("nonexistent_slot"), /Unknown DharmaGate routing slot/);
  assert.throws(() => getCapabilitiesForRuntime("mobile"), /Unsupported DharmaGate runtime/);
});
