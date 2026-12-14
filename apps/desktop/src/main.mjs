import {app, BrowserWindow, dialog, Menu, protocol, session, shell} from 'electron';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createDesktopHandler, isExternalUrl, isLocalUrl, online, origin} from './server.mjs';
import {openLocalDb} from './local-db.mjs';
import {createLocalApi} from './local-api.mjs';

protocol.registerSchemesAsPrivileged([{
  scheme: 'dharmagate',
  privileges: {standard:true, secure:true, supportFetchAPI:true, corsEnabled:true, stream:true},
}]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

const offlineProfile = 'persist:dharmagate-local';
const executable = process.platform==='win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const nativePath = app.isPackaged
  ? join(process.resourcesPath,'native',executable)
  : join(app.getAppPath(),'native-bin',executable);

let window;
let localDb;
let dbFilePath;
const local = path => window?.loadURL(origin+path).catch(error=>{
  if(error.code!=='ERR_ABORTED')console.error(error.message);
});
function openOnline(url) {
  if (isExternalUrl(url)) shell.openExternal(url).catch(console.error);
}

function loadWindowState() {
  try {
    const raw = JSON.parse(readFileSync(join(app.getPath('userData'), 'window-state.json'), 'utf8'));
    if (Number.isFinite(raw.width) && raw.width >= 580 && Number.isFinite(raw.height) && raw.height >= 530) {
      return raw;
    }
  } catch {}
  return {width: 1180, height: 820, lastPath: '/'};
}

function saveWindowState(win) {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  try {
    let lastPath = '/';
    try {
      const current = new URL(win.webContents.getURL());
      if (current.protocol === 'dharmagate:' && current.host === 'app') {
        lastPath = current.pathname + current.search;
      }
    } catch {}
    writeFileSync(
      join(app.getPath('userData'), 'window-state.json'),
      JSON.stringify({...win.getBounds(), lastPath}),
    );
  } catch {}
}

function createWindow() {
  const state = loadWindowState();
  window = new BrowserWindow({
    title:'DharmaGate', width:state.width, height:state.height,
    ...(Number.isFinite(state.x) && Number.isFinite(state.y) ? {x:state.x, y:state.y} : {}),
    minWidth:580, minHeight:530,
    show:false, backgroundColor:'#f5f2e8',
    webPreferences:{
      partition:offlineProfile, sandbox:true, contextIsolation:true,
      nodeIntegration:false, webSecurity:true,
    },
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(({url})=>{
    if (isLocalUrl(url)) contents.loadURL(url).catch(console.error);
    else openOnline(url);
    return {action:'deny'};
  });
  contents.on('will-navigate',(event,url)=>{
    if (isLocalUrl(url)) return;
    event.preventDefault();
    openOnline(url);
  });
  contents.on('will-redirect',(event,url)=>{
    if (!isLocalUrl(url)) event.preventDefault();
  });
  contents.on('will-attach-webview',event=>event.preventDefault());
  contents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    local('/');
  });
  window.once('ready-to-show',()=>window?.show());
  window.on('close',()=>saveWindowState(window));
  window.on('closed',()=>{window=undefined;});
  const startPath = typeof state.lastPath === 'string' && state.lastPath.startsWith('/') ? state.lastPath : '/';
  local(startPath);
}

function navigationMenu() {
  const items=[
    ...(process.platform==='darwin'?[{role:'appMenu'}]:[]),
    {label:'工作台',submenu:[
      {label:'主页',accelerator:'CmdOrCtrl+1',click:()=>local('/')},
      {label:'全站本地检索',accelerator:'CmdOrCtrl+K',click:()=>local('/search')},
      {label:'修学总览',accelerator:'CmdOrCtrl+2',click:()=>local('/zh/practice')},
      {label:'打坐计时',accelerator:'CmdOrCtrl+3',click:()=>local('/practice/timer')},
      {label:'诵持',accelerator:'CmdOrCtrl+4',click:()=>local('/practice/chant')},
      {label:'道场目录',accelerator:'CmdOrCtrl+5',click:()=>local('/monastery/earth')},
      {label:'典藏目录',accelerator:'CmdOrCtrl+6',click:()=>local('/canon/zh')},
      {label:'近现代20人总目',accelerator:'CmdOrCtrl+Shift+G',click:()=>local('/research/global20')},
      {label:'佛教影视 100',accelerator:'CmdOrCtrl+7',click:()=>local('/films')},
      {label:'视频精选 100',accelerator:'CmdOrCtrl+8',click:()=>local('/videos')},
      {label:'本机 SQLite 数据中心',accelerator:'CmdOrCtrl+9',click:()=>local('/local/records')},
      {label:'本机笔记与收藏',accelerator:'CmdOrCtrl+0',click:()=>local('/local/notes')},
      {type:'separator'},
      {label:'在 Finder 中显示本机数据库',click:()=>{if(dbFilePath)shell.showItemInFolder(dbFilePath);}},
      {type:'separator'},
      {label:'返回',accelerator:'CmdOrCtrl+[',click:()=>{
        const history=window?.webContents.navigationHistory;
        if (history?.canGoBack()) history.goBack();
      }},
      {label:'前进',accelerator:'CmdOrCtrl+]',click:()=>{
        const history=window?.webContents.navigationHistory;
        if (history?.canGoForward()) history.goForward();
      }},
      {label:'刷新页面',accelerator:'CmdOrCtrl+R',click:()=>window?.webContents.reload()},
      {type:'separator'},
      {label:'在浏览器打开在线站点',click:()=>openOnline(online)},
      ...(process.platform==='darwin'?[]:[{role:'quit'}]),
    ]},
    {role:'editMenu'},
    {label:'显示',submenu:[
      {role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'},
      {type:'separator'},{role:'toggleDevTools'},
    ]},
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(items));
}

app.on('second-instance', () => {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.focus();
});

if (gotLock) {
  app.whenReady().then(()=>{
    const profile = session.fromPartition(offlineProfile);
    dbFilePath = join(app.getPath('userData'), 'dharmagate-local.db');
    localDb = openLocalDb(dbFilePath);
    const localApi = createLocalApi(localDb);
    const handle = createDesktopHandler(
      nativePath,
      app.isPackaged ? join(process.resourcesPath,'native','places.tsv') : undefined,
      {localDb, localApi},
    );
    profile.protocol.handle('dharmagate', async request=>{
      try {
        return await handle(request);
      } catch (error) {
        console.error(error.message);
        return new Response('页面暂时无法打开。',{status:500,headers:{'content-type':'text/plain;charset=utf-8'}});
      }
    });
    profile.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
    profile.setPermissionCheckHandler(()=>false);
    profile.webRequest.onBeforeRequest(({url},callback)=>{
      const permitted = isLocalUrl(url) || url.startsWith('blob:'+origin+'/');
      callback({cancel:!permitted});
    });
    navigationMenu();
    createWindow();
    app.on('activate',()=>{if (!window) createWindow();});
  }).catch(error=>{
    dialog.showErrorBox('DharmaGate', '启动失败。\n'+error.message);
    app.quit();
  });
}

app.on('will-quit',()=>{try{localDb?.close();}catch{}});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
