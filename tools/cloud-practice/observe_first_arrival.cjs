// Local moderated development trial. Use --rehearsal to exercise recording without a participant.
const {chromium}=require('playwright');
const {createInterface}=require('node:readline/promises');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {createHash,randomBytes}=require('node:crypto');
const {participantControls,consentPage}=require('./arrival-participant.cjs');

function browserProbe({compare,origin}){
  if(window!==window.top||location.origin!==origin)return;
  function position(){
    const url=new URL(location.href),canvas=document.getElementById('campus-canvas');
    const coord=key=>{
      const raw=canvas?.dataset[key],n=Number(raw);
      return raw!==undefined && raw!=='' && Number.isFinite(n)?n:null;
    };
    const point=url.searchParams.get('point'),walking=Boolean(canvas&&!canvas.hidden&&coord('x')!==null);
    const chooser=url.pathname==='/monastery/earth/sites/DG-01'&&!walking&&
      ['#visit-areas','#emei-region'].includes(url.hash);
    const area=chooser?null:url.searchParams.get('area')||
      (url.pathname==='/monastery/earth/sites/DG-01'?
        ({baoguo:'foothill',huazang:'summit',wannian:'mid-slope'})[point]||
          (walking||url.hash==='#first-walk'?document.querySelector('[data-emei-area]')?.dataset.emeiArea:null):
        document.querySelector('[data-walk-plan]')?.dataset.walkPlan||
          (url.pathname.endsWith('/DG-28/campus')?'campus':null));
    return {path:url.pathname,area:area||null,point,walking,atAreaChooser:chooser,
      anchor:url.hash.slice(1)||null,
      focusedSite:document.activeElement?.closest?.('[data-site]')?.dataset.site||
        document.activeElement?.closest?.('li[id^="DG-"]')?.id||null,
      selectedMapSite:document.querySelector('#sites [aria-current="location"]')?.dataset.site||null,
      stop:canvas?.dataset.stop||url.searchParams.get('stop'),x:coord('x'),z:coord('z')};
  }
  window.firstArrivalPosition=position;
  const record=(kind,extra={})=>window.arrivalRecord({kind,...extra,...position(),epochMs:performance.timeOrigin+performance.now()});
  document.addEventListener('DOMContentLoaded',()=>{
    if(compare&&location.pathname==='/preview/globe')
      window.arrivalRecord({kind:'globe-start',...position(),epochMs:performance.timeOrigin});
    record('arrived');
  });
  if(compare)document.addEventListener('click',event=>{
    if(event.target.closest?.('#visit-next,#visit-prev,#walk-guide,#visit-return'))
      record('shortcut');
  },true);
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('[data-region-target], [data-area-entry], #emei-region svg a, [data-site-primary], #campus-start');
    const marker=event.target.closest?.('[data-site]');
    if(marker?.dataset.site)record('site-selected',{chosenSite:marker.dataset.site});
    if(link?.id==='campus-start')record('walk-start');
    else if(link?.hasAttribute('data-region-target'))record('region-selected',{chosenArea:link.dataset.regionTarget});
    else if(link?.matches('[data-area-entry], #emei-region svg a')){
      const point=new URL(link.getAttribute('href'),location.href).searchParams.get('point');
      const chosenArea={baoguo:'foothill',huazang:'summit',wannian:'mid-slope'}[point];
      if(chosenArea)record('region-selected',{chosenArea});
    }else if(link?.hasAttribute('data-site-primary')){
      const dest=new URL(link.href,location.href),site=dest.pathname.match(/\/(DG-\d{2})(?:\/|$)/)?.[1];
      if(site){
        record('site-entered',{chosenSite:site});
        if(dest.hash==='#first-walk'||dest.pathname.endsWith('/campus'))record('region-selected',{chosenSite:site});
      }
    }
  },true);
  let awaiting=null,moved=false;
  function arm(input){
    if(!moved&&!awaiting){
      const p=position();
      if(p.walking&&p.x!==null&&p.z!==null)awaiting={...p,input};
    }
  }
  document.addEventListener('keydown',e=>{
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown'].includes(e.code)&&e.target?.id==='campus-canvas')arm('keyboard');
  },true);
  document.addEventListener('pointerdown',e=>{
    if(e.target.closest?.('#touch-walk,[data-action="forward"],[data-action="back"],[data-action="left"],[data-action="right"]'))arm(e.pointerType);
  },true);
  document.addEventListener('click',e=>{
    if(e.target.closest?.('a,button')&&!e.target.closest?.('[data-action]'))awaiting=null;
  },true);
  let landmarkRecorded=false;
  new MutationObserver(()=>{
    if(compare&&(awaiting||moved)&&!landmarkRecorded){
      const stop=document.querySelector('#campus-stops li')?.id;
      const now=position();
      if(now.walking&&now.stop&&stop==='stop-'+now.stop){
        landmarkRecorded=true;
        record('first-landmark');
      }
    }
    if(!awaiting||moved)return;
    const now=position();
    if(now.x!==null&&now.z!==null&&Math.hypot(now.x-awaiting.x,now.z-awaiting.z)>.02){
      moved=true;record('first-movement',{input:awaiting.input,from:{x:awaiting.x,z:awaiting.z}}).then(()=>{window.firstArrivalMoved=true;});
    }
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-x','data-z',...(compare?['data-stop']:[])]});
}

function receiptHash(secret){
  return createHash('sha256').update(secret).digest('hex');
}

function eraseRecord(output,file){
  const recorded=fs.fstatSync(file);
  const existing=fs.lstatSync(output,{throwIfNoEntry:false});
  if(!existing)return;
  if(existing.dev!==recorded.dev||existing.ino!==recorded.ino)throw Error('Record file has changed');
  fs.ftruncateSync(file,0);
  fs.unlinkSync(output);
}

function withdrawSavedVisit(output,code){
  if(!/^[a-f0-9]{32}$/.test(code))throw Error('Invalid withdrawal code');
  const file=fs.openSync(output,fs.constants.O_RDWR|fs.constants.O_NOFOLLOW);
  try{
    const record=JSON.parse(fs.readFileSync(file,'utf8'));
    if(record.withdrawalHash!==receiptHash(code))throw Error('Invalid withdrawal code');
    eraseRecord(output,file);
  }finally{fs.closeSync(file);}
}

async function main({args=process.argv.slice(2),automatedParticipant,inputStream=process.stdin}={}){
  const stopped=args[0]==='--rehearsal-stop',rehearsal=stopped||args[0]==='--rehearsal';
  if(args[0]==='--withdraw'){
    if(args.length!==2)throw Error('Usage: --withdraw TRIAL.json');
    const terminal=createInterface({input:inputStream,output:process.stdout});
    try{withdrawSavedVisit(args[1],(await terminal.question('Withdrawal code / 撤回码: ')).trim());}
    finally{terminal.close();}
    return;
  }
  if(rehearsal)args.shift();
  function option(name,fallback,allowed){
    const i=args.indexOf(name);
    if(i<0)return fallback;
    const value=args.splice(i,2)[1];
    if(!allowed.includes(value)||args.includes(name))throw Error('Invalid '+name);
    return value;
  }
  const lang=option('--lang','zh',['zh','en']),input=option('--input','keyboard',['keyboard','touch']);
  const areaIndex=args.indexOf('--area');
  const chosenArea=areaIndex>=0?args.splice(areaIndex,2)[1]:'foothill';
  if(!['foothill','summit'].includes(chosenArea))throw Error('Choose foothill or summit for the Emei walk');
  const globeBuild=process.env.DG_FIRST_ARRIVAL_GLOBE_BUILD;
  const ri=args.indexOf('--recognition');
  const participant=ri<0?null:args.splice(ri,2)[1];
  if(ri>=0&&!/^[a-f0-9]{32}$/.test(participant))throw Error('Use a random 32-digit hexadecimal enrollment code');
  const ci=args.indexOf('--comparison');
  const comparison=ci<0?null:require('./first-landmark-report.cjs').readPlan(args.splice(ci,2)[1],globeBuild);
  if(comparison&&rehearsal)throw Error('Scripted movement is not an unprompted first visit');
  if(args.length!==2||!/^DG-(0[1-9]|[1-7][0-9]|8[01])$/.test(args[0]))throw Error(
    'Usage: node observe_first_arrival.cjs [--rehearsal|--rehearsal-stop] [--lang zh|en] [--input keyboard|touch] [--area foothill|summit] DG-01 NEW-TRIAL.json');
  const [target,output]=args;
  if(participant&&(rehearsal||comparison||target!=='DG-28'||globeBuild))throw Error('Recognition uses the loopback DG-28 campus');
  if(areaIndex>=0&&target!=='DG-01')throw Error('Area selection here is specific to Emei');
  const {supportsFirstVisit}=await import('../../apps/web/src/earth/first-visit.mjs');
  if(rehearsal&&!stopped&&target!=='DG-28'&&!supportsFirstVisit(target))throw Error('No first-person walk registered for '+target);
  // Refuse an existing filename before the visitor starts. Keep observations after an interrupted trial.
  if(fs.existsSync(output))throw Error('Output already exists');
  let file,withdrawn=false;
  const requestedArea=target==='DG-01'&&(areaIndex>=0||rehearsal&&!stopped)?chosenArea:null;
  const started=Date.now(),trial={target,requestedArea,lang,input,mode:rehearsal||automatedParticipant?'automated-rehearsal':'moderated-first-visit',
    entry:participant?'unlabelled campus from south entrance':globeBuild?'loopback earth map':'loopback earth directory',status:'interrupted',events:[]};
  const save=()=>{if(file===undefined||withdrawn)return;const data=Buffer.from(JSON.stringify(trial,null,2)+'\n');fs.writeSync(file,data,0,data.length,0);fs.ftruncateSync(file,data.length);};
  let preview,browser,terminal;
  try{
    if(globeBuild){
      const {startGlobePreview}=await import(comparison?require('node:url').pathToFileURL(comparison.host).href:'./globe-preview.mjs');
      const host=await startGlobePreview({build:globeBuild,port:0});
      preview={url:host.origin,close:host.close};
    }else{
      const {startPreview}=await import('./preview.mjs');
      preview=await startPreview({host:'127.0.0.1',port:0});
    }
    browser=await chromium.launch({headless:rehearsal||Boolean(automatedParticipant),executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const touch=input==='touch';
    const context=await browser.newContext({locale:lang==='en'?'en-US':'zh-CN',...(touch?
      {viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{})});
    await context.route('**/*',r=>new URL(r.request().url()).origin===preview.url?r.continue():r.abort());
    const recognition=participant?await require('./nalanda-recognition.cjs').prepareRecognition(context,preview.url,lang):null;
    const page=await context.newPage();
    let driver;
    if(!rehearsal){
      await page.setContent(consentPage(lang));
      if(comparison||recognition){
        await page.locator('#agree').evaluate((button,{en,recognition})=>{
          const label=document.createElement('label'),box=document.createElement('input');
          box.type='checkbox';button.disabled=true;
          box.onchange=()=>{button.disabled=!box.checked;};
          if(recognition){
            const info=document.createElement('p');
            info.textContent=en?'The observer also records a category for your first answer at each space. Your spoken words are not saved.':'观察员还会记录各空间首次回答的类别，不保存口述原话。';
            button.before(info);
          }
          label.append(box,en?'This is my first visit to this task in either version.':'我之前未在任一版本尝试本次任务。');
          button.before(label);
        },{en:lang==='en',recognition:Boolean(recognition)});
      }
      const consent=page.evaluate(()=>new Promise(resolve=>{
        document.querySelector('#agree').onclick=()=>resolve(true);
        document.querySelector('#decline').onclick=()=>resolve(false);
      }));
      driver=automatedParticipant?.(page);
      const accepted=driver?await Promise.race([consent,driver.then(()=>consent)]):await consent;
      if(!accepted){await driver;return;}
    }
    if(recognition)trial.recognition={participant,build:recognition.build,firstVisitConfirmed:true};
    if(comparison){
      trial.comparison={...comparison.meta,browser:browser.version(),viewport:page.viewportSize(),firstVisitConfirmed:true};
    }
    const receipt=rehearsal?null:randomBytes(16).toString('hex');
    if(receipt)trial.withdrawalHash=receiptHash(receipt);
    file=fs.openSync(output,'wx',0o600);
    save();
    let epoch=started;
    let endVisit;
    const withdrawnVisit=new Promise(resolve=>{endVisit=resolve;});
    page.once('close',endVisit);
    function append(event){
      if(withdrawn)return;
      const {epochMs,...detail}=event;
      trial.events.push({...detail,elapsedMs:Math.max(0,Math.round(epochMs-epoch))});save();
    }
    await page.exposeBinding('arrivalRecord',({frame},event)=>{
      if(frame===page.mainFrame()&&new URL(frame.url()).origin===preview.url)append(event);
    });
    if(!rehearsal){
      await page.exposeBinding('participantAction',({frame},kind,event)=>{
        if(withdrawn||frame!==page.mainFrame()||new URL(frame.url()).origin!==preview.url)return;
        if(kind==='withdraw'){
          eraseRecord(output,file);
          withdrawn=true;
          endVisit();
        }else if(kind==='help'||kind==='lost')append({...event,kind,reportedBy:'participant'});
      });
      await page.addInitScript(participantControls,{lang,receipt,origin:preview.url});
    }
    await page.addInitScript(browserProbe,{compare:Boolean(comparison),origin:preview.url});
    epoch=Date.now();
    await page.goto(recognition?.start??(preview.url+(globeBuild?'/preview/globe':'/monastery/earth')+'?lang='+lang));
    async function activate(selector){
      const control=page.locator(selector);
      if(touch)await control.tap();
      else{await control.focus();await control.press('Enter');}
    }
    async function observedPosition(){
      return page.evaluate(origin=>{
        if(location.origin!==origin||typeof window.firstArrivalPosition!=='function')return null;
        return {...window.firstArrivalPosition(),epochMs:performance.timeOrigin+performance.now()};
      },preview.url);
    }
    async function note(kind){
      const event=await observedPosition();
      if(event)append({kind,...event});
    }
    if(stopped){
      await note('lost');await note('observer-stopped');
    }else if(rehearsal){
      if(globeBuild){
        await page.locator('#search').fill(target);
        await activate('#sites button[data-site="'+target+'"]');
        await activate('#selection [data-site-primary]');
      }else await activate('#'+target+' [data-site-primary]');
      const targetPath='/monastery/earth/sites/'+target;
      await page.waitForURL(url=>url.pathname===targetPath||url.pathname===targetPath+'/campus',
        {waitUntil:'domcontentloaded'});
      await note('help');await note('lost');
      if(target==='DG-01'){
        const link=chosenArea==='summit'?'[data-area-entry="huazang"]':'[data-region-target="foothill"]';
        await activate(link);
      }
      await activate('#campus-start');
      await page.waitForFunction(()=>{const canvas=document.getElementById('campus-canvas');
        return canvas&&!canvas.hidden&&window.firstArrivalPosition().x!==null;});
      const waitForMovement=()=>page.waitForFunction(()=>window.firstArrivalMoved===true,null,{timeout:30000});
      if(touch){
        const forward=page.locator('[data-action="forward"]');
        await forward.scrollIntoViewIfNeeded();
        const box=await forward.boundingBox();
        if(!box)throw Error('Forward control is unavailable');
        const cdp=await context.newCDPSession(page);
        try{
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
          await waitForMovement();
        }finally{
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
        }
      }else{
        await page.locator('#campus-canvas').focus();await page.keyboard.down('w');
        try{await waitForMovement();}finally{await page.keyboard.up('w');}
      }
    }else{
      terminal=createInterface({input:inputStream,output:process.stdout});
      console.log('Observe the visitor. Enter help or lost at the event, done after the task, or stop for an unfinished trial.');
      if(comparison)console.log('Enter assist for a prompt. Enter unprompted after observing arrival without help; done alone does not attest to an unprompted arrival.');
      if(recognition)console.log('Code the visitor’s own first answer: answer tower|court|cell|other|unsure. Enter assist if you supplied a clue.');
      const observe=async()=>{for await (const line of terminal){
        const action=line.trim().toLowerCase();
        if(recognition&&action.startsWith('answer ')){
          const event=await observedPosition();
          const observation=event&&require('./nalanda-recognition.cjs').recordAnswer(trial,event,action.slice(7));
          if(observation)append(observation);
          else console.log('Answer unavailable at this position, already recorded, or unknown answer code.');
          continue;
        }
        if(action==='stop'){await note('observer-stopped');break;}
        if(comparison&&action==='unprompted'){
          await note('unprompted-confirmed');await note('observer-finished');break;
        }
        if(action==='done'){await note('observer-finished');break;}
        if((comparison||recognition)&&action==='assist')await note('assisted');
        if(['help','lost'].includes(action))await note(action);
      }};
      const end=Promise.race([observe(),withdrawnVisit]);
      if(driver)await Promise.race([end,driver.then(()=>end)]);
      else await end;
      await driver;
      if(withdrawn||page.isClosed())return;
    }
    const targetPath='/monastery/earth/sites/'+target;
    const onTarget=e=>(e.path===targetPath||e.path===targetPath+'/campus')&&(!requestedArea||e.area===requestedArea);
    const movement=trial.events.find(e=>e.kind==='first-movement'&&onTarget(e));
    if(stopped){assert.ok(!movement);}
    else if(rehearsal){
      for(const kind of ['arrived','region-selected','walk-start','help','lost','first-movement'])assert.ok(trial.events.some(e=>e.kind===kind),kind);
      assert.ok(movement);
    }
    trial.status=movement&&(rehearsal||trial.events.some(e=>e.kind==='observer-finished'))?'finished':'unfinished';
    const selected=trial.events.find(e=>e.kind==='region-selected'&&(e.chosenSite===target||e.path===targetPath)&&
      (!requestedArea||e.chosenArea===requestedArea));
    const start=trial.events.find(e=>e.kind==='walk-start'&&onTarget(e));
    trial.regionSelectionMs=selected?.elapsedMs??null;
    trial.walkStartMs=start?.elapsedMs??null;
    trial.firstMovementMs=movement?.elapsedMs??null;
    if(rehearsal&&!stopped)assert.ok(selected&&start&&movement&&selected.elapsedMs<=start.elapsedMs&&start.elapsedMs<=movement.elapsedMs);
    save();
  }finally{
    terminal?.close();await browser?.close();await preview?.close();if(file!==undefined)fs.closeSync(file);
  }
}
module.exports={main,withdrawSavedVisit};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
