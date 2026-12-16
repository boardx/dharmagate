use serde::{Deserialize, Serialize};

pub const TARGET_LOCAL: &str = "local";
pub const TARGET_DEGRADED_LOCAL: &str = "degraded_local";
pub const TARGET_BLOCKED_INSTALL_REQUIRED: &str = "blocked_install_required";
pub const TARGET_CLOUD_AUTHORIZED: &str = "cloud_authorized";

pub const REASON_LOCAL_READY: &str = "LOCAL_READY";
pub const REASON_OFFLINE_NO_CLOUD_EXFIL: &str = "OFFLINE_NO_CLOUD_EXFIL";
pub const REASON_DEGRADED_LEXICAL_ONLY: &str = "DEGRADED_LEXICAL_ONLY";
pub const REASON_MODEL_NOT_INSTALLED: &str = "MODEL_NOT_INSTALLED";
pub const REASON_PRIVACY_LOCK_BLOCKED: &str = "PRIVACY_LOCK_BLOCKED";
pub const REASON_CLOUD_EXPLICITLY_AUTHORIZED: &str = "CLOUD_EXPLICITLY_AUTHORIZED";

pub const LEXICAL_FALLBACK_MODEL_ID: &str = "bm25-lexical-evidence";

pub const MODEL_CHAT: &str = "qwen3.5-4b-q4";
pub const MODEL_EMBEDDING: &str = "qwen3-embedding-0.6b-q8";
pub const MODEL_TTS: &str = "qwen3-tts-0.6b-customvoice";
pub const MODEL_ASR: &str = "qwen3-asr-0.6b-int8";
pub const MODEL_OCR: &str = "pp-ocrv5-mobile";
pub const MODEL_VISION_SEG: &str = "u2netp";
pub const MODEL_IMAGE_GEN: &str = "flux2-klein-4b-q4";
pub const MODEL_DEPTH: &str = "depth-anything-v2-small";

/// Logical inference slots in DharmaGate's 8-model offline catalog.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RoutingSlot {
    Chat,
    Embedding,
    Tts,
    Asr,
    Ocr,
    VisionSeg,
    ImageGen,
    Depth,
}

/// Static catalog metadata for a single offline model slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct ModelCatalogEntry {
    pub slot: RoutingSlot,
    pub model_id: &'static str,
    pub supports_lexical_degradation: bool,
    pub strictly_local_only: bool,
}

/// Canonical 8-model offline catalog for DharmaGate.
pub const OFFLINE_MODEL_CATALOG: [ModelCatalogEntry; 8] = [
    ModelCatalogEntry {
        slot: RoutingSlot::Chat,
        model_id: MODEL_CHAT,
        supports_lexical_degradation: true,
        strictly_local_only: false,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::Embedding,
        model_id: MODEL_EMBEDDING,
        supports_lexical_degradation: true,
        strictly_local_only: false,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::Tts,
        model_id: MODEL_TTS,
        supports_lexical_degradation: false,
        strictly_local_only: true,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::Asr,
        model_id: MODEL_ASR,
        supports_lexical_degradation: false,
        strictly_local_only: false,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::Ocr,
        model_id: MODEL_OCR,
        supports_lexical_degradation: false,
        strictly_local_only: false,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::VisionSeg,
        model_id: MODEL_VISION_SEG,
        supports_lexical_degradation: false,
        strictly_local_only: false,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::ImageGen,
        model_id: MODEL_IMAGE_GEN,
        supports_lexical_degradation: false,
        strictly_local_only: false,
    },
    ModelCatalogEntry {
        slot: RoutingSlot::Depth,
        model_id: MODEL_DEPTH,
        supports_lexical_degradation: false,
        strictly_local_only: false,
    },
];

impl RoutingSlot {
    pub const ALL: [RoutingSlot; 8] = [
        RoutingSlot::Chat,
        RoutingSlot::Embedding,
        RoutingSlot::Tts,
        RoutingSlot::Asr,
        RoutingSlot::Ocr,
        RoutingSlot::VisionSeg,
        RoutingSlot::ImageGen,
        RoutingSlot::Depth,
    ];

    pub const fn default_model_id(self) -> &'static str {
        match self {
            RoutingSlot::Chat => MODEL_CHAT,
            RoutingSlot::Embedding => MODEL_EMBEDDING,
            RoutingSlot::Tts => MODEL_TTS,
            RoutingSlot::Asr => MODEL_ASR,
            RoutingSlot::Ocr => MODEL_OCR,
            RoutingSlot::VisionSeg => MODEL_VISION_SEG,
            RoutingSlot::ImageGen => MODEL_IMAGE_GEN,
            RoutingSlot::Depth => MODEL_DEPTH,
        }
    }

    pub const fn as_str(self) -> &'static str {
        match self {
            RoutingSlot::Chat => "chat",
            RoutingSlot::Embedding => "embedding",
            RoutingSlot::Tts => "tts",
            RoutingSlot::Asr => "asr",
            RoutingSlot::Ocr => "ocr",
            RoutingSlot::VisionSeg => "vision_seg",
            RoutingSlot::ImageGen => "image_gen",
            RoutingSlot::Depth => "depth",
        }
    }

    pub const fn supports_lexical_degradation(self) -> bool {
        matches!(self, RoutingSlot::Chat | RoutingSlot::Embedding)
    }

    pub const fn is_strictly_local_only(self) -> bool {
        matches!(self, RoutingSlot::Tts)
    }
}

/// Policy controlling offline privacy and cloud fallback authorization.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoutingPolicy {
    pub privacy_lock: bool,
    pub allow_cloud_fallback: bool,
    pub is_offline: bool,
}

impl Default for RoutingPolicy {
    fn default() -> Self {
        Self {
            privacy_lock: true,
            allow_cloud_fallback: false,
            is_offline: false,
        }
    }
}

impl RoutingPolicy {
    pub const fn strict_offline() -> Self {
        Self {
            privacy_lock: true,
            allow_cloud_fallback: false,
            is_offline: true,
        }
    }

    /// Cloud exfiltration is only permissible when online, privacy lock is explicitly
    /// disengaged, and cloud fallback has been explicitly authorized.
    pub const fn permits_cloud_fallback(&self) -> bool {
        !self.is_offline && !self.privacy_lock && self.allow_cloud_fallback
    }
}

/// Deterministic, auditable routing outcome for a model inference request.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoutingDecision {
    pub target: String,
    pub model_id: String,
    pub reason_code: String,
    pub user_message: String,
    pub required_model_id: Option<String>,
    pub exfiltrates_to_cloud: bool,
}

/// Deterministically resolve the execution route for `slot` with zero network I/O.
///
/// Invariants:
/// 1. When `policy.is_offline || policy.privacy_lock || !policy.allow_cloud_fallback`,
///    `exfiltrates_to_cloud` is ALWAYS `false`.
/// 2. When `slot == RoutingSlot::Tts` and `qwen3-tts-0.6b-customvoice` is not installed,
///    returns `blocked_install_required` (`MODEL_NOT_INSTALLED`) and never falls back to
///    cloud or OS `say`.
/// 3. When `slot == RoutingSlot::Chat` or `RoutingSlot::Embedding` is missing locally and
///    cloud fallback is not authorized, degrades explicitly to `degraded_local`
///    (`DEGRADED_LEXICAL_ONLY`, BM25 lexical evidence search).
pub fn resolve_model_route<S: AsRef<str>>(
    slot: RoutingSlot,
    installed_models: &[S],
    policy: &RoutingPolicy,
) -> RoutingDecision {
    let required_model = slot.default_model_id();
    let is_installed = installed_models
        .iter()
        .any(|m| m.as_ref().trim() == required_model);

    if is_installed {
        return RoutingDecision {
            target: TARGET_LOCAL.to_string(),
            model_id: required_model.to_string(),
            reason_code: REASON_LOCAL_READY.to_string(),
            user_message: format!(
                "Local model '{required_model}' is installed and ready for offline {} execution.",
                slot.as_str()
            ),
            required_model_id: None,
            exfiltrates_to_cloud: false,
        };
    }

    // TTS strictly requires local Qwen3-TTS; never fall back to cloud or OS `say`.
    if slot.is_strictly_local_only() {
        return RoutingDecision {
            target: TARGET_BLOCKED_INSTALL_REQUIRED.to_string(),
            model_id: required_model.to_string(),
            reason_code: REASON_MODEL_NOT_INSTALLED.to_string(),
            user_message: format!(
                "Local TTS model '{required_model}' is not installed. Install it to enable offline voice synthesis; DharmaGate will not fall back to cloud TTS or OS 'say'."
            ),
            required_model_id: Some(required_model.to_string()),
            exfiltrates_to_cloud: false,
        };
    }

    // Explicit cloud authorization only when online, privacy_lock=false, and allow_cloud_fallback=true.
    if policy.permits_cloud_fallback() {
        return RoutingDecision {
            target: TARGET_CLOUD_AUTHORIZED.to_string(),
            model_id: format!("cloud:{required_model}"),
            reason_code: REASON_CLOUD_EXPLICITLY_AUTHORIZED.to_string(),
            user_message: format!(
                "Local model '{required_model}' is not installed. Cloud fallback is explicitly authorized while online with privacy lock disabled."
            ),
            required_model_id: Some(required_model.to_string()),
            exfiltrates_to_cloud: true,
        };
    }

    // Chat and Embedding degrade explicitly to BM25 lexical evidence search when local model is absent.
    if slot.supports_lexical_degradation() {
        return RoutingDecision {
            target: TARGET_DEGRADED_LOCAL.to_string(),
            model_id: LEXICAL_FALLBACK_MODEL_ID.to_string(),
            reason_code: REASON_DEGRADED_LEXICAL_ONLY.to_string(),
            user_message: format!(
                "Local model '{required_model}' is unavailable. Degraded to offline BM25 lexical evidence search with zero cloud exfiltration. Install '{required_model}' for full local {} capability.",
                slot.as_str()
            ),
            required_model_id: Some(required_model.to_string()),
            exfiltrates_to_cloud: false,
        };
    }

    // Non-degradable local slots when cloud fallback is disallowed or blocked by offline/privacy policy.
    let (reason_code, user_message) = if policy.is_offline && policy.allow_cloud_fallback {
        (
            REASON_OFFLINE_NO_CLOUD_EXFIL,
            format!(
                "Offline mode is active: cloud fallback is blocked to prevent exfiltration. Install local model '{required_model}' for {} support.",
                slot.as_str()
            ),
        )
    } else if policy.privacy_lock && policy.allow_cloud_fallback {
        (
            REASON_PRIVACY_LOCK_BLOCKED,
            format!(
                "Privacy lock is enabled: cloud fallback is blocked. Install local model '{required_model}' for offline {} support.",
                slot.as_str()
            ),
        )
    } else {
        (
            REASON_MODEL_NOT_INSTALLED,
            format!(
                "Local model '{required_model}' is not installed. Install it to enable offline {} support.",
                slot.as_str()
            ),
        )
    };

    RoutingDecision {
        target: TARGET_BLOCKED_INSTALL_REQUIRED.to_string(),
        model_id: required_model.to_string(),
        reason_code: reason_code.to_string(),
        user_message,
        required_model_id: Some(required_model.to_string()),
        exfiltrates_to_cloud: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_contains_exact_eight_offline_models() {
        assert_eq!(OFFLINE_MODEL_CATALOG.len(), 8);
        assert_eq!(RoutingSlot::Chat.default_model_id(), "qwen3.5-4b-q4");
        assert_eq!(
            RoutingSlot::Embedding.default_model_id(),
            "qwen3-embedding-0.6b-q8"
        );
        assert_eq!(
            RoutingSlot::Tts.default_model_id(),
            "qwen3-tts-0.6b-customvoice"
        );
        assert_eq!(RoutingSlot::Asr.default_model_id(), "qwen3-asr-0.6b-int8");
        assert_eq!(RoutingSlot::Ocr.default_model_id(), "pp-ocrv5-mobile");
        assert_eq!(RoutingSlot::VisionSeg.default_model_id(), "u2netp");
        assert_eq!(RoutingSlot::ImageGen.default_model_id(), "flux2-klein-4b-q4");
        assert_eq!(
            RoutingSlot::Depth.default_model_id(),
            "depth-anything-v2-small"
        );
    }

    #[test]
    fn default_policy_enables_privacy_lock_and_disables_cloud_fallback() {
        let policy = RoutingPolicy::default();
        assert!(policy.privacy_lock);
        assert!(!policy.allow_cloud_fallback);
        assert!(!policy.is_offline);
        assert!(!policy.permits_cloud_fallback());
    }

    #[test]
    fn installed_local_model_always_routes_locally_without_exfiltration() {
        let installed: Vec<&str> = RoutingSlot::ALL
            .iter()
            .map(|s| s.default_model_id())
            .collect();

        for &slot in &RoutingSlot::ALL {
            for is_offline in [false, true] {
                for privacy_lock in [false, true] {
                    for allow_cloud_fallback in [false, true] {
                        let policy = RoutingPolicy {
                            privacy_lock,
                            allow_cloud_fallback,
                            is_offline,
                        };
                        let decision = resolve_model_route(slot, &installed, &policy);
                        assert_eq!(decision.target, TARGET_LOCAL);
                        assert_eq!(decision.model_id, slot.default_model_id());
                        assert_eq!(decision.reason_code, REASON_LOCAL_READY);
                        assert_eq!(decision.required_model_id, None);
                        assert!(!decision.exfiltrates_to_cloud);
                    }
                }
            }
        }
    }

    #[test]
    fn invariant_no_cloud_exfiltration_when_offline_privacy_locked_or_cloud_disabled() {
        let empty: [&str; 0] = [];
        for &slot in &RoutingSlot::ALL {
            for is_offline in [false, true] {
                for privacy_lock in [false, true] {
                    for allow_cloud_fallback in [false, true] {
                        let policy = RoutingPolicy {
                            privacy_lock,
                            allow_cloud_fallback,
                            is_offline,
                        };
                        let decision = resolve_model_route(slot, &empty, &policy);
                        if is_offline || privacy_lock || !allow_cloud_fallback {
                            assert!(
                                !decision.exfiltrates_to_cloud,
                                "slot={slot:?} policy={policy:?} leaked to cloud: {decision:?}"
                            );
                            assert_ne!(decision.target, TARGET_CLOUD_AUTHORIZED);
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn chat_and_embedding_degrade_to_lexical_evidence_search_when_missing() {
        let empty: [&str; 0] = [];
        let policy = RoutingPolicy::default();

        for (slot, expected_model) in [
            (RoutingSlot::Chat, MODEL_CHAT),
            (RoutingSlot::Embedding, MODEL_EMBEDDING),
        ] {
            let decision = resolve_model_route(slot, &empty, &policy);
            assert_eq!(decision.target, TARGET_DEGRADED_LOCAL);
            assert_eq!(decision.model_id, LEXICAL_FALLBACK_MODEL_ID);
            assert_eq!(decision.reason_code, REASON_DEGRADED_LEXICAL_ONLY);
            assert_eq!(
                decision.required_model_id.as_deref(),
                Some(expected_model)
            );
            assert!(!decision.exfiltrates_to_cloud);
            assert!(decision.user_message.contains("BM25"));
            assert!(decision.user_message.contains(expected_model));
        }
    }

    #[test]
    fn tts_never_falls_back_to_cloud_or_os_say_when_missing() {
        let empty: [&str; 0] = [];
        for is_offline in [false, true] {
            for privacy_lock in [false, true] {
                for allow_cloud_fallback in [false, true] {
                    let policy = RoutingPolicy {
                        privacy_lock,
                        allow_cloud_fallback,
                        is_offline,
                    };
                    let decision = resolve_model_route(RoutingSlot::Tts, &empty, &policy);
                    assert_eq!(decision.target, TARGET_BLOCKED_INSTALL_REQUIRED);
                    assert_eq!(decision.reason_code, REASON_MODEL_NOT_INSTALLED);
                    assert_eq!(
                        decision.required_model_id.as_deref(),
                        Some("qwen3-tts-0.6b-customvoice")
                    );
                    assert!(!decision.exfiltrates_to_cloud);
                }
            }
        }
    }

    #[test]
    fn non_degradable_slots_report_exact_block_reason_codes() {
        let empty: [&str; 0] = [];

        // Offline + cloud fallback requested -> OFFLINE_NO_CLOUD_EXFIL
        let offline_policy = RoutingPolicy {
            privacy_lock: false,
            allow_cloud_fallback: true,
            is_offline: true,
        };
        let d_offline = resolve_model_route(RoutingSlot::Ocr, &empty, &offline_policy);
        assert_eq!(d_offline.target, TARGET_BLOCKED_INSTALL_REQUIRED);
        assert_eq!(d_offline.reason_code, REASON_OFFLINE_NO_CLOUD_EXFIL);
        assert_eq!(d_offline.required_model_id.as_deref(), Some(MODEL_OCR));
        assert!(!d_offline.exfiltrates_to_cloud);

        // Online + privacy lock + cloud fallback requested -> PRIVACY_LOCK_BLOCKED
        let privacy_policy = RoutingPolicy {
            privacy_lock: true,
            allow_cloud_fallback: true,
            is_offline: false,
        };
        let d_privacy = resolve_model_route(RoutingSlot::Asr, &empty, &privacy_policy);
        assert_eq!(d_privacy.target, TARGET_BLOCKED_INSTALL_REQUIRED);
        assert_eq!(d_privacy.reason_code, REASON_PRIVACY_LOCK_BLOCKED);
        assert_eq!(d_privacy.required_model_id.as_deref(), Some(MODEL_ASR));
        assert!(!d_privacy.exfiltrates_to_cloud);

        // Online + cloud fallback disabled -> MODEL_NOT_INSTALLED
        let default_policy = RoutingPolicy::default();
        let d_missing = resolve_model_route(RoutingSlot::Depth, &empty, &default_policy);
        assert_eq!(d_missing.target, TARGET_BLOCKED_INSTALL_REQUIRED);
        assert_eq!(d_missing.reason_code, REASON_MODEL_NOT_INSTALLED);
        assert_eq!(d_missing.required_model_id.as_deref(), Some(MODEL_DEPTH));
        assert!(!d_missing.exfiltrates_to_cloud);
    }

    #[test]
    fn explicit_cloud_authorization_requires_online_unlocked_and_opted_in() {
        let empty: [&str; 0] = [];
        let authorized_policy = RoutingPolicy {
            privacy_lock: false,
            allow_cloud_fallback: true,
            is_offline: false,
        };

        for slot in [
            RoutingSlot::Chat,
            RoutingSlot::Embedding,
            RoutingSlot::Asr,
            RoutingSlot::Ocr,
            RoutingSlot::VisionSeg,
            RoutingSlot::ImageGen,
            RoutingSlot::Depth,
        ] {
            let decision = resolve_model_route(slot, &empty, &authorized_policy);
            assert_eq!(decision.target, TARGET_CLOUD_AUTHORIZED);
            assert_eq!(decision.reason_code, REASON_CLOUD_EXPLICITLY_AUTHORIZED);
            assert_eq!(
                decision.required_model_id.as_deref(),
                Some(slot.default_model_id())
            );
            assert!(decision.exfiltrates_to_cloud);
        }
    }

    #[test]
    fn routing_decision_serializes_with_expected_schema() {
        let empty: [&str; 0] = [];
        let decision = resolve_model_route(RoutingSlot::Chat, &empty, &RoutingPolicy::default());
        let json = serde_json::to_value(&decision).expect("serialize RoutingDecision");
        assert_eq!(json["target"], "degraded_local");
        assert_eq!(json["model_id"], "bm25-lexical-evidence");
        assert_eq!(json["reason_code"], "DEGRADED_LEXICAL_ONLY");
        assert_eq!(json["required_model_id"], "qwen3.5-4b-q4");
        assert_eq!(json["exfiltrates_to_cloud"], false);
    }
}
