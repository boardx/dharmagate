import {
  CAPABILITY_CONTRACT_VERSION,
  DEFAULT_ROUTING_POLICY,
  DHARMAGATE_CAPABILITIES,
  OFFLINE_MODEL_CATALOG,
  ROUTING_SLOTS,
  resolveModelRoute,
} from "./capability-contract.mjs";

export const CAPABILITY_ENDPOINT_PATH = "/api/capabilities";
export const MODEL_ROUTING_ENDPOINT_PATH = "/api/model-routing/resolve";

function jsonHeaders(extra = {}) {
  return {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...extra,
  };
}

function jsonResponse(payload, status = 200, extraHeaders = {}, headOnly = false) {
  return new Response(headOnly ? null : JSON.stringify(payload), {
    status,
    headers: jsonHeaders(extraHeaders),
  });
}

/**
 * Pure, zero-network Worker/Fetch handler for GET/HEAD /api/capabilities.
 */
export function handleCapabilitiesRequest(request) {
  const method = String(request?.method ?? "").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return jsonResponse(
      {
        ok: false,
        error: "Method Not Allowed",
        allowed: ["GET", "HEAD"],
      },
      405,
      { allow: "GET, HEAD" }
    );
  }

  const payload = {
    ok: true,
    contractVersion: CAPABILITY_CONTRACT_VERSION,
    surface: "web",
    capabilities: DHARMAGATE_CAPABILITIES,
    offlinePolicy: DEFAULT_ROUTING_POLICY,
    catalogCount: Object.keys(OFFLINE_MODEL_CATALOG).length,
  };

  return jsonResponse(payload, 200, {}, method === "HEAD");
}

/**
 * Pure, zero-network Worker/Fetch handler for POST /api/model-routing/resolve.
 * Never performs outbound network requests.
 */
export async function handleModelRoutingRequest(request) {
  const method = String(request?.method ?? "").toUpperCase();
  if (method !== "POST") {
    return jsonResponse(
      {
        ok: false,
        error: "Method Not Allowed",
        allowed: ["POST"],
      },
      405,
      { allow: "POST" }
    );
  }

  let body;
  try {
    const rawText = await request.text();
    if (!rawText || !rawText.trim()) {
      return jsonResponse({ ok: false, error: "Request body must be valid JSON" }, 400);
    }
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON request body" }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ ok: false, error: "Request body must be a JSON object" }, 400);
  }

  const { slot, installedModels = [], policy = {} } = body;
  const normalizedSlot = typeof slot === "string" ? slot.trim().toLowerCase() : "";

  if (!normalizedSlot || !ROUTING_SLOTS.includes(normalizedSlot)) {
    return jsonResponse(
      {
        ok: false,
        error: `Invalid or missing routing slot '${String(slot)}'. Expected one of: ${ROUTING_SLOTS.join(", ")}`,
      },
      400
    );
  }

  if (!Array.isArray(installedModels) || installedModels.some((item) => typeof item !== "string")) {
    return jsonResponse(
      {
        ok: false,
        error: "installedModels must be an array of model ID strings",
      },
      400
    );
  }

  if (policy === null || typeof policy !== "object" || Array.isArray(policy)) {
    return jsonResponse(
      {
        ok: false,
        error: "policy must be a JSON object",
      },
      400
    );
  }

  const decision = resolveModelRoute({
    slot: normalizedSlot,
    installedModels,
    policy,
  });

  return jsonResponse({ ok: true, decision }, 200);
}
