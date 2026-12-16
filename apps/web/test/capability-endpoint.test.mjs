import test from "node:test";
import assert from "node:assert/strict";

import {
  CAPABILITY_CONTRACT_VERSION,
  DEFAULT_ROUTING_POLICY,
  LEXICAL_FALLBACK_MODEL_ID,
  ROUTING_REASON_CODES,
  ROUTING_TARGETS,
} from "../src/capability-contract.mjs";
import {
  CAPABILITY_ENDPOINT_PATH,
  MODEL_ROUTING_ENDPOINT_PATH,
  handleCapabilitiesRequest,
  handleModelRoutingRequest,
} from "../src/capability-endpoint.mjs";

const SYNTHETIC_ORIGIN = "https://dharmagate.invalid";

test("exports canonical endpoint paths", () => {
  assert.equal(CAPABILITY_ENDPOINT_PATH, "/api/capabilities");
  assert.equal(MODEL_ROUTING_ENDPOINT_PATH, "/api/model-routing/resolve");
});

test("GET /api/capabilities returns 200 JSON with required security headers and 8-model catalog count", async () => {
  const req = new Request(`${SYNTHETIC_ORIGIN}${CAPABILITY_ENDPOINT_PATH}`, {
    method: "GET",
  });
  const res = handleCapabilitiesRequest(req);

  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /^application\/json/);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");

  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.contractVersion, CAPABILITY_CONTRACT_VERSION);
  assert.equal(body.surface, "web");
  assert.equal(body.catalogCount, 8);
  assert.deepEqual(body.offlinePolicy, DEFAULT_ROUTING_POLICY);
  assert.equal(body.capabilities.tts.browser.status, "unsupported");
  assert.equal(body.capabilities.ai_chat.browser.status, "degraded");
});

test("HEAD /api/capabilities returns 200 with empty body and security headers", async () => {
  const req = new Request(`${SYNTHETIC_ORIGIN}${CAPABILITY_ENDPOINT_PATH}`, {
    method: "HEAD",
  });
  const res = handleCapabilitiesRequest(req);

  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await res.text(), "");
});

test("non-GET/HEAD on /api/capabilities returns 405 Method Not Allowed", async () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
    const req = new Request(`${SYNTHETIC_ORIGIN}${CAPABILITY_ENDPOINT_PATH}`, {
      method,
    });
    const res = handleCapabilitiesRequest(req);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "GET, HEAD");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    const body = await res.json();
    assert.equal(body.ok, false);
  }
});

test("POST /api/model-routing/resolve enforces offline no-exfiltration invariant", async () => {
  const req = new Request(`${SYNTHETIC_ORIGIN}${MODEL_ROUTING_ENDPOINT_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      slot: "ocr",
      installedModels: [],
      policy: {
        is_offline: true,
        privacy_lock: false,
        allow_cloud_fallback: true,
      },
    }),
  });

  const res = await handleModelRoutingRequest(req);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");

  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.decision.target, ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED);
  assert.equal(body.decision.reason_code, ROUTING_REASON_CODES.OFFLINE_NO_CLOUD_EXFIL);
  assert.equal(body.decision.required_model_id, "pp-ocrv5-mobile");
  assert.equal(body.decision.exfiltrates_to_cloud, false);
});

test("POST /api/model-routing/resolve blocks missing TTS without cloud or OS say fallback", async () => {
  const req = new Request(`${SYNTHETIC_ORIGIN}${MODEL_ROUTING_ENDPOINT_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      slot: "tts",
      installedModels: [],
      policy: {
        is_offline: false,
        privacy_lock: false,
        allow_cloud_fallback: true,
      },
    }),
  });

  const res = await handleModelRoutingRequest(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.decision.target, ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED);
  assert.equal(body.decision.reason_code, ROUTING_REASON_CODES.MODEL_NOT_INSTALLED);
  assert.equal(body.decision.required_model_id, "qwen3-tts-0.6b-customvoice");
  assert.equal(body.decision.exfiltrates_to_cloud, false);
});

test("POST /api/model-routing/resolve degrades missing Chat to BM25 lexical evidence search", async () => {
  const req = new Request(`${SYNTHETIC_ORIGIN}${MODEL_ROUTING_ENDPOINT_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      slot: "chat",
      installedModels: [],
      policy: DEFAULT_ROUTING_POLICY,
    }),
  });

  const res = await handleModelRoutingRequest(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.decision.target, ROUTING_TARGETS.DEGRADED_LOCAL);
  assert.equal(body.decision.model_id, LEXICAL_FALLBACK_MODEL_ID);
  assert.equal(body.decision.reason_code, ROUTING_REASON_CODES.DEGRADED_LEXICAL_ONLY);
  assert.equal(body.decision.required_model_id, "qwen3.5-4b-q4");
  assert.equal(body.decision.exfiltrates_to_cloud, false);
});

test("POST /api/model-routing/resolve validates JSON, slot, installedModels, and policy (400 on invalid)", async () => {
  const invalidPayloads = [
    "{not-valid-json",
    "",
    JSON.stringify([]),
    JSON.stringify({ slot: "unknown_slot" }),
    JSON.stringify({ slot: "chat", installedModels: "not-an-array" }),
    JSON.stringify({ slot: "chat", installedModels: [123] }),
    JSON.stringify({ slot: "chat", installedModels: [], policy: null }),
    JSON.stringify({ slot: "chat", installedModels: [], policy: [] }),
  ];

  for (const rawBody of invalidPayloads) {
    const req = new Request(`${SYNTHETIC_ORIGIN}${MODEL_ROUTING_ENDPOINT_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: rawBody,
    });
    const res = await handleModelRoutingRequest(req);
    assert.equal(res.status, 400, `Expected 400 for body: ${rawBody}`);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(typeof body.error, "string");
  }
});

test("non-POST on /api/model-routing/resolve returns 405 Method Not Allowed", async () => {
  for (const method of ["GET", "HEAD", "PUT", "DELETE"]) {
    const req = new Request(`${SYNTHETIC_ORIGIN}${MODEL_ROUTING_ENDPOINT_PATH}`, {
      method,
    });
    const res = await handleModelRoutingRequest(req);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "POST");
    const body = await res.json();
    assert.equal(body.ok, false);
  }
});
