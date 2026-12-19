// The terminal phoenix. Draw original, discrete pixel poses on a 72 x 56 grid.
// Rebuild with Node only. The browser uses the shipped PNG directly.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const {sin,cos,round,PI} = Math
const TAU = 2*PI
const W=72,H=56
const palette=['00000000','191715ff','b64b2bff','e87550ff','ffab5aff','ffe2b5ff']
const [,ink,brick,clay,gold,cream]=[0,1,2,3,4,5]
const lerp=(a,b,t)=>a+(b-a)*t
const curve=q=>q*q*(3-2*q)
const clamp=q=>Math.min(1,Math.max(0,q))

// No antialiasing. The facing direction changes the art but never reverses the prompt.
function pose({lift=1,bank=0,t=0,rest=0,blink=false,cursor=true,reverse=false,breath=0}={}){
  const cells=new Uint8Array(W*H)
  const pixel=(x,y,c)=>{
    x=round(x);y=round(y)
    if(x<0||x>=W||y<0||y>=H)throw Error('Clipped cell '+x+','+y)
    cells[y*W+(reverse?W-1-x:x)]=c
  }
  function box(c,x,y,w,h) {
    x=round(x);y=round(y)
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)pixel(x+dx,y+dy,c)
  }
  // Scan each row to keep a unified pixel grid across the wrist and flight feathers.
  function fill(c,points,step=1) {
    const low=round(Math.min(...points.map(a=>a[1])))
    const high=round(Math.max(...points.map(a=>a[1])))
    for(let row=low;row<high;row+=step){
      const y=Math.min(row+step/2,high-0.01)
      const crossings=[]
      for(let j=0;j<points.length;j++){
        const [a,b]=points[j],[d,e]=points[(j+1)%points.length]
        if((b<=y&&e>y)||(b>y&&e<=y))crossings.push(lerp(a,d,(y-b)/(e-b)))
      }
      crossings.sort((a,b)=>a-b)
      for(let j=0;j<crossings.length;j+=2) {
        const x=round(crossings[j])
        box(c,x,row,Math.max(1,round(crossings[j+1])-x),Math.min(step,high-row))
      }
    }
  }
  const nod=breath*rest
  const hx=round(49-5*rest),hy=round(23-7*rest+nod+bank*.45)
  const wx=round(36-rest-2*(1-Math.abs(lift))*(1-rest))
  const wy=round(22+(1-lift)*4+rest*(2+nod))
  
  // Three data paths. Their travelling crests lag the torso by distance from the shoulder.
  for(let i=2;i>=0;i--){
    const end=round(lerp([4,0,4][i],[15,10,13][i],rest))
    const attach=round(33+3*rest)
    const col=[gold,clay,brick][i]
    let tip=0,previous
    for(let x=attach;x>=end+3;x--){
      const q=clamp((attach-x)/(attach-3-rest*10))
      const wave=.9*Math.sin(1.85*PI*q-TAU*t-.14*i+1.55)+.1*sin(2*TAU*(q-t))
      const yflight=lerp([28,31,35][i],[29,34,39][i],curve(q))+wave*(.65+1.1*q)
      const yrest=lerp([24,29,33][i],[33,37,42][i],curve(q))+.85*wave*q
      const y=round(lerp(yflight,yrest,rest))
      if(previous!==undefined&&Math.abs(y-previous)>1)box(col,x,Math.min(y,previous),1,Math.abs(y-previous)+1)
      box(col,x,y,1,i===1||(q<.30&&i!==2)?2:1)
      previous=y;tip=y
    }
    box(cream,end,tip,1+(i===1),1+(i===1))
  }
  // Back wing and its shadow underneath the nearer fan.
  const extension=1-rest
  const spread=(1-Math.abs(lift))*extension
  const farTop=round(lerp(22-22*lift,23,rest))
  const farX=round(lerp(45,41,rest)-4*spread)
  fill(brick,[[42,27],[farX,farTop],[farX-4,farTop],[farX-4,farTop+6*lift],[farX-8,farTop+6*lift],[34,30]],2)
  // Underbody and legs. Tuck the feet away while airborne.
  if(rest>.64){
    const foot=round(lerp(36,40,(rest-.64)/.36))
    for(const x of [34,41]){
      box(brick,x,32,2,foot-32)
      box(gold,x,foot-1,4,2)
    }
  }else {
    box(brick,31,36,6,2)
    box(clay,33,35,5,2)
    box(clay,30,37,5,1)
  }
  fill(clay,[[27,32],[30,29],[36,27],[38,24],[hx,hy+2],[hx+5,hy+5],
    [hx+2,hy+8],[45,34],[40,37],[35,37],[31,35],[27,35]],2)

  fill(gold,[[34,35],[43,30-rest],[hx+1,hy+7+5*rest],[hx,hy+10+5*rest],[43,37],[36,37]],2)
  fill(cream,[[37,37],[44,33],[49-4*rest,31-rest],[47-3*rest,35],[43,37]],2)
  // Twin stepped crest, black rectangular eye, hooked beak.
  const flick=round(.54*sin(TAU*t))
  box(gold,hx-3,hy-6+flick,3,2)
  box(gold,hx-1,hy-5+flick,3,2)
  box(gold,hx+1,hy-4+flick,2,3)
  box(gold,hx+2,hy-2+flick,1,3-flick)
  box(gold,hx-4,hy-1,5,1)
  box(gold,hx,hy-1,1,2)
  box(clay,hx-1,hy+1,8,6)
  box(clay,hx,hy,6,2)
  box(clay,hx-3,hy+3,8,5)
  box(clay,hx-4,hy+5,5,4)
  if(rest>.8)box(clay,hx-1,hy+7,2,6)
  box(ink,hx+3,hy+(blink?4:2),2,blink?1:3)
  box(cream,hx+7,hy+2,3,3)
  box(cream,hx+10,hy+3,1,3)

  // Joint of the primary wing, four squared flight feathers, and apricot barbs.
  // Fold, glide, raised stroke and power stroke use independently posed contours.
  const up=[[28,24],[26,20],[25,11],[28,11],[28,13],[30,13],[30,7],[33,7],[33,9],[35,9],[35,3],[39,3],[39,6],[41,6],[41,12],[42,12],[42,17],[43,17],[43,21],[45,21],[45,27],[41,30],[34,29],[32,27]]
  const mid=[[24,24],[20,23],[13,20],[17,20],[17,19],[19,19],[14,17],[18,17],[20,18],[22,18],[18,14],[23,14],[26,16],[29,16],[32,18],[34,18],[38,21],[41,21],[42,24],[44,24],[45,27],[41,31],[32,32],[27,27]]
  const down=[[28,30],[24,33],[18,39],[22,39],[24,38],[26,38],[22,44],[26,44],[28,42],[29,42],[27,49],[31,49],[33,45],[35,45],[36,41],[37,41],[39,37],[40,37],[42,33],[44,33],[45,28],[40,25],[33,25],[30,26]]
  const folded=[[26,27],[24,28],[21,31],[24,31],[25,30],[26,30],[25,33],[28,33],[29,32],[30,32],[29,35],[33,35],[34,34],[36,34],[37,33],[38,33],[40,31],[41,31],[42,29],[43,29],[44,24],[41,21],[34,21],[30,23]]
  function morph(a,b,c,d){
    const m=lift>0?a:c
    return m.map((v,i)=>v.map((k,j)=>round(lerp(lerp(b[i][j],k,Math.abs(lift)),d[i][j],rest))))
  }
  fill(clay,morph(up,mid,down,folded),2)
  // Feather tips form part of the contour at the extremes.
  fill(gold,morph(
    [[25,11],[28,11],[28,13],[30,13],[30,16],[25,16]],
    [[13,20],[17,20],[18,20],[21,20],[23,23],[18,23]],
    [[18,39],[21,36],[23,36],[25,35],[24,38],[22,39]],
    [[21,31],[23,29],[25,28],[29,28],[27,30],[25,31]]),1)
  fill(gold,morph(
    [[30,7],[33,7],[33,9],[35,9],[35,12],[37,12],[37,14],[39,14],[39,16],[36,16],[32,13],[30,13]],
    [[14,17],[19,17],[20,18],[22,18],[23,19],[25,19],[26,20],[29,20],[30,22],[26,22],[19,19],[17,19]],
    [[22,44],[25,39],[26,39],[27,37],[28,37],[29,36],[30,36],[32,35],[32,38],[29,40],[27,43],[26,44]],
    [[25,33],[27,30],[28,30],[29,29],[30,29],[30,28],[31,28],[32,28],[32,31],[30,31],[29,33],[27,33]]),1)
  // A stable shoulder carries the terminal mark through each rotation.
  const sx=wx+round(2*rest),sy=wy
  box(clay,sx-5,sy-3,12,7)
  box(clay,sx-4,sy-4,10,9)
  box(clay,sx-1,sy-2,8,6)
  box(clay,sx-6,sy-2,2,5)
  const left=reverse?sx+4:sx-4
  const sign=reverse?-1:1
  for(let j=-2;j<=2;j++)pixel(left+sign*(2-Math.abs(j)),sy+j,ink)
  if(cursor)for(let j=4;j<9;j++)pixel(left+sign*j,sy+2,ink)
  return cells
}

function frameAt(i){
  if(i<72){
    const a=i/24
    return {lift:cos(a*TAU),bank:sin(a*TAU),t:i/36,blink:i===42||i===43,cursor:i%30<22}
  }
  if(i<88){
    const q=(i-72)/16
    return {lift:0,t:q,rest:1,breath:.8*sin(TAU*q),blink:i===83,cursor:(i-72)%8<6}
  }
  if(i<120){
    const q=(i-88)/32
    return {lift:.55+.45*cos(TAU*q),bank:sin(TAU*q),t:q,blink:i===106||i===107,cursor:(i-88)%16<12}
  }
  const q=(i-120)/11
  return {lift:q,rest:1-curve(q),t:q*.4,bank:sin(PI*q),cursor:true}
}
const count=132,cols=12,rows=count/cols
// Small indexed PNG writer. Each pose needs at most six colors.
function chunk(name,bytes){
  const raw=Buffer.concat([Buffer.from(name),bytes])
  let crc=0xffffffff
  for(const byte of raw){
    crc^=byte
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  const out=Buffer.alloc(raw.length+8)
  out.writeUInt32BE(bytes.length)
  raw.copy(out,4)
  out.writeUInt32BE((~crc)>>>0,raw.length+4)
  return out
}
function png(w,h,cells){
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=3
  const rgb=Buffer.from(palette.map(v=>v.slice(0,6)).join(''),'hex')
  const scan=Buffer.alloc((w+1)*h)
  for(let y=0;y<h;y++)scan.set(cells.subarray(y*w,(y+1)*w),y*(w+1)+1)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('PLTE',rgb),
    chunk('tRNS',Buffer.from([0])),chunk('IDAT',zlib.deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
if(require.main===module){
  const width=cols*W,height=rows*H*2,atlas=new Uint8Array(width*height)
  for(let n=0;n<count*2;n++){
    const sprite=pose({...frameAt(n%count),reverse:n>=count})
    for(let y=0;y<H;y++)atlas.set(sprite.subarray(y*W,(y+1)*W),((n/cols|0)*H+y)*width+n%cols*W)
  }
  fs.writeFileSync(path.join(__dirname,'ember.png'),png(width,height,atlas))
}
module.exports={pose,frameAt,palette,W,H,png}
