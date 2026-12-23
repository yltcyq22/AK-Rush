'use strict';
const {app,BrowserWindow,Menu,screen,ipcMain,dialog}=require('electron');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
app.setName('AK Rush');
app.setAppUserModelId('local.warehouse.akrush');
for(const setting of ['disable-frame-rate-limit','disable-gpu-vsync','force_high_performance_gpu']){
  app.commandLine.appendSwitch(setting);
}
let win;
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{
    if(!win||win.isDestroyed())return;
    if(win.isMinimized())win.restore();
    win.show();win.focus();
  });
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(async()=>{
    // No default browser menus or Ctrl+W/Ctrl+R accelerators during crouch.
    Menu.setApplicationMenu(null);
    const {width,height}=screen.getPrimaryDisplay().workAreaSize;
    const scale=Math.max(40,Math.floor(Math.min(width*.90/16,height*.84/9)));
    const file=path.join(__dirname,'arena.html'),url=pathToFileURL(file).href;
    win=new BrowserWindow({
      title:'AK RUSH   |   01 号仓库',width:16*scale,height:9*scale,useContentSize:true,
      minWidth:720,minHeight:460,center:true,show:false,backgroundColor:'#11171f',
      autoHideMenuBar:true,icon:path.join(__dirname,'Rush.ico'),
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
        webSecurity:true,nodeIntegration:false,spellcheck:false,devTools:false,webviewTag:false}
    });
    const wc=win.webContents;
    wc.setWindowOpenHandler(()=>({action:'deny'}));
    wc.on('will-navigate',e=>e.preventDefault());
    wc.on('page-title-updated',e=>e.preventDefault());
    wc.session.on('will-download',e=>e.preventDefault());
    const allow=(sender,key)=>sender===wc&&wc.getURL()===url&&['pointerLock','fullscreen'].includes(key);
    wc.session.setPermissionCheckHandler(allow);
    wc.session.setPermissionRequestHandler((sender,key,cb)=>cb(allow(sender,key)));
    const send=msg=>{if(!wc.isDestroyed())wc.send('ak:state',msg)};
    ipcMain.on('ak:fullscreen',e=>{
      if(e.sender===wc&&e.senderFrame===wc.mainFrame&&wc.getURL()===url)win.setFullScreen(!win.isFullScreen());
    });
    win.on('enter-full-screen',()=>send('full'));
    win.on('leave-full-screen',()=>send('window'));
    win.on('blur',()=>send('pause'));
    win.once('ready-to-show',()=>win.show());
    await win.loadFile(file);
  }).catch(err=>{dialog.showErrorBox('AK RUSH 启动失败','请先完整解压 Windows 版。\n'+err.message);app.quit()});
}
