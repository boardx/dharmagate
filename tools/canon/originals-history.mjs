// Local operator entry point. Each input snapshot uses the same trusted books
// and citation builder as the reader. Nothing is fetched or published.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {witnessCatalog,previousWitnessRevision} from '../../apps/web/src/heart-sutra-witnesses.mjs';
import {createOriginalsApplication} from '../../apps/web/src/originals-application.mjs';
import {originalsCatalog,indexCitations} from '../../apps/web/src/originals-citations.mjs';

export function openHistory(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS original_bytes(sha TEXT PRIMARY KEY, body BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS original_editions(id TEXT PRIMARY KEY, title TEXT NOT NULL, work TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS original_versions(id TEXT NOT NULL REFERENCES original_editions(id),
      version TEXT NOT NULL, previous_version TEXT, PRIMARY KEY(id,version));
    CREATE TABLE IF NOT EXISTS original_pins(path TEXT PRIMARY KEY, record TEXT NOT NULL,
      sha TEXT NOT NULL REFERENCES original_bytes(sha));
    CREATE TABLE IF NOT EXISTS original_reviews(id INTEGER PRIMARY KEY, a TEXT NOT NULL REFERENCES original_editions(id),
      b TEXT NOT NULL REFERENCES original_editions(id), operator TEXT NOT NULL, reason TEXT NOT NULL,
      reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, revoked_by TEXT, revocation_reason TEXT, revoked_at TEXT,
      CHECK(a<b));
    CREATE UNIQUE INDEX IF NOT EXISTS active_original_pairs ON original_reviews(a,b) WHERE revoked_by IS NULL;`);
  const all = (sql,...args) => db.prepare(sql).all(...args);
  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE');
    try { const result=operation(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function auditText(value) {
    if (typeof value !== 'string' || !value.trim() || value.length > 512) throw Error('Operator and reason required');
    return value.trim();
  }
  async function ingestCatalog(catalog,readBytes,expectedLength,priorVersion) {
    const index=await indexCitations(catalog);
    return transaction(()=>{
      for (const edition of catalog.editions) {
        const work=catalog.works.find(row=>row.id===edition.workId);
        const previous=db.prepare('SELECT version FROM original_versions WHERE id=? ORDER BY rowid DESC LIMIT 1').get(edition.id);
        db.prepare('INSERT OR IGNORE INTO original_editions VALUES(?,?,?)').run(edition.id,work.title,work.id);
        const version=db.prepare('INSERT OR IGNORE INTO original_versions VALUES(?,?,?)')
          .run(edition.id,edition.contentVersion,priorVersion===undefined ? previous?.version??null : priorVersion);
        if(version.changes) db.prepare('UPDATE original_editions SET title=?, work=? WHERE id=?')
          .run(work.title,work.id,edition.id);
      }
      for (const fragment of catalog.fragments) {
        const path=index.pathFor(fragment.id), record=index.read(path), sha=record.asset.sha256;
        if (!db.prepare('SELECT 1 FROM original_bytes WHERE sha=?').get(sha)) {
          const body=readBytes(sha);
          const expected=expectedLength(record);
          if (!(body instanceof Uint8Array) || body.length!==expected ||
            createHash('sha256').update(body).digest('hex')!==sha) throw Error('Original bytes do not match manifest');
          db.prepare('INSERT INTO original_bytes VALUES(?,?)').run(sha,body);
        } else {
          const length=db.prepare('SELECT length(body) AS n FROM original_bytes WHERE sha=?').get(sha).n;
          const expected=expectedLength(record);
          if (length!==expected) throw Error('Conflicting original length');
        }
        db.prepare('INSERT OR IGNORE INTO original_pins VALUES(?,?,?)').run(path,JSON.stringify(record),sha);
      }
      return {editions:catalog.editions.length,fragments:catalog.fragments.length};
    });
  }
  return {
    close:()=>db.close(),
    async ingest(books,readBytes) {
      createOriginalsApplication({books});
      return ingestCatalog(await originalsCatalog(books),readBytes,record=>
        books.find(book=>book.id===record.edition.id).frames[record.fragment.locator.value-1].bytes);
    },
    async ingestWitnesses(commit,readEdition) {
      const catalog=witnessCatalog(commit);
      // Confirm both supplied originals even if their bytes already exist in the
      // local archive. A repeated release must not mask a misidentified input.
      const verified=new Map();
      for(const asset of catalog.assets){
        const bytes=readEdition(asset.editionId);
        if(!(bytes instanceof Uint8Array)||createHash('sha256').update(bytes).digest('hex')!==asset.sha256)
          throw Error('Witness XML does not match the pinned source');
        verified.set(asset.sha256,bytes);
      }
      return ingestCatalog(catalog,sha=>verified.get(sha),record=>verified.get(record.asset.sha256).byteLength,previousWitnessRevision(commit));
    },
    read(path) {
      const pin=db.prepare('SELECT record FROM original_pins WHERE path=?').get(path);
      return pin ? JSON.parse(pin.record) : null;
    },
    bytes(path) {
      const row=db.prepare('SELECT sha,body FROM original_pins JOIN original_bytes USING(sha) WHERE path=?').get(path);
      if(!row || createHash('sha256').update(row.body).digest('hex')!==row.sha) return null;
      return row.body;
    },
    inspect() {
      const editions=all('SELECT * FROM original_editions ORDER BY id'), reviews=all('SELECT * FROM original_reviews ORDER BY id');
      const candidates=[];
      const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
      for(const [i,a] of editions.entries()) for(const b of editions.slice(i+1)) {
        const left=normalize(a.title),right=normalize(b.title);
        const grams=s=>new Set(Array.from(s).map((_,i,chars)=>chars.slice(i,i+2).join('')));
        const x=grams(left),y=grams(right);
        const common=[...x].filter(g=>y.has(g)).length;
        if(a.work===b.work || (common && 2*common/(x.size+y.size)>=0.65))
          candidates.push({a:a.id,b:b.id,state:reviews.some(r=>r.a===a.id&&r.b===b.id&&!r.revoked_by)?'linked':'candidate'});
      }
      // Group only by active, explicit operator decisions. Never rewrite pins.
      const groups=[];
      const remaining=new Set(editions.map(e=>e.id));
      for(const edition of editions) {
        if(!remaining.delete(edition.id))continue;
        const group=[edition.id];
        for(const member of group) for(const r of reviews) {
          if(r.revoked_by)continue;
          const adjacent=r.a===member?r.b:r.b===member?r.a:null;
          if(adjacent && remaining.delete(adjacent))group.push(adjacent);
        }
        groups.push(group);
      }
      return {editions,groups,versions:all('SELECT * FROM original_versions ORDER BY rowid'),candidates,reviews,
        objects:all('SELECT count(*) AS n FROM original_bytes')[0].n,pins:all('SELECT count(*) AS n FROM original_pins')[0].n};
    },
    link(left,right,operator,reason) {
      const [a,b]=[left,right].sort();
      return Number(db.prepare('INSERT INTO original_reviews(a,b,operator,reason) VALUES(?,?,?,?)')
        .run(a,b,auditText(operator),auditText(reason)).lastInsertRowid);
    },
    undo(id,operator,reason) {
      const result=db.prepare('UPDATE original_reviews SET revoked_by=?, revocation_reason=?, revoked_at=CURRENT_TIMESTAMP WHERE id=? AND revoked_by IS NULL')
        .run(auditText(operator),auditText(reason),id);
      if(result.changes!==1) throw Error('No active link for this review');
    },
  };
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [file,command,...args]=process.argv.slice(2);
  if(!file || !['ingest','ingest-witnesses','inspect','link','undo'].includes(command)) throw Error(
    'Usage: node originals-history.mjs DB ingest AUDITED_BOOKS_JSON HASHED_JPEG_DIR | ingest-witnesses PINNED_COMMIT XML_DIR | inspect | link EDITION_A EDITION_B OPERATOR REASON | undo REVIEW_ID OPERATOR REASON');
  const store=openHistory(file);
  try {
    let result;
    if(command==='ingest') result=await store.ingest(JSON.parse(readFileSync(args[0],'utf8')),sha=>readFileSync(join(args[1],sha+'.jpg')));
    if(command==='ingest-witnesses') result=await store.ingestWitnesses(args[0],id=>readFileSync(join(args[1],id+'.xml')));
    if(command==='inspect') result=store.inspect();
    if(command==='link') result={reviewId:store.link(...args)};
    if(command==='undo') {store.undo(...args);result={revoked:true};}
    console.log(JSON.stringify(result,null,2));
  } finally {store.close();}
}
