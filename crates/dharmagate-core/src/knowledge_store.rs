use dharmagate_compute::search::{HybridSearchIndex, SearchDocument, SearchHit};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

const SCHEMA_VERSION: i64 = 2;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PracticeSession {
    pub id: i64,
    pub mode: String,
    pub title: String,
    pub duration_sec: i64,
    pub count: i64,
    pub note: String,
    pub started_at: String,
    pub completed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewSessionInput {
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default)]
    pub title: String,
    #[serde(default, alias = "durationSec")]
    pub duration_sec: i64,
    #[serde(default)]
    pub count: i64,
    #[serde(default)]
    pub note: String,
}

fn default_mode() -> String {
    "timer".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudyNote {
    pub id: i64,
    pub ref_type: String,
    pub ref_id: String,
    pub ref_title: String,
    pub content: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewNoteInput {
    #[serde(default = "default_ref_type", alias = "refType")]
    pub ref_type: String,
    #[serde(default, alias = "refId")]
    pub ref_id: String,
    #[serde(default, alias = "refTitle")]
    pub ref_title: String,
    pub content: String,
}

fn default_ref_type() -> String {
    "general".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalSummary {
    pub schema_version: i64,
    pub sessions: i64,
    pub total_minutes: i64,
    pub total_chants: i64,
    pub bookmarks: i64,
    pub notes: i64,
    pub visited_sites: i64,
    pub catalogue_counts: HashMap<String, i64>,
}

pub struct KnowledgeStore {
    conn: Mutex<Connection>,
    index: Mutex<HybridSearchIndex>,
}

impl KnowledgeStore {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let conn = Connection::open(path).map_err(|e| e.to_string())?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;")
            .map_err(|e| e.to_string())?;
        Self::init_with_conn(conn)
    }

    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        Self::init_with_conn(conn)
    }

    fn init_with_conn(conn: Connection) -> Result<Self, String> {
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS practice_sessions (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              mode TEXT NOT NULL CHECK (mode IN ('timer','chant','sound','reading')),
              title TEXT NOT NULL DEFAULT '',
              duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
              count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
              note TEXT NOT NULL DEFAULT '',
              started_at TEXT NOT NULL,
              completed_at TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS bookmarks (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              kind TEXT NOT NULL CHECK (kind IN ('site','film','video','canon','page')),
              target_id TEXT NOT NULL,
              title TEXT NOT NULL,
              url TEXT NOT NULL,
              tags TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              UNIQUE(kind, target_id)
            );
            CREATE TABLE IF NOT EXISTS study_notes (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              ref_type TEXT NOT NULL DEFAULT 'general',
              ref_id TEXT NOT NULL DEFAULT '',
              ref_title TEXT NOT NULL DEFAULT '',
              content TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS site_visits (
              site_id TEXT PRIMARY KEY,
              site_name TEXT NOT NULL DEFAULT '',
              visit_count INTEGER NOT NULL DEFAULT 1,
              last_route TEXT NOT NULL DEFAULT '',
              last_visited_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS user_prefs (
              key TEXT PRIMARY KEY,
              value_json TEXT NOT NULL,
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS reading_progress (
              item_id TEXT PRIMARY KEY,
              kind TEXT NOT NULL DEFAULT 'canon',
              title TEXT NOT NULL DEFAULT '',
              progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
              last_locator TEXT NOT NULL DEFAULT '',
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS local_catalogue (
              id TEXT PRIMARY KEY,
              kind TEXT NOT NULL CHECK (kind IN ('site','film','video','canon','master','research')),
              title TEXT NOT NULL,
              subtitle TEXT NOT NULL DEFAULT '',
              url TEXT NOT NULL,
              tags TEXT NOT NULL DEFAULT '',
              summary TEXT NOT NULL DEFAULT ''
            );
            ",
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT OR REPLACE INTO schema_meta(key, value) VALUES ('version', ?1)",
            params![SCHEMA_VERSION.to_string()],
        )
        .map_err(|e| e.to_string())?;

        let store = Self {
            conn: Mutex::new(conn),
            index: Mutex::new(HybridSearchIndex::build(Vec::new())),
        };
        store.rebuild_search_index()?;
        Ok(store)
    }

    pub fn seed_catalogue(&self, docs: &[SearchDocument]) -> Result<usize, String> {
        {
            let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            {
                let mut stmt = tx
                    .prepare(
                        "INSERT INTO local_catalogue(id, kind, title, subtitle, url, tags, summary)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                         ON CONFLICT(id) DO UPDATE SET
                           title=excluded.title, subtitle=excluded.subtitle,
                           url=excluded.url, tags=excluded.tags, summary=excluded.summary",
                    )
                    .map_err(|e| e.to_string())?;
                for d in docs {
                    stmt.execute(params![
                        d.id, d.kind, d.title, d.subtitle, d.url, d.tags, d.summary
                    ])
                    .map_err(|e| e.to_string())?;
                }
            }
            tx.commit().map_err(|e| e.to_string())?;
        }
        self.rebuild_search_index()?;
        Ok(docs.len())
    }

    pub fn rebuild_search_index(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, kind, title, subtitle, url, tags, summary FROM local_catalogue")
            .map_err(|e| e.to_string())?;
        let docs = stmt
            .query_map([], |row| {
                Ok(SearchDocument {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    title: row.get(2)?,
                    subtitle: row.get(3)?,
                    url: row.get(4)?,
                    tags: row.get(5)?,
                    summary: row.get(6)?,
                    embedding: Vec::new(),
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect::<Vec<_>>();
        drop(stmt);
        drop(conn);
        let mut idx = self.index.lock().map_err(|e| e.to_string())?;
        *idx = HybridSearchIndex::build(docs);
        Ok(())
    }

    pub fn hybrid_search(&self, query: &str, kind: Option<&str>, limit: usize) -> Result<Vec<SearchHit>, String> {
        let idx = self.index.lock().map_err(|e| e.to_string())?;
        Ok(idx.search(query, kind, None, limit))
    }

    pub fn add_session(&self, input: NewSessionInput) -> Result<PracticeSession, String> {
        if !matches!(input.mode.as_str(), "timer" | "chant" | "sound" | "reading") {
            return Err("invalid session mode".into());
        }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO practice_sessions(mode, title, duration_sec, count, note, started_at, completed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'), datetime('now'))",
            params![
                input.mode,
                input.title,
                input.duration_sec.max(0),
                input.count.max(0),
                input.note
            ],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, mode, title, duration_sec, count, note, started_at, completed_at FROM practice_sessions WHERE id=?1",
            params![id],
            |row| {
                Ok(PracticeSession {
                    id: row.get(0)?,
                    mode: row.get(1)?,
                    title: row.get(2)?,
                    duration_sec: row.get(3)?,
                    count: row.get(4)?,
                    note: row.get(5)?,
                    started_at: row.get(6)?,
                    completed_at: row.get(7)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_sessions(&self, limit: usize) -> Result<Vec<PracticeSession>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, mode, title, duration_sec, count, note, started_at, completed_at FROM practice_sessions ORDER BY id DESC LIMIT ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit.min(500) as i64], |row| {
                Ok(PracticeSession {
                    id: row.get(0)?,
                    mode: row.get(1)?,
                    title: row.get(2)?,
                    duration_sec: row.get(3)?,
                    count: row.get(4)?,
                    note: row.get(5)?,
                    started_at: row.get(6)?,
                    completed_at: row.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        Ok(rows)
    }

    pub fn add_note(&self, input: NewNoteInput) -> Result<StudyNote, String> {
        let content = input.content.trim();
        if content.is_empty() {
            return Err("note content is required".into());
        }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO study_notes(ref_type, ref_id, ref_title, content) VALUES (?1, ?2, ?3, ?4)",
            params![input.ref_type, input.ref_id, input.ref_title, content],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, ref_type, ref_id, ref_title, content, updated_at FROM study_notes WHERE id=?1",
            params![id],
            |row| {
                Ok(StudyNote {
                    id: row.get(0)?,
                    ref_type: row.get(1)?,
                    ref_id: row.get(2)?,
                    ref_title: row.get(3)?,
                    content: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_notes(&self, limit: usize) -> Result<Vec<StudyNote>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, ref_type, ref_id, ref_title, content, updated_at FROM study_notes ORDER BY id DESC LIMIT ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit.min(500) as i64], |row| {
                Ok(StudyNote {
                    id: row.get(0)?,
                    ref_type: row.get(1)?,
                    ref_id: row.get(2)?,
                    ref_title: row.get(3)?,
                    content: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        Ok(rows)
    }

    pub fn get_summary(&self) -> Result<LocalSummary, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let (sessions, total_sec, total_chants): (i64, i64, i64) = conn
            .query_row(
                "SELECT COUNT(*), COALESCE(SUM(duration_sec),0), COALESCE(SUM(count),0) FROM practice_sessions",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .map_err(|e| e.to_string())?;
        let bookmarks: i64 = conn
            .query_row("SELECT COUNT(*) FROM bookmarks", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let notes: i64 = conn
            .query_row("SELECT COUNT(*) FROM study_notes", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let visited_sites: i64 = conn
            .query_row("SELECT COUNT(*) FROM site_visits", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT kind, COUNT(*) FROM local_catalogue GROUP BY kind")
            .map_err(|e| e.to_string())?;
        let mut catalogue_counts = HashMap::new();
        for row in stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
            .map_err(|e| e.to_string())?
            .flatten()
        {
            catalogue_counts.insert(row.0, row.1);
        }
        Ok(LocalSummary {
            schema_version: SCHEMA_VERSION,
            sessions,
            total_minutes: total_sec / 60,
            total_chants,
            bookmarks,
            notes,
            visited_sites,
            catalogue_counts,
        })
    }
}
