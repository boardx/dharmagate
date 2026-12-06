// The development SQLite file contains source handles and hashes only. Opening a
// generation rebuilds its postings from an independently supplied current source.
import {createLexicalRepository,sha256,sourceFingerprint} from '../../apps/web/src/evidence-search/index.mjs';

const idPattern=/^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/;
const shaPattern=/^[a-f0-9]{64}$/;
const format='bm25-nfc-han-bigram-v1';
const key=handle=>handle.editionId+'\0'+handle.segmentId;
const order=(a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0;

export function indexHistory(db,{readCurrent,readOnly=false}){
  if(typeof readCurrent!=='function')throw Error('CURRENT_PUBLIC_SOURCE_REQUIRED');
  if(!readOnly)db.exec(`CREATE TABLE IF NOT EXISTS dg_index_generation (id TEXT PRIMARY KEY, manifest TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS dg_index_head (slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT);
    INSERT OR IGNORE INTO dg_index_head VALUES(1,NULL)`);
  const head=()=>db.prepare('SELECT id FROM dg_index_head WHERE slot=1').get().id;
  function validate(handles,vectorRevision){
    if(!Array.isArray(handles)||handles.length>20000||vectorRevision!==null&&!shaPattern.test(vectorRevision))throw Error('INVALID_GENERATION_INPUT');
    const seen=new Set();
    for(const h of handles){
      if(typeof h?.editionId!=='string'||typeof h.segmentId!=='string'||!idPattern.test(h.editionId)||!idPattern.test(h.segmentId)||seen.has(key(h)))throw Error('INVALID_GENERATION_HANDLE');
      seen.add(key(h));
    }
  }
  async function collect(handles,vectorRevision,strict){
    validate(handles,vectorRevision);
    const pins=[],records=[];
    let indexedCharacters=0;
    for(const handle of [...handles].sort(order)){
      const r=structuredClone(await readCurrent({editionId:handle.editionId,segmentId:handle.segmentId}));
      if(!r||r.rights?.public!==true||r.rights.status!=='active'||r.rights.display!==true||r.rights.search!==true){
        if(strict)throw Error('GENERATION_SOURCE_UNAVAILABLE');
        continue;
      }
      if(key(r)!==key(handle)||typeof r.text!=='string'||r.text.length>16000||await sha256(r.text)!==r.segmentSha256)throw Error('GENERATION_SOURCE_CHANGED');
      indexedCharacters+=r.text.length+(r.title?.length||0);
      if(indexedCharacters>4_000_000)throw Error('INDEX_CAPACITY_EXCEEDED');
      const pin={editionId:r.editionId,segmentId:r.segmentId,fingerprint:await sourceFingerprint(r),
        vectorEligible:vectorRevision!==null&&r.rights.embedding===true};
      pins.push(pin);records.push(r);
    }
    const manifest={format,vectorRevision,pins};
    const encoded=JSON.stringify(manifest),revision=await sha256(encoded);
    const admittedHandles=new Set(pins.map(key));
    const vectorHandles=new Set(pins.filter(pin=>pin.vectorEligible).map(key));
    const liveRead=async request=>{
      if(!admittedHandles.has(key(request)))return null;
      const r=await readCurrent(request);
      if(r?.rights?.public!==true)return null;
      return {...r,rights:{...r.rights,embedding:r.rights.embedding===true&&vectorHandles.has(key(r))}};
    };
    const lexical=createLexicalRepository({records,readCurrent:liveRead,revision});
    return {revision,encoded,repository:Object.freeze({...lexical,vectorRevision})};
  }
  async function build(handles,vectorRevision=null){
    const result=await collect(handles,vectorRevision,false);
    db.prepare('INSERT OR IGNORE INTO dg_index_generation VALUES(?,?)').run(result.revision,result.encoded);
    return result.revision;
  }
  async function open(revision=head()){
    if(!shaPattern.test(revision||''))throw Error('NO_INDEX_GENERATION');
    const row=db.prepare('SELECT manifest FROM dg_index_generation WHERE id=?').get(revision);
    if(!row||await sha256(row.manifest)!==revision)throw Error('GENERATION_MANIFEST_INVALID');
    const manifest=JSON.parse(row.manifest);
    if(manifest.format!==format)throw Error('GENERATION_FORMAT_UNAVAILABLE');
    const rebuilt=await collect(manifest.pins,manifest.vectorRevision,true);
    if(rebuilt.revision!==revision)throw Error('GENERATION_SOURCE_CHANGED');
    return rebuilt.repository;
  }
  async function activate(revision,expected){
    await open(revision);
    const result=db.prepare('UPDATE dg_index_head SET id=? WHERE slot=1 AND id IS ?').run(revision,expected);
    if(result.changes!==1)throw Error('ACTIVE_GENERATION_CHANGED');
    return revision;
  }
  return readOnly?{open,head}:{build,open,activate,head};
}
