/**
 * DharmaGate Capability Contract & Zero-Network Model Router Mirror
 *
 * Mirrors `crates/dharmagate-compute/src/model_routing.rs` so desktop (Tauri/Rust)
 * and web UI share identical offline capability guarantees, degradation reason codes,
 * and strict no-silent-cloud-exfiltration invariants.
 */

export const CAPABILITY_CONTRACT_VERSION = "1.0.0";

export const ROUTING_TARGETS = Object.freeze({
  LOCAL: "local",
  DEGRADED_LOCAL: "degraded_local",
  BLOCKED_INSTALL_REQUIRED: "blocked_install_required",
  CLOUD_AUTHORIZED: "cloud_authorized",
});

export const ROUTING_REASON_CODES = Object.freeze({
  LOCAL_READY: "LOCAL_READY",
  OFFLINE_NO_CLOUD_EXFIL: "OFFLINE_NO_CLOUD_EXFIL",
  DEGRADED_LEXICAL_ONLY: "DEGRADED_LEXICAL_ONLY",
  MODEL_NOT_INSTALLED: "MODEL_NOT_INSTALLED",
  PRIVACY_LOCK_BLOCKED: "PRIVACY_LOCK_BLOCKED",
  CLOUD_EXPLICITLY_AUTHORIZED: "CLOUD_EXPLICITLY_AUTHORIZED",
});

export const LEXICAL_FALLBACK_MODEL_ID = "bm25-lexical-evidence";

export const OFFLINE_MODEL_CATALOG = Object.freeze({
  chat: Object.freeze({
    slot: "chat",
    model_id: "qwen3.5-4b-q4",
    supports_lexical_degradation: true,
    strictly_local_only: false,
  }),
  embedding: Object.freeze({
    slot: "embedding",
    model_id: "qwen3-embedding-0.6b-q8",
    supports_lexical_degradation: true,
    strictly_local_only: false,
  }),
  tts: Object.freeze({
    slot: "tts",
    model_id: "qwen3-tts-0.6b-customvoice",
    supports_lexical_degradation: false,
    strictly_local_only: true,
  }),
  asr: Object.freeze({
    slot: "asr",
    model_id: "qwen3-asr-0.6b-int8",
    supports_lexical_degradation: false,
    strictly_local_only: false,
  }),
  ocr: Object.freeze({
    slot: "ocr",
    model_id: "pp-ocrv5-mobile",
    supports_lexical_degradation: false,
    strictly_local_only: false,
  }),
  vision_seg: Object.freeze({
    slot: "vision_seg",
    model_id: "u2netp",
    supports_lexical_degradation: false,
    strictly_local_only: false,
  }),
  image_gen: Object.freeze({
    slot: "image_gen",
    model_id: "flux2-klein-4b-q4",
    supports_lexical_degradation: false,
    strictly_local_only: false,
  }),
  depth: Object.freeze({
    slot: "depth",
    model_id: "depth-anything-v2-small",
    supports_lexical_degradation: false,
    strictly_local_only: false,
  }),
});

export const ROUTING_SLOTS = Object.freeze(Object.keys(OFFLINE_MODEL_CATALOG));

export const DEFAULT_ROUTING_POLICY = Object.freeze({
  privacy_lock: true,
  allow_cloud_fallback: false,
  is_offline: false,
});

/**
 * Capability matrix across desktop (Tauri + Rust compute) and browser runtimes.
 */
export const DHARMAGATE_CAPABILITIES = Object.freeze({
  canon: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "local-canon-store",
      notes: "Full offline Buddhist canon browsing, reading, and local annotations.",
    }),
    browser: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "web-canon-reader",
      notes: "Canon reading supported in browser with cached or bundled sutra units.",
    }),
  }),
  search: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "rust-bm25-vector-rrf",
      required_model_id: OFFLINE_MODEL_CATALOG.embedding.model_id,
      fallback: LEXICAL_FALLBACK_MODEL_ID,
      notes: "Hybrid CJK+Latin BM25 + Qwen3-Embedding vector RRF search; degrades explicitly to BM25 lexical evidence search if embedding model is absent.",
    }),
    browser: Object.freeze({
      status: "degraded",
      offline_ready: true,
      engine: "bm25-lexical-evidence",
      required_model_id: OFFLINE_MODEL_CATALOG.embedding.model_id,
      fallback: LEXICAL_FALLBACK_MODEL_ID,
      notes: "Lexical evidence search only in browser; local vector sidecar requires desktop.",
    }),
  }),
  practice: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "yrs-crdt-local",
      notes: "Offline meditation timers, chanting logs, and conflict-free Yrs CRDT practice notes.",
    }),
    browser: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "web-storage-practice",
      notes: "Practice timers and local browser persistence without native background audio lock.",
    }),
  }),
  media: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "rust-spatial-audio-and-local-vision",
      notes: "3D Zen spatial audio plus local ASR, OCR, segmentation, depth, and image generation sidecars.",
    }),
    browser: Object.freeze({
      status: "degraded",
      offline_ready: false,
      engine: "web-audio-only",
      notes: "Web Audio playback supported; native local OCR/ASR/vision model sidecars require desktop.",
    }),
  }),
  monastery: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "local-monastery-archive",
      notes: "Offline monastery archive, site metadata, and local 3D/spatial soundscape scenes.",
    }),
    browser: Object.freeze({
      status: "degraded",
      offline_ready: false,
      engine: "web-monastery-viewer",
      notes: "Monastery viewer works online in browser; full offline asset cache requires desktop.",
    }),
  }),
  ai_chat: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "local-qwen3.5-4b-q4",
      required_model_id: OFFLINE_MODEL_CATALOG.chat.model_id,
      fallback: LEXICAL_FALLBACK_MODEL_ID,
      notes: "Offline local LLM chat via qwen3.5-4b-q4; degrades explicitly to BM25 lexical evidence search when missing, never silently exfiltrating to cloud.",
    }),
    browser: Object.freeze({
      status: "degraded",
      offline_ready: true,
      engine: "bm25-lexical-evidence",
      required_model_id: OFFLINE_MODEL_CATALOG.chat.model_id,
      fallback: LEXICAL_FALLBACK_MODEL_ID,
      notes: "No local GGUF runtime in browser; degrades to lexical evidence search unless cloud is explicitly authorized while online and unlocked.",
    }),
  }),
  tts: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "local-qwen3-tts",
      required_model_id: OFFLINE_MODEL_CATALOG.tts.model_id,
      fallback: null,
      notes: "Strictly local Qwen3-TTS (qwen3-tts-0.6b-customvoice); blocks with install prompt if missing and never falls back to cloud or OS say.",
    }),
    browser: Object.freeze({
      status: "unsupported",
      offline_ready: false,
      engine: "none",
      required_model_id: OFFLINE_MODEL_CATALOG.tts.model_id,
      fallback: null,
      notes: "Local Qwen3-TTS runtime is desktop-only; browser never silently falls back to cloud TTS or OS say.",
    }),
  }),
  lancedb_memory: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: true,
      engine: "embedded-lancedb",
      required_model_id: OFFLINE_MODEL_CATALOG.embedding.model_id,
      notes: "Embedded local LanceDB vector memory store on disk.",
    }),
    browser: Object.freeze({
      status: "unsupported",
      offline_ready: false,
      engine: "none",
      required_model_id: OFFLINE_MODEL_CATALOG.embedding.model_id,
      notes: "Embedded LanceDB vector memory requires the desktop runtime.",
    }),
  }),
  updater: Object.freeze({
    desktop: Object.freeze({
      status: "full",
      offline_ready: false,
      engine: "tauri-signed-updater",
      notes: "Signed native desktop app updates via Tauri updater.",
    }),
    browser: Object.freeze({
      status: "unsupported",
      offline_ready: false,
      engine: "web-origin-reload",
      notes: "Browser runtime updates automatically on reload; native updater is desktop-only.",
    }),
  }),
});

/**
 * Return the capability snapshot for a specific runtime ("desktop" | "browser").
 */
export function getCapabilitiesForRuntime(runtime) {
  if (runtime !== "desktop" && runtime !== "browser") {
    throw new Error(`Unsupported DharmaGate runtime: ${String(runtime)}`);
  }
  const snapshot = {};
  for (const [domain, modes] of Object.entries(DHARMAGATE_CAPABILITIES)) {
    snapshot[domain] = modes[runtime];
  }
  return Object.freeze(snapshot);
}

/**
 * Deterministically resolve the execution route for a model slot with zero network I/O.
 *
 * Accepts either:
 *   resolveModelRoute(slot, installedModels, policy)
 * or:
 *   resolveModelRoute({ slot, installedModels, policy })
 */
export function resolveModelRoute(slotOrOptions, installedModelsArg = [], policyArg = {}) {
  let slot;
  let installedModels;
  let rawPolicy;

  if (slotOrOptions && typeof slotOrOptions === "object") {
    slot = slotOrOptions.slot;
    installedModels = slotOrOptions.installedModels ?? slotOrOptions.installed_models ?? [];
    rawPolicy = slotOrOptions.policy ?? {};
  } else {
    slot = slotOrOptions;
    installedModels = installedModelsArg ?? [];
    rawPolicy = policyArg ?? {};
  }

  const catalogEntry = OFFLINE_MODEL_CATALOG[slot];
  if (!catalogEntry) {
    throw new Error(`Unknown DharmaGate routing slot: ${String(slot)}`);
  }

  const policy = {
    privacy_lock:
      rawPolicy.privacy_lock !== undefined
        ? Boolean(rawPolicy.privacy_lock)
        : DEFAULT_ROUTING_POLICY.privacy_lock,
    allow_cloud_fallback:
      rawPolicy.allow_cloud_fallback !== undefined
        ? Boolean(rawPolicy.allow_cloud_fallback)
        : DEFAULT_ROUTING_POLICY.allow_cloud_fallback,
    is_offline:
      rawPolicy.is_offline !== undefined
        ? Boolean(rawPolicy.is_offline)
        : DEFAULT_ROUTING_POLICY.is_offline,
  };

  const requiredModel = catalogEntry.model_id;
  const installedSet = new Set(
    Array.from(installedModels, (item) => String(item).trim())
  );

  if (installedSet.has(requiredModel)) {
    return Object.freeze({
      target: ROUTING_TARGETS.LOCAL,
      model_id: requiredModel,
      reason_code: ROUTING_REASON_CODES.LOCAL_READY,
      user_message: `Local model '${requiredModel}' is installed and ready for offline ${slot} execution.`,
      required_model_id: null,
      exfiltrates_to_cloud: false,
    });
  }

  // TTS strictly requires local Qwen3-TTS; never fall back to cloud or OS `say`.
  if (catalogEntry.strictly_local_only) {
    return Object.freeze({
      target: ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED,
      model_id: requiredModel,
      reason_code: ROUTING_REASON_CODES.MODEL_NOT_INSTALLED,
      user_message: `Local TTS model '${requiredModel}' is not installed. Install it to enable offline voice synthesis; DharmaGate will not fall back to cloud TTS or OS 'say'.`,
      required_model_id: requiredModel,
      exfiltrates_to_cloud: false,
    });
  }

  // Explicit cloud authorization only when online, privacy_lock=false, and allow_cloud_fallback=true.
  const permitsCloudFallback =
    !policy.is_offline && !policy.privacy_lock && policy.allow_cloud_fallback;

  if (permitsCloudFallback) {
    return Object.freeze({
      target: ROUTING_TARGETS.CLOUD_AUTHORIZED,
      model_id: `cloud:${requiredModel}`,
      reason_code: ROUTING_REASON_CODES.CLOUD_EXPLICITLY_AUTHORIZED,
      user_message: `Local model '${requiredModel}' is not installed. Cloud fallback is explicitly authorized while online with privacy lock disabled.`,
      required_model_id: requiredModel,
      exfiltrates_to_cloud: true,
    });
  }

  // Chat and Embedding degrade explicitly to BM25 lexical evidence search when local model is absent.
  if (catalogEntry.supports_lexical_degradation) {
    return Object.freeze({
      target: ROUTING_TARGETS.DEGRADED_LOCAL,
      model_id: LEXICAL_FALLBACK_MODEL_ID,
      reason_code: ROUTING_REASON_CODES.DEGRADED_LEXICAL_ONLY,
      user_message: `Local model '${requiredModel}' is unavailable. Degraded to offline BM25 lexical evidence search with zero cloud exfiltration. Install '${requiredModel}' for full local ${slot} capability.`,
      required_model_id: requiredModel,
      exfiltrates_to_cloud: false,
    });
  }

  let reasonCode = ROUTING_REASON_CODES.MODEL_NOT_INSTALLED;
  let userMessage = `Local model '${requiredModel}' is not installed. Install it to enable offline ${slot} support.`;

  if (policy.is_offline && policy.allow_cloud_fallback) {
    reasonCode = ROUTING_REASON_CODES.OFFLINE_NO_CLOUD_EXFIL;
    userMessage = `Offline mode is active: cloud fallback is blocked to prevent exfiltration. Install local model '${requiredModel}' for ${slot} support.`;
  } else if (policy.privacy_lock && policy.allow_cloud_fallback) {
    reasonCode = ROUTING_REASON_CODES.PRIVACY_LOCK_BLOCKED;
    userMessage = `Privacy lock is enabled: cloud fallback is blocked. Install local model '${requiredModel}' for offline ${slot} support.`;
  }

  return Object.freeze({
    target: ROUTING_TARGETS.BLOCKED_INSTALL_REQUIRED,
    model_id: requiredModel,
    reason_code: reasonCode,
    user_message: userMessage,
    required_model_id: requiredModel,
    exfiltrates_to_cloud: false,
  });
}
