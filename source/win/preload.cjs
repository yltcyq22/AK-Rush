'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('akWindows',{
  saveProfile:data=>ipcRenderer.invoke('ak:save-profile',data),
  fullscreen:()=>ipcRenderer.send('ak:fullscreen'),
  onWindow:cb=>{ipcRenderer.on('ak:state',(_,message)=>cb(message))}
});
