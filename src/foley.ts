// Sounds built from the physics that makes them: pressure waves, ringing
// steel, snapping bone and collapsing bubbles. Everything returns mono samples.
export type Wave=Float32Array<ArrayBuffer>
type Curve=number|((t:number)=>number)

const random=Math.random,hiss=()=>random()*2-1
const between=(a:number,b:number)=>a+(b-a)*random()
const fall=(t:number,tau:number)=>Math.exp(-t/tau)

export function make(sr:number,seconds:number,f:(t:number)=>number):Wave{
  const out=new Float32Array(Math.ceil(sr*seconds))
  for(let i=0;i<out.length;i++)out[i]=f(i/sr)
  return out
}
// State-variable filter whose cutoff may move while it runs.
export function filter(sr:number,x:Wave,mode:'low'|'band'|'high',cutoff:Curve,q=.7):Wave{
  const out=new Float32Array(x.length),k=1/q
  let a=0,b=0,g=0,a1=0,a2=0
  for(let i=0;i<x.length;i++){
    if(i%16===0&&(i===0||typeof cutoff!=='number')){
      const hz=typeof cutoff==='number'?cutoff:cutoff(i/sr)
      g=Math.tan(Math.PI*Math.min(.45,hz/sr));a1=1/(1+g*(g+k));a2=g*a1
    }
    const v=x[i]-b,band=a1*a+a2*v,low=b+a2*a+g*a2*v
    a=2*band-a;b=2*low-b
    out[i]=mode==='low'?low:mode==='band'?band*k:x[i]-k*band-low
  }
  return out
}
function add(out:Wave,x:Wave,gain:number,start=0){
  const n=Math.min(x.length,out.length-start)
  for(let i=0;i<n;i++)out[start+i]+=x[i]*gain
}
// Remove DC, balance the level and avoid a click at the end.
function finish(sr:number,x:Wave,peak=.95,drive=0){
  if(drive)for(let i=0;i<x.length;i++)x[i]=Math.tanh(x[i]*drive)
  const out=filter(sr,x,'high',24),tail=Math.min(out.length,Math.floor(sr*.03))
  let top=1e-6
  for(let i=0;i<out.length;i++){
    if(i>=out.length-tail)out[i]*=(out.length-i)/tail
    top=Math.max(top,Math.abs(out[i]))
  }
  for(let i=0;i<out.length;i++)out[i]*=peak/top
  return out
}
type Mode=[hz:number,decay:number,gain:number]
function ring(sr:number,out:Wave,time:number,modes:Mode[],gain=1){
  const start=Math.floor(time*sr)
  for(const [hz,decay,level] of modes){
    const n=Math.min(out.length-start,Math.floor(decay*7*sr)),w=2*Math.PI*hz/sr
    for(let i=0;i<n;i++)out[start+i]+=Math.sin(w*i)*Math.exp(-i/(decay*sr))*level*gain
  }
}
function tick(sr:number,out:Wave,time:number,gain:number,tau=.0006){
  const start=Math.floor(time*sr),n=Math.min(out.length-start,Math.floor(tau*8*sr))
  for(let i=0;i<n;i++)out[start+i]+=hiss()*Math.exp(-i/(tau*sr))*gain
}
// A low knock that drops in pitch, like any large body absorbing a blow.
function thump(sr:number,out:Wave,time:number,from:number,to:number,tau:number,gain:number){
  const start=Math.floor(time*sr),n=Math.min(out.length-start,Math.floor(tau*7*sr))
  let phase=0
  for(let i=0;i<n;i++){
    const t=i/sr
    phase+=2*Math.PI*(to+(from-to)*fall(t,tau*.22))/sr
    out[start+i]+=Math.sin(phase)*(1-fall(t,.0018))*fall(t,tau)*gain
  }
}
// Air bubbles closing in liquid ring at a pitch set by their radius (mm).
function wet(sr:number,out:Wave,time:number,span:number,count:number,small:number,large:number,gain:number){
  for(let k=0;k<count;k++){
    const r=small*(large/small)**random()/1000,hz=3/r,damp=.13/r+.0072*r**-1.5
    const start=Math.floor((time+span*random()**2)*sr),n=Math.min(out.length-start,Math.floor(6/damp*sr))
    const level=gain*random()**2*(r*1000/large)**.5
    let phase=0
    for(let i=0;i<n;i++){
      const t=i/sr
      phase+=2*Math.PI*hz*(1+damp*.13*t)/sr
      out[start+i]+=Math.sin(phase)*Math.min(1,t*1500)*Math.exp(-damp*1.6*t)*level
    }
  }
}

// ---- The rifle

// The muzzle, close up: an N-shaped pressure pulse, tearing gas and a deep push.
export function muzzle(sr:number,size:number){
  const pulse=.00055+.0011*size,out=make(sr,1.5,t=>t<pulse*9?(1-t/pulse)*Math.exp(-1.5*t/pulse)*2.4:0)
  const gas=filter(sr,make(sr,1.5,t=>hiss()*(1.5*fall(t,.011+.006*size)+.42*fall(t,.055+.05*size)+.075*fall(t,.2+.12*size))),
    'low',t=>15000*fall(t,.02+.012*size)+1500*fall(t,.13)+190)
  add(out,gas,1.15)
  add(out,filter(sr,make(sr,.6,t=>hiss()*fall(t,.045+.03*size)),'band',230-70*size,1.1),1.5)
  thump(sr,out,.0005,190-60*size,56-17*size,.1+.09*size,1.05+.35*size)
  // Ground and ledge reflections arrive a few milliseconds late.
  const near=filter(sr,out.slice(),'low',3600)
  add(out,near,.5,Math.floor(sr*.0058));add(out,near,-.3,Math.floor(sr*.0127));add(out,near,.2,Math.floor(sr*.0231))
  for(const [at,g] of [[.021,.05],[.034,.03]])ring(sr,out,at,[[1870,.03,1],[2960,.022,.7],[4410,.016,.6],[6900,.009,.4]],g)
  return finish(sr,out,.97,2.6)
}
// What the location gives back: separate slaps off large surfaces and a rolling tail.
const places=[
  // tail seconds, tail level, brightness, slap count, first slap, last slap, slap level
  [2.7,.62,3300,14,.05,.95,.6], // containers and cranes over water
  [3.2,.9,4200,20,.04,.8,.5],  // street canyon
  [3.4,.42,1900,8,.3,1.9,.42],  // distant mesas
  [4.2,.55,1400,10,.4,2.7,.42], // snow and mountains
  [3,.95,4600,22,.03,.75,.5],   // dense wet high-rises
  [1.9,.45,1700,7,.12,1.1,.34], // open bay
  [3.8,.6,2000,11,.45,2.4,.5]   // stepped walls of an open pit
]
export function space(sr:number,map:number):[Wave,Wave]{
  const [tail,level,bright,count,first,last,slap]=places[map]
  const hits=Array.from({length:count},(_,i)=>({at:first+(last-first)*((i+random()*.8)/count)**1.35,pan:random()}))
  const side=(channel:number)=>{
    const swell=Array.from({length:Math.ceil(tail*9)+2},()=>between(.35,1.5))
    const out=filter(sr,make(sr,tail+.3,t=>{
      const p=t*9,i=Math.floor(p),f=p-i,roll=(swell[i]??0)*(1-f)+(swell[i+1]??0)*f
      return hiss()*level*(1-fall(t,.05))*10**(-3*t/tail)*roll
    }),'low',t=>bright*fall(t,tail*.16)+210)
    for(const {at,pan} of hits){
      const width=between(.006,.02)+at*.03
      const echo=filter(sr,make(sr,width*7,t=>hiss()*Math.min(1,t/.002)*fall(t,width)),'low',bright*1.7*fall(at,1)+260)
      add(out,echo,slap*2.1/(1+4.2*at)*(channel?pan:1-pan)**.5,Math.floor(at*sr))
    }
    return filter(sr,out,'high',95,.6)
  }
  return [side(0),side(1)]
}
const steel=(low:number):Mode[]=>[[low,.024,.8],[low*2.32,.03,.7],[low*3.87,.021,.55],[low*5.9,.014,.4],[low*8.6,.008,.3]]
// Lift, draw, eject, close, lock. A spent case bounces away.
export function action(sr:number){
  const out=make(sr,1.35,()=>0)
  const slide=(at:number,span:number,g:number,a:number,b:number)=>
    add(out,filter(sr,make(sr,span,t=>hiss()*Math.sin(Math.PI*t/span)**.7*(.6+.4*Math.sin(t*760))),'band',t=>a+(b-a)*t/span,1.3),g,Math.floor(at*sr))
  const clack=(at:number,low:number,g:number)=>{
    tick(sr,out,at,g*.9);ring(sr,out,at,steel(low),g*.42);ring(sr,out,at+.007,steel(low*1.13),g*.2)
    thump(sr,out,at,260,130,.018,g*.6)
  }
  clack(.005,740,.45);slide(.04,.12,.28,1900,3300);clack(.17,510,1)
  slide(.27,.11,.26,3200,2000);clack(.385,590,.8);clack(.46,820,.62)
  for(const [at,g] of [[.2,.05],[.83,.11],[.96,.065],[1.04,.04],[1.09,.022]])
    ring(sr,out,at,[[3370,.014,.6],[5230,.02,1],[5910,.012,.6],[8140,.011,.6],[11300,.006,.4]],g)
  return finish(sr,out,.8)
}

// ---- The hit

export function impact(sr:number){
  const out=make(sr,.75,()=>0)
  tick(sr,out,0,1.1,.0022)
  add(out,filter(sr,make(sr,.2,t=>hiss()*fall(t,.017)),'low',t=>5200*fall(t,.018)+420),1.5)
  add(out,filter(sr,make(sr,.3,t=>hiss()*fall(t,.038)),'band',340,1.4),1.7)
  thump(sr,out,0,150,58,.075,1.35)
  wet(sr,out,.004,.16,240,.7,3.4,.1)
  return finish(sr,out,.95,1.7)
}
// A sequence of tiny failures with one or two that let go completely.
export function snap(sr:number){
  const out=make(sr,.5,()=>0)
  let at=.002
  for(let i=0;i<22;i++){
    const big=i===2||i===7,g=big?1:.05+.34*random()**2,dull=big?.0045:between(.0012,.003)
    tick(sr,out,at,g*.6,big?.0012:.0004)
    // Dry bone barely rings, so each break is a short burst with its own color.
    add(out,filter(sr,make(sr,.04,t=>hiss()*fall(t,dull)),'band',between(900,big?1700:4200),1.6),g*1.9,Math.floor(at*sr))
    if(big)thump(sr,out,at,230,95,.028,.7)
    at+=between(.002,.011)*(1+i*.13)
  }
  wet(sr,out,.01,.18,60,.7,2.4,.05)
  return finish(sr,out,.9,1.5)
}
// The exit: air and liquid thrown forward, then drops landing.
export function burst(sr:number){
  const out=make(sr,1.5,()=>0)
  add(out,filter(sr,make(sr,.5,t=>hiss()*(1-fall(t,.003))*(fall(t,.028)+.22*fall(t,.12))),'band',t=>2600*fall(t,.09)+520,.8),1.6)
  thump(sr,out,0,120,52,.06,.9)
  wet(sr,out,.003,.38,520,.6,3.2,.11)
  for(let i=0;i<46;i++){
    const t=.22+1.15*random()**1.4,g=.13*random()**2*(1-t/1.7)
    tick(sr,out,t,g,.0011);wet(sr,out,t,.012,3,.6,1.8,g*.5)
  }
  return finish(sr,out,.9,1.5)
}
// Clothing, limbs and equipment meeting the ground in turn.
export function drop(sr:number){
  const out=make(sr,1,()=>0)
  for(const [at,g] of [[0,1],[.085,.5],[.19,.72],[.31,.26]]){
    thump(sr,out,at,125,52,.055,g)
    add(out,filter(sr,make(sr,.22,t=>hiss()*(1-fall(t,.004))*fall(t,.032)),'low',t=>1500*fall(t,.03)+260),g*1.2,Math.floor(at*sr))
  }
  add(out,filter(sr,make(sr,.7,t=>hiss()*(1-fall(t,.03))*fall(t,.13)*(.55+.45*Math.sin(t*61))),'band',1300,.7),.22,Math.floor(.03*sr))
  for(const [at,g] of [[.16,.1],[.24,.06],[.37,.035]]){tick(sr,out,at,g*1.6);ring(sr,out,at,steel(430),g)}
  return finish(sr,out,.85,1.3)
}

// ---- Slowed time

// Valves closing, heard through the chest wall.
export function heart(sr:number){
  const out=make(sr,.75,()=>0)
  for(const [at,pitch,g] of [[0,1,1],[.27,1.32,.66]]){
    const beat=make(sr,.4,t=>(1-fall(t,.007))*(Math.sin(2*Math.PI*41*pitch*t)*fall(t,.075)+.75*Math.sin(2*Math.PI*73*pitch*t)*fall(t,.052)+.34*Math.sin(2*Math.PI*118*pitch*t)*fall(t,.03)))
    add(out,beat,g,Math.floor(at*sr))
    add(out,filter(sr,make(sr,.3,t=>hiss()*(1-fall(t,.012))*fall(t,.045)),'low',210),g*.8,Math.floor(at*sr))
  }
  return finish(sr,out,.9,1.5)
}
// The round tumbling past the camera. Its rotation chops the air.
export function rush(sr:number,seconds:number,turns:number){
  const pace=(t:number)=>t/seconds
  const swell=(t:number)=>{
    const u=pace(t)
    return Math.min(1,u*5)*(.34+.66*u**3)*Math.min(1,(1-u)*seconds/.045)
  }
  const lean=Array.from({length:Math.ceil(seconds*11)+2},()=>random())
  const chop=(t:number)=>{
    const p=t*11,i=Math.floor(p),f=p-i,gust=lean[i]*(1-f)+lean[i+1]*f
    return .55*gust+.45*(.5+.5*Math.sin(2*Math.PI*turns*pace(t)))
  }
  const out=filter(sr,make(sr,seconds,t=>hiss()*swell(t)*(.58+.42*chop(t))),'band',t=>300+130*chop(t)+700*pace(t)**4,.85)
  add(out,filter(sr,make(sr,seconds,t=>hiss()*swell(t)*chop(t)),'band',t=>2100+900*chop(t),.9),.2)
  const low=filter(sr,filter(sr,make(sr,seconds,t=>hiss()*swell(t)),'low',85),'low',85)
  add(out,low,2.6)
  return finish(sr,out,.8)
}
// Muffled pressure and circulation from inside the body.
export function inside(sr:number,seconds:number){
  const deep=filter(sr,filter(sr,make(sr,seconds,()=>hiss()),'low',t=>90+24*Math.sin(t*1.7)),'low',110)
  const flow=filter(sr,make(sr,seconds,t=>hiss()*(.4+.6*Math.max(0,Math.sin(t*7.4))**3)),'band',t=>310+60*Math.sin(t*2.3),1.6)
  add(deep,flow,.055)
  return finish(sr,filter(sr,deep,'high',46),.8)
}
export function reverse(x:Wave):Wave{return x.slice().reverse()}
