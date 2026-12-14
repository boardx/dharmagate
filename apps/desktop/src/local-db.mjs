import {mkdirSync, statSync} from 'node:fs';
import {dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const SCHEMA_VERSION = 2;

export function openLocalDb(dbPath = ':memory:') {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), {recursive: true});
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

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
    CREATE INDEX IF NOT EXISTS idx_practice_sessions_completed ON practice_sessions(completed_at DESC);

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
    CREATE INDEX IF NOT EXISTS idx_bookmarks_kind ON bookmarks(kind, created_at DESC);

    CREATE TABLE IF NOT EXISTS study_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_type TEXT NOT NULL DEFAULT 'general',
      ref_id TEXT NOT NULL DEFAULT '',
      ref_title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_study_notes_ref ON study_notes(ref_type, ref_id, updated_at DESC);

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

    CREATE TABLE IF NOT EXISTS local_catalogue (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('site','film','video','canon','master','research')),
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_local_catalogue_kind ON local_catalogue(kind);

    CREATE TABLE IF NOT EXISTS reading_progress (
      item_id TEXT PRIMARY KEY,
      kind TEXT NOT NULL DEFAULT 'canon',
      title TEXT NOT NULL DEFAULT '',
      progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
      last_locator TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate v1 local_catalogue table if it had the narrower CHECK constraint
  const prevVer = db.prepare('SELECT value FROM schema_meta WHERE key = ?').get('version');
  if (prevVer && Number(prevVer.value) < 2) {
    db.exec('DROP TABLE IF EXISTS local_catalogue;');
    db.exec(`
      CREATE TABLE local_catalogue (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('site','film','video','canon','master','research')),
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX idx_local_catalogue_kind ON local_catalogue(kind);
    `);
  }

  db.prepare('INSERT OR REPLACE INTO schema_meta(key, value) VALUES (?, ?)').run('version', String(SCHEMA_VERSION));

  const stmtAddSession = db.prepare(`
    INSERT INTO practice_sessions (mode, title, duration_sec, count, note, started_at, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const stmtListSessions = db.prepare('SELECT * FROM practice_sessions ORDER BY completed_at DESC, id DESC LIMIT ?');
  const stmtDeleteSession = db.prepare('DELETE FROM practice_sessions WHERE id = ?');

  const stmtUpsertBookmark = db.prepare(`
    INSERT INTO bookmarks (kind, target_id, title, url, tags)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kind, target_id) DO UPDATE SET
      title = excluded.title,
      url = excluded.url,
      tags = excluded.tags
  `);
  const stmtListBookmarks = db.prepare('SELECT * FROM bookmarks ORDER BY created_at DESC, id DESC LIMIT ?');
  const stmtListBookmarksByKind = db.prepare('SELECT * FROM bookmarks WHERE kind = ? ORDER BY created_at DESC, id DESC LIMIT ?');
  const stmtDeleteBookmark = db.prepare('DELETE FROM bookmarks WHERE id = ?');

  const stmtAddNote = db.prepare(`
    INSERT INTO study_notes (ref_type, ref_id, ref_title, content)
    VALUES (?, ?, ?, ?)
  `);
  const stmtUpdateNote = db.prepare(`
    UPDATE study_notes SET content = ?, ref_title = COALESCE(NULLIF(?, ''), ref_title), updated_at = datetime('now')
    WHERE id = ?
  `);
  const stmtListNotes = db.prepare('SELECT * FROM study_notes ORDER BY updated_at DESC, id DESC LIMIT ?');
  const stmtDeleteNote = db.prepare('DELETE FROM study_notes WHERE id = ?');

  const stmtRecordVisit = db.prepare(`
    INSERT INTO site_visits (site_id, site_name, visit_count, last_route, last_visited_at)
    VALUES (?, ?, 1, ?, datetime('now'))
    ON CONFLICT(site_id) DO UPDATE SET
      site_name = CASE WHEN excluded.site_name <> '' THEN excluded.site_name ELSE site_visits.site_name END,
      visit_count = site_visits.visit_count + 1,
      last_route = excluded.last_route,
      last_visited_at = datetime('now')
  `);
  const stmtListVisits = db.prepare('SELECT * FROM site_visits ORDER BY last_visited_at DESC LIMIT ?');

  const stmtGetPrefs = db.prepare('SELECT key, value_json, updated_at FROM user_prefs');
  const stmtSetPref = db.prepare(`
    INSERT INTO user_prefs (key, value_json, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
  `);

  const stmtUpsertCatalogue = db.prepare(`
    INSERT INTO local_catalogue (id, kind, title, subtitle, url, tags, summary)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      subtitle = excluded.subtitle,
      url = excluded.url,
      tags = excluded.tags,
      summary = excluded.summary
  `);

  const stmtUpsertProgress = db.prepare(`
    INSERT INTO reading_progress (item_id, kind, title, progress_pct, last_locator, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(item_id) DO UPDATE SET
      title = CASE WHEN excluded.title <> '' THEN excluded.title ELSE reading_progress.title END,
      progress_pct = excluded.progress_pct,
      last_locator = excluded.last_locator,
      updated_at = datetime('now')
  `);
  const stmtListProgress = db.prepare('SELECT * FROM reading_progress ORDER BY updated_at DESC LIMIT ?');

  function plain(row) {
    return row ? {...row} : null;
  }

  return {
    path: dbPath,
    close() {
      db.close();
    },
    getSummary() {
      const s = db.prepare('SELECT COUNT(*) AS sessions, COALESCE(SUM(duration_sec), 0) AS total_sec, COALESCE(SUM(count), 0) AS total_count FROM practice_sessions').get();
      const b = db.prepare('SELECT COUNT(*) AS count FROM bookmarks').get();
      const n = db.prepare('SELECT COUNT(*) AS count FROM study_notes').get();
      const v = db.prepare('SELECT COUNT(*) AS sites, COALESCE(SUM(visit_count), 0) AS visits FROM site_visits').get();
      const c = db.prepare('SELECT kind, COUNT(*) AS count FROM local_catalogue GROUP BY kind').all();
      const catalogueCounts = Object.fromEntries(c.map(r => [r.kind, Number(r.count)]));
      let dbBytes = 0;
      if (dbPath !== ':memory:') {
        try { dbBytes = statSync(dbPath).size; } catch {}
      }
      return {
        schemaVersion: SCHEMA_VERSION,
        dbPath,
        dbBytes,
        sessions: Number(s.sessions),
        totalMinutes: Math.round(Number(s.total_sec) / 60),
        totalSeconds: Number(s.total_sec),
        totalChants: Number(s.total_count),
        bookmarks: Number(b.count),
        notes: Number(n.count),
        visitedSites: Number(v.sites),
        totalSiteVisits: Number(v.visits),
        catalogueCounts,
      };
    },
    addSession({mode = 'timer', title = '', durationSec = 0, count = 0, note = '', startedAt, completedAt} = {}) {
      const now = new Date().toISOString();
      const info = stmtAddSession.run(
        String(mode),
        String(title).slice(0, 120),
        Math.max(0, Math.floor(Number(durationSec) || 0)),
        Math.max(0, Math.floor(Number(count) || 0)),
        String(note).slice(0, 2000),
        String(startedAt || now),
        String(completedAt || now),
      );
      return plain(db.prepare('SELECT * FROM practice_sessions WHERE id = ?').get(info.lastInsertRowid));
    },
    listSessions(limit = 50) {
      return stmtListSessions.all(Math.min(500, Math.max(1, Number(limit) || 50))).map(plain);
    },
    deleteSession(id) {
      return stmtDeleteSession.run(Number(id)).changes > 0;
    },
    upsertBookmark({kind = 'page', targetId, title, url, tags = ''} = {}) {
      if (!targetId || !title || !url) throw new Error('targetId, title, and url are required');
      stmtUpsertBookmark.run(String(kind), String(targetId).slice(0, 160), String(title).slice(0, 200), String(url).slice(0, 500), String(tags).slice(0, 200));
      return plain(db.prepare('SELECT * FROM bookmarks WHERE kind = ? AND target_id = ?').get(String(kind), String(targetId).slice(0, 160)));
    },
    listBookmarks(kind = '', limit = 100) {
      const n = Math.min(500, Math.max(1, Number(limit) || 100));
      return (kind ? stmtListBookmarksByKind.all(String(kind), n) : stmtListBookmarks.all(n)).map(plain);
    },
    deleteBookmark(id) {
      return stmtDeleteBookmark.run(Number(id)).changes > 0;
    },
    addNote({refType = 'general', refId = '', refTitle = '', content} = {}) {
      const text = String(content ?? '').trim();
      if (!text) throw new Error('content is required');
      const info = stmtAddNote.run(String(refType).slice(0, 40), String(refId).slice(0, 120), String(refTitle).slice(0, 200), text.slice(0, 10000));
      return plain(db.prepare('SELECT * FROM study_notes WHERE id = ?').get(info.lastInsertRowid));
    },
    updateNote(id, {content, refTitle = ''} = {}) {
      const text = String(content ?? '').trim();
      if (!text) throw new Error('content is required');
      const res = stmtUpdateNote.run(text.slice(0, 10000), String(refTitle).slice(0, 200), Number(id));
      return res.changes > 0 ? plain(db.prepare('SELECT * FROM study_notes WHERE id = ?').get(Number(id))) : null;
    },
    listNotes(limit = 100) {
      return stmtListNotes.all(Math.min(500, Math.max(1, Number(limit) || 100))).map(plain);
    },
    deleteNote(id) {
      return stmtDeleteNote.run(Number(id)).changes > 0;
    },
    recordVisit(siteId, siteName = '', lastRoute = '') {
      if (!siteId) return null;
      stmtRecordVisit.run(String(siteId).slice(0, 40), String(siteName).slice(0, 120), String(lastRoute).slice(0, 240));
      return plain(db.prepare('SELECT * FROM site_visits WHERE site_id = ?').get(String(siteId).slice(0, 40)));
    },
    listVisits(limit = 50) {
      return stmtListVisits.all(Math.min(200, Math.max(1, Number(limit) || 50))).map(plain);
    },
    getPrefs() {
      const out = {};
      for (const row of stmtGetPrefs.all()) {
        try { out[row.key] = JSON.parse(row.value_json); } catch { out[row.key] = row.value_json; }
      }
      return out;
    },
    setPref(key, value) {
      const k = String(key ?? '').trim().slice(0, 80);
      if (!k) throw new Error('key is required');
      stmtSetPref.run(k, JSON.stringify(value));
      return {key: k, value};
    },
    upsertProgress({itemId, kind = 'canon', title = '', progressPct = 0, lastLocator = ''} = {}) {
      const id = String(itemId ?? '').trim().slice(0, 120);
      if (!id) throw new Error('itemId is required');
      const pct = Math.min(100, Math.max(0, Math.round(Number(progressPct) || 0)));
      stmtUpsertProgress.run(id, String(kind).slice(0, 40), String(title).slice(0, 200), pct, String(lastLocator).slice(0, 160));
      return plain(db.prepare('SELECT * FROM reading_progress WHERE item_id = ?').get(id));
    },
    listProgress(limit = 50) {
      return stmtListProgress.all(Math.min(200, Math.max(1, Number(limit) || 50))).map(plain);
    },
    seedCatalogue(entries = []) {
      db.exec('BEGIN');
      try {
        for (const e of entries) {
          stmtUpsertCatalogue.run(
            String(e.id),
            String(e.kind),
            String(e.title ?? '').slice(0, 300),
            String(e.subtitle ?? '').slice(0, 300),
            String(e.url ?? '').slice(0, 500),
            String(e.tags ?? '').slice(0, 300),
            String(e.summary ?? '').slice(0, 1000),
          );
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return entries.length;
    },
    searchCatalogue(query, kind = '', limit = 30) {
      const q = String(query ?? '').trim();
      const n = Math.min(100, Math.max(1, Number(limit) || 30));
      if (!q) {
        return (kind
          ? db.prepare('SELECT * FROM local_catalogue WHERE kind = ? ORDER BY title LIMIT ?').all(kind, n)
          : db.prepare('SELECT * FROM local_catalogue ORDER BY kind, title LIMIT ?').all(n)).map(plain);
      }
      const terms = q.split(/\s+/).filter(Boolean).slice(0, 6);
      const clauses = terms.map(() => '(title LIKE ? OR subtitle LIKE ? OR tags LIKE ? OR summary LIKE ? OR id LIKE ?)');
      const params = [];
      for (const t of terms) {
        const pat = `%${t}%`;
        params.push(pat, pat, pat, pat, pat);
      }
      let sql = `SELECT * FROM local_catalogue WHERE ${clauses.join(' AND ')}`;
      if (kind) {
        sql += ' AND kind = ?';
        params.push(kind);
      }
      sql += ' ORDER BY CASE WHEN title LIKE ? THEN 0 ELSE 1 END, title LIMIT ?';
      params.push(`%${q}%`, n);
      return db.prepare(sql).all(...params).map(plain);
    },
    exportBackup() {
      return {
        format: 'dharmagate-local-backup',
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        practice_sessions: db.prepare('SELECT * FROM practice_sessions ORDER BY id ASC').all().map(plain),
        bookmarks: db.prepare('SELECT * FROM bookmarks ORDER BY id ASC').all().map(plain),
        study_notes: db.prepare('SELECT * FROM study_notes ORDER BY id ASC').all().map(plain),
        site_visits: db.prepare('SELECT * FROM site_visits ORDER BY site_id ASC').all().map(plain),
        reading_progress: db.prepare('SELECT * FROM reading_progress ORDER BY item_id ASC').all().map(plain),
        user_prefs: this.getPrefs(),
      };
    },
    importBackup(payload) {
      if (!payload || payload.format !== 'dharmagate-local-backup') {
        throw new Error('Invalid backup format');
      }
      const counts = {sessions: 0, bookmarks: 0, notes: 0, visits: 0, progress: 0, prefs: 0};
      db.exec('BEGIN');
      try {
        for (const s of Array.isArray(payload.practice_sessions) ? payload.practice_sessions : []) {
          if (!['timer', 'chant', 'sound', 'reading'].includes(s.mode)) continue;
          stmtAddSession.run(s.mode, String(s.title || ''), Math.max(0, Number(s.duration_sec) || 0), Math.max(0, Number(s.count) || 0), String(s.note || ''), String(s.started_at || new Date().toISOString()), String(s.completed_at || new Date().toISOString()));
          counts.sessions++;
        }
        for (const b of Array.isArray(payload.bookmarks) ? payload.bookmarks : []) {
          if (!['site', 'film', 'video', 'canon', 'page'].includes(b.kind) || !b.target_id || !b.title || !b.url) continue;
          stmtUpsertBookmark.run(b.kind, String(b.target_id), String(b.title), String(b.url), String(b.tags || ''));
          counts.bookmarks++;
        }
        for (const n of Array.isArray(payload.study_notes) ? payload.study_notes : []) {
          if (!String(n.content || '').trim()) continue;
          stmtAddNote.run(String(n.ref_type || 'general'), String(n.ref_id || ''), String(n.ref_title || ''), String(n.content));
          counts.notes++;
        }
        for (const v of Array.isArray(payload.site_visits) ? payload.site_visits : []) {
          if (!v.site_id) continue;
          stmtRecordVisit.run(String(v.site_id), String(v.site_name || ''), String(v.last_route || ''));
          counts.visits++;
        }
        for (const p of Array.isArray(payload.reading_progress) ? payload.reading_progress : []) {
          if (!p.item_id) continue;
          stmtUpsertProgress.run(String(p.item_id), String(p.kind || 'canon'), String(p.title || ''), Math.min(100, Math.max(0, Math.round(Number(p.progress_pct) || 0))), String(p.last_locator || ''));
          counts.progress++;
        }
        if (payload.user_prefs && typeof payload.user_prefs === 'object') {
          for (const [k, val] of Object.entries(payload.user_prefs)) {
            stmtSetPref.run(String(k).slice(0, 80), JSON.stringify(val));
            counts.prefs++;
          }
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return counts;
    },
  };
}
