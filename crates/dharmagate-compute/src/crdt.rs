use thiserror::Error;
use yrs::updates::decoder::Decode;
use yrs::{Doc, GetString, ReadTxn, StateVector, Text, Transact, Update};

#[derive(Debug, Error)]
pub enum CrdtError {
    #[error("invalid yrs update payload: {0}")]
    Decode(String),
}

/// Offline-first CRDT document backed by Yrs (Yjs-compatible) for study notes & 3D Zen courtyard layout sync.
pub struct ZenCrdtDoc {
    doc: Doc,
}

impl Default for ZenCrdtDoc {
    fn default() -> Self {
        Self::new()
    }
}

impl ZenCrdtDoc {
    pub fn new() -> Self {
        Self { doc: Doc::new() }
    }

    pub fn append_text(&self, field: &str, content: &str) {
        let text = self.doc.get_or_insert_text(field);
        let mut txn = self.doc.transact_mut();
        let len = text.len(&txn);
        text.insert(&mut txn, len, content);
    }

    pub fn read_text(&self, field: &str) -> String {
        let text = self.doc.get_or_insert_text(field);
        let txn = self.doc.transact();
        text.get_string(&txn)
    }

    pub fn encode_state_as_update(&self) -> Vec<u8> {
        let txn = self.doc.transact();
        txn.encode_state_as_update_v1(&StateVector::default())
    }

    pub fn apply_update(&self, bytes: &[u8]) -> Result<(), CrdtError> {
        let update = Update::decode_v1(bytes).map_err(|e| CrdtError::Decode(e.to_string()))?;
        let mut txn = self.doc.transact_mut();
        txn.apply_update(update)
            .map_err(|e| CrdtError::Decode(e.to_string()))?;
        Ok(())
    }
}
