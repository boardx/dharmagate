import {campusPath,campusStops} from '../../apps/web/src/earth/nalanda-campus-model.mjs';
import {routeNotesHref} from '../../apps/web/src/earth/walk-text-route.mjs';
import {readBoundedStudyForm} from './path-feedback.mjs';

const path='/study/world-route',scene='DG-28/campus';
const stops=new Map(campusStops.map((s,index)=>[s.id,{name:s.name[0],index}]));
const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reject=status=>{throw Object.assign(Error('WORLD_ROUTE_UNAVAILABLE'),{studyStatus:status});};
export function setupWorldRoute(db){
  db.exec('CREATE TABLE IF NOT EXISTS study_world_routes(tenant TEXT NOT NULL,owner TEXT NOT NULL,revision TEXT NOT NULL,stops TEXT NOT NULL,reflection TEXT NOT NULL,PRIMARY KEY(tenant,owner))');
}
function read(db,scope){
  return db.prepare('SELECT revision,stops,reflection FROM study_world_routes WHERE tenant=? AND owner=?').get(...scope);
}
export function exportWorldRoute(db,scope){
  const row=read(db,scope);if(!row)return [];
  const route=JSON.parse(row.stops);
  return route.length?[{scene,stops:route,reflection:row.reflection}]:[];
}
export function createWorldRoute({db,enabled,privateGarden=false,tenantId,principal,ownerScope,origin,transaction}){
  return async request=>{
    const headers={'content-type':'text/html;charset=utf-8','cache-control':'private, no-store',vary:'Cookie, Origin','referrer-policy':'same-origin','x-content-type-options':'nosniff',
      'content-security-policy':"default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
    const reply=(status,body)=>new Response(request.method==='HEAD'?null:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我的场景路线</title><link rel="stylesheet" href="/_dharmagate/portal/style.css"><main><nav><a href="/study">返回私人书房</a> · <a href="'+campusPath+'?view=text">退出到那烂陀校园</a>'+(privateGarden&&status===200?' · <a href="/study/garden?view=scene">进入我的三维园景</a>':'')+'</nav><h1>我的场景路线</h1>'+body+'</main></html>',{status,headers});
    try{
      if(!enabled)reject(404);
      const url=new URL(request.url);
      if(url.origin!==origin||url.search)reject(400);
      const write=request.method==='POST';
      if(!write&&!['GET','HEAD'].includes(request.method))reject(405);
      const actor=await principal(request),scope=[tenantId,actor.subjectId];
      if(write){
        if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')reject(403);
        const params=await readBoundedStudyForm(request,16000),action=params.get('action');
        const fields=['action','workspace','revision',...(action==='save'?['stop1','stop2','stop3','reflection']:[])];
        if(!['clear','save'].includes(action)||[...params].length!==fields.length||fields.some(k=>params.getAll(k).length!==1))reject(400);
        const route=action==='save'?['stop1','stop2','stop3'].map(k=>params.get(k)).filter(Boolean):[];
        const reflection=params.get('reflection')||'';
        if(action==='save'&&(!route.length||route.some(id=>!stops.has(id))||new Set(route).size!==route.length||reflection.length>1000))reject(400);
        const current=await principal(request);
        if(current.subjectId!==actor.subjectId||ownerScope(current)!==params.get('workspace'))reject(403);
        transaction(db,()=>{
          const row=read(db,scope);
          if(params.get('revision')!==(row?.revision||'new'))reject(409);
          // Keep an empty revision after clearing so an older form cannot restore erased reflections.
          db.prepare('INSERT INTO study_world_routes VALUES(?,?,?,?,?) ON CONFLICT(tenant,owner) DO UPDATE SET revision=excluded.revision,stops=excluded.stops,reflection=excluded.reflection')
            .run(...scope,crypto.randomUUID(),JSON.stringify(route),reflection);
        });
        return new Response(null,{status:303,headers:{...headers,location:path}});
      }
      if(request.method==='HEAD')return reply(200,'');
      const row=read(db,scope),route=row?JSON.parse(row.stops):[],hidden='<input type="hidden" name="workspace" value="'+ownerScope(actor)+'"><input type="hidden" name="revision" value="'+(row?.revision||'new')+'">';
      const ordered=route.map(id=>{
        const stop=stops.get(id);
        return stop?'<li id="saved-'+id+'">'+escape(stop.name)+' · <a href="'+escape(routeNotesHref('DG-28','campus',stop.index,'zh',{view:'text',from:'saved-route'}))+'">阅读停点资料</a> · <a href="'+campusPath+'?view=text#stop-'+id+'">回到校园停点</a> · <a href="#route-reflection">写下反思</a></li>':'<li>此停点当前不可用</li>';
      }).join('');
      const selects=[0,1,2].map(i=>'<p><label>第 '+(i+1)+' 个停点 <select name="stop'+(i+1)+'"><option value="">跳过</option>'+
        [...stops].map(([id,stop])=>'<option value="'+id+'"'+(id===route[i]?' selected':'')+'>'+escape(stop.name)+'</option>').join('')+'</select></label></p>').join('');
      return reply(200,'<h2>那烂陀校园</h2>'+(route.length?'<ol>'+ordered+'</ol>':'<p>尚未收藏路线。</p>')+
        '<form method="post" action="'+path+'">'+hidden+'<input type="hidden" name="action" value="save"><fieldset><legend>选择最多三个不同停点并排列顺序</legend>'+selects+'</fieldset><p><label>私人反思（选填）<br><textarea id="route-reflection" name="reflection" maxlength="1000">'+escape(row?.reflection||'')+'</textarea></label></p><button>保存到私人书房</button></form>'+
        (route.length?'<details><summary>清除这条路线</summary><form method="post" action="'+path+'">'+hidden+'<input type="hidden" name="action" value="clear"><p>删除此路线和随附反思。</p><button>确认清除路线和反思</button></form></details>':''));
    }catch(error){
      const status=error.studyStatus||503;
      return reply(status,({401:'<p><a href="/zh/login">登录后打开本人的路线</a></p>',403:'<p>当前会话无法修改这份表单。</p>',409:'<p>路线已经更改。<a href="'+path+'">重新读取我的路线</a></p>'})[status]||'<p>本次请求无法处理。</p>');
    }
  };
}
