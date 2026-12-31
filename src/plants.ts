import * as T from 'three'
import {Model,cube} from './model'

const V=T.Vector3
type Point=T.Vector3
const rand=(a:number,b:number)=>a+Math.random()*(b-a),up=new V(0,1,0)
const pick=<X>(list:X[])=>list[Math.floor(Math.random()*list.length)]

type Kind='leaf'|'blossom'|'spruce'|'palm'
// Everything green moves a little in the air. The time is shared by all plants.
const air={value:0}
export const sway=(t:number)=>{air.value=t}
// Each picture holds four different sprays, so no two neighbours look alike.
function picture(kind:Kind){
  const n=1024,c=document.createElement('canvas');c.width=c.height=n
  const x=c.getContext('2d')!,half=n/2
  const leaf=(px:number,py:number,a:number,l:number,w:number,color:string,rib='#0000')=>{
    x.save();x.translate(px,py);x.rotate(a)
    x.fillStyle=color;x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(l*.4,-w,l,0);x.quadraticCurveTo(l*.4,w,0,0);x.fill()
    x.fillStyle='#0000001c';x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(l*.4,w,l,0);x.fill()
    x.strokeStyle=rib;x.lineWidth=1.4;x.beginPath();x.moveTo(0,0);x.lineTo(l*.9,0);x.stroke();x.restore()
  }
  const line=(a:number,b:number,d:number,e:number,w:number,color:string)=>{x.strokeStyle=color;x.lineWidth=w;x.lineCap='round';x.beginPath();x.moveTo(a,b);x.lineTo(d,e);x.stroke()}
  for(let q=0;q<4;q++){
    x.save();x.beginPath();x.rect(q%2*half,(q>>1)*half,half,half);x.clip();x.translate((q%2+.5)*half,((q>>1)+.5)*half)
    if(kind==='leaf'||kind==='blossom'){
      for(let i=0;i<9;i++){
        const a=i/9*7+rand(-.3,.3),r=rand(120,200)
        line(0,0,Math.cos(a)*r,Math.sin(a)*r,3,'#4b3b2a')
        for(let k=0;k<(kind==='leaf'?21:17);k++){
          const t=rand(.2,1.08),px=Math.cos(a)*r*t+rand(-24,24),py=Math.sin(a)*r*t+rand(-24,24),turn=a+rand(-1.3,1.3),l=54+38*Math.random()
          if(kind==='leaf'){const g=rand(150,235);leaf(px,py,turn,l*.82,l*.27,'rgb('+g*.82+','+g+','+g*.5+')','#ffffd040')}
          else{
            const g=rand(205,255),s=rand(11,17)
            for(let p=0;p<5;p++){x.fillStyle='rgb('+g+','+g*.76+','+g*.84+')';x.beginPath();x.ellipse(px+Math.cos(p*1.257+turn)*s*.8,py+Math.sin(p*1.257+turn)*s*.8,s*.72,s*.55,p*1.257+turn,0,7);x.fill()}
            x.fillStyle='#b8456a';x.beginPath();x.arc(px,py,s*.24,0,7);x.fill()
          }
        }
      }
    }else if(kind==='spruce'){
      // The branch runs from the bottom of its cell to the top.
      const twig=(px:number,py:number,a:number,l:number,snow:number)=>{
        const dx=Math.cos(a),dy=Math.sin(a)
        for(let i=0;i<l;i+=2.4)for(const s of [-1,1]){
          const g=rand(60,125),b=a+s*rand(.55,.95),m=rand(15,25)*(1-i/l*.45)
          line(px+dx*i,py+dy*i,px+dx*i+Math.cos(b)*m,py+dy*i+Math.sin(b)*m,2,'rgb('+g*.55+','+g+','+g*.72+')')
        }
        for(let i=0;i<l;i+=5)if(Math.random()<snow){const w=rand(233,255);x.fillStyle='rgb('+(w-8)+','+(w-3)+','+w+')';x.beginPath();x.ellipse(px+dx*i+rand(-5,5),py+dy*i+rand(-5,5),rand(10,19),rand(8,14),a,0,7);x.fill()}
      }
      const snow=[.6,.38,.5,.26][q]
      for(let i=0;i<11;i++)for(const s of [-1,1]){const t=i/11;twig(0,225-t*400,-Math.PI/2+s*rand(.7,.95),(205-t*155)*rand(.82,1),snow)}
      twig(0,235,-Math.PI/2,430,snow)
    }else{
      for(let i=0;i<64;i++)for(const s of [-1,1]){
        const t=i/64,l=(90+150*Math.sin(Math.min(1,t*1.15+.1)*Math.PI)**.7)*rand(.86,1.04),g=rand(120,215),old=q===3
        leaf(0,240-t*455,-Math.PI/2+s*rand(1,1.16)*(1-t*.62),l,7.5,old?'rgb('+g+','+g*.78+','+g*.46+')':'rgb('+g*.72+','+g+','+g*.38+')')
      }
      line(0,250,0,-225,6,q===3?'#a9854c':'#b6b064')
    }
    x.restore()
  }
  // Let the leaf colour run on under the clear parts, or their edges turn dark far away.
  const clear=x.getImageData(0,0,n,n).data
  x.globalCompositeOperation='destination-over';x.fillStyle={leaf:'#7f9c4e',blossom:'#efb6c8',spruce:'#4f6d5c',palm:'#87a04c'}[kind];x.fillRect(0,0,n,n)
  const data=new Uint8Array(x.getImageData(0,0,n,n).data);for(let i=3;i<data.length;i+=4)data[i]=clear[i]
  const map=new T.DataTexture(data,n,n)
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=8;map.needsUpdate=true
  return map
}
const greens=new Map<Kind,T.MeshStandardMaterial>()
function green(kind:Kind){
  const old=greens.get(kind)
  if(old)return old
  const m=new T.MeshStandardMaterial({map:picture(kind),vertexColors:true,roughness:.82,side:T.DoubleSide,alphaTest:.42,alphaToCoverage:true})
  m.customProgramCacheKey=()=>'plants'
  m.onBeforeCompile=s=>{
    s.uniforms.air=air
    s.vertexShader='uniform float air;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float bend=.0065*max(0.,position.y-1.2);
      transformed.x+=bend*(sin(air*1.1+position.x*.35+position.z*.2)+.45*sin(air*2.7+position.x*1.9+position.y));
      transformed.z+=bend*.6*sin(air*1.4+position.z*.5+position.y*.8);`)
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      // Small copies of the picture are fainter. Without this, far trees would go bald.
      vec2 texel=vMapUv*1024.;float level=.5*log2(max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel))));
      diffuseColor.a*=1.+clamp(level,0.,6.)*.24;`)
      // Shade the crown as one round shape, whichever way each leaf happens to face.
      .replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal),nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
          reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*.075*(1.-.6*max(0.,dot(normal,directionalLights[0].direction)));
        #endif`)
  }
  greens.set(kind,m)
  return m
}
// Stops a round and blocks the view where a crown is dense. Never drawn.
const unseen=new T.MeshBasicMaterial({visible:false}),mass=new T.SphereGeometry(.5,8,6)
let bark:T.MeshStandardMaterial|undefined
function rough(){
  if(bark)return bark
  const c=document.createElement('canvas');c.width=128;c.height=256
  const x=c.getContext('2d')!;x.fillStyle='#b5aca0';x.fillRect(0,0,128,256)
  for(let i=0;i<620;i++){const px=Math.random()*128,py=Math.random()*256;x.fillStyle=Math.random()<.6?'#2c211a55':'#fff4e030';x.fillRect(px,py,1+Math.random()*3,8+Math.random()*34)}
  const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return bark=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.95})
}
// A closed, tapering limb through these points.
function limb(m:Model,line:Point[],radii:number[],color:number,sides=8){
  const p:number[]=[],uv:number[]=[],f:number[]=[],a=new V(),b=new V(),dir=new V();let along=0
  line.forEach((at,i)=>{
    dir.copy(line[Math.min(line.length-1,i+1)]).sub(line[Math.max(0,i-1)]).normalize()
    a.set(1,0,0).addScaledVector(dir,-dir.x);if(a.lengthSq()<.01)a.set(0,0,1);a.normalize();b.crossVectors(dir,a)
    if(i)along+=at.distanceTo(line[i-1])
    for(let k=0;k<=sides;k++){
      const t=k/sides*Math.PI*2,r=radii[i]
      p.push(at.x+(a.x*Math.cos(t)+b.x*Math.sin(t))*r,at.y+(a.y*Math.cos(t)+b.y*Math.sin(t))*r,at.z+(a.z*Math.cos(t)+b.z*Math.sin(t))*r);uv.push(k/sides*2,along*.7)
      if(i&&k){const w=(i-1)*(sides+1)+k-1,z=w+sides+1;f.push(w,w+1,z,w+1,z+1,z)}
    }
  })
  const last=(line.length-1)*(sides+1)
  for(let k=1;k<sides-1;k++){f.push(0,k+1,k);f.push(last,last+k,last+k+1)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(f);g.computeVertexNormals()
  m.part(0,0,0,1,1,1,color,g,rough())()
}
const bent=(a:Point,b:Point,lift:number,steps:number)=>Array.from({length:steps+1},(_,i)=>a.clone().lerp(b,i/steps).addScaledVector(up,Math.sin(i/steps*Math.PI)*lift))

// Collects the leaves of a whole location, one batch for each sort of plant.
export class Garden{
  private batches=new Map<Kind,{p:number[],n:number[],uv:number[],c:number[],f:number[]}>()
  constructor(private yard:Model){}
  private batch(kind:Kind){
    if(!this.batches.has(kind))this.batches.set(kind,{p:[],n:[],uv:[],c:[],f:[]})
    return this.batches.get(kind)!
  }
  private card(kind:Kind,at:Point,face:Point,size:number,shine:Point,color:T.Color){
    const {p,n,uv,c,f}=this.batch(kind),a=new V().crossVectors(face,Math.abs(face.y)>.9?new V(1,0,0):up).normalize(),b=new V().crossVectors(a,face).normalize()
    a.applyAxisAngle(face,rand(0,6));b.crossVectors(a,face)
    const q=Math.floor(Math.random()*4),i=p.length/3
    for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      p.push(at.x+(a.x*s+b.x*t)*size/2,at.y+(a.y*s+b.y*t)*size/2,at.z+(a.z*s+b.z*t)*size/2)
      n.push(shine.x,shine.y,shine.z);c.push(color.r,color.g,color.b);uv.push((q%2+.5+s*.49)/2,((q>>1)+.5+t*.49)/2)
    }
    f.push(i,i+1,i+2,i,i+2,i+3)
  }
  // Leaves all over a ball. `heart` is the middle of the plant, so its inside stays dark.
  private clump(kind:Kind,at:Point,r:number,count:number,size:number,tint:T.Color,heart:Point,reach:number){
    const d=new V(),pos=new V(),face=new V(),shine=new V(),color=new T.Color(),spin=rand(0,6)
    for(let i=0;i<count;i++){
      const y=1-2*(i+.5)/count,a=i*2.4+spin,s=Math.sqrt(1-y*y)
      d.set(Math.cos(a)*s,y,Math.sin(a)*s)
      pos.copy(at).addScaledVector(d,r*rand(.45,1))
      face.set(rand(-1,1),rand(-1,1),rand(-1,1)).normalize().addScaledVector(d,.9).normalize()
      shine.copy(pos).sub(heart).normalize().addScaledVector(d,.7).addScaledVector(up,.25).normalize()
      const depth=T.MathUtils.clamp(pos.distanceTo(heart)/reach,0,1)
      this.card(kind,pos,face,size*rand(.8,1.15),shine,color.copy(tint).multiplyScalar((.4+.6*depth)*(.86+.14*d.y)*rand(.88,1.1)))
    }
  }
  // A bent strip, for fir branches and palm fronds. Its middle stands above its edges.
  private strip(kind:Kind,line:Point[],width:number[],fold:number,cell:number,color:(t:number)=>T.Color,soft=.5){
    const {p,n,uv,c,f}=this.batch(kind),first=p.length/3,dir=new V(),side=new V(),top=new V(),shine=new V()
    line.forEach((at,i)=>{
      const t=i/(line.length-1)
      dir.copy(line[Math.min(line.length-1,i+1)]).sub(line[Math.max(0,i-1)]).normalize()
      side.crossVectors(dir,up).normalize();top.crossVectors(side,dir)
      const k=color(t)
      for(const s of [-1,0,1]){
        const w=width[i]/2*s,down=Math.abs(w)*fold
        p.push(at.x+side.x*w-top.x*down,at.y+side.y*w-top.y*down,at.z+side.z*w-top.z*down)
        shine.copy(top).addScaledVector(side,s*fold).addScaledVector(up,soft).normalize();n.push(shine.x,shine.y,shine.z);c.push(k.r,k.g,k.b)
        uv.push((cell%2+.5+s*.48)/2,((cell>>1)+.97-t*.94)/2)
      }
      if(i)for(const s of [0,1]){const a=first+(i-1)*3+s;f.push(a,a+1,a+3,a+1,a+4,a+3)}
    })
  }
  // Street tree with a round crown.
  broad(x:number,z:number,h:number,blossom=false){
    const {yard}=this,kind=blossom?'blossom':'leaf',wide=Math.min(3.1,1.35+h*.2),tall=Math.min(2.7,.75+h*.17),heart=new V(x+rand(-.25,.25),h-tall*.72,z+rand(-.25,.25))
    const wood=blossom?0x5a4640:pick([0x9a8a76,0x87796a,0x7a6a5a]),r=.1+h*.017
    const tint=new T.Color(blossom?pick([0xffd3de,0xf7b3c8,0xffe4ea]):pick([0x9fb56c,0x86a35c,0xa8b160,0x7c9a5e]))
    const fork=new V(heart.x*.7+x*.3,heart.y-tall*.75,heart.z*.7+z*.3)
    limb(yard,[new V(x,-.05,z),new V(x,.35,z),new V(x+rand(-.07,.07),fork.y*.55,z+rand(-.07,.07)),fork,heart],[r*1.7,r*1.15,r*.95,r*.85,r*.4],wood,9)
    const n=Math.round(9+h*.6)
    for(let i=0;i<n;i++){
      const y=1-1.55*(i+.5)/n,a=i*2.4+rand(-.3,.3),s=Math.sqrt(Math.max(0,1-y*y)),far=rand(.56,.76)
      const at=new V(heart.x+Math.cos(a)*s*wide*far,heart.y+y*tall*far,heart.z+Math.sin(a)*s*wide*far)
      if(i%2)limb(yard,bent(fork,at,.25,3),[r*.5,r*.36,r*.24,r*.1],wood,5)
      this.clump(kind,at,wide*.42,blossom?20:22,1.25,tint,heart,wide*1.05)
    }
    yard.box(heart.x,heart.y,heart.z,wide*1.5,tall*1.5,wide*1.5,0,mass,unseen)
  }
  // Snow lies on every branch of a spruce.
  spruce(x:number,z:number,h:number){
    const {yard}=this,wide=h*.21,foot=h*.12,tint=new T.Color(pick([0xc8d6d2,0xb4c6bf,0xd5dedb]))
    limb(yard,[new V(x,-.05,z),new V(x,h*.5,z),new V(x,h*1.02,z)],[.09+h*.017,.05+h*.01,.02],0x6a5546,7)
    // The dark inside is a solid shape of its own.
    yard.box(x,foot+h*.4,z,wide*.74,h*.78,wide*.74,0x22362f,new T.ConeGeometry(.5,1,9))
    const rows=Math.round(9+h*1.7)
    for(let j=0;j<rows;j++){
      const t=1-(1-j/rows)**1.3,l=wide*(1.06-t)**.85+.18,y=foot+t*h*.9,n=Math.max(6,Math.round(11-t*5))
      for(let i=0;i<n;i++){
        const a=(i+(j%2)*.5)/n*Math.PI*2+rand(-.16,.16),far=l*rand(.86,1.12),drop=.42-t*.5
        const line=[0,.5,1].map(u=>new V(x+Math.cos(a)*far*u,y+rand(0,.04)+.12-far*(drop*u+.16*u*u),z+Math.sin(a)*far*u)),k=rand(.86,1.08)
        this.strip('spruce',line,[far*.8,far*.95,far*.7].map(w=>Math.max(.42,w)),.32,i*7+j*3&3,u=>tint.clone().multiplyScalar(k*(.55+.6*u)),.9)
      }
    }
  }
  palm(x:number,z:number,h:number,dry=false){
    const {yard}=this,lean=rand(-.09,.09)*h,turn=rand(0,6),top=new V(x+Math.cos(turn)*lean,h,z+Math.sin(turn)*lean),r=.13+h*.006
    const line=Array.from({length:9},(_,i)=>{const t=i/8;return new V(x+(top.x-x)*t*t,h*t-.05*(1-t),z+(top.z-z)*t*t)})
    limb(yard,line,line.map((_,i)=>r*(1.75-.95*Math.min(1,i/2))*(1-i*.028)),0xa08a6d,9)
    // Old leaf stubs swell the trunk just under the crown.
    yard.box(top.x,h-.2,top.z,r*2.7,.75,r*2.7,0x7d6340,mass)
    const tint=new T.Color(dry?0xb9b478:0xb3cc7a),n=19,size=Math.min(3.9,1.7+h*.2)
    for(let i=0;i<n+6;i++){
      const old=i>=n,t=i/n,a=i*2.4+turn,l=size*(old?rand(.55,.7):rand(.85,1.08))
      let rise=old?rand(-1.35,-1.05):1.25-t*1.45;const at=top.clone().addScaledVector(up,old?-.25:.12),path=[at.clone()]
      for(let k=0;k<6;k++){at.x+=Math.cos(a)*Math.cos(rise)*l/6;at.z+=Math.sin(a)*Math.cos(rise)*l/6;at.y+=Math.sin(rise)*l/6;rise=Math.max(-1.45,rise-(old?.06:.24+t*.08));path.push(at.clone())}
      const k=rand(.82,1.08)
      this.strip('palm',path,[.35,.95,1.2,1.25,1.15,.85,.4].map(w=>w*l/3.2),old?1.5:.55,old?3:i%3,u=>tint.clone().multiplyScalar((old?.75:k)*(.5+.5*Math.min(1,u*2))),.25)
    }
    if(!dry)for(let i=0;i<5;i++)yard.box(top.x+Math.cos(i*1.3)*.24,h-.28,top.z+Math.sin(i*1.3)*.24,.24,.28,.24,0x6d6a34,mass)
  }
  // A clipped hedge standing in a planter.
  hedge(x:number,y:number,z:number,w:number,h:number,d:number,flowers=false){
    this.yard.box(x,y+h*.45,z,w*.93,h*.84,d*.82,0x3a5228,cube)
    const tint=new T.Color(pick([0x8fa565,0x7d9a5a])),pink=new T.Color(pick([0xffffff,0xffd0dc,0xffe9b0])),heart=new V(),at=new V(),face=new V(),shine=new V(),color=new T.Color()
    const put=(kind:Kind,size:number,n:number,tone:T.Color)=>{
      for(let i=0;i<n;i++){
        const wall=Math.random(),u=(i*.618)%1-.5
        // Mostly the top and the long sides, which are what the shooter sees.
        if(wall<.45){at.set(x+u*w,y+h*rand(.93,1.02),z+rand(-.5,.5)*d);face.set(rand(-.5,.5),1,rand(-.5,.5))}
        else if(wall<.9){const s=wall<.75?1:-1;at.set(x+u*w,y+h*rand(.08,.95),z+s*d*.47);face.set(rand(-.5,.5),rand(-.2,.6),s)}
        else{const s=Math.random()<.5?1:-1;at.set(x+s*w*.485,y+h*rand(.1,.95),z+rand(-.45,.45)*d);face.set(s,rand(-.2,.6),rand(-.5,.5))}
        face.normalize();heart.set(at.x,y+h*.2,z);shine.copy(at).sub(heart).normalize().addScaledVector(face,.8).normalize()
        this.card(kind,at,face,size*rand(.8,1.2),shine,color.copy(tone).multiplyScalar((.55+.45*(at.y-y)/h)*rand(.86,1.1)))
      }
    }
    put('leaf',.44,Math.round(w*72),tint);if(flowers)put('blossom',.3,Math.round(w*7),pink)
  }
  shrub(x:number,y:number,z:number,r:number,flowers=false){
    const at=new V(x,y+r*.55,z);this.clump('leaf',at,r*.72,20,r*1.15,new T.Color(pick([0x8fa862,0x7b9a55,0xa3b46b])),new V(x,y,z),r*1.25)
    if(flowers)this.clump('blossom',at,r*.85,7,r*.7,new T.Color(pick([0xffffff,0xffc6d6,0xffdf9a])),new V(x,y,z),r)
  }
  grow(shadows:boolean){
    const all=new T.Group()
    for(const [kind,{p,n,uv,c,f}] of this.batches){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(f)
      const mesh=new T.Mesh(g,green(kind));mesh.castShadow=shadows;mesh.receiveShadow=true;all.add(mesh)
    }
    this.batches.clear()
    return all
  }
}
