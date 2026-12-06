import {gardenSceneStyle,renderGardenScene} from './garden-scene.mjs';
import {readBoundedStudyForm} from './path-feedback.mjs';

const path='/study/garden';
const objects={empty:'留白',pine:'松树',stone:'山石',pool:'水池'};
const themes={day:'白昼',night:'夜间'};
const motions={still:'静止',breeze:'微风'};
const slots=['left','middle','right'],locations=['西侧','中央','东侧'];
const initial={theme:'day',motion:'still',left:'empty',middle:'empty',right:'empty'};
const reject=status=>{throw Object.assign(Error('GARDEN_UNAVAILABLE'),{studyStatus:status});};
const style=`
*{box-sizing:border-box}body{margin:0;color:#243c32;background:#f6f4ec;font:1rem/1.6 system-ui,sans-serif}main{max-width:48rem;margin:auto;padding:1.4rem}a{color:#275742}h1,h2{font-family:serif}fieldset{border:0;padding:0;margin:1.3rem 0}label{display:inline-grid;gap:.25rem;margin:.35rem .75rem .35rem 0}select,button{min-height:44px;font:inherit;padding:.4rem}button{cursor:pointer}figure{margin:1.25rem 0}figcaption{margin-top:.6rem}.scene{isolation:isolate;overflow:hidden;position:relative;height:clamp(12rem,35vw,18rem);border-radius:.7rem;background:linear-gradient(#cde4d8,#f2e8be);perspective:430px}.scene.night{background:linear-gradient(#14233b,#455774)}.light{position:absolute;right:18%;top:12%;width:2rem;height:2rem;border-radius:100%;background:#fff1b1}.night .light{background:#e5e7ec}.ground{position:absolute;inset:36% -5% -12%;background:#9caf77;border-radius:47% 45% 0 0;transform:rotateX(38deg)}.night .ground{background:#465d51}.bed{position:absolute;inset:27% 6% 16%;display:grid;grid-template-columns:repeat(3,1fr);align-items:end;justify-items:center}.bed i{display:block;position:relative;width:clamp(2.6rem,12vw,6.5rem)}.bed i:nth-child(2){align-self:center}.stone{height:35%;border-radius:65% 58% 25% 24%;background:linear-gradient(128deg,#a7aca4 25%,#61716d 75%)}.pine{height:80%;clip-path:polygon(50% 0,76% 37%,66% 37%,93% 73%,60% 73%,60% 100%,46% 100%,46% 73%,6% 73%,35% 37%,23% 37%);background:linear-gradient(90deg,#315e47 49%,#447e55 51%);transform-origin:bottom}.pool{height:22%;border-radius:50%;background:#7fb9bd;box-shadow:inset 0 3px #467f84}.night .bed{filter:brightness(.76)}@media(prefers-reduced-motion:no-preference){.breeze .pine{animation:sway 7s ease-in-out infinite alternate}@keyframes sway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}}`;
export function setupGarden(db){
  db.exec('CREATE TABLE IF NOT EXISTS study_gardens(tenant TEXT NOT NULL,owner TEXT NOT NULL,revision TEXT NOT NULL,layout TEXT,PRIMARY KEY(tenant,owner))');
}
const read=(db,scope)=>db.prepare('SELECT revision,layout FROM study_gardens WHERE tenant=? AND owner=?').get(...scope);
export function exportGarden(db,scope){
  const row=read(db,scope);
  return row?.layout?JSON.parse(row.layout):null;
}
function select(name,label,options,value){
  return '<label>'+label+'<select name="'+name+'">'+Object.entries(options).map(([key,text])=>'<option value="'+key+'"'+(key===value?' selected':'')+'>'+text+'</option>').join('')+'</select></label>';
}
export function createPrivateGarden({db,enabled,worldRoutes=false,tenantId,principal,ownerScope,origin,transaction}){
  return async request=>{
    const nonce=crypto.randomUUID().replaceAll('-','');
    const headers={'content-type':'text/html;charset=utf-8','cache-control':'private, no-store',vary:'Cookie, Origin','referrer-policy':'same-origin','x-content-type-options':'nosniff',
      'content-security-policy':"default-src 'none'; style-src 'nonce-"+nonce+"'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
    const reply=(status,body)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我的私密园景</title><style nonce="'+nonce+'">'+style+gardenSceneStyle+'</style><main><nav><a href="/study">返回私人书房</a></nav><h1>我的私密园景</h1>'+body+'</main></html>',{status,headers});
    try{
      if(!enabled)return reply(404,'');
      const url=new URL(request.url);
      const scene=url.search==='?view=scene';
      if(url.origin!==origin||(url.search&&!scene))reject(400);
      if(scene&&!['GET','HEAD'].includes(request.method))reject(405);
      if(!['GET','HEAD','POST'].includes(request.method))reject(405);
      const actor=await principal(request),scope=[tenantId,actor.subjectId];
      if(request.method==='POST'){
        if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')reject(403);
        const form=await readBoundedStudyForm(request,2048),action=form.get('action');
        const fields=['action','workspace','revision',...(action==='save'?Object.keys(initial):[])];
        if(!['clear','save'].includes(action)||[...form.keys()].length!==fields.length||fields.some(k=>form.getAll(k).length!==1))reject(400);
        let layout=null;
        if(action==='save'){
          layout=Object.fromEntries(Object.keys(initial).map(k=>[k,form.get(k)]));
          if(!Object.hasOwn(themes,layout.theme)||!Object.hasOwn(motions,layout.motion)||slots.some(k=>!Object.hasOwn(objects,layout[k])))reject(400);
        }
        const current=await principal(request);
        if(current.subjectId!==actor.subjectId||form.get('workspace')!==ownerScope(current))reject(403);
        transaction(db,()=>{
          if(form.get('revision')!==(read(db,scope)?.revision||'new'))reject(409);
          db.prepare('INSERT INTO study_gardens VALUES(?,?,?,?) ON CONFLICT(tenant,owner) DO UPDATE SET revision=excluded.revision,layout=excluded.layout')
            .run(...scope,crypto.randomUUID(),layout?JSON.stringify(layout):null);
        });
        return new Response(null,{status:303,headers:{...headers,location:path}});
      }
      const row=read(db,scope),g=row?.layout?JSON.parse(row.layout):initial;
      const description=themes[g.theme]+' · '+slots.map((k,i)=>locations[i]+'：'+objects[g[k]]).join('，');
      if(scene)return reply(200,renderGardenScene(g,description)+(worldRoutes?'<p><a href="/study/world-route">我的场景路线</a></p>':''));
      const hidden='<input type="hidden" name="workspace" value="'+ownerScope(actor)+'"><input type="hidden" name="revision" value="'+(row?.revision||'new')+'">';
      return reply(200,'<figure><div aria-hidden="true" class="scene '+g.theme+' '+g.motion+'"><div class="light"></div><div class="ground"></div><div class="bed">'+slots.map(k=>'<i class="'+g[k]+'"></i>').join('')+'</div></div><figcaption>'+description+'</figcaption></figure><a href="/study/garden?view=scene">进入三维园景</a>'+
        '<form method="post">'+hidden+'<input type="hidden" name="action" value="save"><fieldset><legend>园景布置</legend>'+slots.map((k,i)=>select(k,locations[i],objects,g[k])).join('')+'</fieldset><fieldset><legend>光照与动效</legend>'+select('theme','光照',themes,g.theme)+select('motion','风动',motions,g.motion)+'</fieldset><button>保存园景</button></form>'+
        (row?.layout?'<details><summary>清除布置</summary><form method="post">'+hidden+'<input type="hidden" name="action" value="clear"><button>确认清除园景</button></form></details>':''));
    }catch(e){
      const status=e.studyStatus||503;
      return reply(status,status===401?'<p><a href="/zh/login">登录后打开本人的园景</a></p>':status===409?'<p>园景已在另一页面更新。<a href="'+path+'">重新读取布置</a></p>':'<p>园景当前不可用。</p>');
    }
  };
}
