import * as T from 'three'
import type {Perch} from './perch'
import {Model,cube,lamp,oval,pipe} from './model'
import type {Garden} from './plants'

const pick=<X>(list:X[])=>list[Math.floor(Math.random()*list.length)],rand=(a:number,b:number)=>a+Math.random()*(b-a)

// Glass with a room behind it. The shader follows each line of sight to the wall, floor
// or ceiling it would meet, so rooms shift as the shooter looks around.
export const glazing=(()=>{
  const m=new T.MeshStandardMaterial({roughness:.06,envMapIntensity:1.5})
  m.customProgramCacheKey=()=>'rooms'
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 room;attribute vec4 film;varying vec2 vPane;flat varying vec4 vRoom,vFilm;varying vec3 vSight;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vPane=uv;vRoom=room;vFilm=film;
        vec3 seen=(modelMatrix*vec4(position,1.)).xyz-cameraPosition,across=normalize(cross(vec3(0.,1.,0.),normal));
        vSight=vec3(dot(seen,across),seen.y,dot(seen,normal));`)
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vPane;flat varying vec4 vRoom,vFilm;varying vec3 vSight;
      float dice(float n){return fract(sin(vRoom.z*91.7+n*37.31)*4375.85);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 way=normalize(vSight),p=vec3(vPane*vRoom.xy,0.),glow=vec3(0.);way.z=min(way.z,-.02);
        vec3 lo=vec3(-.35-dice(1.)*1.2,-min(.9,vRoom.y*.4),-2.6-dice(2.)*2.),hi=vec3(vRoom.x+.35+dice(3.)*1.2,vRoom.y+.45,0.);
        vec3 far=(mix(lo,hi,step(0.,way))-p)/(way+vec3(1e-5));
        float t=min(far.x,min(far.y,far.z));vec3 hit=p+way*t,wall=mix(vec3(.72,.66,.56),mix(vec3(.45,.55,.6),vec3(.7,.5,.4),dice(5.)),dice(4.)*.7);
        if(t==far.y)wall=way.y<0.?vec3(.3,.2,.13):vec3(.85);
        else if(t==far.z){
          // Furniture along the back wall: a shelf or cupboard, and a picture.
          vec2 b=vec2((hit.x-lo.x)/(hi.x-lo.x),hit.y-lo.y);
          float from=dice(6.)*.6;
          if(b.x>from&&b.x<from+.3&&b.y<1.+dice(7.)*1.1)wall*=vec3(.42,.33,.27)*(.75+.35*step(.12,fract(b.y*2.6)));
          vec2 frame=abs(vec2(b.x-fract(from+.62),b.y-1.75))-vec2(.09,.3);
          if(max(frame.x,frame.y)<0.)wall=mix(vec3(.15,.2,.25),vec3(.75,.5,.25),dice(8.));
        }
        float depth=1.-.5*clamp(-hit.z/4.6,0.,1.);
        vec3 bulb=mix(vec3(1.,.72,.42),vec3(.82,.92,1.),step(.72,dice(9.)));
        float near=exp(-1.1*distance(hit,vec3((lo.x+hi.x)*.5,hi.y,lo.z*.5))*.45);
        vec3 inside=wall*depth;float open=1.;
        // Blinds let down part of the way, or curtains drawn to the sides.
        float kind=dice(10.);
        if(kind<.42){
          float drop=dice(11.)*.85;
          if(vPane.y>1.-drop){float slat=mix(smoothstep(0.,.3,fract(vPane.y*vRoom.y*14.)),.85,smoothstep(.2,.6,fwidth(vPane.y)*vRoom.y*14.));inside=vec3(.78,.75,.68)*(.62+.38*slat);open=.32;}
        }else if(kind<.42+vFilm.w){
          float side=min(vPane.x,1.-vPane.x),fold=.13+.1*dice(12.);
          if(side<fold){inside=mix(vec3(.75,.7,.6),mix(vec3(.5,.2,.18),vec3(.25,.35,.45),dice(13.)),dice(14.))*(.72+.28*sin(vPane.x*vRoom.x*75.)*(1.-smoothstep(.6,2.,fwidth(vPane.x)*vRoom.x*75.)));open=.45;}
        }
        glow=inside*bulb*vRoom.w*(open<1.?open:.35+1.5*near);
        diffuseColor.rgb=inside*.3+vFilm.rgb*.3;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=glow;')
  }
  return m
})()
const sheet=new T.PlaneGeometry()
export type Film={tint?:number,lit?:number,homes?:boolean}
// One pane, facing +Z or turned about Y.
export function pane(m:Model,x:number,y:number,z:number,w:number,h:number,turn:number,film:Film={}){
  const g=sheet.clone(),c=new T.Color(film.tint??0x3b4a52),seed=Math.random(),lit=film.lit??0,room:number[]=[],tone:number[]=[]
  for(let i=0;i<4;i++){room.push(w,h,seed,lit);tone.push(c.r,c.g,c.b,film.homes?.45:.1)}
  g.setAttribute('room',new T.Float32BufferAttribute(room,4));g.setAttribute('film',new T.Float32BufferAttribute(tone,4))
  m.part(x,y,z,w,h,1,0xffffff,g,glazing)(0,turn)
}

// Wall coverings, drawn once and tinted for each building. Sizes are in metres.
type Cover='stone'|'brick'|'plaster'|'panel'|'timber'|'siding'
const sizes:Record<Cover,number>={stone:3.6,brick:2.4,plaster:5,panel:4.2,timber:2.4,siding:2.4}
const covers=new Map<Cover,T.MeshStandardMaterial>()
export function cover(kind:Cover){
  const old=covers.get(kind)
  if(old)return old
  const n=512,c=document.createElement('canvas');c.width=c.height=n
  const b=document.createElement('canvas');b.width=b.height=n
  const x=c.getContext('2d')!,h=b.getContext('2d')!
  x.fillStyle='#dedad4';x.fillRect(0,0,n,n);h.fillStyle='#999';h.fillRect(0,0,n,n)
  const block=(rows:number,cols:number,gap:number,vary:number,joint:string,shift=.5)=>{
    x.fillStyle=joint;x.fillRect(0,0,n,n);h.fillStyle='#333';h.fillRect(0,0,n,n)
    const bh=n/rows,bw=n/cols
    for(let r=0;r<rows;r++)for(let i=-1;i<=cols;i++){
      const l=235-Math.random()*vary,px=i*bw+(r%2)*bw*shift
      // Draw what leaves one edge again on the other, so the pattern repeats.
      for(const ox of [0,-n,n]){
        x.fillStyle='rgb('+l+','+(l-Math.random()*6)+','+(l-4-Math.random()*8)+')';x.fillRect(px+ox+gap/2,r*bh+gap/2,bw-gap,bh-gap)
        h.fillStyle='#b4b4b4';h.fillRect(px+ox+gap/2,r*bh+gap/2,bw-gap,bh-gap)
      }
    }
  }
  if(kind==='stone')block(6,3,3,34,'#8d877d')
  if(kind==='brick')block(30,10,3,95,'#b9b1a6')
  if(kind==='panel'){block(2,2,4,14,'#77787a',0);h.fillStyle='#555';for(const px of [.06,.44,.56,.94])for(const py of [.07,.43,.57,.93]){h.beginPath();h.arc(px*n,py*n,5,0,7);h.fill();x.fillStyle='#0003';x.beginPath();x.arc(px*n,py*n,5,0,7);x.fill()}}
  if(kind==='timber'){
    block(10,1,5,30,'#4a4038',0)
    for(let i=0;i<900;i++){x.fillStyle='#3a241433';x.fillRect(Math.random()*n,Math.random()*n,20+Math.random()*150,1);}
    for(let r=0;r<10;r++){const g=h.createLinearGradient(0,r*n/10,0,(r+1)*n/10);g.addColorStop(0,'#222');g.addColorStop(.35,'#eee');g.addColorStop(1,'#333');h.fillStyle=g;h.fillRect(0,r*n/10,n,n/10)}
  }
  if(kind==='siding')for(let i=0;i<24;i++){
    const g=x.createLinearGradient(i*n/24,0,(i+1)*n/24,0);g.addColorStop(0,'#a9a7a2');g.addColorStop(.5,'#f0eee8');g.addColorStop(1,'#a9a7a2');x.fillStyle=g;x.fillRect(i*n/24,0,n/24+1,n)
    const k=h.createLinearGradient(i*n/24,0,(i+1)*n/24,0);k.addColorStop(0,'#222');k.addColorStop(.5,'#eee');k.addColorStop(1,'#222');h.fillStyle=k;h.fillRect(i*n/24,0,n/24+1,n)
  }
  for(let i=0;i<26000;i++){
    x.fillStyle=Math.random()>.5?'#2a201814':'#ffffff20';x.fillRect(Math.random()*n,Math.random()*n,1+Math.random()*2,1+Math.random()*2)
    if(i%3===0){h.fillStyle=Math.random()>.5?'#0002':'#fff2';h.fillRect(Math.random()*n,Math.random()*n,2,2)}
  }
  for(let i=0;i<(kind==='plaster'?60:22);i++){
    const px=Math.random()*n,py=Math.random()*n,r=20+Math.random()*90
    for(const ox of [0,-n,n])for(const oy of [0,-n,n]){
      const g=x.createRadialGradient(px+ox,py+oy,0,px+ox,py+oy,r);g.addColorStop(0,i%3?'#3a2c1e14':'#ffffff1c');g.addColorStop(1,'#3a2c1e00');x.fillStyle=g;x.fillRect(px+ox-r,py+oy-r,2*r,2*r)
    }
  }
  const map=new T.CanvasTexture(c),bump=new T.CanvasTexture(b)
  for(const t of [map,bump]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8}
  map.colorSpace=T.SRGBColorSpace
  const m=new T.MeshStandardMaterial({map,bumpMap:bump,bumpScale:kind==='timber'||kind==='siding'?4:1.6,vertexColors:true,roughness:.86})
  covers.set(kind,m)
  return m
}
// A box whose covering keeps its true size on every side.
export function slab(m:Model,x:number,y:number,z:number,w:number,h:number,d:number,color:number,kind:Cover){
  const g=new T.BoxGeometry(w,h,d),uv=g.attributes.uv,size=sizes[kind],spans=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]]
  for(let i=0;i<24;i++){const [a,b]=spans[i>>2];uv.setXY(i,uv.getX(i)*a/size,uv.getY(i)*b/size)}
  m.part(x,y,z,1,1,1,color,g,cover(kind))()
}

const names=['CAFÉ LUNA','BOOKS','PHARMACY','DELI','BAKERY','BARBER','FLOWERS','CITY BANK','RAMEN','ARCADE','KARAOKE','HOTEL','NOODLES','CLUB 88','SUSHI','PAWN']
const dress=['#17352b','#5b1f1c','#1e4a33','#2a2723','#6b3b1c','#1d2c44','#3e2a4d','#1c2733']
let board:[T.MeshStandardMaterial,T.MeshBasicMaterial]|undefined
function lettering(){
  if(board)return board
  const make=(neon:boolean)=>{
    const c=document.createElement('canvas');c.width=512;c.height=1024
    const x=c.getContext('2d')!;x.textAlign='center';x.textBaseline='middle'
    names.forEach((name,i)=>{
      x.fillStyle=neon?'#0b0a12':dress[i%8];x.fillRect(0,i*64,512,64)
      x.font=(neon?'bold ':'600 ')+'42px '+(neon?'"Barlow Condensed",':'Georgia,')+'Arial'
      if(neon){x.shadowColor='#fff';x.shadowBlur=16;x.fillStyle='#fff';for(let k=0;k<2;k++)x.fillText(name,256,i*64+34,480);x.shadowBlur=0;x.strokeStyle='#fff';x.lineWidth=3;x.strokeRect(7,i*64+6,498,52)}
      else{x.fillStyle='#efe2c2';x.fillText(name,256,i*64+34,480);x.strokeStyle='#efe2c266';x.lineWidth=2;x.strokeRect(6,i*64+6,500,52)}
    })
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
    return map
  }
  return board=[new T.MeshStandardMaterial({map:make(false),vertexColors:true,roughness:.6}),new T.MeshBasicMaterial({map:make(true),vertexColors:true})]
}
function sign(m:Model,x:number,y:number,z:number,w:number,h:number,which:number,neon=0,turn=0,upright=false){
  const g=sheet.clone(),uv=g.attributes.uv,mat=lettering()[neon?1:0]
  for(let i=0;i<4;i++)uv.setY(i,1-(which+1-uv.getY(i))/names.length)
  if(upright)g.rotateZ(-Math.PI/2)
  m.part(x,y,z,w,h,1,neon||0xffffff,g,mat)(0,turn)
}

export type Place={id:number,night:boolean,dim:boolean}
type Side={turn:number,box(u:number,y:number,out:number,w:number,h:number,d:number,color:number,shape?:T.BufferGeometry,mat?:T.Material):void,pane(u:number,y:number,w:number,h:number,film?:Film,out?:number):void,width:number,front:boolean}
const W=15.7,D=10
// `yard` stops bullets and people. `extra` only adds detail to look at.
export function building(yard:Model,extra:Model,garden:Garden,x:number,z:number,floors:number,place:Place,index:number,door?:number):Perch[]{
  const perches:Perch[]=[],face=z+D/2,wall=new T.Box3(new T.Vector3(x-W/2,0,z-D/2),new T.Vector3(x+W/2,floors*3.6,face))
  // A balcony, given its middle, width and depth, the height of its floor and where people may stand.
  const balcony=(u:number,w:number,depth:number,y:number,rail:number,walk:[number,number],out:number,exit:number)=>
    perches.push({kind:'balcony',y,slab:[x+u-w/2,x+u+w/2,face,face+depth],walk:[x+walk[0],x+walk[1],face+out],door:{x:x+exit,z:face+.12},wall,
      rail:new T.Box3(new T.Vector3(x+u-w/2,y,face+depth-.1),new T.Vector3(x+u+w/2,y+rail,face+depth))})
  const {id,night}=place,h=floors*3.6,ice=id===3,desert=id===2,neon=id===4,island=id===5,city=id===1
  const chance=neon?.62:night?.5:place.dim?.3:.08,light=night||neon?1.15:place.dim?.75:.5
  const lit=()=>Math.random()<chance?light*rand(.6,1.15):0
  const style=city?(['stone','brick','glass'] as const)[index%3]:neon?(['panel','glass','panel'] as const)[index%3]:desert||island?'plaster':'timber'
  const tone=city?style==='stone'?pick([0xb9b0a1,0xa9a39a,0xc4b9a4]):style==='brick'?pick([0x8c4a38,0x9b5f45,0x6f4638]):0x5d666c:
    neon?pick([0x3b4056,0x474357,0x343c4c]):desert?pick([0xcfa273,0xd9b185,0xc0936a,0xe0c39c]):island?pick([0xfbf4e4,0xf6e9d2,0xf2efe8]):pick([0x7a5138,0x8a6042,0x64432f])
  const accent=city?style==='brick'?0xcdbfa8:style==='glass'?0x9aa5aa:0xd8cfbf:neon?0x5a6078:desert?0xeed9b6:island?0xffffff:0xe9dfcf,metal=0x24282c
  slab(yard,x,h/2,z,W,h,D,tone,style==='glass'?'panel':style)
  const sides:Side[]=[0,x>0?-1:1].map(s=>{
    const turn=s*Math.PI/2,at=(u:number,out:number)=>s?[x+s*(W/2+out),z-s*u]:[x+u,z+D/2+out]
    return {turn,front:!s,width:s?D:W,
      box(u,y,out,w,t,d,color,shape=cube,mat){const [a,b]=at(u,out);extra.part(a,y,b,w,t,d,color,shape,mat)(0,turn)},
      pane(u,y,w,t,film={},out=.03){const [a,b]=at(u,out);pane(out>1?extra:yard,a,y,b,w,t,turn,{lit:lit(),homes:!city||style==='brick',...film})}}
  })
  // The far side only needs plain windows.
  for(let j=0;j<floors;j++)for(let k=-1;k<=1;k++)pane(extra,x+(x>0?1:-1)*(W/2+.03),1.9+j*3.6,z+k*2.8,1.5,1.9,(x>0?1:-1)*Math.PI/2,{lit:lit()})
  const framed=(s:Side,u:number,y:number,w:number,t:number,frame:number,film?:Film)=>{
    s.pane(u,y,w,t,film)
    for(const k of [-1,1]){s.box(u+k*(w/2+.04),y,.06,.09,t+.16,.12,frame);s.box(u,y+k*(t/2+.04),.06,w+.16,.09,.12,frame)}
  }
  // The way out onto a balcony, over a window.
  const exit=(s:Side,u:number,y:number,color:number)=>{
    s.pane(u,y+1.08,1,2.1,{lit:lit()},.13);for(const k of [-1,1])s.box(u+k*.55,y+1.1,.1,.12,2.2,.14,color)
    s.box(u,y+2.2,.1,1.22,.12,.14,color);s.box(u+.36,y+1.02,.16,.05,.16,.05,0xb9bdc0)
  }
  const entrance=(s:Side,u:number,color:number)=>{
    s.pane(u,1.24,1.5,2.3,{lit:light*.8});for(const k of [-1,1])s.box(u+k*.82,1.25,.09,.16,2.5,.2,color)
    s.box(u,2.5,.09,1.8,.16,.2,color);s.box(u,1.24,.05,.05,2.3,.06,color);for(const k of [-1,1])s.box(u+k*.12,1.15,.1,.035,.6,.05,0xb9bdc0)
    s.box(u,.06,.35,2.1,.12,.7,0x8b8780)
  }
  for(const s of sides){
    const n=Math.floor((s.width-.9)/2.1),bays=Array.from({length:n},(_,i)=>(i-(n-1)/2)*2.1)
    const way=s.front?door??pick(bays.slice(1,-1)):99
    for(let j=0;j<floors;j++){
      const y=j*3.6+1.9,ground=!j
      for(const [i,u] of bays.entries()){
        // Leave room for the entrance, and for the door onto a balcony.
        if(ground&&Math.abs(u-way)<1.45||j&&s.front&&(ice||island)&&Math.abs(u)<.1)continue
        if(ground&&(city||neon)){
          // Shop windows to the street, with a plinth under the glass.
          s.pane(u,1.55,1.98,2.1,{lit:Math.max(lit(),neon||night||s.front&&Math.random()<.7?light:0),homes:false});s.box(u,.27,.08,2.05,.5,.16,metal);for(const k of [-1,1])s.box(u+k*1.03,1.5,.07,.08,2.3,.14,metal);s.box(u,2.65,.07,2.1,.1,.14,metal)
        }else if(style==='glass'){
          s.pane(u,y+.1,2,2.75,{tint:neon?0x26405e:0x54707e,homes:false});s.box(u+1.05,y,.12,.07,3.6,.24,accent);s.box(u,y+.75,.06,2.05,.045,.1,accent)
        }else if(style==='panel'){
          framed(s,u,y,1.5,1.65,0x191c24);if(Math.random()<.3){s.box(u+.35,y-1.12,.3,.85,.55,.42,0x9aa0a6);s.box(u+.35,y-1.12,.52,.42,.42,.02,0x2d3136,pipe)}
        }else if(city){
          const tall=style==='stone'?2.05:1.8
          framed(s,u,y,1.12,tall,style==='stone'?0x34393c:0xe6e0d4);s.box(u,y,.05,1.12,.045,.06,style==='stone'?0x34393c:0xe6e0d4)
          s.box(u,y-tall/2-.14,.12,1.5,.12,.26,accent);s.box(u,y+tall/2+.17,.07,1.42,.22,.14,accent)
          if(style==='stone')for(const k of [-1,1])s.box(u+k*1.05,y,.08,.3,3.6,.16,tone)
        }else if(desert){
          if((i+j)%2&&ground)continue
          framed(s,u,y+.1,.86,1.2,0x5b3d26);const paint=[0x3f7a86,0x4f7a58,0x7d4a34][index%3]
          for(const k of [-1,1]){s.box(u+k*.72,y+.1,.05,.46,1.3,.07,paint);for(let r=-3;r<4;r++)s.box(u+k*.72,y+.1+r*.16,.09,.36,.03,.03,0x2a4448)}
          s.box(u,y-.6,.12,1.2,.08,.24,accent)
        }else if(ice){
          framed(s,u,y+.1,1.05,1.35,0xf1ebdf);s.box(u,y+.1,.05,.045,1.35,.06,0xf1ebdf);s.box(u,y+.1,.05,1.05,.045,.06,0xf1ebdf)
          const paint=[0x7e2a22,0x2e5140,0x2f4a66][index%3];for(const k of [-1,1])s.box(u+k*.78,y+.1,.05,.38,1.5,.07,paint)
          s.box(u,y-.62,.16,1.35,.09,.3,0x4a3222);s.box(u,y-.54,.17,1.3,.08,.28,0xf4f8fd)
        }else{
          s.pane(u,y+.02,1.98,2.7,{tint:0x4f7f86});s.box(u+1.05,y,.07,.09,2.8,.12,0x4d4f50);s.box(u,y+1.4,.07,2.1,.08,.12,0x4d4f50)
        }
      }
      // Bands and balconies between the floors.
      const top=(j+1)*3.6
      if(city&&style!=='glass'){s.box(0,ground?3.42:top-.1,.13,s.width+.2,ground?.42:.16,.3,accent)}
      if(style==='glass')s.box(0,top-.16,.07,s.width,.6,.14,neon?0x1a2233:0x39454c)
      if(style==='panel')s.box(0,top-.1,.12,s.width+.1,.2,.28,0x2a2e3c)
      if(neon&&s.front)s.box(0,top-.24,.28,s.width,.07,.05,(j+index)%2?0x16e9ff:0xff1a94,cube,lamp)
      if(island&&(s.front||j)){
        s.box(0,top-.1,s.front?.95:.35,s.width+.5,.24,s.front?1.9:.7,accent)
        if(s.front&&j+1<floors){s.pane(0,top+.52,s.width,.9,{tint:0x9fc4c6,lit:0},1.82);s.box(0,top+1,1.82,s.width,.06,.07,0xd9dcdc);for(const u of [-7,-3.5,0,3.5,7])s.box(u,top+.5,1.8,.05,1,.05,0xd9dcdc)
          exit(s,0,top+.02,0xffffff);balcony(0,s.width+.5,1.9,top+.02,1,[-6.4,6.4],1,0)}
      }
      if(ice&&s.front&&j+1<floors){
        s.box(0,top-.05,.6,13.4,.16,1.2,0x5b3f2b);s.box(0,top+.95,1.14,13.4,.1,.1,0x6b4a32);s.box(0,top+1.03,1.14,13.4,.07,.16,0xf4f8fd)
        for(let u=-6.6;u<=6.6;u+=.3)s.box(u,top+.45,1.14,.09,.95,.05,0x6b4a32)
        for(const u of [-6.4,-2.1,2.1,6.4])s.box(u,top-.45,.5,.14,.14,1.1,0x4a3222)
        exit(s,0,top+.03,0x4a3222);balcony(0,13.4,1.2,top+.03,1.05,[-5.8,5.8],.62,0)
      }
    }
    if(way!==99)entrance(s,way,city?accent:neon?0x20242f:desert?0x5b3d26:ice?0x4a3222:0x6d5138)
    if(desert&&s.front){
      for(let u=-7;u<=7;u+=1.4)s.box(u,h-.75,.25,.16,.16,.55,0x5b3d26,pipe)
      const cloth=pick([0xb8452f,0x2f6d78,0xd7a53d])
      for(let k=0;k<8;k++)s.box(way-1.4+k*.4,2.85,.62,.4,.05,1.3,k%2?0xeadcc0:cloth)
    }
    if((city||neon)&&s.front){
      // Two shops share the ground floor, each with its own name and awning.
      for(const [k,u] of [-4.6,4.6].entries()){
        const which=neon?8+(index*2+k)%8:(index*2+k)%8,[a,b]=[x+u,z+D/2+.32]
        s.box(u,3.12,.2,5,.62,.2,metal)
        sign(extra,a,3.12,b,4.8,.54,which,neon?pick([0x4af6ff,0xff4fa8,0xffc65a,0x8dff9a]):0)
        if(city&&Math.abs(u-way)>3){const cloth=pick([0x7c2a22,0x24513f,0x27405f]);for(let i=0;i<10;i++)extra.part(a-2.25+i*.5,2.68,z+D/2+.72,.5,.04,1.35,i%2?0xe9e1cf:cloth)(.42)}
      }
      if(neon&&floors>2){const u=index%2?6.9:-6.9;s.box(u,h*.55,.75,.22,5,1.15,0x14161e);for(const k of [-1,1])sign(extra,x+u+k*.12,h*.55,z+D/2+.75,1,4.8,8+index%8,pick([0xff3f9c,0x39e8ff,0xffb43a]),k*Math.PI/2,true)}
      if(style==='brick'&&floors>2){
        // A fire escape zigzags down from the roof.
        const u=2.1,iron=0x1c1f22
        for(let j=1;j<floors;j++){
          const y=j*3.6+.62;s.box(u,y,.75,3.7,.06,1.2,iron)
          for(const t of [.35,.7,1.02])s.box(u,y+t,1.32,3.7,.035,.035,iron);for(let k=-1.8;k<=1.81;k+=.36)s.box(u+k,y+.5,1.32,.025,1,.025,iron)
          for(const k of [-1.83,1.83])for(const t of [.5,1.02])s.box(u+k,y+t,.75,.035,.035,1.2,iron)
          if(j>1)for(const o of [.55,1]){const from=new T.Vector3(x+u-1.4,y,z+D/2+o),to=new T.Vector3(x+u+1.4,y-3.6,z+D/2+o);extra.beam(from.toArray(),to.toArray(),.07,iron)}
          if(j>1)for(let k=1;k<12;k++)s.box(u-1.4+k*.233,y-k*.3,.78,.22,.03,.5,iron)
          // The stairs from the floor above leave room to stand at one end.
          balcony(u,3.7,1.35,y+.03,1.02,[u-1.35,j+1<floors?u-.35:u+1.3],.75,u-.7)
        }
      }
    }
    if(ice){for(let u=-s.width/2+.4;u<s.width/2;u+=.62)s.box(u,rand(.2,.55),.1,rand(.5,.75),rand(.4,.75),.3,pick([0x77756f,0x8b8780,0x66645f]),oval)}
    // Rainwater pipes at the corners.
    if(!island&&style!=='glass')s.box(s.width/2-.35,h/2,.14,.12,h,.12,desert?0x8a6a4a:0x3a3e42,pipe)
  }
  // Rooftops.
  if(ice){
    for(const s of [-1,1]){yard.part(x+s*4,h+1.62,z,9.4,.3,11.4,0x4a3222)(0,0,-s*.4);yard.part(x+s*4,h+1.9,z,9.5,.34,11.6,0xf1f6fc)(0,0,-s*.4)}
    // A flat triangle under the ridge, front and back.
    const gable=new T.BufferGeometry()
    gable.setAttribute('position',new T.Float32BufferAttribute([-7.8,0,.5,7.8,0,.5,0,3.2,.5,7.8,0,-.5,-7.8,0,-.5,0,3.2,-.5],3))
    gable.setAttribute('uv',new T.Float32BufferAttribute([-3.2,0,3.2,0,0,1.33,3.2,0,-3.2,0,0,1.33],2));gable.setIndex([0,1,2,3,4,5]);gable.computeVertexNormals()
    yard.part(x,h,z,1,1,D,tone,gable,cover('timber'))()
    pane(extra,x,h+1.35,z+D/2+.06,1.1,1.1,0,{lit:lit(),homes:true});for(const k of [-1,1]){extra.box(x+k*.6,h+1.35,z+D/2+.08,.1,1.3,.12,0xf1ebdf);extra.box(x,h+1.35+k*.6,z+D/2+.08,1.3,.1,.12,0xf1ebdf)}
    yard.box(x-3.4,h+3,z-1.5,1.1,3,1.1,0x77736c,cube);extra.box(x-3.4,h+4.6,z-1.5,1.3,.22,1.3,0xf1f6fc)
    const ice=new T.ConeGeometry(.5,1,6).rotateX(Math.PI)
    for(const s of [-1,1])for(let k=-5.4;k<5.5;k+=.42){const t=rand(.2,.75);extra.box(x+s*8.35,h-.12-t/2,z+k,.09,t,.09,0xdfeefa,ice)}
    return perches
  }
  const rim=desert?tone:accent
  // Marks walk along the front of a flat roof and leave through a stair hut.
  const roof=(from:number,to:number,out:number,u:number,v:number)=>
    perches.push({kind:'roof',y:h+.08,slab:[x-W/2,x+W/2,z-D/2,face],walk:[x+from,x+to,z+out],door:{x:x+u,z:z+v},
      rail:new T.Box3(new T.Vector3(x-W/2,h,face-.13),new T.Vector3(x+W/2,h+.64,face+.17))})
  const hut=(u:number,v:number,color:number)=>{
    yard.box(x+u,h+1.2,z+v,1.8,2.3,1.8,color);extra.box(x+u,h+2.4,z+v,2,.12,2,0x33373a)
    extra.box(x+u,h+1.05,z+v+.92,.9,1.9,.05,0x2b3034);extra.box(x+u+.32,h+1,z+v+.96,.05,.16,.05,0xb9bdc0)
  }
  for(const k of [-1,1]){yard.box(x,h+.32,z+k*(D/2+.02),W+.5,.64,.3,rim);yard.box(x+k*(W/2+.02),h+.32,z,.3,.64,D+.3,rim)}
  yard.box(x,h+.04,z,W-.1,.08,D-.1,desert?0xb8916a:0x55585b)
  if(city&&style!=='glass')for(let u=-7.4;u<=7.4;u+=.62)extra.box(x+u,h-.12,z+D/2+.2,.24,.26,.3,accent)
  if(island){
    for(const k of [-1,1])for(const q of [-1,1])extra.box(x+k*3.4,h+1.5,z+q*2.4,.16,2.4,.16,0x8a5f38)
    for(let k=-9;k<=9;k++)extra.box(x+k*.42,h+2.75,z,.09,.16,5.6,0x9a6c40)
    for(let k=0;k<9;k++)garden.shrub(x-6.6+k*1.65,h+.5,z+D/2-.4,rand(.5,.75),k%3===1)
    hut(5.6,-3,tone);roof(-6,6,3.5,5.6,-1.9)
    return perches
  }
  const unit=(ux:number,uz:number)=>{
    yard.box(x+ux,h+.75,z+uz,2,1.2,1.4,0x9aa09f);for(let k=0;k<6;k++)extra.box(x+ux,h+.36+k*.15,z+uz+.71,1.8,.05,.04,0x53595b)
    for(const s of [-1,1]){extra.box(x+ux+s*.48,h+1.38,z+uz,.8,.08,.8,0x2c3033,pipe);extra.box(x+ux+s*.48,h+1.43,z+uz,.62,.03,.08,0x7c8284)}
  }
  unit(-3.4,.6);if(floors>2)unit(-.6,-1.4)
  if(desert||style==='brick'){
    const tx=x+3.6;for(const a of [-1,1])for(const b of [-1,1])extra.box(tx+a*.85,h+1,z-1+b*.85,.14,2,.14,0x3a3027)
    yard.box(tx,h+3.1,z-1,2.5,2.4,2.5,desert?0x6f665a:0x6b4a33,pipe);for(let i=0;i<4;i++)extra.box(tx,h+2.15+i*.62,z-1,2.56,.07,2.56,0x2b2a28,pipe)
    yard.box(tx,h+4.65,z-1,2.8,.8,2.8,desert?0x8a8072:0x3e4245,new T.ConeGeometry(.5,1,18))
    hut(1.3,-3,desert?tone:0x6f675c);roof(desert?-4.6:-6.4,6.4,4.1,1.3,-1.9)
  }else{
    yard.box(x+3.8,h+1.3,z-2,3,2.5,2.6,style==='glass'?0x6a7378:tone);extra.box(x+3.8,h+2.6,z-2,3.2,.14,2.8,0x33373a)
    extra.box(x+3.3,h+1.05,z-.68,.9,1.9,.05,0x2b3034)
    roof(-6.4,6.4,4.1,3.3,-.5)
  }
  extra.box(x+6.4,h+2.6,z+1,.07,4.6,.07,0x2b2e31,pipe);for(let k=0;k<3;k++)extra.box(x+6.4,h+3.6+k*.5,z+1,1.3-k*.3,.045,.045,0x2b2e31)
  if(city||neon)extra.box(x+6.4,h+4.95,z+1,.16,.16,.16,0xff5a36,cube,lamp)
  if(desert){const dish=new T.SphereGeometry(.5,16,6,0,7,0,1.1);extra.part(x-6.2,h+1.3,z+3.6,1.5,1.5,1.5,0xd8d5cc,dish)(1.9,.4);extra.box(x-6.2,h+.75,z+3.4,.07,1.2,.07,0x3a3e42)}
  return perches
}
