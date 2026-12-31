import * as T from 'three'
import {Model,cube,lamp,oval,pipe} from './model'
import {glazing} from './facades'

export type Kind='sedan'|'hatch'|'suv'|'van'|'pickup'
type Shape={top:number[][],belt:number,wide:number,wheels:[number,number],radius:number,sill:number,
  windows:number[][],screen:number[],back?:number[],doors:number[],handles:number[]}
// Side outlines from tail to nose, in metres. The front of the vehicle is +X.
const shapes:Record<Kind,Shape>={
  sedan:{top:[[-2.38,.6],[-2.34,.9],[-2.1,1],[-1.62,1.03],[-.98,1.37],[-.5,1.45],[.12,1.46],[.45,1.39],[1.16,1],[1.75,.92],[2.2,.8],[2.36,.62],[2.4,.5]],
    belt:.93,wide:1.84,wheels:[-1.42,1.46],radius:.335,sill:.21,windows:[[-1.32,-.5],[-.42,.98]],screen:[.5,1.12],back:[-1.56,-1],doors:[-1.02,-.46,.86],handles:[-.86,.02]},
  hatch:{top:[[-2,.6],[-1.98,.95],[-1.86,1.2],[-1.5,1.46],[-1,1.53],[0,1.54],[.36,1.47],[1.06,1.04],[1.6,.94],[1.92,.8],[2.04,.62],[2.06,.5]],
    belt:.96,wide:1.76,wheels:[-1.24,1.27],radius:.32,sill:.2,windows:[[-1.62,-.5],[-.42,.9]],screen:[.42,1.02],back:[-1.88,-1.55],doors:[-.98,-.46,.8],handles:[-.84,0]},
  suv:{top:[[-2.34,.7],[-2.32,1.08],[-2.24,1.4],[-1.98,1.7],[-1.4,1.77],[.1,1.77],[.42,1.69],[1.08,1.18],[1.8,1.12],[2.2,1],[2.34,.78],[2.37,.6]],
    belt:1.09,wide:1.94,wheels:[-1.42,1.45],radius:.385,sill:.28,windows:[[-1.98,-1.2],[-1.12,-.36],[-.28,.94]],screen:[.48,1.04],back:[-2.29,-2.02],doors:[-1.14,-.32,.84],handles:[-.98,.1]},
  van:{top:[[-2.52,.6],[-2.5,1.2],[-2.47,2.05],[-2.36,2.2],[-1,2.24],[.9,2.23],[1.2,2.14],[1.94,1.36],[2.3,1.14],[2.46,.9],[2.5,.6]],
    belt:1.2,wide:1.98,wheels:[-1.52,1.56],radius:.36,sill:.27,windows:[[.52,1.78]],screen:[1.25,1.9],doors:[-.55,.44,1.5],handles:[-.42,.56]},
  pickup:{top:[[-2.6,.62],[-2.58,1],[-2.5,1.08],[-.72,1.08],[-.62,1.3],[-.5,1.68],[-.2,1.76],[.36,1.76],[.62,1.69],[1.2,1.2],[1.95,1.12],[2.36,1],[2.5,.78],[2.52,.6]],
    belt:1.07,wide:1.92,wheels:[-1.55,1.6],radius:.39,sill:.32,windows:[[-.42,1.02]],screen:[.66,1.16],back:[-.66,-.52],doors:[-.46,.94],handles:[-.3]}
}
const smooth={roughness:.3,metalness:.32,vertexColors:true}
export const enamel=new T.MeshStandardMaterial(smooth)
export const tinted=new T.MeshStandardMaterial({roughness:.05,metalness:.1,vertexColors:true,envMapIntensity:2.4})
export const chrome=new T.MeshStandardMaterial({roughness:.26,metalness:.9,vertexColors:true})
const rubber=0x101113,trim=0x1b1d20
export const paints=[0x8e1f1b,0xdcd9d1,0x23262b,0x5f6a74,0x1f3d63,0xa8adb1,0x2f4a3b,0xb98a4a,0x6b2230,0x3f6f8c]

const turned=(points:number[][],steps:number)=>new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),steps).rotateX(Math.PI/2)
const tyre=turned([[.3,-.5],[.44,-.5],[.485,-.4],[.5,-.2],[.5,.2],[.485,.4],[.44,.5],[.3,.5]],26)
const rim=turned([[.35,.46],[.33,.46],[.3,.24],[.12,.2],[.09,.34],[0,.34]],26)
// Axle along Z. Side says which end of it faces outwards.
export function wheel(m:Model,x:number,y:number,z:number,r:number,w:number,side:number,steel=false){
  const out=side>0?0:Math.PI,s=r*2
  m.part(x,y,z,s,s,w,rubber,tyre)(0,out)
  m.part(x,y,z,s,s,w,steel?0x8b8a84:0x36393c,rim,steel?undefined:chrome)(0,out)
  for(let i=0;i<5;i++){
    const a=i/5*Math.PI*2+.3
    m.part(0,0,0,r*.62,r*(steel?.34:.17),w*.12,steel?0xa3a29b:0xc4c8ca,cube,steel?undefined:chrome)().translate(r*.36,0,side*w*.36).rotateZ(a).translate(x,y,z)
  }
}

type Piece={g:T.BufferGeometry,part:'shell'|'under'|'dark'|'glass'|'line'|'lamp'|'tail'|'bright'}
const made=new Map<Kind,Piece[]>()
// Skins the outline with one curved shell. Glass, seams and lamps are patches on the same surface.
function pieces(kind:Kind){
  const old=made.get(kind)
  if(old)return old
  const {top,belt,wide,wheels,radius,sill,windows,screen,back,doors}=shapes[kind],tail=top[0][0],nose=top.at(-1)![0],list:Piece[]=[]
  const raw=(x:number)=>{
    if(x<=tail)return top[0][1]
    for(let i=1;i<top.length;i++)if(x<=top[i][0]){const [a,b]=top[i-1],[c,d]=top[i];return b+(d-b)*(x-a)/(c-a)}
    return top.at(-1)![1]
  }
  const height=(x:number)=>{let s=0;for(let i=-12;i<=12;i++)s+=raw(x+i*.012)*(13-Math.abs(i));return s/169}
  const arch=radius+.07,middle=(tail+nose)/2,half=(nose-tail)/2
  const skirt=(x:number)=>sill+.13*T.MathUtils.smoothstep(Math.abs(x-middle),half*.8,half)
  const low=(x:number)=>{
    let y=skirt(x)
    for(const w of wheels){const d=arch*arch-(x-w)**2;if(d>0)y=Math.max(y,radius+Math.sqrt(d)*.97)}
    return y
  }
  const ring=(x:number)=>{
    const h=height(x),lo=Math.min(low(x),h-.09),b=Math.max(lo+.05,Math.min(h-.025,belt)),w=wide/2*(1-.17*(Math.abs(x-middle)/half)**6)
    const g=T.MathUtils.clamp((h-b)/.42,0,1),edge=T.MathUtils.lerp(w*.88,w*(kind==='van'?.86:.755),g),m=T.MathUtils.lerp
    // The sides bulge the same way above a wheel as between them, or the paint would ripple.
    const base=Math.min(skirt(x),lo),up=(y:number)=>{const u=(y-base)/(b-base);return [y,w*(u<.34?m(.955,1,u/.34):m(1,.99,(u-.34)/.66))]}
    const side=[up(lo),up(Math.max(m(base,b,.34),lo+.012)),up(Math.max(m(base,b,.7),lo+.024)),[b-.035*(1-g*.3),w*.972],[b,w*.935],[m(b,h-.055*g,.5),m(w*.915,edge,.5)],[h-.055*g,edge],[h-.012*g,edge-.075],[h+.008,edge*.5],[h+.016,0]]
    return [...side,...side.slice(0,-1).reverse().map(([y,z])=>[y,-z])]
  }
  const last=18
  const at=(x:number,s:number)=>{const r=ring(x),i=Math.min(last-1,Math.floor(s)),f=s-i;return new T.Vector3(x,r[i][0]+(r[i+1][0]-r[i][0])*f,r[i][1]+(r[i+1][1]-r[i][1])*f)}
  const mesh=(points:number[],faces:number[])=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2))
    g.setIndex(faces);g.computeVertexNormals()
    return g
  }
  // Stations bunch up round the wheel arches, where the edge curves fastest.
  const xs=new Set<number>()
  for(let i=0;i<=46;i++){const x=tail+(nose-tail)*i/46;if(wheels.every(w=>Math.abs(x-w)>arch+.03))xs.add(x)}
  for(const w of wheels)for(let i=0;i<=12;i++)xs.add(w-Math.cos(i/12*Math.PI)*arch)
  const line=[...xs].sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>.006),shell:number[]=[],faces:number[]=[],under:number[]=[],below:number[]=[]
  line.forEach((x,i)=>{
    const r=ring(x);for(const [y,z] of r)shell.push(x,y,z)
    under.push(x,r[0][0],r[0][1],x,r[0][0],-r[0][1])
    if(!i)return
    const a=(i-1)*(last+1),b=i*(last+1)
    for(let k=0;k<last;k++)faces.push(a+k,b+k,a+k+1,b+k,b+k+1,a+k+1)
    const u=(i-1)*2;below.push(u,u+1,u+2,u+2,u+1,u+3)
  })
  for(const end of [0,line.length-1]){
    const first=end*(last+1),c=shell.length/3,r=ring(line[end])
    shell.push(line[end]+(end?.03:-.03),(r[0][0]+r[9][0])/2,0)
    for(let k=0;k<=last;k++){const a=first+k,b=first+(k+1)%(last+1);end?faces.push(a,c,b):faces.push(a,b,c)}
  }
  // The outline runs up one side and down the other, so check which way it faces.
  const outer=mesh(shell,faces),n=outer.attributes.normal as T.BufferAttribute
  if(n.getY(Math.floor(line.length/2)*(last+1)+9)<0){for(let i=0;i<faces.length;i+=3)[faces[i],faces[i+1]]=[faces[i+1],faces[i]];outer.setIndex(faces);outer.computeVertexNormals()}
  list.push({g:outer,part:'shell'},{g:mesh(under,below),part:'under'})
  const patch=(x0:number,x1:number,s0:number,s1:number,off:number,part:Piece['part'],nx=6,ns=3)=>{
    const p:number[]=[],f:number[]=[]
    for(let i=0;i<=nx;i++)for(let k=0;k<=ns;k++){
      const x=x0+(x1-x0)*i/nx,s=s0+(s1-s0)*k/ns,o=at(x,s),u=at(x+.01,s).sub(at(x-.01,s)),v=at(x,Math.min(last,s+.04)).sub(at(x,Math.max(0,s-.04)))
      const out=u.cross(v).normalize();if(out.y*Math.max(0,o.y-.6)+out.z*Math.sign(o.z||1)*.6<0)out.negate()
      o.addScaledVector(out,off);p.push(o.x,o.y,o.z)
      if(i&&k){const a=(i-1)*(ns+1)+k-1,b=i*(ns+1)+k-1;f.push(a,b,a+1,b,b+1,a+1)}
    }
    const g=mesh(p,f),q=g.attributes.normal,o=at((x0+x1)/2,(s0+s1)/2),i=Math.floor(nx/2)*(ns+1)+Math.floor(ns/2)
    if(q.getY(i)*Math.max(0,o.y-.6)+q.getZ(i)*Math.sign(o.z||1)*.6<0){for(let j=0;j<f.length;j+=3)[f[j],f[j+1]]=[f[j+1],f[j]];g.setIndex(f);g.computeVertexNormals()}
    list.push({g,part})
  }
  const both=(x0:number,x1:number,s0:number,s1:number,off:number,part:Piece['part'],nx=6,ns=3)=>{patch(x0,x1,s0,s1,off,part,nx,ns);patch(x0,x1,last-s1,last-s0,off,part,nx,ns)}
  for(const [a,b] of windows){both(a-.03,b+.03,4.12,6.02,.006,'line',8,4);both(a,b,4.3,5.84,.011,'glass',8,4)}
  patch(screen[0],screen[1],7,11,.009,'glass',6,8)
  if(back)patch(back[0],back[1],7.15,10.85,.009,'glass',5,8)
  for(const x of doors)both(x-.007,x+.007,.5,4,.004,'line',1,6)
  both(doors[0],doors.at(-1)!,.42,.5,.004,'line',8,1)
  both(tail+.1,nose-.1,0,.5,.005,'dark',30,1)
  both(nose-.3,nose-.035,2.25,3.7,.012,'lamp',5,3);both(tail+.03,tail+.24,2.3,3.8,.012,'tail',4,3)
  patch(screen[1]+.02,screen[1]+.05,7,11,.006,'line',1,6)
  made.set(kind,list)
  return list
}

export type Look={color:number,taxi?:boolean,night?:boolean,face?:1|-1}
// Solid parts go to `body`. Glass, seams and small fittings go to `extra`, which stops no bullets.
export function car(kind:Kind,body:Model,extra:Model,x:number,z:number,look:Look,rolling=false){
  const s=shapes[kind],turn=look.face===-1?Math.PI:0,k=look.face??1,tail=s.top[0][0],nose=s.top.at(-1)![0],w=s.wide/2
  const box=(m:Model,px:number,py:number,pz:number,a:number,b:number,c:number,color:number,shape:T.BufferGeometry=cube,mat?:T.Material)=>m.part(x+px*k,py,z+pz*k,a,b,c,color,shape,mat)(0,turn)
  for(const {g,part} of pieces(kind)){
    const solid=part==='shell',m=solid||part==='under'?body:extra
    m.part(x,0,z,1,1,1,solid?look.color:part==='glass'?0x10171c:part==='lamp'?look.night?0xfff1cf:0x8b8f90:part==='tail'?look.night?0xff2a1a:0x9c1812:part==='dark'||part==='under'?trim:0x090a0b,g,
      solid?enamel:part==='glass'?tinted:part==='lamp'||part==='tail'?(look.night?lamp:tinted):undefined)(0,turn)
  }
  // Grille, plates, mirrors and handles.
  const face=kind==='van'||kind==='suv'||kind==='pickup'?.74:.6
  box(extra,nose-.01,face,0,.06,.17,s.wide*.52,0x0b0c0d);for(const y of [-.05,0,.05])box(extra,nose+.022,face+y,0,.012,.014,s.wide*.5,0x9ca1a4,cube,chrome)
  box(extra,nose-.02,s.sill+.16,0,.07,.12,s.wide*.6,0x0b0c0d);box(extra,nose+.028,s.sill+.2,0,.012,.11,.5,0xe9e7dc)
  box(extra,tail-.032,s.sill+.36,0,.012,.11,.5,0xe9e7dc);box(extra,tail+.0,s.sill+.12,0,.07,.14,s.wide*.72,trim)
  for(const side of [-1,1]){
    box(extra,s.screen[1]-.24,s.belt+.07,side*(w+.075),.1,.13,.2,look.color,oval,enamel);box(extra,s.screen[1]-.24,s.belt+.03,side*(w-.01),.05,.04,.12,trim)
    for(const h of s.handles)box(extra,h,s.belt-.12,side*(w+.004),.16,.026,.03,look.taxi?trim:0xb4b8ba,cube,chrome)
    if(kind==='suv')box(extra,-.8,1.8,side*(w*.68),1.7,.035,.04,0x8d9296,cube,chrome)
    if(kind==='sedan')box(extra,tail+.1,.26,side*.5,.16,.06,.06,0x8d9296,pipe,chrome)
  }
  if(kind==='pickup')box(extra,-1.62,1.095,0,1.72,.03,s.wide*.72,0x0d0e0f)
  if(look.taxi){
    box(extra,-.18,1.53,0,.24,.17,.62,0xffe9b0,cube,lamp);box(extra,-.18,1.46,0,.3,.03,.7,trim)
    for(const side of [-1,1])for(let i=0;i<13;i++)for(const r of [0,1])box(extra,-1+i*.15,.7+r*.055,side*(w+.006),.073,.05,.012,(i+r)%2?0x101113:0xf1eee4)
  }
  if(!rolling)for(const at of s.wheels)for(const side of [-1,1])wheel(body,x+at*k,s.radius,z+side*(w-.12),s.radius,.23,side)
  return {length:nose-tail,wide:s.wide}
}
// A car that can drive, with wheels that turn.
export function drivable(kind:Kind,look:Look,shadows:boolean){
  const m=new Model(),s=shapes[kind]
  car(kind,m,m,0,0,look,true);m.bake(shadows)
  const wheels=s.wheels.flatMap(x=>[-1,1].map(side=>{
    const w=new Model();wheel(w,0,0,0,s.radius,.23,side);w.bake(shadows);w.position.set(x,s.radius,side*(s.wide/2-.12));m.add(w);return w
  }))
  return {model:m,roll(x:number){for(const w of wheels)w.rotation.z=-x/s.radius}}
}
export const kinds:Kind[]=['sedan','suv','hatch','sedan','pickup','van']
// What enamel and glass reflect: the light overhead, the horizon picture and the ground.
let mirrored:T.Texture|undefined
export function reflections(url:string,above:number,below:number,strength=1){
  const c=document.createElement('canvas');c.width=1024;c.height=512
  const ctx=c.getContext('2d')!,css=(n:number,k=1)=>'#'+new T.Color(n).multiplyScalar(k).getHexString()
  const paint=()=>{
    const g=ctx.createLinearGradient(0,0,0,512)
    g.addColorStop(0,css(above,1.05));g.addColorStop(.46,css(above));g.addColorStop(.5,css(below,.55));g.addColorStop(.56,css(below,.8));g.addColorStop(1,css(below,.45))
    ctx.fillStyle=g;ctx.fillRect(0,0,1024,512)
  }
  paint()
  mirrored?.dispose()
  const map=mirrored=new T.CanvasTexture(c)
  map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.SRGBColorSpace
  const image=new Image()
  image.onload=()=>{
    paint()
    for(let i=0;i<2;i++){ctx.save();ctx.translate(i?1024:0,0);ctx.scale(i?-1:1,1);ctx.drawImage(image,0,0,image.width,image.height*.62,0,108,512,150);ctx.restore()}
    map.needsUpdate=true;map.needsPMREMUpdate=true
  }
  image.src=url
  for(const [m,k] of [[enamel,.9],[tinted,2.4],[chrome,1.2],[glazing,1.5]] as const){m.envMap=map;m.envMapIntensity=k*strength}
}
// A side outline given some width, with slightly rounded edges.
function profile(points:number[][],width:number,edge=.05){
  const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y))
  const g=new T.ExtrudeGeometry(s,{depth:width-edge*2,bevelEnabled:true,bevelThickness:edge,bevelSize:edge*.6,bevelOffset:-edge*.6,bevelSegments:2}).translate(0,0,edge-width/2)
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  return g
}
function axles(m:Model,list:number[],r:number,w:number,z:number,shadows:boolean){
  const wheels=list.flatMap(x=>[-1,1].map(side=>{
    const one=new Model();wheel(one,0,0,0,r,w,side,true);one.bake(shadows);one.position.set(x,r,side*z);m.add(one);return one
  }))
  return (x:number)=>{for(const w of wheels)w.rotation.z=-x/r}
}
// Tractor unit with a container on its back.
export function lorry(load:T.Material,shadows:boolean){
  const m=new Model(),paint=0xd8d2c4,dark=0x1b1e22,steel=0x4a4f55
  for(const k of [-1,1])m.box(-.2,.86,k*.42,7.6,.24,.12,dark)
  m.box(-1.3,1.02,0,6,.1,2.4,dark);m.box(-1.3,2.32,0,6,2.5,2.46,0x9a5836,cube,load)
  for(const x of [-4.28,1.68])for(const k of [-1,1])m.box(x,2.32,k*1.2,.1,2.54,.1,0x7c442a)
  m.part(0,0,0,1,1,1,paint,profile([[1.85,.72],[1.85,3.05],[2.1,3.28],[3.1,3.22],[3.62,2.96],[3.98,1.75],[4.02,.62],[3.42,.55],[3.3,.98],[2.98,1.2],[2.62,1.2],[2.3,.98],[2.18,.72]],2.42),enamel)()
  // Glass follows the slope of the cab front.
  const lean=Math.atan2(.36,1.21)
  m.part(3.83,2.36,0,.03,1.02,2.12,0x10171c,cube,tinted)(0,0,lean);m.part(3.84,3.02,0,.3,.05,2.2,dark)(0,0,-.35)
  for(const k of [-1,1]){
    m.box(3.02,2.42,k*1.215,1,.86,.02,0x10171c,cube,tinted);m.box(2.48,1.75,k*1.213,.02,1.9,.02,0x55524b);m.box(3.62,1.62,k*1.213,.02,.8,.02,0x55524b)
    m.box(2.62,1.72,k*1.23,.2,.035,.04,dark);m.box(3.98,2.35,k*1.46,.1,.62,.24,dark);m.box(3.9,2.7,k*1.32,.05,.05,.3,dark)
    m.box(4.05,1.02,k*.92,.06,.2,.42,0xffebb5,cube,lamp);m.box(4.05,.82,k*.95,.05,.08,.34,0xd06a1e)
    m.box(-4.3,.86,k*.95,.05,.16,.36,0xb3201a,cube,lamp);m.box(-.2,.62,k*1.12,2.6,.42,.05,steel);m.box(1.72,.75,k*.98,.62,.5,.5,0x9ca1a5,pipe,chrome)
    m.box(-2.6,1.14,k*1,2.4,.05,.5,dark);m.box(1.72,2.6,k*.95,.13,1.7,.13,0xa7abae,pipe,chrome)
  }
  m.box(4.04,1.42,0,.05,.42,1.5,dark);for(let i=0;i<5;i++)m.box(4.07,1.26+i*.08,0,.02,.025,1.44,0x9ca1a5,cube,chrome)
  m.box(4.05,.66,0,.12,.26,2.4,steel);m.box(4.12,.66,0,.012,.12,.52,0xe9e7dc);m.box(2.6,3.4,0,.9,.18,1.7,paint)
  for(const k of [-.8,-.4,0,.4,.8])m.box(3.05,3.3,k,.1,.06,.14,0xffb54a,cube,lamp)
  m.bake(shadows)
  return {model:m,roll:axles(m,[-3.3,-2.2,2.8],.52,.34,1.02,shadows)}
}
// Quarry haul truck, 8.4 m long. Standing ones keep their wheels in the same batch.
export function dumper(m:Model,x:number,z:number,ore:number){
  const yellow=0xd8921e,dark=0x1e1d1c
  const box=(px:number,py:number,pz:number,a:number,b:number,c:number,color:number,shape:T.BufferGeometry=cube,mat?:T.Material)=>m.box(x+px,py,z+pz,a,b,c,color,shape,mat)
  for(const k of [-1,1])box(0,1.5,k*.75,7.8,.6,.4,dark)
  box(-2.6,1.15,0,.5,.5,2.6,dark,cube);box(2.9,1.15,0,.4,.4,2.6,dark)
  // The body slopes down to the tail and reaches forward over the cab.
  m.part(x,0,z,1,1,1,yellow,profile([[-4.15,2.75],[-3.2,2.1],[1.15,1.95],[1.75,3.6],[4,4.12],[4,4.36],[1.35,4.36],[-3.95,3.95]],4.1,.06),enamel)()
  for(let i=0;i<6;i++)for(const k of [-1,1])box(-3.2+i*.82,3.02,k*2.07,.16,1.75,.12,0xb87a14)
  for(const k of [-1,1])box(-1.35,4.05,k*2.06,5.3,.16,.16,0xb87a14)
  for(let i=0;i<16;i++){const px=-3.3+(i%8)*.62,s=1.1+(i*37%10)*.07;box(px,4.02+(i%3)*.08,(i<8?-1:1)*(.55+(i*13%5)*.12),s*1.25,s*.75,s*1.2,ore,oval)}
  // Engine, deck and the cab on the left.
  box(3.3,2.05,0,1.7,1.5,2.1,yellow,cube,enamel);box(4.17,2.05,0,.06,1.3,1.8,dark);for(let i=0;i<8;i++)box(4.21,1.52+i*.15,0,.02,.04,1.74,0x6b6a66)
  box(3.2,2.86,0,2.1,.1,3.9,0x3a3632)
  box(3,3.42,-1.05,1.35,1.1,1.35,yellow,cube,enamel);box(3.69,3.5,-1.05,.03,.72,1.2,0x10171c,cube,tinted);for(const k of [-1,1])box(3,3.5,-1.05+k*.69,1.1,.7,.03,0x10171c,cube,tinted)
  for(const k of [.2,1.05,1.9])box(4.2,3.35,k,.05,.95,.05,yellow);for(const y of [3.4,3.8])box(4.2,y,1.05,.05,.05,1.75,yellow)
  for(const k of [-1,1]){
    m.beam([x+4.1,1,z+k*1.55],[x+3.7,2.8,z+k*1.95],.09,yellow);m.beam([x+4.1,1,z+k*1.15],[x+3.7,2.8,z+k*1.5],.09,yellow)
    for(let i=0;i<5;i++)box(4.05-i*.08,1.15+i*.36,k*1.55,.12,.05,.5,dark)
    box(4.22,1.42,k*.72,.05,.26,.42,0xffedb8,cube,lamp);box(2.9,2.5,k*1.85,2.3,.12,.9,yellow,cube,enamel);box(-4.05,2.2,k*1.2,.05,.18,.3,0xb3201a,cube,lamp)
  }
  box(4.15,.98,0,.3,.42,3.3,dark)
}
const treads=[[-2.6,1.6,1],[2.9,1.55,.8]]
export function haulWheels(m:Model,x:number,z:number){for(const [dx,dz,w] of treads)for(const side of [-1,1])wheel(m,x+dx,1.15,z+side*dz,1.15,w,side,true)}
export function hauling(ore:number,shadows:boolean){
  const m=new Model();dumper(m,0,0,ore);m.bake(shadows)
  const rolls=treads.map(([x,z,w])=>axles(m,[x],1.15,w,z,shadows))
  return {model:m,roll(x:number){for(const r of rolls)r(x)}}
}
