'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('akWindows',{
  fullscreen:()=>ipcRenderer.send('ak:fullscreen'),
  onWindow:cb=>{ipcRenderer.on('ak:state',(_,message)=>cb(message))}
});
