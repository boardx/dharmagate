import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mediaByteRange} from '../../apps/web/src/practice/application.mjs';

const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function sampleEnd(first,last,endAt){
  let end=-Infinity;
  for(let index=first-1;index<last;index++)end=Math.max(end,endAt(index));
  return end;
}
function mount(sampleEnd){
  const media=document.querySelector('audio,video'),form=document.querySelector('form'),status=document.querySelector('[role=status]');
  const rows=[...form.querySelectorAll('fieldset')];
  let end=null,timer,selection=0;
  function completeClip(){
    if(end===null)return;
    end=null;clearTimeout(timer);media.pause();
    status.textContent='该段核听播放已结束。';
  }
  media.addEventListener('ended',completeClip);
  function stopAtEnd(){
    clearTimeout(timer);
    if(end===null||media.paused)return;
    const remaining=end-media.currentTime;
    if(remaining<=0){completeClip();return;}
    timer=setTimeout(stopAtEnd,Math.max(10,remaining*1000/media.playbackRate));
  }
  for(const event of ['playing','seeked','timeupdate','ratechange'])media.addEventListener(event,stopAtEnd);
  media.addEventListener('pause',()=>clearTimeout(timer));
  form.addEventListener('click',async event=>{
    const button=event.target.closest('[data-listen]');if(!button)return;
    const current=++selection,row=button.closest('fieldset');
    clearTimeout(timer);end=null;media.pause();
    const startMs=row.querySelector('[name=start]').valueAsNumber;
    const first=Number(row.dataset.number);
    const last=button.hasAttribute('data-sample-range')?row.querySelector('[name=through]').valueAsNumber:first;
    if(!Number.isSafeInteger(last)||last<first||last>rows.length){
      status.textContent='抽样结束段须在当前段与末段之间。';return;
    }
    const endMs=sampleEnd(first,last,index=>rows[index].querySelector('[name=end]').valueAsNumber);
    if(!Number.isSafeInteger(startMs)||!Number.isSafeInteger(endMs)||startMs<0||endMs<=startMs){
      status.textContent='请核对起止时间。';return;
    }
    if(!Number.isFinite(media.duration)){
      status.textContent='原始音轨时长尚未就绪，请稍后重试。';return;
    }
    if(endMs>Math.min(Number(form.dataset.durationMs),Math.round(media.duration*1000))){
      status.textContent='所选片段超出原始音轨时长，请核对起止时间。';return;
    }
    end=endMs/1000;
    try{
      media.currentTime=startMs/1000;
      await media.play();
      if(selection===current&&end!==null)status.textContent='正在核听第 '+first+(last===first?'':' 至 '+last)+' 段。';
    }catch{
      if(selection===current){end=null;status.textContent='无法核听，请核对当前许可及本机媒体格式。';}
    }
  });
  form.addEventListener('input',event=>{
    const field=event.target,row=field.closest('fieldset');
    if(!row||!['start','end','text','sample','kind','through'].includes(field.name))return;
    const number=Number(row.dataset.number);
    let invalidated=false;
    function requireConfirmation(affected){
      const checked=affected.querySelector('[name=checked]');
      if(checked.checked){checked.checked=false;invalidated=true;}
    }
    requireConfirmation(row);
    if(field.name==='end'){
      // An earlier sample can include this cue in its listening interval.
      for(let i=0;i<number-1;i++){
        const earlier=rows[i];
        if(earlier.querySelector('[name=sample]').value.trim()&&
           earlier.querySelector('[name=through]').valueAsNumber>=number)requireConfirmation(earlier);
      }
    }
    if(invalidated)status.textContent='校订内容已修改，请重新核对受影响的段落。';
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
    try{
      const cues=rows.map(row=>{
        const f=n=>row.querySelector('[name='+n+']');
        const sample=f('sample').value.trim(),through=f('through').valueAsNumber;
        return {number:Number(row.dataset.number),text:f('text').value,startMs:Number(f('start').value),endMs:Number(f('end').value),
          checked:f('checked').checked,reason:f('reason').value,...(sample?{sample:{kind:f('kind').value,heard:sample,...(through===Number(row.dataset.number)?{}:{through})}}:{})};
      });
      const response=await fetch(location.pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reviewer:form.elements.reviewer.value,cues})});
      if(!response.ok){status.textContent=response.status===409?'该输出文件已存在。':response.status===403?'当前派生许可已改变。':'请核对各段时间、校订文字、修改原因和核听确认。';return;}
      status.textContent='已保存独立的校订表。';form.querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=true);
    }catch{status.textContent='保存失败，请检查本地校订服务。';}
    finally{if(!status.textContent.startsWith('已保存'))button.disabled=false;}
  });
}
function page(path,draft,media){
  const tag=media.mime.startsWith('video/')?'video':'audio';
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>逐段核听与校订</title>'+
    '<style>body{font:1rem/1.6 system-ui;max-width:56rem;margin:auto;padding:1rem}fieldset,label{display:block;margin:.6rem 0}input,textarea,select,video,audio{max-width:100%;box-sizing:border-box}textarea{width:100%}</style>'+
    '<main><h1>逐段核听与校订</h1><p>'+esc(media.title)+' · '+esc(media.author)+' · '+esc(media.license)+'</p><p>'+esc(draft.lang)+' · '+esc(draft.asr.engine)+' / '+esc(draft.asr.modelVersion)+'</p><p>原始出处 <a target="_blank" rel="noreferrer" href="'+esc(draft.source)+'">'+esc(draft.source)+'</a></p>'+
    (draft.reviewTargets?'<details><summary>出处列出的待核术语</summary><p>逐段听录音后再填写抽样。出处未提供时间码。</p><ul>'+draft.reviewTargets.terms.map(term=>'<li>'+esc(term)+'</li>').join('')+'</ul><a target="_blank" rel="noreferrer" href="'+esc(draft.reviewTargets.source)+'">术语出处</a></details>':'')+
    '<'+tag+' controls preload="metadata" src="'+path+'/media"></'+tag+'><form data-duration-ms="'+draft.durationMs+'"><label>校订人 <input name="reviewer" maxlength="160" required></label>'+
    draft.segments.map(s=>'<fieldset data-number="'+s.number+'"><legend>第 '+s.number+' 段</legend><p>'+esc({'unknown-confidence':'置信度未知','low-confidence':'低置信度','check-terms':'核对术语'}[s.reviewFlag])+'</p>'+
      '<label>起点（毫秒）<input type="number" name="start" min="0" required value="'+s.startMs+'"></label><label>终点（毫秒）<input type="number" name="end" min="1" required value="'+s.endMs+'"></label><button type="button" data-listen>核听此段</button>'+
      '<label for="subtitle-'+s.number+'">字幕</label><textarea id="subtitle-'+s.number+'" name="text" required maxlength="2000">'+esc(s.text)+'</textarea><label>修改原因<input name="reason" maxlength="500"></label>'+
      '<label>抽样结束段<input type="number" name="through" required min="'+s.number+'" max="'+draft.segments.length+'" step="1" value="'+s.number+'"></label><button type="button" data-listen data-sample-range>核听抽样区间</button>'+
      '<label>抽样类型<select name="kind"><option value="term">术语</option><option value="name">听到的人名</option></select></label><label>抽样时独立听到的词（可选）<input name="sample" maxlength="160"></label>'+
      '<label><input type="checkbox" name="checked" required> 已核对本段原音及时间</label></fieldset>').join('')+
    '<button type="submit">保存校订表</button></form><p role="status" aria-live="polite"></p></main><script src="'+path+'/client.js" defer></script></html>';
}

export async function startTranscriptReviewDesk({draft,media,bytes,authorize,save}){
  const path='/'+randomBytes(24).toString('hex');let origin;
  const server=createServer(async(req,res)=>{
    const send=(status,body,extra={})=>{
      res.writeHead(status,{'cache-control':'private, no-store','referrer-policy':'same-origin','x-content-type-options':'nosniff',
        'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",...extra});
      res.end(req.method==='HEAD'?undefined:body);
    };
    if(!origin||'http://'+req.headers.host!==origin||![path,path+'/media',path+'/client.js'].includes(req.url))return send(404);
    try{
      if(!await authorize())return send(403);
      if(req.method==='POST'){
        if(req.url!==path||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403);
        const chunks=[];let length=0;
        for await(const chunk of req){length+=chunk.length;if(length>16*1024*1024)return send(413);chunks.push(chunk);}
        const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if(!await authorize())return send(403);
        await save(result);return send(201);
      }
      if(!['GET','HEAD'].includes(req.method))return send(405);
      if(req.url===path+'/media'){
        const range=mediaByteRange(req.headers.range||null,bytes.length);
        if(range===false)return send(416,null,{'content-range':'bytes */'+bytes.length});
        const body=range?bytes.subarray(range.start,range.end+1):bytes;
        return send(range?206:200,body,{'content-type':media.mime,'accept-ranges':'bytes','content-length':String(body.length),
          ...(range?{'content-range':'bytes '+range.start+'-'+range.end+'/'+bytes.length}:{})});
      }
      if(req.url===path+'/client.js')return send(200,'('+mount.toString()+')('+sampleEnd.toString()+');',{'content-type':'text/javascript; charset=utf-8'});
      return send(200,page(path,draft,media),{'content-type':'text/html; charset=utf-8'});
    }catch(error){return send(error.code==='EEXIST'?409:400);}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  return {url:origin+path,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
