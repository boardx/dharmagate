// Offline inventory, using operator-captured read-only responses only.
// node read-worker-baseline.mjs SCOPE.json RECEIPTS.json NEW_PRIVATE_REPORT.json
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const fields={
  d1:['id'],kv_namespace:['namespace_id'],r2_bucket:['bucket_name'],queue:['queue_name'],
  hyperdrive:['id'],service:['service'],durable_object_namespace:['class_name','namespace_id'],
  vectorize:['index_name'],analytics_engine:['dataset'],dispatch_namespace:['namespace'],
  workflow:['workflow_name'],secrets_store_secret:['store_id','secret_name']
};
const extras={durable_object_namespace:['script_name','environment'],service:['environment','entrypoint'],
  r2_bucket:['jurisdiction'],dispatch_namespace:['outbound']};
const name=v=>typeof v==='string'&&v.trim().length>0;
function time(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value))return NaN;
  const ms=Date.parse(value);
  // Date.parse normalizes impossible days and midnight overflow into a different date.
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,19)===value.slice(0,19)?ms:NaN;
}
const distinct=values=>new Set(values).size===values.length;
function inspectBindings(raw){
  if(!Array.isArray(raw))return {status:'unknown',entries:null};
  const entries=raw.map(binding=>{
    const type=binding?.type,key=binding?.name;
    if(!name(type)||!name(key))return {status:'unknown',type:name(type)?type:null,name:name(key)?key:null};
    const row={name:key,type,identifiers:{}};
    const required=Object.hasOwn(fields,type)?fields[type]:null;
    for(const field of [...(required||[]),...(Object.hasOwn(extras,type)?extras[type]:[])]){
      if(name(binding[field]))row.identifiers[field]=binding[field];
    }
    if(['plain_text','json','secret_text','ai','browser','assets','version_metadata'].includes(type))
      return {...row,status:type==='assets'?'resource-identity-unreported':'descriptor-only'};
    return {...row,status:required?.every(field=>name(row.identifiers[field]))?'identified':'unknown'};
  });
  return {status:entries.some(e=>['unknown','resource-identity-unreported'].includes(e.status))||!distinct(entries.map(e=>e.name))?'partial':'listed',entries};
}

export function readBaseline(scope,receipts){
  const {account,worker,since,asOf}=scope;
  if(!name(account)||!name(worker)||!Number.isFinite(time(since))||!Number.isFinite(time(asOf))||time(since)>time(asOf)||
      !Array.isArray(receipts))throw Error('Expected account, Worker, UTC observation window and captured response array');
  const root='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account)+'/workers/scripts/'+encodeURIComponent(worker);
  const report={scope:{account,worker,since,asOf},status:'unknown',activeDeployment:null,versions:[],previousDeployment:null,previousDeploymentStatus:'unknown',unknown:[],productionAction:'none'};
  function select(endpoint,base=root){
    const matching=receipts.filter(r=>{
      if(r?.method!=='GET'||typeof r.url!=='string'||!Number.isInteger(r.status)||r.status<100||r.status>599||
         !Number.isFinite(time(r.capturedAt))||time(r.capturedAt)<time(since)||time(r.capturedAt)>time(asOf))return false;
      const url=URL.parse(r.url);
      if(!url||url.username||url.password||url.hash)return false;
      if(endpoint==='/deployments'&&(url.searchParams.getAll('page').length>1||url.searchParams.has('page')&&url.searchParams.get('page')!=='1'))return false;
      for(const key of url.searchParams.keys())if(endpoint!=='/deployments'||!['page','per_page'].includes(key))return false;
      return url.origin+url.pathname===base+endpoint;
    }).sort((a,b)=>time(b.capturedAt)-time(a.capturedAt));
    if(matching.length>1&&time(matching[0].capturedAt)===time(matching[1].capturedAt))return null;
    // A later failed read cannot confirm that the earlier successful observation is still current.
    const latest=matching[0];
    return latest?.status===200&&latest.body?.success===true?latest:null;
  }
  // A route-detail GET describes one registered pattern. Other routes and actual
  // request precedence are outside this observation. Never infer a route from a hostname.
  if(scope.route!==undefined){
    const {zone,id,pattern}=scope.route??{};
    if(![zone,id,pattern].every(name))throw Error('Expected zone, route id and exact route pattern');
    const route=select('/'+encodeURIComponent(id),'https://api.cloudflare.com/client/v4/zones/'+encodeURIComponent(zone)+'/workers/routes');
    const rule=route?.body.result;
    const matched=rule?.id===id&&rule.pattern===pattern&&(rule.script===null||name(rule.script));
    report.route={zone,id,pattern,script:matched?rule.script:null,capturedAt:matched?route.capturedAt:null,
      status:!matched?'unknown':rule.script===worker?'assigned-to-worker':rule.script===null?'unassigned':'assigned-to-other-worker'};
  }
  const receipt=select('/deployments');
  const result=receipt?.body.result;
  // The API defines the first deployment on the first page as the deployment actively serving traffic.
  function validDeployment(d){
    return name(d?.id)&&d.strategy==='percentage'&&Array.isArray(d.versions)&&d.versions.length>0&&
      d.versions.every(v=>name(v?.version_id)&&Number.isFinite(v.percentage)&&v.percentage>=0&&v.percentage<=100)&&
      distinct(d.versions.map(v=>v.version_id))&&Math.abs(d.versions.reduce((a,v)=>a+v.percentage,0)-100)<=0.000001;
  }
  function readVersions(deployment){
    return deployment.versions.map(({version_id:id,percentage})=>{
      const detail=select('/versions/'+encodeURIComponent(id)),record=detail?.body.result;
      const valid=record?.id===id,resources=valid?record.resources:null;
      const bindings=inspectBindings(resources?.bindings),tag=resources?.script_runtime?.migration_tag;
      return {id,percentage,versionReadback:valid?detail.capturedAt:null,bindings,migrationTag:name(tag)?tag:null};
    });
  }
  const incomplete=version=>!version.versionReadback||version.bindings.status!=='listed'||!version.migrationTag;
  const deployments=result?.deployments;
  if(!Array.isArray(deployments)||!validDeployment(deployments[0])){
    report.unknown.push('active deployment and traffic');return report;
  }
  const [active,previous]=deployments;
  report.activeDeployment={id:active.id,capturedAt:receipt.capturedAt};
  report.versions=readVersions(active);
  report.unknown.push(...report.versions.filter(incomplete).map(v=>v.id));
  // The second deployment on the very same first page is the immediate predecessor.
  // Reused versions and split traffic are legitimate, including after rollbacks.
  if(validDeployment(previous)&&previous.id!==active.id){
    const versions=readVersions(previous);
    report.previousDeployment={id:previous.id,capturedAt:receipt.capturedAt,versions};
    report.versionComparisons=versions.flatMap(prior=>report.versions.map(current=>{
      const before=prior.bindings.entries,after=current.bindings.entries;
      let changedBindingDescriptors=null;
      if(before&&after&&[...before,...after].every(b=>name(b.name))&&distinct(before.map(b=>b.name))&&distinct(after.map(b=>b.name))){
        const names=[...new Set([...before,...after].map(b=>b.name))].sort();
        changedBindingDescriptors=names.filter(name=>!isDeepStrictEqual(before.find(b=>b.name===name),after.find(b=>b.name===name)));
      }
      return {previousVersion:prior.id,currentVersion:current.id,changedBindingDescriptors,
        comparisonScope:'reported, non-secret binding descriptors only',
        migrationTagChanged:prior.migrationTag&&current.migrationTag?prior.migrationTag!==current.migrationTag:null};
    }));
    report.previousDeploymentStatus=versions.some(incomplete)?'partial':'observed';
  }
  report.status=report.unknown.length?'partial':'observed';
  return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==5)throw Error('Expected scope, captured receipts and a new private report path');
  const parse=async p=>JSON.parse(await readFile(p,'utf8'));
  const report=readBaseline(await parse(process.argv[2]),await parse(process.argv[3]));
  await writeFile(process.argv[4],JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({status:report.status,versions:report.versions.length,unknown:report.unknown.length}));
}
