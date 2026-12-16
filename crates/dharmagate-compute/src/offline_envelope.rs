use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::model_routing::{
    RoutingDecision, TARGET_BLOCKED_INSTALL_REQUIRED, TARGET_CLOUD_AUTHORIZED,
    TARGET_DEGRADED_LOCAL, TARGET_LOCAL,
};

/// Ready-to-wire HTTP/IPC response envelope for local-first inference endpoints
/// such as `/api/ai/chat` and `/api/tts/speak`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct OfflineInferenceEnvelope {
    pub ok: bool,
    pub http_status: u16,
    pub status: String,
    pub target: String,
    pub model_id: String,
    pub reason_code: String,
    pub user_message: String,
    pub required_model_id: Option<String>,
    pub exfiltrates_to_cloud: bool,
    pub degraded: bool,
    pub fallback_payload: Option<Value>,
}

impl OfflineInferenceEnvelope {
    /// Adapt a `RoutingDecision` plus optional fallback payload (e.g. BM25 lexical
    /// evidence hits) into a consistent JSON response envelope.
    pub fn from_decision(
        decision: &RoutingDecision,
        fallback_payload: Option<Value>,
    ) -> Self {
        let (ok, http_status, status, degraded) = match decision.target.as_str() {
            TARGET_LOCAL => (true, 200, "ready", false),
            TARGET_DEGRADED_LOCAL => (true, 200, "degraded_local", true),
            TARGET_CLOUD_AUTHORIZED => (true, 200, "cloud_authorized", false),
            TARGET_BLOCKED_INSTALL_REQUIRED => (false, 503, "blocked_install_required", false),
            _ => (false, 503, "blocked_install_required", false),
        };

        Self {
            ok,
            http_status,
            status: status.to_string(),
            target: decision.target.clone(),
            model_id: decision.model_id.clone(),
            reason_code: decision.reason_code.clone(),
            user_message: decision.user_message.clone(),
            required_model_id: decision.required_model_id.clone(),
            exfiltrates_to_cloud: decision.exfiltrates_to_cloud,
            degraded,
            fallback_payload,
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::model_routing::{
        resolve_model_route, RoutingPolicy, RoutingSlot, LEXICAL_FALLBACK_MODEL_ID, MODEL_CHAT,
        MODEL_OCR, MODEL_TTS, REASON_CLOUD_EXPLICITLY_AUTHORIZED, REASON_DEGRADED_LEXICAL_ONLY,
        REASON_LOCAL_READY, REASON_MODEL_NOT_INSTALLED, REASON_OFFLINE_NO_CLOUD_EXFIL,
    };

    #[test]
    fn local_ready_chat_produces_200_non_degraded_envelope() {
        let installed = [MODEL_CHAT];
        let decision = resolve_model_route(
            RoutingSlot::Chat,
            &installed,
            &RoutingPolicy::strict_offline(),
        );
        let env = OfflineInferenceEnvelope::from_decision(&decision, None);

        assert!(env.ok);
        assert_eq!(env.http_status, 200);
        assert_eq!(env.status, "ready");
        assert_eq!(env.target, TARGET_LOCAL);
        assert_eq!(env.model_id, MODEL_CHAT);
        assert_eq!(env.reason_code, REASON_LOCAL_READY);
        assert_eq!(env.required_model_id, None);
        assert!(!env.exfiltrates_to_cloud);
        assert!(!env.degraded);
        assert_eq!(env.fallback_payload, None);
    }

    #[test]
    fn missing_chat_degrades_with_bm25_fallback_payload_and_zero_exfil() {
        let empty: [&str; 0] = [];
        let decision = resolve_model_route(
            RoutingSlot::Chat,
            &empty,
            &RoutingPolicy::strict_offline(),
        );
        let lexical_hits = json!({
            "mode": "bm25_lexical_evidence",
            "hits": [{ "id": "T01n0008", "title": "大堅固婆羅門緣起經" }]
        });
        let env = OfflineInferenceEnvelope::from_decision(&decision, Some(lexical_hits.clone()));

        assert!(env.ok);
        assert_eq!(env.http_status, 200);
        assert_eq!(env.status, "degraded_local");
        assert_eq!(env.target, TARGET_DEGRADED_LOCAL);
        assert_eq!(env.model_id, LEXICAL_FALLBACK_MODEL_ID);
        assert_eq!(env.reason_code, REASON_DEGRADED_LEXICAL_ONLY);
        assert_eq!(env.required_model_id.as_deref(), Some(MODEL_CHAT));
        assert!(!env.exfiltrates_to_cloud);
        assert!(env.degraded);
        assert_eq!(env.fallback_payload, Some(lexical_hits));
    }

    #[test]
    fn missing_tts_returns_503_blocked_install_required_envelope() {
        let empty: [&str; 0] = [];
        let permissive = RoutingPolicy {
            privacy_lock: false,
            allow_cloud_fallback: true,
            is_offline: false,
        };
        let decision = resolve_model_route(RoutingSlot::Tts, &empty, &permissive);
        let env = OfflineInferenceEnvelope::from_decision(&decision, None);

        assert!(!env.ok);
        assert_eq!(env.http_status, 503);
        assert_eq!(env.status, "blocked_install_required");
        assert_eq!(env.target, TARGET_BLOCKED_INSTALL_REQUIRED);
        assert_eq!(env.reason_code, REASON_MODEL_NOT_INSTALLED);
        assert_eq!(env.required_model_id.as_deref(), Some(MODEL_TTS));
        assert!(!env.exfiltrates_to_cloud);
        assert!(!env.degraded);
    }

    #[test]
    fn offline_blocked_non_degradable_slot_returns_503_no_cloud_exfil() {
        let empty: [&str; 0] = [];
        let policy = RoutingPolicy {
            privacy_lock: false,
            allow_cloud_fallback: true,
            is_offline: true,
        };
        let decision = resolve_model_route(RoutingSlot::Ocr, &empty, &policy);
        let env = OfflineInferenceEnvelope::from_decision(&decision, None);

        assert!(!env.ok);
        assert_eq!(env.http_status, 503);
        assert_eq!(env.reason_code, REASON_OFFLINE_NO_CLOUD_EXFIL);
        assert_eq!(env.required_model_id.as_deref(), Some(MODEL_OCR));
        assert!(!env.exfiltrates_to_cloud);
    }

    #[test]
    fn explicit_cloud_authorization_returns_200_cloud_authorized_envelope() {
        let empty: [&str; 0] = [];
        let policy = RoutingPolicy {
            privacy_lock: false,
            allow_cloud_fallback: true,
            is_offline: false,
        };
        let decision = resolve_model_route(RoutingSlot::Chat, &empty, &policy);
        let env = OfflineInferenceEnvelope::from_decision(&decision, None);

        assert!(env.ok);
        assert_eq!(env.http_status, 200);
        assert_eq!(env.status, "cloud_authorized");
        assert_eq!(env.reason_code, REASON_CLOUD_EXPLICITLY_AUTHORIZED);
        assert!(env.exfiltrates_to_cloud);
        assert!(!env.degraded);
    }
}
