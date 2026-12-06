import {app, BrowserWindow, dialog, Menu, protocol, session, shell} from 'electron';
import {join} from 'node:path';
import {createDesktopHandler, isExternalUrl, isLocalUrl, online, origin} from './server.mjs';

protocol.registerSchemesAsPrivileged([{
  scheme: 'dharmagate',
  privileges: {standard:true, secure:true, supportFetchAPI:true, corsEnabled:true, stream:true},
}]);

const offlineProfile = 'persist:dharmagate-local';
const executable = process.platform==='win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const nativePath = app.isPackaged
  ? join(process.resourcesPath,'native',executable)
  : join(app.getAppPath(),'native-bin',executable);

let window;
const local = path => window?.loadURL(origin+path).catch(error=>{
  if(error.code!=='ERR_ABORTED')console.error(error.message);
});
function openOnline(url) {
  if (isExternalUrl(url)) shell.openExternal(url).catch(console.error);
}

function createWindow() {
  window = new BrowserWindow({
    title:'DharmaGate', width:1180, height:820, minWidth:580, minHeight:530,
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
  window.once('ready-to-show',()=>window?.show());
  window.on('closed',()=>{window=undefined;});
  local('/');
}

function navigationMenu() {
  const items=[
    ...(process.platform==='darwin'?[{role:'appMenu'}]:[]),
    {label:'工作台',submenu:[
      {label:'主页',accelerator:'CmdOrCtrl+1',click:()=>local('/')},
      {label:'打坐计时',accelerator:'CmdOrCtrl+2',click:()=>local('/practice/timer')},
      {label:'诵持',accelerator:'CmdOrCtrl+3',click:()=>local('/practice/chant')},
      {label:'道场目录',accelerator:'CmdOrCtrl+4',click:()=>local('/monastery/earth')},
      {type:'separator'},
      {label:'返回',accelerator:'Alt+Left',click:()=>{
        const history=window?.webContents.navigationHistory;
        if (history?.canGoBack()) history.goBack();
      }},
      {label:'前进',accelerator:'Alt+Right',click:()=>{
        const history=window?.webContents.navigationHistory;
        if (history?.canGoForward()) history.goForward();
      }},
      {type:'separator'},
      {label:'在浏览器打开在线站点',click:()=>openOnline(online)},
      ...(process.platform==='darwin'?[]:[{role:'quit'}]),
    ]},
    {role:'editMenu'},
    {label:'显示',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]},
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(items));
}

app.whenReady().then(()=>{
  const profile = session.fromPartition(offlineProfile);
  const handle = createDesktopHandler(nativePath, app.isPackaged?join(process.resourcesPath,'native','places.tsv'):undefined);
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
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
