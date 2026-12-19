'use strict';
const path=require('node:path');
const messages=Object.freeze({
  working:'Working on it…', review:'Approval needed', testing:'Running tests…',
  done:'Task complete', passed:'Tests passed', blocked:'Needs attention',
  paused:'Work paused', failed:'Task failed', offline:'Agent offline', idle:'Ready'
});
const defaults={mode:'perch',corner:'right',trail:true,reduced:false,updates:true};
function normalized(previous,patch){
  const out={...previous};
  if(['off','perch','roam'].includes(patch.mode))out.mode=patch.mode;
  if(['left','right'].includes(patch.corner))out.corner=patch.corner;
  for(const k of ['trail','reduced','updates'])if(typeof patch[k]==='boolean')out[k]=patch[k];
  return out;
}
function area(main,screen){
  const a=screen.getDisplayMatching(main.getBounds()).workArea;
  const height=Math.min(a.height,224);
  return {x:a.x,y:a.y+a.height-height,width:a.width,height};
}
function attachPhoenix(main,options={},runtime=require('electron')){
  const {BrowserWindow,screen}=runtime;
  const unsupported=options.available===false ||
    (options.available!==true&&process.platform==='linux'&&process.env.XDG_SESSION_TYPE==='wayland');
  let settings=normalized(defaults,options);
  let closed=false, popup=null,ready=false,active=false,last=null,expiry=0,timer;
  const now=()=>Date.now();
  function send(){
    if(!ready||!popup||popup.isDestroyed())return;
    const k=last&&now()<expiry?last:null;
    const event=settings.updates&&k?{kind:k,text:messages[k]}:null;
    popup.webContents.send('ember:state',{...settings,event});
  }
  function update(kind){
    if(closed||typeof kind!=='string'||!Object.hasOwn(messages,kind))return false;
    if(kind===last&&now()<expiry)return true;
    clearTimeout(timer);
    last=kind;expiry=now()+((kind==='review'||kind==='blocked')?9000:4500);
    timer=setTimeout(()=>{last=null;send()},expiry-now());
    timer.unref?.();
    if(active&&unsupported&&settings.mode!=='off'&&settings.updates)options.onFallback?.(messages[kind]);
    else send();
    return true;
  }
  function hide(){
    const prior=popup;popup=null;ready=false;
    if(prior&&!prior.isDestroyed())prior.destroy();
  }
  function layout(){
    if(closed||!active||main.isDestroyed()||settings.mode==='off'){hide();return}
    if(unsupported)return;
    const bounds=area(main,screen);
    if(popup&&!popup.isDestroyed()){popup.setBounds(bounds);send();return}
    const win=new BrowserWindow({...bounds,frame:false,show:false,transparent:true,
      backgroundColor:'#00000000',hasShadow:false,resizable:false,focusable:false,
      skipTaskbar:true,alwaysOnTop:true,fullscreenable:false,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,
        contextIsolation:true,sandbox:true,webSecurity:true}});
    popup=win;ready=false;
    win.setIgnoreMouseEvents(true);
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',e=>e.preventDefault());
    win.on('closed',()=>{if(popup===win){popup=null;ready=false}});
    win.webContents.once('did-finish-load',()=>{
      if(closed||popup!==win||!active||win.isDestroyed())return;
      ready=true;send();win.showInactive();
    });
    win.loadFile(path.join(__dirname,'overlay.html')).catch(err=>{
      if(popup===win){hide();options.onError?.(err)}
    });
  }
  function minimize(){active=true;layout()}
  function restore(){active=false;hide()}
  function configure(patch){if(!closed){settings=normalized(settings,patch);layout()}}
  const events=[[main,'minimize',minimize],[main,'restore',restore],[main,'closed',dispose],
    [screen,'display-added',layout],[screen,'display-removed',layout],
    [screen,'display-metrics-changed',layout]];
  function dispose(){
    if(closed)return;
    closed=true;clearTimeout(timer);hide();
    for(const [emitter,event,fn] of events)emitter.removeListener(event,fn);
  }
  for(const [emitter,event,fn] of events)emitter.on(event,fn);
  if(main.isMinimized())minimize();
  return {configure,update,dispose,available:!unsupported};
}
module.exports={attachPhoenix};
