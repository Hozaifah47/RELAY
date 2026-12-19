const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {attachPhoenix}=require('../index.cjs');
const {position,render}=require('../phoenix.js');

function setup(config={}){
  const screen=new EventEmitter(),main=new EventEmitter(),windows=[];
  let bounds={width:1366,height:728,x:0,y:20};
  screen.getDisplayMatching=()=>({workArea:bounds});
  main.isDestroyed=()=>false;main.isMinimized=()=>false;main.getBounds=()=>bounds;
  class BrowserWindow extends EventEmitter{
    constructor(props){
      super(); this.props=props;this.sent=[];windows.push(this);
      this.webContents=Object.assign(new EventEmitter(),{setWindowOpenHandler(){},send:(_,data)=>this.sent.push(data)});
    }
    setIgnoreMouseEvents(v){this.transparentInput=v}
    showInactive(){this.shown=true}
    loadFile(){return Promise.resolve()}
    setBounds(b){this.bounds=b}
    isDestroyed(){return !!this.dead}
    destroy(){this.dead=true;this.emit('closed')}
    load(){this.webContents.emit('did-finish-load')}
  }
  const controller=attachPhoenix(main,{available:true,...config},{BrowserWindow,screen});
  return {controller,main,windows,move(b){bounds=b;screen.emit('display-metrics-changed')}};
}
test('Minimize makes a single non-focusable click-through surface and restore removes it',()=>{
 const {main,windows,controller}=setup();
 assert.equal(windows.length,0);main.emit('minimize');main.emit('minimize');
 assert.equal(windows.length,1);
 const win=windows[0];win.load();
 assert.equal(win.shown,true);assert.equal(win.props.y,524);
 assert.equal(win.props.focusable,false);assert.equal(win.transparentInput,true);
 assert.equal(win.props.webPreferences.sandbox,true);
 assert.equal(win.sent.at(-1).mode,'perch');main.emit('restore');assert.ok(win.dead);
 controller.dispose();main.emit('minimize');assert.equal(windows.length,1);
});
test('A late load never shows after restore',()=>{
 const {main,windows}=setup();main.emit('minimize');main.emit('restore');windows[0].load();assert.ok(!windows[0].shown);
});
test('Form a status bubble only from whitelisted states and honor mute',()=>{
 const {main,controller,windows}=setup();main.emit('minimize');windows[0].load();
 assert.equal(controller.update('a private prompt'),false);
 assert.equal(controller.update('__proto__'),false);
 controller.update('passed'); assert.equal(windows[0].sent.at(-1).event.text,'Tests passed');
 controller.configure({updates:false});assert.equal(windows[0].sent.at(-1).event,null);
 main.emit('closed');assert.ok(windows[0].dead);
});
test('Apply settings while minimized and track display changes',()=>{
 const {main,controller,windows,move}=setup({mode:'off'});
 main.emit('minimize');assert.equal(windows.length,0);
 controller.configure({mode:'roam',corner:'left'});windows[0].load();
 assert.equal(windows[0].sent.at(-1).mode,'roam');
 move({x:-1536,y:10,width:1536,height:850});assert.equal(windows[0].bounds.x,-1536);
 controller.configure({mode:'off'});assert.ok(windows[0].dead);
});
test('No overlay in fallback mode',()=>{
 let status=null;
 const {main,controller,windows}=setup({available:false,onFallback:t=>status=t});
 main.emit('minimize');controller.update('review');assert.equal(status,'Approval needed');assert.equal(windows.length,0);
});
test('Every pose stays within the bottom work area, both corners and reduced motion',()=>{
 const frames=new Set();
 for(const w of [360,1024,1366,3840])for(const corner of ['left','right']){
   const s={mode:'roam',corner},a=position(0,w,224,s);
   for(let i=0;i<a.leg*2*60;i++){
     const t=i/60,p=position(t,w,224,s);frames.add(p.frame);
     assert.ok(p.x>=76&&p.x<=w-68&&p.y>=106&&p.y<=224-(p.fly?40:29));
     assert.deepEqual(position(t,w,224,{...s,reduced:true}),a);
   }
 }
 assert.equal(frames.size,132);
});
test('Atlas is present with correct dimensions, no logo or in-app UI files',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const root=path.join(__dirname,'..');
 const png=fs.readFileSync(path.join(root,'art','ember.png'));
 assert.equal(png.readUInt32BE(16),12*72);
 assert.equal(png.readUInt32BE(20),22*56);
 assert.ok(!fs.existsSync(path.join(root,'logo.png')));
 assert.ok(!fs.existsSync(path.join(root,'perch.png')));
});
test('Desktop rendering is entirely off when disabled. Muted status never renders text.',()=>{
 let frames=0, labels=0;
 const fn=()=>{};
 const ctx=new Proxy({drawImage:()=>frames++,fillText:()=>labels++,measureText:t=>({width:t.length*8}),
 createRadialGradient:()=>({addColorStop:fn})},{get:(o,k)=>o[k]??fn});
 const s={mode:'off',corner:'right',event:{kind:'done',text:'Task complete'}};
 render(ctx,{},1366,224,0,s);assert.equal(frames,0);
 for(const reduced of [true,false])for(let i=0;i<140;i++)
   render(ctx,{},1366,224,i/10,{...s,trail:true,mode:'roam',updates:false,reduced});
 assert.equal(frames,280);assert.equal(labels,0);
 render(ctx,{},1366,224,1,{...s,mode:'perch'});assert.equal(labels,1);
});

test('The prompt reads left to right on the wing in both directions',()=>{
  const {pose,frameAt,W,H}=require('../art/build.cjs')
  for(let i=0;i<132;i++){
    const params=frameAt(i)
    for(const reverse of [true,false]){
      const cells=pose({...params,reverse})
      assert.equal(cells.length,W*H)
      let found=0
      for(let y=0;y<H-4;y++)for(let x=0;x<W-8;x++){
        const at=(u,v)=>cells[(y+v)*W+x+u]
        if(at(0,0)!==1||at(1,1)!==1||at(2,2)!==1||at(1,3)!==1||at(0,4)!==1)continue
        found++
        for(let j=4;j<=8;j++)assert.equal(at(j,4)===1,params.cursor)
      }
      assert.equal(found,1)
    }
  }
})
test('Both sprite banks render fully inside the desktop and clear every status pointer',()=>{
  const {pose,frameAt,W,H}=require('../art/build.cjs')
  const bounds=Array.from({length:132},(_,i)=>{
    const pixels=pose(frameAt(i))
    return {top:Math.floor(pixels.findIndex(c=>c>0)/W),bottom:Math.floor(pixels.findLastIndex(c=>c>0)/W)}
  })
  for(const w of [320,1366,3840]){
    const state={mode:'roam',corner:'left'}
    const leg=position(0,w,224,state).leg
    for(let i=0;i<2*leg*100;i++){
      const p=position(i/100,w,224,state)
      const b=bounds[p.frame],top=Math.round(p.y-54)
      assert.ok(top+b.top*2>Math.round(p.y-(p.fly?103:82))+38)
      assert.ok(top+(b.bottom+1)*2<=224)
    }
  }
})
