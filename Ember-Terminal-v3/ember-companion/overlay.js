'use strict';
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const atlas=new Image();
atlas.onload=()=>paint();
atlas.src='./art/ember.png';
let state=null,start=0,frame=0;
function paint(){
  clearTimeout(frame);
  if(!state||!atlas.naturalWidth)return;
  const ratio=Math.min(2,devicePixelRatio||1);
  const w=innerWidth,h=innerHeight;
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const reduced=motion.matches||state.reduced;
  window.Ember.render(ctx,atlas,w,h,(performance.now()-start)/1000,{...state,reduced});
  if(!reduced)frame=setTimeout(paint,state.mode==='roam'?33:125);
}
window.phoenixView.subscribe(next=>{
  if(!state||state.mode!==next.mode)start=performance.now();
  state=next;paint();
});
motion.addEventListener('change',paint);
window.addEventListener('resize',paint);
