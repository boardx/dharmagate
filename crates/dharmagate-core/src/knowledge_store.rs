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
pub struct Bookmark {
    pub id: i64,
    pub kind: String,
    pub target_id: String,
    pub title: String,
    pub url: String,
    pub tags: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewBookmarkInput {
    #[serde(default = "default_bookmark_kind")]
    pub kind: String,
    #[serde(alias = "targetId")]
    pub target_id: String,
    pub title: String,
    pub url: String,
    #[serde(default)]
    pub tags: String,
}

fn default_bookmark_kind() -> String {
    "page".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SiteVisit {
    pub site_id: String,
    pub site_name: String,
    pub visit_count: i64,
    pub last_route: String,
    pub last_visited_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AvatarProfile {
    pub id: String,
    pub display_name: String,
    pub robe_color: String,
    pub skin_tone: String,
    pub hat_style: String,
    pub accessory: String,
    pub aura_color: String,
    pub posture: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpsertAvatarInput {
    #[serde(default = "default_avatar_name")]
    pub display_name: String,
    #[serde(default = "default_robe")]
    pub robe_color: String,
    #[serde(default = "default_skin")]
    pub skin_tone: String,
    #[serde(default = "default_hat")]
    pub hat_style: String,
    #[serde(default = "default_accessory")]
    pub accessory: String,
    #[serde(default = "default_aura")]
    pub aura_color: String,
    #[serde(default = "default_posture")]
    pub posture: String,
}
fn default_avatar_name() -> String { "行者".into() }
fn default_robe() -> String { "#3a5443".into() }
fn default_skin() -> String { "#e8c4a2".into() }
fn default_hat() -> String { "none".into() }
fn default_accessory() -> String { "beads".into() }
fn default_aura() -> String { "#dfbd7e".into() }
fn default_posture() -> String { "sit".into() }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomSanctuary {
    pub id: String,
    pub site_id: String,
    pub name: String,
    pub invite_code: String,
    pub owner_name: String,
    pub theme: String,
    pub layout_json: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSanctuaryInput {
    pub site_id: String,
    pub name: String,
    #[serde(default = "default_avatar_name")]
    pub owner_name: String,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_layout")]
    pub layout_json: String,
}
fn default_theme() -> String { "zen-pine-hermitage".into() }
fn default_layout() -> String { "[]".into() }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoomMessage {
    pub id: i64,
    pub room_code: String,
    pub peer_id: String,
    pub sender_name: String,
    pub text: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoomState {
    pub room_code: String,
    pub total_chants: i64,
    pub current_mantra: String,
    pub meditation_active: bool,
    pub meditation_minutes: i64,
    pub meditation_title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: i64,
    pub email: String,
    pub display_name: String,
    pub role: String,
    pub cloud_bound: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PasswordlessRequest {
    pub email: String,
    #[serde(default)]
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PasswordlessVerify {
    pub email: String,
    pub code: String,
    #[serde(default)]
    pub display_name: String,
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
            CREATE TABLE IF NOT EXISTS user_avatars (
              id TEXT PRIMARY KEY,
              display_name TEXT NOT NULL DEFAULT '行者',
              robe_color TEXT NOT NULL DEFAULT '#3a5443',
              skin_tone TEXT NOT NULL DEFAULT '#e8c4a2',
              hat_style TEXT NOT NULL DEFAULT 'none',
              accessory TEXT NOT NULL DEFAULT 'beads',
              aura_color TEXT NOT NULL DEFAULT '#dfbd7e',
              posture TEXT NOT NULL DEFAULT 'sit',
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS custom_sanctuaries (
              id TEXT PRIMARY KEY,
              site_id TEXT NOT NULL,
              name TEXT NOT NULL,
              invite_code TEXT NOT NULL UNIQUE,
              owner_name TEXT NOT NULL DEFAULT '行者',
              theme TEXT NOT NULL DEFAULT 'zen-pine-hermitage',
              layout_json TEXT NOT NULL DEFAULT '[]',
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS room_messages (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              room_code TEXT NOT NULL,
              peer_id TEXT NOT NULL DEFAULT '',
              sender_name TEXT NOT NULL DEFAULT '同修',
              text TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_room_messages_code ON room_messages(room_code, id DESC);
            CREATE TABLE IF NOT EXISTS room_states (
              room_code TEXT PRIMARY KEY,
              total_chants INTEGER NOT NULL DEFAULT 0,
              current_mantra TEXT NOT NULL DEFAULT '南无阿弥陀佛',
              meditation_active INTEGER NOT NULL DEFAULT 0,
              meditation_minutes INTEGER NOT NULL DEFAULT 20,
              meditation_title TEXT NOT NULL DEFAULT '共修静坐',
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS user_accounts (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              email TEXT NOT NULL UNIQUE,
              display_name TEXT NOT NULL DEFAULT '行者',
              password_hash TEXT NOT NULL,
              role TEXT NOT NULL DEFAULT 'member',
              cloud_bound INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS auth_sessions (
              token TEXT PRIMARY KEY,
              user_id INTEGER NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS auth_codes (
              email TEXT PRIMARY KEY,
              code TEXT NOT NULL,
              expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS canon_texts (
              id TEXT PRIMARY KEY,
              title TEXT NOT NULL,
              author TEXT NOT NULL,
              extent TEXT NOT NULL,
              complete_offline INTEGER NOT NULL DEFAULT 1,
              paragraphs_json TEXT NOT NULL,
              online_url TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS explore_entities (
              id TEXT PRIMARY KEY,
              kind TEXT NOT NULL CHECK (kind IN ('school','patriarch')),
              title TEXT NOT NULL,
              subtitle TEXT NOT NULL DEFAULT '',
              era TEXT NOT NULL DEFAULT '',
              summary TEXT NOT NULL DEFAULT '',
              core_teachings_json TEXT NOT NULL DEFAULT '[]',
              key_texts_json TEXT NOT NULL DEFAULT '[]',
              practice_path TEXT NOT NULL DEFAULT '',
              online_url TEXT NOT NULL DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS dharma_moments (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              author_name TEXT NOT NULL DEFAULT '行者',
              tradition TEXT NOT NULL DEFAULT '禅宗 · 止观',
              tag TEXT NOT NULL DEFAULT '#早课打卡',
              content TEXT NOT NULL,
              sutra_quote TEXT NOT NULL DEFAULT '',
              rejoice_count INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS moment_comments (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              moment_id INTEGER NOT NULL REFERENCES dharma_moments(id) ON DELETE CASCADE,
              author_name TEXT NOT NULL DEFAULT '同修',
              text TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS dharma_friends (
              peer_id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              tradition TEXT NOT NULL DEFAULT '禅宗',
              bio TEXT NOT NULL DEFAULT '',
              room_code TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS direct_messages (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              peer_id TEXT NOT NULL,
              sender_name TEXT NOT NULL,
              is_me INTEGER NOT NULL DEFAULT 1,
              text TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
        store.seed_offline_databases()?;
        store.seed_default_moments();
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

    pub fn delete_session(&self, id: i64) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let changes = conn
            .execute("DELETE FROM practice_sessions WHERE id=?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(changes > 0)
    }

    pub fn delete_note(&self, id: i64) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let changes = conn
            .execute("DELETE FROM study_notes WHERE id=?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(changes > 0)
    }

    pub fn upsert_bookmark(&self, input: NewBookmarkInput) -> Result<Bookmark, String> {
        if !matches!(input.kind.as_str(), "site" | "film" | "video" | "canon" | "page") {
            return Err("invalid bookmark kind".into());
        }
        if input.target_id.trim().is_empty() || input.title.trim().is_empty() {
            return Err("target_id and title are required".into());
        }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO bookmarks(kind, target_id, title, url, tags) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(kind, target_id) DO UPDATE SET title=excluded.title, url=excluded.url, tags=excluded.tags",
            params![input.kind, input.target_id, input.title, input.url, input.tags],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT id, kind, target_id, title, url, tags, created_at FROM bookmarks WHERE kind=?1 AND target_id=?2",
            params![input.kind, input.target_id],
            |row| {
                Ok(Bookmark {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    target_id: row.get(2)?,
                    title: row.get(3)?,
                    url: row.get(4)?,
                    tags: row.get(5)?,
                    created_at: row.get(6)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_bookmarks(&self, limit: usize) -> Result<Vec<Bookmark>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, kind, target_id, title, url, tags, created_at FROM bookmarks ORDER BY id DESC LIMIT ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit.min(500) as i64], |row| {
                Ok(Bookmark {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    target_id: row.get(2)?,
                    title: row.get(3)?,
                    url: row.get(4)?,
                    tags: row.get(5)?,
                    created_at: row.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        Ok(rows)
    }

    pub fn delete_bookmark(&self, id: i64) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let changes = conn
            .execute("DELETE FROM bookmarks WHERE id=?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(changes > 0)
    }

    pub fn record_visit(&self, site_id: &str, site_name: &str, last_route: &str) -> Result<SiteVisit, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO site_visits(site_id, site_name, visit_count, last_route, last_visited_at)
             VALUES (?1, ?2, 1, ?3, datetime('now'))
             ON CONFLICT(site_id) DO UPDATE SET
               site_name=CASE WHEN excluded.site_name<>'' THEN excluded.site_name ELSE site_visits.site_name END,
               visit_count=site_visits.visit_count+1,
               last_route=excluded.last_route,
               last_visited_at=datetime('now')",
            params![site_id, site_name, last_route],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT site_id, site_name, visit_count, last_route, last_visited_at FROM site_visits WHERE site_id=?1",
            params![site_id],
            |r| {
                Ok(SiteVisit {
                    site_id: r.get(0)?,
                    site_name: r.get(1)?,
                    visit_count: r.get(2)?,
                    last_route: r.get(3)?,
                    last_visited_at: r.get(4)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_visits(&self, limit: usize) -> Result<Vec<SiteVisit>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT site_id, site_name, visit_count, last_route, last_visited_at FROM site_visits ORDER BY last_visited_at DESC LIMIT ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit.min(200) as i64], |r| {
                Ok(SiteVisit {
                    site_id: r.get(0)?,
                    site_name: r.get(1)?,
                    visit_count: r.get(2)?,
                    last_route: r.get(3)?,
                    last_visited_at: r.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        Ok(rows)
    }

    pub fn get_avatar(&self) -> Result<AvatarProfile, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let res = conn.query_row(
            "SELECT id, display_name, robe_color, skin_tone, hat_style, accessory, aura_color, posture, updated_at FROM user_avatars WHERE id='default'",
            [],
            |r| {
                Ok(AvatarProfile {
                    id: r.get(0)?,
                    display_name: r.get(1)?,
                    robe_color: r.get(2)?,
                    skin_tone: r.get(3)?,
                    hat_style: r.get(4)?,
                    accessory: r.get(5)?,
                    aura_color: r.get(6)?,
                    posture: r.get(7)?,
                    updated_at: r.get(8)?,
                })
            },
        );
        match res {
            Ok(a) => Ok(a),
            Err(_) => Ok(AvatarProfile {
                id: "default".into(),
                display_name: default_avatar_name(),
                robe_color: default_robe(),
                skin_tone: default_skin(),
                hat_style: default_hat(),
                accessory: default_accessory(),
                aura_color: default_aura(),
                posture: default_posture(),
                updated_at: String::new(),
            }),
        }
    }

    pub fn upsert_avatar(&self, input: UpsertAvatarInput) -> Result<AvatarProfile, String> {
        {
            let conn = self.conn.lock().map_err(|e| e.to_string())?;
            conn.execute(
                "INSERT INTO user_avatars(id, display_name, robe_color, skin_tone, hat_style, accessory, aura_color, posture, updated_at)
                 VALUES ('default', ?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))
                 ON CONFLICT(id) DO UPDATE SET
                   display_name=excluded.display_name, robe_color=excluded.robe_color,
                   skin_tone=excluded.skin_tone, hat_style=excluded.hat_style,
                   accessory=excluded.accessory, aura_color=excluded.aura_color,
                   posture=excluded.posture, updated_at=datetime('now')",
                params![
                    input.display_name.trim(),
                    input.robe_color,
                    input.skin_tone,
                    input.hat_style,
                    input.accessory,
                    input.aura_color,
                    input.posture
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        self.get_avatar()
    }

    pub fn create_sanctuary(&self, input: CreateSanctuaryInput) -> Result<CustomSanctuary, String> {
        let name = input.name.trim();
        if name.is_empty() {
            return Err("sanctuary name is required".into());
        }
        let site_id = input.site_id.trim().to_uppercase();
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let suffix = format!("{:04X}", (ts % 65536) as u16);
        let id = format!("sanc-{}-{}", site_id.to_lowercase(), ts);
        let invite_code = format!("{}-{}", site_id, suffix);
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO custom_sanctuaries(id, site_id, name, invite_code, owner_name, theme, layout_json, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))",
            params![id, site_id, name, invite_code, input.owner_name, input.theme, input.layout_json],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT id, site_id, name, invite_code, owner_name, theme, layout_json, updated_at FROM custom_sanctuaries WHERE id=?1",
            params![id],
            |r| {
                Ok(CustomSanctuary {
                    id: r.get(0)?,
                    site_id: r.get(1)?,
                    name: r.get(2)?,
                    invite_code: r.get(3)?,
                    owner_name: r.get(4)?,
                    theme: r.get(5)?,
                    layout_json: r.get(6)?,
                    updated_at: r.get(7)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_sanctuaries(&self) -> Result<Vec<CustomSanctuary>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, site_id, name, invite_code, owner_name, theme, layout_json, updated_at FROM custom_sanctuaries ORDER BY updated_at DESC LIMIT 100")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(CustomSanctuary {
                    id: r.get(0)?,
                    site_id: r.get(1)?,
                    name: r.get(2)?,
                    invite_code: r.get(3)?,
                    owner_name: r.get(4)?,
                    theme: r.get(5)?,
                    layout_json: r.get(6)?,
                    updated_at: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        Ok(rows)
    }

    pub fn update_sanctuary_layout(&self, id: &str, layout_json: &str) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let changes = conn
            .execute(
                "UPDATE custom_sanctuaries SET layout_json=?1, updated_at=datetime('now') WHERE id=?2",
                params![layout_json, id],
            )
            .map_err(|e| e.to_string())?;
        Ok(changes > 0)
    }

    pub fn find_sanctuary_by_invite(&self, code: &str) -> Result<Option<CustomSanctuary>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let res = conn.query_row(
            "SELECT id, site_id, name, invite_code, owner_name, theme, layout_json, updated_at FROM custom_sanctuaries WHERE UPPER(invite_code)=UPPER(?1)",
            params![code.trim()],
            |r| {
                Ok(CustomSanctuary {
                    id: r.get(0)?,
                    site_id: r.get(1)?,
                    name: r.get(2)?,
                    invite_code: r.get(3)?,
                    owner_name: r.get(4)?,
                    theme: r.get(5)?,
                    layout_json: r.get(6)?,
                    updated_at: r.get(7)?,
                })
            },
        );
        match res {
            Ok(s) => Ok(Some(s)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn delete_sanctuary(&self, id: &str) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let changes = conn
            .execute("DELETE FROM custom_sanctuaries WHERE id=?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(changes > 0)
    }

    pub fn add_room_message(
        &self,
        room_code: &str,
        peer_id: &str,
        sender_name: &str,
        text: &str,
    ) -> Result<RoomMessage, String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Err("empty message".into());
        }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO room_messages(room_code, peer_id, sender_name, text) VALUES (?1, ?2, ?3, ?4)",
            params![room_code, peer_id, sender_name, trimmed],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, room_code, peer_id, sender_name, text, created_at FROM room_messages WHERE id=?1",
            params![id],
            |r| {
                Ok(RoomMessage {
                    id: r.get(0)?,
                    room_code: r.get(1)?,
                    peer_id: r.get(2)?,
                    sender_name: r.get(3)?,
                    text: r.get(4)?,
                    created_at: r.get(5)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_room_messages(&self, room_code: &str, limit: usize) -> Result<Vec<RoomMessage>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, room_code, peer_id, sender_name, text, created_at FROM room_messages WHERE room_code=?1 ORDER BY id DESC LIMIT ?2")
            .map_err(|e| e.to_string())?;
        let mut rows: Vec<RoomMessage> = stmt
            .query_map(params![room_code, limit.min(200) as i64], |r| {
                Ok(RoomMessage {
                    id: r.get(0)?,
                    room_code: r.get(1)?,
                    peer_id: r.get(2)?,
                    sender_name: r.get(3)?,
                    text: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        rows.reverse();
        Ok(rows)
    }

    pub fn get_room_state(&self, room_code: &str) -> Result<RoomState, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let res = conn.query_row(
            "SELECT room_code, total_chants, current_mantra, meditation_active, meditation_minutes, meditation_title, updated_at FROM room_states WHERE room_code=?1",
            params![room_code],
            |r| {
                Ok(RoomState {
                    room_code: r.get(0)?,
                    total_chants: r.get(1)?,
                    current_mantra: r.get(2)?,
                    meditation_active: r.get::<_, i64>(3)? != 0,
                    meditation_minutes: r.get(4)?,
                    meditation_title: r.get(5)?,
                    updated_at: r.get(6)?,
                })
            },
        );
        match res {
            Ok(s) => Ok(s),
            Err(_) => Ok(RoomState {
                room_code: room_code.to_string(),
                total_chants: 0,
                current_mantra: "南无阿弥陀佛".into(),
                meditation_active: false,
                meditation_minutes: 20,
                meditation_title: "共修静坐".into(),
                updated_at: String::new(),
            }),
        }
    }

    pub fn add_room_chant(&self, room_code: &str, mantra: &str, delta: i64) -> Result<RoomState, String> {
        let add = delta.clamp(1, 10000);
        {
            let conn = self.conn.lock().map_err(|e| e.to_string())?;
            conn.execute(
                "INSERT INTO room_states(room_code, total_chants, current_mantra, updated_at)
                 VALUES (?1, ?2, ?3, datetime('now'))
                 ON CONFLICT(room_code) DO UPDATE SET
                   total_chants = room_states.total_chants + excluded.total_chants,
                   current_mantra = CASE WHEN excluded.current_mantra <> '' THEN excluded.current_mantra ELSE room_states.current_mantra END,
                   updated_at = datetime('now')",
                params![room_code, add, mantra],
            )
            .map_err(|e| e.to_string())?;
        }
        self.get_room_state(room_code)
    }

    pub fn set_room_meditation(
        &self,
        room_code: &str,
        active: bool,
        minutes: i64,
        title: &str,
    ) -> Result<RoomState, String> {
        {
            let conn = self.conn.lock().map_err(|e| e.to_string())?;
            conn.execute(
                "INSERT INTO room_states(room_code, meditation_active, meditation_minutes, meditation_title, updated_at)
                 VALUES (?1, ?2, ?3, ?4, datetime('now'))
                 ON CONFLICT(room_code) DO UPDATE SET
                   meditation_active = excluded.meditation_active,
                   meditation_minutes = excluded.meditation_minutes,
                   meditation_title = CASE WHEN excluded.meditation_title <> '' THEN excluded.meditation_title ELSE room_states.meditation_title END,
                   updated_at = datetime('now')",
                params![room_code, if active { 1 } else { 0 }, minutes.clamp(1, 360), title],
            )
            .map_err(|e| e.to_string())?;
        }
        self.get_room_state(room_code)
    }

    pub fn request_login_code(&self, req: PasswordlessRequest) -> Result<(String, String), String> {
        let email = req.email.trim().to_lowercase();
        if !email.contains('@') || email.len() < 5 {
            return Err("请输入有效的邮箱地址".into());
        }
        let now_sec = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.subsec_nanos())
            .unwrap_or(123456);
        let code = format!("{:06}", (nanos ^ (now_sec as u32)) % 1_000_000);
        let expires_at = now_sec + 600; // 10 minutes
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO auth_codes(email, code, expires_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(email) DO UPDATE SET code=excluded.code, expires_at=excluded.expires_at",
            params![email, code, expires_at],
        )
        .map_err(|e| e.to_string())?;
        Ok((email, code))
    }

    pub fn verify_login_code(&self, req: PasswordlessVerify) -> Result<(AuthUser, String), String> {
        let email = req.email.trim().to_lowercase();
        let code = req.code.trim();
        let now_sec = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let stored: Result<(String, i64), _> = conn.query_row(
            "SELECT code, expires_at FROM auth_codes WHERE email=?1",
            params![email],
            |r| Ok((r.get(0)?, r.get(1)?)),
        );
        let (expected_code, expires_at) = stored.map_err(|_| "请先获取验证码".to_string())?;
        if now_sec > expires_at {
            return Err("验证码已过期，请重新获取".into());
        }
        if expected_code != code {
            return Err("验证码不正确".into());
        }
        let _ = conn.execute("DELETE FROM auth_codes WHERE email=?1", params![email]);

        let default_name = if req.display_name.trim().is_empty() {
            email.split('@').next().unwrap_or("行者").to_string()
        } else {
            req.display_name.trim().to_string()
        };
        conn.execute(
            "INSERT INTO user_accounts(email, display_name, password_hash) VALUES (?1, ?2, 'passwordless')
             ON CONFLICT(email) DO UPDATE SET display_name=CASE WHEN ?3<>'' THEN ?3 ELSE user_accounts.display_name END",
            params![email, default_name, req.display_name.trim()],
        )
        .map_err(|e| e.to_string())?;

        let user = conn
            .query_row(
                "SELECT id, email, display_name, role, cloud_bound, created_at FROM user_accounts WHERE email=?1",
                params![email],
                |r| {
                    Ok(AuthUser {
                        id: r.get(0)?,
                        email: r.get(1)?,
                        display_name: r.get(2)?,
                        role: r.get(3)?,
                        cloud_bound: r.get::<_, i64>(4)? != 0,
                        created_at: r.get(5)?,
                    })
                },
            )
            .map_err(|e| e.to_string())?;

        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let token = format!("dg_pl_{:x}_{}", ts, user.id);
        conn.execute(
            "INSERT INTO auth_sessions(token, user_id) VALUES (?1, ?2)",
            params![token, user.id],
        )
        .map_err(|e| e.to_string())?;
        Ok((user, token))
    }

    pub fn get_session_user(&self, token: &str) -> Result<Option<AuthUser>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let res = conn.query_row(
            "SELECT u.id, u.email, u.display_name, u.role, u.cloud_bound, u.created_at
             FROM auth_sessions s JOIN user_accounts u ON u.id = s.user_id
             WHERE s.token = ?1",
            params![token],
            |r| {
                Ok(AuthUser {
                    id: r.get(0)?,
                    email: r.get(1)?,
                    display_name: r.get(2)?,
                    role: r.get(3)?,
                    cloud_bound: r.get::<_, i64>(4)? != 0,
                    created_at: r.get(5)?,
                })
            },
        );
        match res {
            Ok(u) => Ok(Some(u)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn logout_session(&self, token: &str) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let changes = conn
            .execute("DELETE FROM auth_sessions WHERE token=?1", params![token])
            .map_err(|e| e.to_string())?;
        Ok(changes > 0)
    }

    pub fn export_backup(&self) -> Result<serde_json::Value, String> {
        Ok(serde_json::json!({
            "format": "dharmagate-local-backup",
            "schemaVersion": SCHEMA_VERSION,
            "practice_sessions": self.list_sessions(500)?,
            "bookmarks": self.list_bookmarks(500)?,
            "study_notes": self.list_notes(500)?,
            "site_visits": self.list_visits(200)?,
        }))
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
        catalogue_counts.insert("explore".into(), conn.query_row("SELECT COUNT(*) FROM explore_entities", [], |r| r.get(0)).unwrap_or(0));
        catalogue_counts.insert("canon_texts".into(), conn.query_row("SELECT COUNT(*) FROM canon_texts", [], |r| r.get(0)).unwrap_or(0));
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

    pub fn seed_offline_databases(&self) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT OR REPLACE INTO canon_texts
                     (id, title, author, extent, complete_offline, paragraphs_json, online_url)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                )
                .map_err(|e| e.to_string())?;
            for c in crate::canon_texts::all_offline_canon_texts() {
                let pjson = serde_json::to_string(&c.paragraphs).unwrap_or_else(|_| "[]".into());
                stmt.execute(params![
                    c.id,
                    c.title,
                    c.author,
                    c.extent,
                    if c.complete_offline { 1 } else { 0 },
                    pjson,
                    c.online_url
                ])
                .map_err(|e| e.to_string())?;
            }
        }
        {
            let mut stmt = tx
                .prepare(
                    "INSERT OR REPLACE INTO explore_entities
                     (id, kind, title, subtitle, era, summary, core_teachings_json, key_texts_json, practice_path, online_url)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                )
                .map_err(|e| e.to_string())?;
            for e in crate::canon_texts::all_offline_explore_entities() {
                let ct = serde_json::to_string(&e.core_teachings).unwrap_or_else(|_| "[]".into());
                let kt = serde_json::to_string(&e.key_texts).unwrap_or_else(|_| "[]".into());
                stmt.execute(params![
                    e.id, e.kind, e.title, e.subtitle, e.era, e.summary, ct, kt, e.practice_path, e.online_url
                ])
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_canon_text_from_db(&self, raw_id: &str) -> Result<Option<crate::canon_texts::CanonTextEntry>, String> {
        let id = raw_id.strip_prefix("canon:").unwrap_or(raw_id).trim();
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let row = conn.query_row(
            "SELECT id, title, author, extent, complete_offline, paragraphs_json, online_url FROM canon_texts WHERE id = ?1",
            params![id],
            |r| {
                let pjson: String = r.get(5)?;
                let paragraphs: Vec<String> = serde_json::from_str(&pjson).unwrap_or_default();
                Ok(crate::canon_texts::CanonTextEntry {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    author: r.get(2)?,
                    extent: r.get(3)?,
                    complete_offline: r.get::<_, i64>(4)? != 0,
                    paragraphs,
                    online_url: r.get(6)?,
                })
            },
        );
        match row {
            Ok(entry) => Ok(Some(entry)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn upsert_canon_text(&self, entry: &crate::canon_texts::CanonTextEntry) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let pjson = serde_json::to_string(&entry.paragraphs).unwrap_or_else(|_| "[]".into());
        conn.execute(
            "INSERT OR REPLACE INTO canon_texts
             (id, title, author, extent, complete_offline, paragraphs_json, online_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                entry.id,
                entry.title,
                entry.author,
                entry.extent,
                if entry.complete_offline { 1 } else { 0 },
                pjson,
                entry.online_url
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_cached_canon_ids(&self) -> Result<std::collections::HashSet<String>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id FROM canon_texts")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        let mut set = std::collections::HashSet::new();
        for r in rows.flatten() {
            set.insert(r);
        }
        Ok(set)
    }

    /// Fast full-text search across all locally cached sutras in SQLite `canon_texts` (4,885 sutras),
    /// using SQLite Simplified+Traditional `LIKE` pre-filter + exact normalized T2S/punctuation-free matching.
    pub fn search_cached_canon_sentences(&self, query: &str, limit: usize) -> Vec<serde_json::Value> {
        let q_norm = crate::canon_texts::normalize_cjk_search(query);
        if q_norm.is_empty() || limit == 0 {
            return Vec::new();
        }
        let clauses = crate::canon_texts::split_normalized_clauses(query);
        // Pick the longest normalized clause (or whole query) for fast SQLite LIKE pre-filter
        let primary_simp = clauses
            .iter()
            .max_by_key(|c| c.chars().count())
            .cloned()
            .unwrap_or_else(|| q_norm.clone());
        let primary_trad = crate::canon_texts::simp_to_trad_hint(&primary_simp);
        let like_simp = format!("%{}%", primary_simp);
        let like_trad = format!("%{}%", primary_trad);

        let conn = match self.conn.lock() {
            Ok(c) => c,
            Err(_) => return Vec::new(),
        };
        let mut stmt = match conn.prepare(
            "SELECT id, title, author, paragraphs_json, online_url
             FROM canon_texts
             WHERE paragraphs_json LIKE ?1 OR paragraphs_json LIKE ?2
             ORDER BY CASE id
               WHEN 'T08n0235' THEN 0
               WHEN 'T08n0251' THEN 1
               WHEN 'T09n0262' THEN 2
               WHEN 'T12n0366' THEN 3
               WHEN 'T19n0945' THEN 4
               WHEN 'T48n2008' THEN 5
               WHEN 'T30n1564' THEN 6
               WHEN 'T01n0001' THEN 7
               WHEN 'T02n0099' THEN 8
               ELSE 99
             END, id ASC
             LIMIT 60",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = match stmt.query_map(params![like_simp, like_trad], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
            ))
        }) {
            Ok(r) => r,
            Err(_) => return Vec::new(),
        };
        let mut hits = Vec::new();
        for row in rows.flatten() {
            let (id, title, author, pjson, online_url) = row;
            if let Ok(paras) = serde_json::from_str::<Vec<String>>(&pjson) {
                let mut sutra_hits = 0usize;
                for (idx, para) in paras.iter().enumerate() {
                    let p_norm = crate::canon_texts::normalize_cjk_search(para);
                    if crate::canon_texts::matches_normalized_text(&p_norm, &q_norm, &clauses) {
                        hits.push(serde_json::json!({
                            "id": id,
                            "title": title,
                            "author": author,
                            "locator": format!("第 {} 段", idx + 1),
                            "snippet": para,
                            "online_url": online_url
                        }));
                        sutra_hits += 1;
                        if hits.len() >= limit || sutra_hits >= 3 {
                            break;
                        }
                    }
                }
            }
            if hits.len() >= limit {
                break;
            }
        }
        hits
    }

    pub fn list_explore_entities(&self, kind: &str, query: &str) -> Result<Vec<crate::canon_texts::ExploreEntity>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, kind, title, subtitle, era, summary, core_teachings_json, key_texts_json, practice_path, online_url
                 FROM explore_entities ORDER BY kind ASC, title ASC",
            )
            .map_err(|e| e.to_string())?;
        let q = query.trim().to_lowercase();
        let k = kind.trim().to_lowercase();
        let rows = stmt
            .query_map([], |r| {
                let ct: String = r.get(6)?;
                let kt: String = r.get(7)?;
                Ok(crate::canon_texts::ExploreEntity {
                    id: r.get(0)?,
                    kind: r.get(1)?,
                    title: r.get(2)?,
                    subtitle: r.get(3)?,
                    era: r.get(4)?,
                    summary: r.get(5)?,
                    core_teachings: serde_json::from_str(&ct).unwrap_or_default(),
                    key_texts: serde_json::from_str(&kt).unwrap_or_default(),
                    practice_path: r.get(8)?,
                    online_url: r.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for item in rows.flatten() {
            if !k.is_empty() && k != "all" && item.kind != k {
                continue;
            }
            if !q.is_empty() {
                let hay = format!("{} {} {} {}", item.title, item.subtitle, item.era, item.summary).to_lowercase();
                if !hay.contains(&q) {
                    continue;
                }
            }
            out.push(item);
        }
        Ok(out)
    }

    pub fn get_explore_entity(&self, id: &str) -> Result<Option<crate::canon_texts::ExploreEntity>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let row = conn.query_row(
            "SELECT id, kind, title, subtitle, era, summary, core_teachings_json, key_texts_json, practice_path, online_url
             FROM explore_entities WHERE id = ?1",
            params![id],
            |r| {
                let ct: String = r.get(6)?;
                let kt: String = r.get(7)?;
                Ok(crate::canon_texts::ExploreEntity {
                    id: r.get(0)?,
                    kind: r.get(1)?,
                    title: r.get(2)?,
                    subtitle: r.get(3)?,
                    era: r.get(4)?,
                    summary: r.get(5)?,
                    core_teachings: serde_json::from_str(&ct).unwrap_or_default(),
                    key_texts: serde_json::from_str(&kt).unwrap_or_default(),
                    practice_path: r.get(8)?,
                    online_url: r.get(9)?,
                })
            },
        );
        match row {
            Ok(e) => Ok(Some(e)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn database_inventory(&self, db_path: &str) -> Result<serde_json::Value, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let count_sql = |sql: &str| -> i64 { conn.query_row(sql, [], |r| r.get(0)).unwrap_or(0) };
        Ok(serde_json::json!({
            "db_path": db_path,
            "engine": "SQLite 3 (WAL, 100% 离线本地可读)",
            "databases": [
                {"key": "canon_texts", "name": "中文全藏经目（22 藏 / 大正藏 2,459）", "count": crate::canon_texts::full_canon_catalogue().source_units, "cached_full_text": count_sql("SELECT COUNT(*) FROM canon_texts"), "tab": "canon", "sub": "canon"},
                {"key": "explore_entities", "name": "宗派导览与祖师大德", "count": count_sql("SELECT COUNT(*) FROM explore_entities"), "tab": "canon", "sub": "explore"},
                {"key": "sites", "name": "全球双语数字道场", "count": count_sql("SELECT COUNT(*) FROM local_catalogue WHERE kind='site'"), "tab": "sites", "sub": ""},
                {"key": "masters", "name": "近现代 20 位高僧大德", "count": count_sql("SELECT COUNT(*) FROM local_catalogue WHERE kind='master'"), "tab": "canon", "sub": "master"},
                {"key": "research", "name": "研究文献与公开影音", "count": count_sql("SELECT COUNT(*) FROM local_catalogue WHERE kind='research'"), "tab": "canon", "sub": "research"},
                {"key": "films", "name": "佛教影视 100", "count": count_sql("SELECT COUNT(*) FROM local_catalogue WHERE kind='film'"), "tab": "media", "sub": "film"},
                {"key": "videos", "name": "佛学视频精选 100", "count": count_sql("SELECT COUNT(*) FROM local_catalogue WHERE kind='video'"), "tab": "media", "sub": "video"},
                {"key": "moments", "name": "佛友瞬间广场", "count": count_sql("SELECT COUNT(*) FROM dharma_moments"), "tab": "moments", "sub": ""},
                {"key": "personal", "name": "本机修学/笔记/收藏/建院", "count": count_sql("SELECT COUNT(*) FROM practice_sessions") + count_sql("SELECT COUNT(*) FROM study_notes") + count_sql("SELECT COUNT(*) FROM bookmarks") + count_sql("SELECT COUNT(*) FROM custom_sanctuaries"), "tab": "notes", "sub": ""}
            ]
        }))
    }

    fn seed_default_moments(&self) {
        if let Ok(conn) = self.conn.lock() {
            let cnt: i64 = conn
                .query_row("SELECT COUNT(*) FROM dharma_moments", [], |r| r.get(0))
                .unwrap_or(0);
            if cnt == 0 {
                let seeds = [
                    ("慧明行者", "禅宗 · 临济", "#早课打卡", "今晨在松风茅蓬 3D 禅堂和 3 位同修一起静坐 20 分钟，敲响开静磬的那一刻心特别澄明。", "《金刚经》：应无所住而生其心。", 18),
                    ("青莲居士", "净土宗", "#上香祈福", "晚课结束在莲池水阁敬上一炷心香、放了一盏莲花灯，愿家人平安健康，愿诸同修法喜充满。", "《阿弥陀经》：其国众生，无有眾苦，但受诸乐。", 24),
                    ("净心抄经", "般若学", "#心经感悟", "今天用本机 Qwen3-TTS 听了一遍玄奘译《心经》，听到「无挂碍故，无有恐怖」时，突然放下了这周工作里的焦虑。", "《心经》：心无罣碍，无罣碍故，无有恐怖。", 31),
                    ("松风茶客", "曹洞 · 吃茶去", "#吃茶去", "在竹林茶禅室和玄奘小沙弥 (AI) 聊了半小时临济义玄的「随处作主」，喝完一杯乌龙，自在清凉。", "《临济录》：随处作主，立处皆真。", 15),
                ];
                for (author, trad, tag, content, quote, likes) in seeds {
                    let _ = conn.execute(
                        "INSERT INTO dharma_moments(author_name, tradition, tag, content, sutra_quote, rejoice_count) VALUES (?1,?2,?3,?4,?5,?6)",
                        params![author, trad, tag, content, quote, likes],
                    );
                }
            }
        }
    }

    pub fn list_moments(&self, tag: &str, limit: usize) -> Result<Vec<serde_json::Value>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let filter = tag.trim();
        let sql = if filter.is_empty() || filter == "#全部" || filter == "全部" {
            "SELECT id, author_name, tradition, tag, content, sutra_quote, rejoice_count, created_at FROM dharma_moments ORDER BY id DESC LIMIT ?1"
        } else {
            "SELECT id, author_name, tradition, tag, content, sutra_quote, rejoice_count, created_at FROM dharma_moments WHERE tag = ?2 ORDER BY id DESC LIMIT ?1"
        };
        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let map_row = |r: &rusqlite::Row| -> rusqlite::Result<(i64, String, String, String, String, String, i64, String)> {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?))
        };
        let rows: Vec<_> = if filter.is_empty() || filter == "#全部" || filter == "全部" {
            stmt.query_map(params![limit as i64], map_row).map_err(|e| e.to_string())?.flatten().collect()
        } else {
            stmt.query_map(params![limit as i64, filter], map_row).map_err(|e| e.to_string())?.flatten().collect()
        };
        let mut out = Vec::new();
        for (id, author_name, tradition, tag, content, sutra_quote, rejoice_count, created_at) in rows {
            let mut cstmt = conn
                .prepare("SELECT id, author_name, text, created_at FROM moment_comments WHERE moment_id = ?1 ORDER BY id ASC LIMIT 20")
                .map_err(|e| e.to_string())?;
            let comments: Vec<serde_json::Value> = cstmt
                .query_map(params![id], |r| {
                    Ok(serde_json::json!({
                        "id": r.get::<_, i64>(0)?,
                        "author_name": r.get::<_, String>(1)?,
                        "text": r.get::<_, String>(2)?,
                        "created_at": r.get::<_, String>(3)?
                    }))
                })
                .map_err(|e| e.to_string())?
                .flatten()
                .collect();
            out.push(serde_json::json!({
                "id": id,
                "author_name": author_name,
                "tradition": tradition,
                "tag": tag,
                "content": content,
                "sutra_quote": sutra_quote,
                "rejoice_count": rejoice_count,
                "created_at": created_at,
                "comments": comments
            }));
        }
        Ok(out)
    }

    pub fn add_moment(&self, author_name: &str, tradition: &str, tag: &str, content: &str, sutra_quote: &str) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO dharma_moments(author_name, tradition, tag, content, sutra_quote, rejoice_count) VALUES (?1,?2,?3,?4,?5,1)",
            params![author_name, tradition, tag, content, sutra_quote],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }

    pub fn rejoice_moment(&self, id: i64) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("UPDATE dharma_moments SET rejoice_count = rejoice_count + 1 WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(conn.query_row("SELECT rejoice_count FROM dharma_moments WHERE id = ?1", params![id], |r| r.get(0)).unwrap_or(0))
    }

    pub fn add_moment_comment(&self, moment_id: i64, author_name: &str, text: &str) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO moment_comments(moment_id, author_name, text) VALUES (?1,?2,?3)",
            params![moment_id, author_name, text],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }

    pub fn list_friends(&self) -> Result<Vec<serde_json::Value>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT peer_id, name, tradition, bio, room_code, created_at FROM dharma_friends ORDER BY created_at DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(serde_json::json!({
                    "peer_id": r.get::<_, String>(0)?,
                    "name": r.get::<_, String>(1)?,
                    "tradition": r.get::<_, String>(2)?,
                    "bio": r.get::<_, String>(3)?,
                    "room_code": r.get::<_, String>(4)?,
                    "created_at": r.get::<_, String>(5)?
                }))
            })
            .map_err(|e| e.to_string())?;
        Ok(rows.flatten().collect())
    }

    pub fn upsert_friend(&self, peer_id: &str, name: &str, tradition: &str, bio: &str, room_code: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT OR REPLACE INTO dharma_friends(peer_id, name, tradition, bio, room_code) VALUES (?1,?2,?3,?4,?5)",
            params![peer_id, name, tradition, bio, room_code],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_direct_messages(&self, peer_id: &str) -> Result<Vec<serde_json::Value>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, sender_name, is_me, text, created_at FROM direct_messages WHERE peer_id = ?1 ORDER BY id ASC LIMIT 60")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![peer_id], |r| {
                Ok(serde_json::json!({
                    "id": r.get::<_, i64>(0)?,
                    "sender_name": r.get::<_, String>(1)?,
                    "is_me": r.get::<_, i64>(2)? != 0,
                    "text": r.get::<_, String>(3)?,
                    "created_at": r.get::<_, String>(4)?
                }))
            })
            .map_err(|e| e.to_string())?;
        Ok(rows.flatten().collect())
    }

    pub fn add_direct_message(&self, peer_id: &str, sender_name: &str, is_me: bool, text: &str) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO direct_messages(peer_id, sender_name, is_me, text) VALUES (?1,?2,?3,?4)",
            params![peer_id, sender_name, if is_me { 1 } else { 0 }, text],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}
