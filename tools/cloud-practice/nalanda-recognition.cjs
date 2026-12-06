const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');

const spaces={'temple-3':'tower','m9-court':'court',cell:'cell','m9-north-cell':'cell'};
const answers=new Set(['tower','court','cell','other','unsure']);
const campus='/monastery/earth/sites/DG-28/campus';

async function prepareRecognition(context,origin,lang){
  const {campusTeachingWalkSource,unmarkedCampusTerrain}=await import('../../apps/web/src/earth/nalanda-campus-client.mjs');
  const ground=unmarkedCampusTerrain();
  // Serve the normal ground and collision data with visitor wayfinding signs removed.
  // The study changes only this local browser context.
  const style='<style>main>:not(#campus-walk):not([data-recognition-instructions]),#campus-walk>:not(#campus-start):not(#campus-canvas):not(#walk-touch):not(#campus-controls),#campus-controls>:not(#campus-direction-pad){display:none!important}</style>';
  const instructions=lang==='en'?'Walk freely. Use W, A, S, D to move, Q or E to turn, or use the touch controls. Tell the observer what kind of space you recognise.':
    '请自由步行。用 W、A、S、D 移动，Q、E 转向，或用触屏控件操作。请告诉观察员，你认出了什么空间。';
  const start=origin+campus+'?lang='+lang;
  await context.route('**/*',route=>{
    if(route.request().resourceType()==='document'&&route.request().url()!==start)return route.abort();
    return route.fallback();
  });
  await context.route(start,async route=>{
    const response=await route.fetch({url:start+'&destination=m9'});
    if(!response.ok())throw Error('Local campus unavailable');
    const page=(await response.text()).replace('</head>',style+'</head>')
      .replace('<body><main>','<body><main><p data-recognition-instructions>'+instructions+'</p>')
      .replace('aria-describedby="campus-help"','');
    await route.fulfill({response,body:page});
  });
  await context.route(origin+campus+'/terrain.js*',route=>route.fulfill({contentType:'text/javascript',body:ground}));
  const build=createHash('sha256').update(campusTeachingWalkSource(null)).update(ground).update(style).update(JSON.stringify(spaces)).digest('hex');
  return {start,build};
}

function recordAnswer(trial,event,answer){
  if(!answers.has(answer)||!event.walking||event.path!==campus||!Object.hasOwn(spaces,event.stop))return null;
  if(trial.events.some(e=>e.kind==='recognition-answer'&&spaces[e.stop]===spaces[event.stop]))return null;
  return {...event,kind:'recognition-answer',answer};
}

function recognitionReport(records){
  let rehearsals=0,duplicates=0,build=null,identified=0;
  const visitors=new Map(),perSpace={tower:0,court:0,cell:0};
  for(const r of records){
    if(!r.recognition)continue;
    if(r.mode==='automated-rehearsal'){rehearsals++;continue;}
    const c=r.recognition;
    if(r.mode!=='moderated-first-visit'||!c.firstVisitConfirmed||!/^([a-f0-9]{32})$/.test(c.participant)||
       !/^[a-f0-9]{64}$/.test(c.build))throw Error('Missing first-visit or build information');
    if(build&&build!==c.build)throw Error('Separate different study builds');
    build=c.build;
    if(visitors.has(c.participant)){
      if(!isDeepStrictEqual(visitors.get(c.participant),r))throw Error('Conflicting observations for one visitor');
      duplicates++;continue;
    }
    visitors.set(c.participant,r);
    if(r.events.some(e=>e.kind==='assisted'))continue;
    let correct=0;
    for(const expected of Object.keys(perSpace)){
      const first=r.events.find(e=>e.kind==='recognition-answer'&&e.path===campus&&e.walking&&spaces[e.stop]===expected);
      if(first?.answer===expected){perSpace[expected]++;correct++;}
    }
    if(correct===3&&r.status==='finished')identified++;
  }
  return {firstVisitors:visitors.size,identifiedAllThree:identified,correctBySpace:perSpace,
    targetMet:visitors.size===5?identified>=4:null,rehearsalsExcluded:rehearsals,duplicateFilesExcluded:duplicates,build};
}
module.exports={prepareRecognition,recordAnswer,recognitionReport};
if(require.main===module){
  const dir=process.argv[2];
  if(!dir)throw Error('Usage: node nalanda-recognition.cjs TRIAL_DIRECTORY');
  const rows=fs.readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>JSON.parse(fs.readFileSync(path.join(dir,n))));
  console.log(JSON.stringify(recognitionReport(rows),null,2));
}
