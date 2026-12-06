import {m9LightPage,m9LightSource} from './m9-light-meeting.mjs';
import {m4Path,m4Client,renderM4} from './nalanda-m4.mjs';
import {isM5CellRoute,renderM5Cells} from './nalanda-m5-cells.mjs';
import {missingSitePage} from './missing-site.mjs';
import {huazangRoomPath,huazangRoomResponse} from './huazang-room-entry.mjs';
import {pureLandPath,observations} from './pure-land-observations.mjs';
import {worldPassageRefreshPath,refreshWorldPassage} from './world-passage-links.mjs';
import {m6Path,m6Client,renderM6} from './nalanda-m6.mjs';
import {m8Path,m8Client,renderM8} from './nalanda-m8.mjs';
import {m7Path,m7Client,renderM7} from './nalanda-m7.mjs';
import {m11Path,m11Client,renderM11} from './nalanda-m11.mjs';
import {m1aPath,m1aClient,renderM1A} from './nalanda-m1a.mjs';
import {m1bPath,m1bClient,renderM1B} from './nalanda-m1b.mjs';
import {m10Path,m10Client,renderM10} from './nalanda-m10.mjs';
import {m1Path,m1Client,renderM1} from './nalanda-m1.mjs';
import {putuoPath,putuoClient,renderPutuoPreview} from './putuo-preview.mjs';
import {addPureLandWalk,isPureLandWalk,pureLandWalkClient,renderPureLandWalk,walkAsset} from './pure-land-walk.mjs';
import {chapterRoute,renderChapters} from './world-chapters.mjs';
import {capacityPage,capacityPath,capacityEvidence,capacityEvidencePath} from './capacity-page.mjs';
import {createObservationClues} from './observation-clues.mjs';
import {campusCluesPath} from './campus-clues.mjs';
import {globePrivatePracticeSource} from './globe-private-practice.mjs';
import {fixedPracticePanelSource} from './fixed-practice-panel.mjs';
import {walkLoaderSource} from './walk-loader.mjs';
import {renderWalkTextRoute,routeStops} from './walk-text-route.mjs';
import {firstVisitSource,supportsFirstVisit} from './first-visit.mjs';
import {campusBlocks,campusPath} from './nalanda-campus-model.mjs';
import {campusClientSource,campusTeachingWalkSource,campusTerrainSource} from './nalanda-campus-client.mjs';
import {renderCampusPage} from './nalanda-campus-page.mjs';
import {stewardSiteId,stewardPage} from './steward-page.mjs';
import {createMonasteryMapRedirect, monasteryInternalHeaders} from '../monastery-map-redirect.mjs';
import {attachThreeTempleGuides} from './three-temple-guide-adapter.mjs';
import {directoryInteractionSource, directoryPageSource, siteArchiveSource, globeInteractionCss} from './directory-interaction.mjs';
import {programPath,renderProgram} from './quiet-hall-program.mjs';
import {particleGateSource} from './particle-gate.mjs';
import {visitMetricsSource} from './visit-metrics.mjs';
import {globeContractPath, globeDataContract} from './globe-data-contract.mjs';
import {earthDirectoryPath, findDirectorySite, renderEarthDirectory} from './site-directory.mjs';

/** Recover missing public directory pages while preserving existing host routes. */
function acceptsWalkGzip(header){
  if(!header)return false;
  const quality=name=>{
    const token=header.split(',').map(value=>value.trim()).find(value=>value.split(';')[0].trim().toLowerCase()===name);
    if(!token)return null;
    const weight=token.split(';').slice(1).map(p=>p.trim()).find(p=>/^q\s*=/i.test(p));
    if(!weight)return 1;
    const value=Number(weight.slice(weight.indexOf('=')+1).trim());
    return Number.isFinite(value)&&value>=0&&value<=1?value:0;
  };
  const gzip=quality('gzip');
  return gzip>0&&gzip>=(quality('identity')??0);
}

const localWalkPages=new Map([[m4Path,renderM4],[m6Path,renderM6],[m8Path,renderM8],[m1Path,renderM1],[m1aPath,renderM1A],[m1bPath,renderM1B],[m10Path,renderM10],[m7Path,renderM7],[m11Path,renderM11]]);
const localWalkScripts=new Map([[m4Path+'/walk.js',m4Client],[m6Path+'/walk.js',m6Client],[m8Path+'/walk.js',m8Client],[m1Path+'/walk.js',m1Client],[m1aPath+'/walk.js',m1aClient],[m1bPath+'/walk.js',m1bClient],[m10Path+'/walk.js',m10Client],[m7Path+'/walk.js',m7Client],[m11Path+'/walk.js',m11Client]]);

export function createMonasteryEntry(base, {enabled = false,putuoPreview=false,campusClues=createObservationClues(),hallProgramDecision,directoryRecords,worldPassages,huazangRoom} = {}) {
  const guides = attachThreeTempleGuides(base);
  const pages = {
    async fetch(request, env, ctx) {
      const response = await guides.fetch(request, env, ctx);
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/$/, '');
      if(path===huazangRoomPath&&response.status===404&&!response.headers.has('set-cookie')&&!response.headers.has('www-authenticate')&&
        ['GET','HEAD'].includes(request.method)&&!monasteryInternalHeaders.some(name=>request.headers.has(name))){
        if(response.body)void response.body.cancel().catch(()=>{});
        return huazangRoomResponse(request,huazangRoom);
      }
      if(directoryRecords&&response.status===404&&!response.headers.has('set-cookie')&&
        !monasteryInternalHeaders.some(name=>request.headers.has(name))&&/^\/monastery\/earth\/sites\/DG-\d{2}\/record-edits$/.test(path)){
        const edits=await directoryRecords.fetch(request);
        if(edits){if(response.body)void response.body.cancel().catch(()=>{});return edits;}
      }
      if((path===programPath||path.startsWith(programPath+'/'))&&response.status===404&&
         !response.headers.has('set-cookie')&&['GET','HEAD'].includes(request.method)&&
         !monasteryInternalHeaders.some(name=>request.headers.has(name))){
        if(response.body)void response.body.cancel().catch(()=>{});
        return renderProgram(request,hallProgramDecision);
      }
      if(isM5CellRoute(path)&&response.status===404&&!response.headers.has('set-cookie')&&
         !response.headers.has('www-authenticate')&&['GET','HEAD'].includes(request.method)&&
         !monasteryInternalHeaders.some(name=>request.headers.has(name))){
        if(response.body)void response.body.cancel().catch(()=>{});
        return renderM5Cells(request,path);
      }
      const particleGate=path==='/preview/globe/particle-gate.js';
      if((particleGate||path==='/preview/globe/visit-metrics.js') && response.status===404 &&
         !response.headers.has('set-cookie') && ['GET','HEAD'].includes(request.method) &&
         !monasteryInternalHeaders.some(name=>request.headers.has(name))){
        if(response.body)void response.body.cancel().catch(()=>{});
        return new Response(request.method==='HEAD'?null:particleGate?particleGateSource:visitMetricsSource,{headers:{
          'content-type':'text/javascript; charset=utf-8','cache-control':'private, no-store',
          'x-content-type-options':'nosniff','referrer-policy':'no-referrer'
        }});
      }
      const textSite = path.endsWith('/route-notes') && findDirectorySite(path.slice(0,-12));
      const textRoute = textSite && routeStops(textSite.id).length > 0;
      const putuo=putuoPreview===true&&(path===putuoPath||path===putuoPath+'/walk.js');
      const putuoScript=putuo&&path.endsWith('/walk.js');
      const firstWalkSite=path.endsWith('/first-walk.js')&&findDirectorySite(path.slice(0,-14));
      const firstWalk=firstWalkSite&&supportsFirstVisit(firstWalkSite.id);
      const globeContract = path === globeContractPath;
      const fixedPanel = path === '/preview/globe/fixed-practice-panel.js';
      const privatePractice = path === '/preview/globe/globe-practice-client.js';
      const capacity = path===capacityPath, capacityJson=path===capacityEvidencePath;
      const chapter=chapterRoute(path),worldWalk=isPureLandWalk(path),worldScript=path===walkAsset;
      const worldRefresh=path===worldPassageRefreshPath&&typeof worldPassages==='function';
      const localWalkPage=localWalkPages.get(path);
      const localWalkScript=localWalkScripts.get(path);
      const campus = path === campusPath;
      const clues=(path===campusCluesPath||path===campusCluesPath+'/return.js'||(campusClues?.localSources===true&&path.startsWith(campusCluesPath+'/source/'))) && typeof campusClues?.fetch==='function';
      const walkLoader = path === earthDirectoryPath + '/walk-loader.js';
      const detailId=['temple-3','m9'].find(id=>path===campusPath+'/detail/'+id+'.json');
      const terrainScript = path === campusPath + '/terrain.js';
      const localMeeting=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
      const lightScript=localMeeting && path===campusPath+'/m9-light.js';
      const campusScript = lightScript || terrainScript || path === campusPath + '/walk.js';
      const css = path === earthDirectoryPath + '/map-interaction.css';
      const script = path === earthDirectoryPath + '/directory-interaction.js';
      const site = findDirectorySite(path);
      const missingIdPath=/^(\/monastery\/earth\/sites\/DG-\d{2})(?:\/steward)?$/.exec(path);
      if(missingIdPath&&!findDirectorySite(missingIdPath[1]))return missingSitePage(request,response);
      const applicantSite=stewardSiteId(path) && findDirectorySite(earthDirectoryPath+'/sites/'+stewardSiteId(path));
      if(applicantSite && response.status===404 && !response.headers.has('set-cookie') && ['GET','HEAD'].includes(request.method) &&
         !monasteryInternalHeaders.some(name=>request.headers.has(name))){
        if(response.body)void response.body.cancel().catch(()=>{});
        return stewardPage(request,applicantSite,url.searchParams.get('lang')==='en'?'en':'zh',{status:503,state:'unavailable',error:'service'});
      }
      if (response.status !== 404 || response.headers.has('set-cookie') ||
          (path !== earthDirectoryPath && !site && !putuo && !script && !css && !campus && !localWalkPage && !localWalkScript && !detailId && !chapter && !worldRefresh && !worldWalk && !clues && !campusScript && !firstWalk && !walkLoader && !textRoute && !fixedPanel && !privatePractice && !capacity && !capacityJson && !globeContract) || !['GET', 'HEAD'].includes(request.method) ||
          monasteryInternalHeaders.some(name => request.headers.has(name))) return response;
      if (response.body) void response.body.cancel().catch(() => {});
      if(clues)return campusClues.fetch(request);
      const selected=url.searchParams.getAll('observation');
      const stop=path===pureLandPath&&selected.length===1&&observations.find(o=>o.id===selected[0]);
      let passage;
      if(stop&&typeof worldPassages==='function'&&request.method==='GET'){
        try{passage=await worldPassages(request,stop)||{status:'unavailable'};}catch{passage={status:'unavailable'};}
      }
      const content = () => {
        if(worldRefresh)return '('+refreshWorldPassage.toString()+')();';
        if(putuo)return putuoScript?putuoClient():renderPutuoPreview(url);
        if(worldWalk)return worldScript?pureLandWalkClient():renderPureLandWalk(url);
        if(chapter)return addPureLandWalk(renderChapters(url,passage),url);
        if(detailId)return JSON.stringify({id:detailId,surfaces:campusBlocks.filter(b=>b.chunk===detailId).map(b=>[b.color,b.material||null])});
        if(globeContract)return JSON.stringify(globeDataContract());
        if(capacity)return capacityPage(url);
        if(capacityJson)return capacityEvidence();
        if(privatePractice)return globePrivatePracticeSource;
        if(fixedPanel)return fixedPracticePanelSource;
        if(walkLoader)return walkLoaderSource;
        if(textRoute)return renderWalkTextRoute(textSite,url);
        if(firstWalk)return firstVisitSource(firstWalkSite.id,url.searchParams.get('area'));
        if(localWalkPage)return localWalkPage(url);
        if(localWalkScript)return localWalkScript();
        if(lightScript)return m9LightSource;
        if(campus&&localMeeting&&url.searchParams.get('mode')==='light')return m9LightPage(url);
        if (campus) return renderCampusPage(url,{hasClues:typeof campusClues?.fetch==='function'});
        if (terrainScript) return campusTerrainSource;
        if (campusScript) return url.searchParams.get('destination')==='m9'
          ? campusTeachingWalkSource(url.searchParams.get('walkAttempt')) : campusClientSource;
        if (script && url.searchParams.get('surface')==='archive') return siteArchiveSource;
        if (script) return url.searchParams.get('surface')==='directory'?directoryPageSource:directoryInteractionSource;
        if (css) return globeInteractionCss;
        return renderEarthDirectory(url,site,directoryRecords&&site?{intro:directoryRecords.current(site.id),edits:true}:undefined,putuoPreview===true);
      };
      // Directory cards and static site archives are public reference documents.
      // Edited records and upstream identity-specific responses retain their own representation.
      const publicArchive=path===earthDirectoryPath||Boolean(site&&!directoryRecords);
      const compressible=Boolean(publicArchive||worldScript||putuoScript||firstWalk||localWalkScript||campusScript||script||walkLoader);
      const gzip=compressible&&typeof CompressionStream==='function'&&acceptsWalkGzip(request.headers.get('accept-encoding'));
      const headers={
        'content-type': globeContract || capacityJson || detailId ? 'application/json; charset=utf-8' : worldRefresh || worldScript || putuoScript || privatePractice || fixedPanel || firstWalk || localWalkScript || script || campusScript || walkLoader ? 'text/javascript; charset=utf-8' : css ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8', 'cache-control': 'private, no-store',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      };
      if(compressible)headers.vary='Accept-Encoding';
      if(gzip)headers['content-encoding']='gzip';
      const body=request.method==='HEAD'?null:content();
      // These routes contain public reference material and authored assets. Match the HTTP representation
      // at the Worker boundary so local and hosted consumers receive the same encoding.
      const payload=gzip&&body!==null?new Blob([body]).stream().pipeThrough(new CompressionStream('gzip')):body;
      return new Response(payload,gzip?{headers,encodeBody:'manual'}:{headers});
    },
  };
  const entry = createMonasteryMapRedirect(pages, {enabled});
  return {fetch(request, env, ctx) {
    if (!enabled || env?.EARTH_ENABLED === '0' || env?.MONASTERY_ENABLED === '0') return base.fetch(request, env, ctx);
    const path=new URL(request.url).pathname;
    if (path!=='/monastery' && path!=='/monastery/' && path!==earthDirectoryPath &&
        !path.startsWith(earthDirectoryPath+'/') && !path.startsWith('/preview/globe/')) {
      return base.fetch(request, env, ctx);
    }
    const board=campusClues?.board;
    if(board&&(path===board.path||path===board.path+'/sync.js')&&!monasteryInternalHeaders.some(name=>request.headers.has(name)))return board.fetch(request);
    return entry.fetch(request, env, ctx);
  }};
}
