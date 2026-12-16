pub mod crdt;
pub mod model_routing;
pub mod offline_envelope;
pub mod search;
pub mod spatial_audio;

#[cfg(test)]
mod tests {
    use super::crdt::ZenCrdtDoc;
    use super::search::{HybridSearchIndex, SearchDocument};
    use super::spatial_audio::{compute_zen_spatial_audio, ListenerPose, SoundSourcePos};

    #[test]
    fn hybrid_rrf_search_ranks_cjk_and_vector_matches() {
        let docs = vec![
            SearchDocument {
                id: "DG-28".into(),
                kind: "site".into(),
                title: "那烂陀寺 M9 庭院".into(),
                subtitle: "Nalanda Mahavihara".into(),
                url: "/monastery/earth/sites/DG-28".into(),
                tags: "印度 考古 禅修".into(),
                summary: "古印度那烂陀大寺考古遗址与静室复原".into(),
                embedding: vec![0.9, 0.1, 0.0],
            },
            SearchDocument {
                id: "T01n0008".into(),
                kind: "canon".into(),
                title: "大堅固婆羅門緣起經".into(),
                subtitle: "宋 施護等譯".into(),
                url: "/canon/zh?unit=T01n0008".into(),
                tags: "大正藏 經".into(),
                summary: "大正藏首批核对经目".into(),
                embedding: vec![0.1, 0.9, 0.0],
            },
        ];
        let idx = HybridSearchIndex::build(docs);
        let hits = idx.search("那烂陀", None, Some(&[0.95, 0.05, 0.0]), 5);
        assert!(!hits.is_empty());
        assert_eq!(hits[0].id, "DG-28");
        assert!(hits[0].vector_score > 0.9);
    }

    #[test]
    fn yrs_crdt_merges_offline_zen_notes_without_conflict() {
        let a = ZenCrdtDoc::new();
        let b = ZenCrdtDoc::new();
        a.append_text("notes", "早课静坐二十分钟。");
        b.append_text("notes", "闻松风与远钟。");
        let upd_a = a.encode_state_as_update();
        let upd_b = b.encode_state_as_update();
        a.apply_update(&upd_b).unwrap();
        b.apply_update(&upd_a).unwrap();
        assert_eq!(a.read_text("notes"), b.read_text("notes"));
        assert!(a.read_text("notes").contains("早课静坐"));
        assert!(a.read_text("notes").contains("远钟"));
    }

    #[test]
    fn spatial_audio_respects_direction_and_silence_zone() {
        let listener = ListenerPose { x: 0.0, z: 0.0, yaw: 0.0 };
        let right = compute_zen_spatial_audio(listener, SoundSourcePos { x: 2.0, z: 0.0 }, 4.0, None);
        assert!(right.pan > 0.9);
        assert!(right.in_social_zone);
        assert!(!right.in_silence_zone);

        // Inside meditation hall silence zone -> social zone suppressed
        let silent = compute_zen_spatial_audio(
            listener,
            SoundSourcePos { x: 1.5, z: 0.0 },
            4.0,
            Some((0.0, 0.0, 3.0)),
        );
        assert!(silent.in_silence_zone);
        assert!(!silent.in_social_zone);
    }
}
