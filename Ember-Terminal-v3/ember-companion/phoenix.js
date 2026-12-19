'use strict'
// Browser canvas renderer. Artwork already contains both facing directions.
;(() => {
  const TAU=Math.PI*2
  const limit=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v))
  const smooth=t=>{const v=limit(t);return v*v*(3-2*v)}
  const tones={passed:'#a8ce9c',done:'#a8ce9c',failed:'#ff9279',review:'#f7c682',blocked:'#f7c682'}

  function position(time,w,h,state){
    const roam=state.mode==='roam'&&!state.reduced
    const t=state.reduced?0:Math.max(0,time)
    const leg=7.2+Math.max(0,w-1440)/300
    const phase=roam?t%leg:0
    const right=(state.corner!=='left')!==(roam&&Math.floor(t/leg)%2===1)
    const dir=right?-1:1
    const duration=leg-2.2
    const v=limit((phase-1.4)/duration)
    const fly=v>0&&v<1
    const size=Math.min(1,h/215,w/194)
    const margin=Math.ceil(84*size)
    const p=smooth(v),speed=smooth(v*7)*smooth((1-v)*7)
    const x=margin+(w-2*margin)*(right?1-p:p)
    const transition=limit(Math.min(v,1-v)*13)
    const step=limit((v-1/13)/(1-2/13))*8
    const glide=step>=3&&step<5
    const flap=step<3?step:step-2
    let frame
    if(!fly)frame=72+Math.floor((t%2)*8)
    else if(transition<1)frame=120+Math.floor(12*transition)
    else if(glide)frame=88+Math.floor((step-3)*16)
    else frame=Math.floor(flap*24)%72
    const floor=h-44*size
    const arc=speed*(.71+.26*Math.sin(p*Math.PI)+.06*Math.sin(p*TAU))
    const y=floor-arc*Math.max(0,floor-111*size)+speed*size*3*Math.cos(step*TAU)
    return {x,y,dir,fly,frame,size,speed,leg}
  }

  // Each fragment starts where a tail filament passed. No particles are retained.
  function trail(ctx,w,h,t,state,p){
    if(!state.trail||state.reduced||state.mode!=='roam')return
    ctx.save()
    for(let i=0;i<16;i++){
      const j=Math.floor(t*18)-i,age=t-j/18
      if(j<0)break
      const q=position(j/18,w,h,state)
      if(q.speed<.3||q.dir!==p.dir)continue
      const lane=(j*7)%3,drift=Math.sin(j*17.09)
      const x=q.x-q.dir*((lane===1?86:79)+age*(19+drift*8))*q.size
      const y=q.y+(6+lane*9+(drift*18-24)*age+47*age*age)*q.size
      const len=Math.max(1,Math.round(q.size*(1-age)*((j%4)?5:10)))
      ctx.globalAlpha=(1-age)*q.speed
      ctx.fillStyle=age<.16?'#ffe2b5':age<.4?'#ffac60':age<.63?'#ea754d':'#b94c30'
      ctx.fillRect(Math.round(x-len/2),Math.round(y),len,Math.min(len,3))
    }
    ctx.restore()
  }

  function bubble(ctx,p,w,event){
    ctx.save()
    ctx.font='bold 13px "JetBrains Mono", "DejaVu Sans Mono", monospace'
    const width=Math.min(w-10,Math.ceil(ctx.measureText(event.text).width)+37)
    const pin=Math.round(p.x+8*p.dir)
    const x=limit(Math.round(pin-width/2),5,w-width-5)
    const top=Math.round(Math.max(3,p.y-(p.fly?103:82)*p.size))
    ctx.translate(x,top)
    const j=limit(pin-x,14,width-14)
    // Stepped corners and a small terminal prompt instead of a notification badge.
    const lines=[[4,0],[width-4,0],[width-4,2],[width-2,2],[width-2,4],[width,4],[width,27],
      [width-2,27],[width-2,29],[width-4,29],[width-4,31],[j+6,31],[j+6,34],[j+3,34],
      [j+3,37],[j-3,37],[j-3,34],[j-6,34],[j-6,31],[4,31],[4,29],[2,29],[2,27],
      [0,27],[0,4],[2,4],[2,2],[4,2]]
    ctx.beginPath()
    ctx.moveTo(4.5,.5)
    for(const [x,y] of lines)ctx.lineTo(x+.5,y+.5)
    ctx.closePath()
    ctx.fillStyle='#191816';ctx.fill()
    ctx.strokeStyle=tones[event.kind]||'#e88b66';ctx.lineWidth=1;ctx.stroke()
    ctx.fillStyle=ctx.strokeStyle
    for(let i=-2;i<=2;i++)ctx.fillRect(11+(2-Math.abs(i))*2,15+i*2,2,2)
    ctx.fillStyle='#f2e9d8';ctx.fillText(event.text,24,20,width-34)
    ctx.restore()
  }

  function sprite(ctx,atlas,p){
    const frame=p.frame+(p.dir<0?132:0)
    const unit=2*p.size
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(atlas,(frame%12)*72,Math.floor(frame/12)*56,72,56,
      Math.round(p.x-(p.dir<0?34:38)*unit),Math.round(p.y-27*unit),72*unit,56*unit)
  }

  function render(ctx,atlas,w,h,time,state){
    if(!atlas||!w||!h||state.mode==='off')return
    const t=state.reduced?0:time,p=position(t,w,h,state)
    ctx.save()
    trail(ctx,w,h,t,state,p)
    sprite(ctx,atlas,p)
    if(state.event&&state.updates!==false)bubble(ctx,p,w,state.event)
    ctx.restore()
  }
  const api={position,render,sprite}
  if(typeof module!=='undefined')module.exports=api
  else window.Ember=api
})()
