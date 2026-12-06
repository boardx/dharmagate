import {acceptsHtml} from '../accepts-html.mjs';
const pages=new Set(['/account','/zh/account','/en/account','/zh/admin/users','/en/admin/users','/study','/study/','/admin/governance','/admin/workbench','/admin/feedback']);
const internal=['rsc','next-router-state-tree','next-router-prefetch','next-router-segment-prefetch','next-url','purpose','sec-purpose','next-action','upgrade'];
const css='*{box-sizing:border-box}body{margin:0;background:#F5F2E9;color:#203A30;font:16px/1.75 system-ui}main{max-width:650px;margin:10vh auto;padding:clamp(24px,5vw,40px);background:#fffefa;border:1px solid #cbd4c8;border-radius:14px}h1{font:500 30px/1.3 Georgia,serif}nav{display:flex;gap:12px;flex-wrap:wrap}a{display:inline-flex;align-items:center;min-height:44px;color:inherit;padding:9px 14px;border:1px solid #718375;border-radius:7px;text-decoration:none}a:focus-visible{outline:3px solid #765720;outline-offset:4px}@media(max-width:700px){main{margin:24px 16px}nav a{flex:1 1 auto;justify-content:center}}';

/** Recover only explicitly owned page errors. APIs, internal framework requests,
 * redirects, existing HTML and disabled legacy paths remain untouched. No response
 * body or error detail is echoed; login does not promise an unsupported return URL.
 */
export function accountAccessRecovery(request,response){
 const u=new URL(request.url);
 const type=response?.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 if(u.origin!=='https://dharmagate.us'||!pages.has(u.pathname)||!['GET','HEAD'].includes(request.method)||internal.some(h=>request.headers.has(h))||![401,403,503].includes(response?.status)||['text/html','application/xhtml+xml'].includes(type)||!acceptsHtml(request)||response.headers.has('content-disposition'))return response;
 const en=u.pathname.startsWith('/en/')||u.searchParams.get('lang')==='en',l=(zh,english)=>en?english:zh;
 const title=response.status===401?l('请先登录','Sign in to continue'):response.status===403?l('当前账户没有此操作权限','This account cannot access this page'):l('服务暂时不可用','This service is temporarily unavailable');
 const message=response.status===401?l('登录后再打开此页面。公开资料和单人修行仍可自由浏览。','Sign in, then open this page again. Public resources and individual practice remain available.'):response.status===403?l('请返回个人账户核对身份，或继续浏览公开内容。切换页面不会获得额外权限。','Return to your account to check your access, or browse public content. Navigation does not grant additional permissions.'):l('此功能尚未配置或验证服务暂时不可用。没有确认保存或修改成功，请稍后重新读取核实。','This feature is not configured or its verification service is unavailable. No save or change is confirmed; read the record again later to verify.');
 const login=en?'/en/login':'/zh/login';
 const html=`<!doctype html><html lang="${en?'en':'zh-CN'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · DharmaGate</title><style>${css}</style><main><p>DharmaGate 法门</p><h1>${title}</h1><p>${message}</p><nav aria-label="${l('恢复操作','Recovery actions')}">${response.status===401?`<a href="${login}">${l('登录','Sign in')}</a>`:''}${response.status===503?`<a href="">${l('重新读取此页面','Read this page again')}</a>`:''}<a href="/account">${l('我的账户','My account')}</a><a href="/monastery">${l('浏览数字道场','Browse digital monasteries')}</a></nav></main></html>`;
 const headers=new Headers(response.headers);
 for(const key of ['content-length','content-encoding','etag','digest','content-md5','content-digest','repr-digest','last-modified'])headers.delete(key);
 headers.set('content-type','text/html;charset=utf-8');headers.set('cache-control','private, no-store');
 const vary=(headers.get('vary')||'').split(',').map(v=>v.trim()).filter(Boolean);
 if(!vary.includes('*')){
  for(const name of ['Cookie','Origin','Accept'])if(!vary.some(v=>v.toLowerCase()===name.toLowerCase()))vary.push(name);
  headers.set('vary',vary.join(', '));
 }
 headers.set('x-content-type-options','nosniff');headers.set('referrer-policy','no-referrer');headers.set('content-security-policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
 return new Response(request.method==='HEAD'?null:html,{status:response.status,headers});
}
