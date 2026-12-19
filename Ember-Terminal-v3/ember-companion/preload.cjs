'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('phoenixView',{
  subscribe(callback) {
    ipcRenderer.on('ember:state',(_event,state)=>callback(state));
  }
});
