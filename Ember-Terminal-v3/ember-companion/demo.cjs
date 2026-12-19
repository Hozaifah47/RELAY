// Run using the Electron executable already installed in your Relay project.
'use strict';
const {app,BrowserWindow,Menu,Notification}=require('electron');
const {attachPhoenix}=require('./index.cjs');
app.whenReady().then(()=>{
  const main=new BrowserWindow({width:595,height:385,backgroundColor:'#191816',title:'Ember • companion demo',webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});
  const pet=attachPhoenix(main,{mode:'roam',onError:console.error,onFallback:text=>{
    if(Notification.isSupported())new Notification({title:'Relay demo',body:text}).show();
  }});
  const mode=(label,value,checked)=>({label,type:'radio',checked,click:()=>pet.configure({mode:value})});
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Ember',submenu:[
    mode('Perch','perch',false),mode('Roam','roam',true),mode('Off','off',false),
    {type:'separator'},
    {label:'Left corner',type:'checkbox',click:i=>pet.configure({corner:i.checked?'left':'right'})},
    {label:'Fire trail',type:'checkbox',checked:true,click:i=>pet.configure({trail:i.checked})},
    {label:'Reduced motion',type:'checkbox',click:i=>pet.configure({reduced:i.checked})},
    {type:'separator'},{role:'minimize'},{role:'quit'}]}]));
  const page=`<!doctype html><meta charset="utf-8"><title>Ember • companion demo</title>
    <body style="background:#191816;color:#f2e9d8;font:16px/1.55 monospace;padding:24px">
    <b style="color:#e88b66">RELAY / EMBER • DEMO</b>
    <h2>Minimize this window</h2>
    <p>${pet.available?'Watch the bottom of your desktop. Restore this window to hide Ember. Use the Ember menu to switch modes.':'Overlay disabled for this session. Try Ubuntu on Xorg. This demo will request native status notifications instead.'}</p>
    <small>All demo events are simulated.</small></body>`;
  main.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(page));
  let repeat;
  function stop(){clearInterval(repeat)}
  main.on('minimize',()=>{
    stop();let cursor=0;
    const send=()=>pet.update(['working','testing','passed','review','done'][cursor++%5]);
    send();repeat=setInterval(send,5100);
  });
  main.on('restore',stop);main.on('closed',stop);
});
app.on('window-all-closed',()=>app.quit());
