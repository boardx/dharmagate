import {m9RoomScript} from './earth/m9-event-browser.mjs';
import {brandRoot,brandAsset,brandedLanding} from './brand-entry.mjs';
import {landingWorldLink,worldDocument,worldLanding} from './world-entry.mjs';
import {isEventPath} from './operations-workbench/event-paths.mjs';
import {isGuideRoute} from './operations-workbench/guide-paths.mjs';
import {isWaymarkRoute} from './operations-workbench/waymark-paths.mjs';
import {stewardSiteId} from './earth/steward-page.mjs';
import {isZenSocialPath, renderZenSocialPage} from './zen-social-page.mjs';
/** Additive home integration. Every legacy path keeps its original Request/env/ctx. */
export function createRouter(legacy, landingHtml, {privateStudy,operationsWorkbench,assetStorage,eventRealtime,feedbackWorkbench,publicationGate,worldEntry=false,brandEntry=false} = {}) {
  const feedback=feedbackWorkbench?.feedbackAdmin===true?feedbackWorkbench:legacy?.feedbackAdmin===true?legacy:null;
  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      if(publicationGate?.canonResponse&&url.pathname.startsWith('/canon/zh/api/')){
        const managed=await publicationGate.canonResponse(request);
        if(managed)return managed;
      }
      if(publicationGate&&url.pathname==='/admin/rights/publications')return publicationGate.reviewResponse(request);
      if(publicationGate&&url.pathname.startsWith('/local-publication/'))return publicationGate.publicResponse(request);
      const isLanding = url.pathname === '/' || url.pathname === '/bodi' || url.pathname === '/bodi/';
      const isWorldLanding = url.pathname === '/world' || url.pathname === '/world/';
      const isDocument=(isLanding||isWorldLanding)&&worldDocument(request);
      const showWorld=worldEntry===true && env?.WORLD_ENABLED!=='0' && isDocument;
      const brand=brandEntry===true&&env?.BRAND_ENTRY_ENABLED!=='0'&&worldEntry===true&&env?.WORLD_ENABLED!=='0'&&typeof env?.ASSETS?.fetch==='function';
      if(brand&&url.pathname.startsWith(brandRoot))return brandAsset(env.ASSETS,url,request.method);
      if(showWorld && isWorldLanding)return worldLanding(request,env,ctx,legacy,operationsWorkbench);
      if(/^\/world\/event-rooms\/event-\d{10}$/.test(url.pathname)){
        if(!eventRealtime?.fetch)return new Response(null,{status:503,headers:{'cache-control':'no-store'}});
        return eventRealtime.fetch(request,env,ctx);
      }
      if(feedback && (url.pathname==='/admin/feedback'||url.pathname==='/feedback-widget.js'||url.pathname==='/api/feedback'||url.pathname.startsWith('/api/feedback/'))){
        return feedback.fetch(request,env,ctx);
      }
      if(assetStorage && (url.pathname.startsWith('/api/assets/') || url.pathname.startsWith('/assets/public/'))){
        return await assetStorage.fetch(request,env,ctx) || new Response(null,{status:404});
      }
      const adminHome=url.pathname==='/admin'&&operationsWorkbench?.adminHome===true&&worldDocument(request);
      if(operationsWorkbench && (adminHome || url.pathname===m9RoomScript || isEventPath(url.pathname) || isGuideRoute(url.pathname) || isWaymarkRoute(url.pathname) || stewardSiteId(url.pathname) || url.pathname.startsWith('/api/operations/stewards/') || url.pathname==='/teacher/workbench' || url.pathname==='/api/teacher/courses' || url.pathname.startsWith('/api/teacher/courses/') ||
         url.pathname==='/admin/rights' || url.pathname==='/api/operations/rights' || url.pathname.startsWith('/api/operations/rights/') ||
         url.pathname==='/admin/stewards' || url.pathname==='/admin/workbench' || url.pathname==='/admin/workbench/intake' || url.pathname==='/institutions/submit' ||
         url.pathname==='/api/operations/tasks' || url.pathname.startsWith('/api/operations/tasks/') ||
         url.pathname.startsWith('/_dharmagate/operations/'))){
        const result=await operationsWorkbench.fetch(request,env,ctx,assetStorage,feedback,Boolean(publicationGate));
        if(result)return result;
      }
      if (privateStudy && (url.pathname === '/study' || url.pathname.startsWith('/study/') || url.pathname.startsWith('/api/study/'))) {
        const studyResponse = await privateStudy.fetch(request);
        if (studyResponse) return studyResponse;
      }
      if (isZenSocialPath(url.pathname)) {
        return renderZenSocialPage(request);
      }
      if (isLanding && isDocument) {
        const branded=showWorld&&brand&&request.method==='GET'?await brandedLanding(landingHtml,url,env.ASSETS,async path=>{
          const probe=new Request(new URL(path,url),{method:'HEAD',headers:{accept:'text/html'}});
          return path.startsWith('/world?')?worldLanding(probe,env,ctx,legacy,operationsWorkbench):legacy.fetch(probe,env,ctx);
        }):null;
        const html=branded??(showWorld && request.method==='GET'?await landingWorldLink(landingHtml,url,request,env,ctx,legacy):landingHtml);
        return new Response(request.method === 'HEAD' ? null : html, {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
          },
        });
      }
      return legacy.fetch(request, env, ctx);
    },
  };
}
