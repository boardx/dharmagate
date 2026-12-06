// Offline reconciliation of normalized, read-only Worker receipts. No upload, traffic or database commands.
// node reconcile-upload-receipt.mjs EXPECTED.json READBACK.json
import {createHash} from 'node:crypto';
import {inspectReleasePackage} from './inspect-release-package.mjs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
const id=value=>typeof value==='string'&&value.trim()===value&&value.length>0;
function isoTime(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value))return false;
  const whole=value.slice(0,19),parsed=Date.parse(whole+'Z');
  return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,19)===whole;
}
// ISO fields have fixed width here. Removing trailing fractional zeroes preserves exact UTC ordering.
function timeKey(value){
  const [whole,fraction='']=value.slice(0,-1).split('.');
  return whole+'.'+fraction.replace(/0+$/,'');
}
const unique=values=>new Set(values).size===values.length;
const pins=contract=>digest(contract?.bindingIdentitySha256)&&digest(contract?.durableObjectClassesSha256)&&
  digest(contract?.migrationHistorySha256)&&id(contract?.activeMigrationTag);

function scopedVersionReadback(expected,observed){
  return id(expected?.account)&&id(expected?.worker)&&isoTime(expected?.attemptedAt)&&
    observed?.account===expected.account&&observed.worker===expected.worker&&
    observed.versionSource==='official-read-only-version-and-code'&&isoTime(observed.observedAt)&&
    timeKey(observed.observedAt)>=timeKey(expected.attemptedAt);
}
function validVersionList(versions){
  return Array.isArray(versions)&&versions.every(v=>id(v?.id))&&unique(versions.map(v=>v.id));
}
function confirmedPrevious(previous,versions){
  if(!id(previous?.id)||!digest(previous.artifactSha256)||!pins(previous.contract))return false;
  const version=versions.find(v=>v.id===previous.id);
  return version?.artifactSha256===previous.artifactSha256&&isDeepStrictEqual(version.contract,previous.contract);
}

export function reconcileUpload(expected,observed){
  const result={status:'unresolved',reason:'',matchingVersion:null,activeTraffic:null,
    automaticUpload:false,automaticTrafficChange:false,businessDataAction:'none',
    rollbackScope:'A Worker version switch changes code routing. It does not restore D1 or Durable Object records.'};
  const stop=reason=>({...result,reason});
  if(!id(expected?.account)||!id(expected?.worker)||!id(expected?.attemptTag)||!isoTime(expected?.attemptedAt)||
    !digest(expected?.artifactSha256)||!id(expected?.previous?.id)||!digest(expected?.previous?.artifactSha256)||!pins(expected?.previous?.contract))
    return stop('Expected scope, attempt, baseline or lifecycle is incomplete');
  if(!scopedVersionReadback(expected,observed)||observed.trafficSource!=='official-read-only-active-deployment')
    return stop('Scope, readback provenance or observation time is unconfirmed');
  const {versions,traffic}=observed;
  if(!validVersionList(versions)||
    !Array.isArray(traffic)||!traffic.length||!traffic.every(row=>id(row?.version)&&Number.isFinite(row.percent)&&row.percent>=0&&row.percent<=100)||
    !unique(traffic.map(r=>r.version))||Math.abs(traffic.reduce((sum,r)=>sum+r.percent,0)-100)>0.000001)
    return stop('Version records or active traffic weights are incomplete');
  const previous=expected.previous;
  if(!confirmedPrevious(previous,versions))return stop('Previous version or lifecycle readback differs');
  result.activeTraffic=traffic;
  const candidates=versions.filter(v=>v.attemptTag===expected.attemptTag);
  if(candidates.length!==1)return stop(candidates.length?'Several versions carry the attempt tag':'No readback matches this attempt; absence does not prove upload failure');
  const candidate=candidates[0];
  if(candidate.id===previous.id||candidate.artifactSha256!==expected.artifactSha256||
    !isoTime(candidate.createdAt)||timeKey(candidate.createdAt)<timeKey(expected.attemptedAt)||
    timeKey(candidate.createdAt)>timeKey(observed.observedAt))
    return stop('Candidate identity, code bytes or attempt interval differs');
  result.matchingVersion=candidate.id;
  if(!isDeepStrictEqual(candidate.contract,previous.contract))return stop('Bindings, migration history or Durable Object classes differ');
  if(traffic.some(row=>row.version!==previous.id&&row.version!==candidate.id))return stop('Another active version requires independent reconciliation');
  const weight=traffic.find(r=>r.version===candidate.id)?.percent??0;
  return {...result,status:weight===0?'candidate-stored':weight===100?'candidate-active':'split-traffic',
    reason:'Matching attempt and code confirmed by supplied readbacks',candidatePercent:weight,previousVersion:previous.id};
}
// Checking a retained archive is a separate operation from reconciling upload state.
export async function inspectRollbackArchive(expected,observed,directory,inventoryBytes){
  const upload = reconcileUpload(expected,observed);
  const report = {upload,rollbackArchive:{verified:false,checkedFiles:0}};
  const stop = reason => ({...report,rollbackArchive:{...report.rollbackArchive,reason}});
  if(!scopedVersionReadback(expected,observed)||!validVersionList(observed.versions)||
      !confirmedPrevious(expected.previous,observed.versions))
    return stop('Previous version scope, readback or lifecycle unconfirmed');
  const previous=expected.previous;
  if(!digest(previous.archiveInventorySha256)||!(inventoryBytes instanceof Uint8Array)||
      createHash('sha256').update(inventoryBytes).digest('hex')!==previous.archiveInventorySha256)
    return stop('Previous version archive inventory digest unconfirmed');
  let archive;
  try {archive=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(inventoryBytes));}
  catch {return stop('Previous version archive inventory unreadable');}
  if(!id(archive?.workerFile)||!id(archive.runtimeConfigFile)||archive.workerFile===archive.runtimeConfigFile||
      !Object.hasOwn(archive.files??{},archive.workerFile)||archive.files[archive.workerFile]!==previous.artifactSha256||
      !digest(previous.contract.runtimeConfigSha256)||!Object.hasOwn(archive.files,archive.runtimeConfigFile)||
      archive.files[archive.runtimeConfigFile]!==previous.contract.runtimeConfigSha256)
    return stop('Archived Worker or runtime configuration is not pinned to the previous readback');
  const check=await inspectReleasePackage(directory,archive,previous.id);
  return {...report,rollbackArchive:{verified:check.ok,version:previous.id,checkedFiles:check.checkedFiles,
    failures:check.failures}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [expectedPath,readbackPath,...extra]=process.argv.slice(2);
  if(!expectedPath||!readbackPath||(extra.length && (extra.length!==3||extra[0]!=='--check-rollback')))
    throw Error('Expected EXPECTED.json READBACK.json [--check-rollback PRIOR_DIRECTORY REVIEWED_INVENTORY.json]');
  const parse=async path=>{try{return JSON.parse(await readFile(path,'utf8'));}catch{throw Error('Unreadable receipt JSON');}};
  const expected=await parse(expectedPath),observed=await parse(readbackPath);
  const report=extra.length?await inspectRollbackArchive(expected,observed,extra[1],await readFile(extra[2])):reconcileUpload(expected,observed);
  console.log(JSON.stringify(report,null,2));
  const unresolved=(extra.length?report.upload:report).status==='unresolved';
  if(unresolved||(extra.length&&!report.rollbackArchive.verified))process.exitCode=2;
}
