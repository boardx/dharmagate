const fs=require('node:fs');
const path=require('node:path');
const {isDeepStrictEqual}=require('node:util');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');

const hash=data=>createHash('sha256').update(data).digest('hex');
function readPlan(filename,build){
  if(!build)throw Error('The landmark comparison starts on the local Earth globe. Set DG_FIRST_ARRIVAL_GLOBE_BUILD.');
  const plan=JSON.parse(fs.readFileSync(filename,'utf8'));
  if(!['baseline','candidate'].includes(plan.arm)||!['study','participant'].every(k=>/^[a-f\d]{32}$/.test(plan[k])))
    throw Error('Use baseline/candidate and independently generated 32-digit hexadecimal study and participant codes.');
  const root=fs.realpathSync(plan.sourceRoot);
  const host=path.join(root,'tools/cloud-practice/globe-preview.mjs');
  const digest=createHash('sha256');
  function add(relative){
    const full=path.join(root,relative);
    if(fs.statSync(full).isDirectory()){
      for(const name of fs.readdirSync(full).sort())add(path.join(relative,name));
    }else{
      digest.update(relative+'\0'+hash(fs.readFileSync(full))+'\0');
    }
  }
  add('apps/web/src');
  add('tools/cloud-practice/globe-preview.mjs');
  const sdk=hash(fs.readFileSync(path.join(build,'Cesium.js')));
  const machine=process.platform==='darwin'?
    execFileSync('ioreg',['-rd1','-c','IOPlatformExpertDevice'],{encoding:'utf8'}).match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/)?.[1]:
    fs.readFileSync('/etc/machine-id','utf8').trim();
  if(!machine)throw Error('No device identity available');
  const meta={study:plan.study,participant:plan.participant,arm:plan.arm,source:digest.digest('hex'),sdk,
    device:hash(plan.study+'\0'+machine),firstVisitConfirmed:false};
  return {host,meta};
}

function landmarkResult(records){
  const groups={baseline:[],candidate:[]},people=new Map(),versions=new Map();
  let scope=null,rehearsals=0,duplicateCopies=0,unassigned=0;
  for(const r of records){
    if(r.mode==='automated-rehearsal'){rehearsals++;continue;}
    const c=r.comparison;
    if(!c){if(r.mode==='moderated-first-visit')unassigned++;continue;}
    if(r.mode!=='moderated-first-visit'||c.firstVisitConfirmed!==true||!['baseline','candidate'].includes(c.arm)||
       ![c.study,c.participant].every(x=>/^[a-f\d]{32}$/.test(x))||
       ![c.device,c.source,c.sdk].every(x=>/^[a-f\d]{64}$/.test(x))||
       !c.browser||!c.viewport||!r.target||!r.lang||!r.input)throw Error('Incomplete trial metadata');
    const settings=JSON.stringify([c.study,c.device,c.sdk,c.browser,c.viewport,r.target,r.requestedArea,r.lang,r.input]);
    if(scope!==null&&settings!==scope)throw Error('Device, task or configuration mismatch');
    scope=settings;
    if(people.has(c.participant)){
      if(isDeepStrictEqual(people.get(c.participant),r)){duplicateCopies++;continue;}
      throw Error('Repeated participant: resolve enrollment before comparing');
    }
    people.set(c.participant,r);
    if(versions.has(c.arm)&&versions.get(c.arm)!==c.source)throw Error('Mixed builds in one arm');
    versions.set(c.arm,c.source);
    for(const event of r.events){
      if(['globe-start','first-landmark','assisted','shortcut','unprompted-confirmed'].includes(event.kind)&&
         (!Number.isSafeInteger(event.elapsedMs)||event.elapsedMs<0))throw Error('Invalid observation time');
    }
    const start=r.events.find(e=>e.kind==='globe-start'&&e.path==='/preview/globe');
    if(!start||!Number.isFinite(start.elapsedMs))throw Error('Missing globe start');
    const site='/monastery/earth/sites/'+r.target;
    const finish=r.events.find(e=>e.kind==='first-landmark'&&(e.path===site||e.path===site+'/campus')&&
      (!r.requestedArea||e.area===r.requestedArea)&&e.walking===true&&e.stop&&e.stop!=='path'&&
      Number.isFinite(e.elapsedMs)&&e.elapsedMs>=start.elapsedMs);
    const assisted=r.events.some(e=>['assisted','shortcut'].includes(e.kind)&&e.elapsedMs>=start.elapsedMs&&(!finish||e.elapsedMs<=finish.elapsedMs));
    const confirmed=finish&&r.events.some(e=>e.kind==='unprompted-confirmed'&&e.elapsedMs>=finish.elapsedMs);
    groups[c.arm].push(confirmed&&!assisted?finish.elapsedMs-start.elapsedMs:null);
  }
  if(versions.size===2&&versions.get('baseline')===versions.get('candidate'))throw Error('Identical builds in both arms');
  const output={rehearsalsExcluded:rehearsals,duplicateCopiesExcluded:duplicateCopies,unassignedVisitsExcluded:unassigned,builds:Object.fromEntries(versions)};
  if(scope){
    const [study,device,sdk,browser,viewport,target,area,lang,input]=JSON.parse(scope);
    output.conditions={study,device,sdk,browser,viewport,target,area,lang,input};
  }
  for(const [arm,values] of Object.entries(groups)){
    const times=values.filter(v=>v!==null).sort((a,b)=>a-b);
    const within=times.filter(t=>t<=180000).length,n=values.length;
    output[arm]={visitors:n,completed:times.length,completionRate:n?times.length/n:null,withinThreeMinutes:within,
      medianCompletedMs:times.length?(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2:null};
  }
  output.candidateTargetMet=output.baseline.visitors&&output.candidate.visitors===10?output.candidate.withinThreeMinutes>=8:null;
  return output;
}

module.exports={readPlan,landmarkResult};
if(require.main===module){
  const folder=process.argv[2];
  if(!folder)throw Error('Usage: node first-landmark-report.cjs TRIAL_DIRECTORY');
  const records=fs.readdirSync(folder).filter(p=>p.endsWith('.json')).map(p=>JSON.parse(fs.readFileSync(path.join(folder,p))));
  console.log(JSON.stringify(landmarkResult(records),null,2));
}
