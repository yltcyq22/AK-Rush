'use strict';
const {app,BrowserWindow,Menu,screen,ipcMain,dialog}=require('electron');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
app.setName('AK Rush');
app.setAppUserModelId('local.warehouse.akrush');
for(const setting of ['disable-frame-rate-limit','disable-gpu-vsync','force_high_performance_gpu']){
  app.commandLine.appendSwitch(setting);
}
// Packaged smoke check. Use an isolated in-memory session, never take
// input focus or pointer lock, and report success through the exit code.
const verify=app.commandLine.hasSwitch('verify-training');
if(verify)setTimeout(()=>app.exit(43),30000);
let win;
if(!verify&&!app.requestSingleInstanceLock())app.quit();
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
      webPreferences:{...(verify?{partition:'training-check'}:{}),preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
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
    ipcMain.handle('ak:save-profile',async(e,data)=>{
      if(e.sender!==wc||e.senderFrame!==wc.mainFrame||wc.getURL()!==url||typeof data!=='string'||data.length>65536||JSON.parse(data).type!=='AK Rush')return false;
      const result=await dialog.showSaveDialog(win,{title:'导出训练配置',defaultPath:'AK Rush.json',filters:[{name:'JSON',extensions:['json']}]});
      if(result.canceled||path.extname(result.filePath).toLowerCase()!=='.json')return false;
      await require('node:fs/promises').writeFile(result.filePath,data,'utf8');return true;
    });
    ipcMain.on('ak:fullscreen',e=>{
      if(e.sender===wc&&e.senderFrame===wc.mainFrame&&wc.getURL()===url)win.setFullScreen(!win.isFullScreen());
    });
    win.on('enter-full-screen',()=>send('full'));
    win.on('leave-full-screen',()=>send('window'));
    win.on('blur',()=>send('pause'));
    win.once('ready-to-show',()=>verify?win.showInactive():win.show());
    await win.loadFile(file);
    if(verify){
      const ok=await wc.executeJavaScript(`(async()=>{
        const $=s=>document.querySelector(s);
        for(let i=0;i<160&&document.body.dataset.mode!=='menu';i++)await new Promise(r=>setTimeout(r,100));
        if(document.body.dataset.mode!=='menu'||!$('#game').getContext('webgl2'))return false;
        $('[data-drill="2"]').click();
        for(let i=1;i<=4;i++){
          const button=$('[data-kind="'+i+'"]');button.click();
          if(button.getAttribute('aria-pressed')!=='true')return false;
        }
        $('[data-drill="1"]').click();
        if(!$('#drillRule').textContent.includes('70°'))return false;
        $('[data-drill="0"]').click();
        return $('#versusCount').textContent==='5'&&!!window.akWindows;
      })()`);
      app.exit(ok?0:42);
    }
  }).catch(err=>{if(verify){app.exit(44);return}dialog.showErrorBox('AK RUSH 启动失败','请先完整解压 Windows 版。\n'+err.message);app.quit()});
}
