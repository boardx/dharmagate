// Private development account goal. Device history and local goals are never imported.
const path='/practice/chant/account-goal';
const headers={'cache-control':'private, no-store','vary':'Cookie','referrer-policy':'same-origin',
  'x-content-type-options':'nosniff','content-type':'text/html;charset=utf-8',
  'content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};

export function createChantAccountGoal({db,origin,identity,tenantId,sessionToken,formTokens}){
  db.exec('CREATE TABLE IF NOT EXISTS dev_chant_goal(subject TEXT PRIMARY KEY,voices INTEGER NOT NULL CHECK(voices BETWEEN 0 AND 1000000000 AND voices%10=0),revision INTEGER NOT NULL CHECK(revision>0))');
  const read=db.prepare('SELECT voices,revision FROM dev_chant_goal WHERE subject=?');
  const add=db.prepare('INSERT INTO dev_chant_goal(subject,voices,revision) VALUES(?,?,1) ON CONFLICT(subject) DO NOTHING');
  const edit=db.prepare('UPDATE dev_chant_goal SET voices=?,revision=revision+1 WHERE subject=? AND revision=?');
  return {path,async current(request){
    const actor=await identity.resolve(request,tenantId);
    return actor.authenticated?(read.get(actor.subjectId)?.voices??0):null;
  },async fetch(request){
    const respond=(status,body)=>new Response(request.method==='HEAD'?null:
      '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>个人念佛目标</title><main><h1>个人念佛目标</h1>'+body+
      '<p><a href="/practice/account-records">账户修行记录</a> · <a href="/practice/chant">返回念佛页</a></p></main></html>',{status,headers});
    const retry='<p><a href="'+path+'">重新读取当前账户目标</a></p>';
    const actor=await identity.resolve(request,tenantId);
    if(!actor.authenticated)return respond(401,'<p><a href="/zh/login">请先登录</a></p>');
    const session={user:{id:actor.subjectId},sessionId:'chant-goal/'+sessionToken(request)};
    if(['GET','HEAD'].includes(request.method)){
      const row=read.get(actor.subjectId);
      const csrf=await formTokens.issue(session);
      return respond(200,'<p>'+ (row?.voices?'当前目标为 '+row.voices+' 声。':'账户尚未设置目标。')+
        ' 可按自己的节奏调整或取消。只有在这里保存的目标随账户恢复。本机练习与历史不会上传。</p><p><a href="/practice/chant?account-goal=1">按账户目标念佛</a></p><form method="post">'+
        '<input type="hidden" name="token" value="'+csrf+'"><input type="hidden" name="revision" value="'+(row?.revision??0)+'">'+
        '<label>每日目标（声，0 为取消）<input name="voices" type="number" required min="0" max="1000000000" step="10" value="'+(row?.voices??0)+'"></label> <button>保存账户目标</button></form>');
    }
    if(request.method!=='POST')return respond(405,'请求方式无效。');
    if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin')return respond(403,'提交来源无效。');
    if(request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')return respond(415,'表单格式无效。');
    const chunks=[];let bytes=0;
    for await(const chunk of request.body??[]){
      bytes+=chunk.length;if(bytes>1024)return respond(413,'表单过大。');
      chunks.push(chunk);
    }
    const values=new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    if(values.size!==3||!['token','voices','revision'].every(k=>values.getAll(k).length===1))return respond(400,'表单字段无效。');
    if(!await formTokens.verify(values.get('token'),session))return respond(403,'表单已过期或账户已变化。'+retry);
    const value=values.get('voices'),rev=values.get('revision'),voices=Number(value),revision=Number(rev);
    if(!/^\d{1,10}$/.test(value)||voices>1000000000||voices%10!==0||!/^\d+$/.test(rev)||!Number.isSafeInteger(revision))
      return respond(422,'请输入 10 声的整数倍，或填 0 取消。'+retry);
    const fresh=await identity.resolve(request,tenantId);
    if(!fresh.authenticated||fresh.subjectId!==actor.subjectId)return respond(403,'登录已变化。'+retry);
    const result=revision?edit.run(voices,actor.subjectId,revision):add.run(actor.subjectId,voices);
    if(!result.changes)return respond(409,'另一处已修改目标。'+retry);
    return new Response(null,{status:303,headers:{...headers,location:path}});
  }};
}
