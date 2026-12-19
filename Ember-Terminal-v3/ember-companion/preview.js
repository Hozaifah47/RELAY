'use strict'
// Offline browser demo. This file is never loaded by the Electron overlay.
;(() => {
  const state={mode:'roam',trail:true,corner:'left',updates:true,reduced:false,event:null}
  const messages=[['testing','Running tests…'],['passed','Tests passed'],['review','Approval needed'],['done','Task complete']]
  const footer=document.getElementById('message')
  let render,expiry,index=0
  function show(){
    render({...state})
    const note=matchMedia('(prefers-reduced-motion: reduce)').matches?' · Reduced motion enabled':''
    footer.textContent=(state.mode==='off'?'Companion off':state.event?.text||'Choose Send update to cycle through sample statuses.')+note
  }
  window.phoenixView={subscribe(callback){render=callback;show()}}
  const modes=document.querySelectorAll('[data-mode]')
  for(const button of modes)button.onclick=()=>{
    state.mode=button.dataset.mode
    state.event=null
    for(const item of modes)item.setAttribute('aria-pressed',item===button)
    document.getElementById('event').disabled=state.mode==='off'
    show()
  }
  document.getElementById('corner').onclick=()=>{
    state.corner=state.corner==='left'?'right':'left'
    show()
  }
  document.getElementById('trail').onclick=e=>{
    state.trail=!state.trail
    e.currentTarget.setAttribute('aria-pressed',state.trail)
    show()
  }
  document.getElementById('event').onclick=()=>{
    clearTimeout(expiry)
    const [kind,text]=messages[index++%messages.length]
    state.event={kind,text}
    show()
    expiry=setTimeout(()=>{state.event=null;show()},4500)
  }
})()
