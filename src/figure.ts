import * as T from 'three'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {Model,lamp} from './model'
import {ball,blend,carve,rod,sculpt,type Field} from './sculpt'

const V=T.Vector3,abs=Math.abs
// Pieces of the source mesh, found by position after welding its UV seams.
const kinds={skin:0,hair:1,eye:2,hand:3,top:4,hood:5,cord:6,trousers:7,shoe:8,ankle:9},skirtKind=10
type Kind=keyof typeof kinds
export type Hat='cap'|'beanie'|'beret'|'hardhat'|'sunhat'|'turban'|'none'
export type Prop='case'|'phone'|'glass'|'radio'|'cup'|'bag'|'umbrella'|'cigarette'|'camera'|'none'
export type Hair='bob'|'long'|'pony'|'bun'|'scarf'
export type Outfit={
  top:number,trim:number,trousers:number,shoe:number,hair:number,
  cloth:number   // 0 woven, 1 camouflage, 2 knit, 3 suiting, 4 nylon shell, 5 high visibility
  front:number   // 0 plain, 1 buttoned, 2 zipped, 3 open lapels over a shirt
  pattern?:boolean,hood?:boolean,collar?:number,glove?:number,hat:Hat,hatColor:number,
  vest?:number,rifle?:boolean,curl?:number,crop?:number,buzz?:boolean,shades?:boolean,prop?:Prop,
  skin?:number,face?:[number,number,number,number]
  build?:'woman'|'stout'|'slim',style?:Hair,wrap?:number
  sleeve?:number   // where a short sleeve ends: 1 is the elbow
  knee?:number     // where shorts end, in metres above the ground
  print?:number    // 0 none, 1 stripes, 2 flowers, 3 plaid
  shirt?:boolean   // a white shirt and a tie in the trim colour under the lapels
  helmet?:boolean  // carries a hard hat for the easiest difficulty
  skirt?:{color:number,hem:number},look?:[number,number,number] // brows, lips and beard
}
// Wardrobes follow the dossier portraits. "face" holds the eye midpoint, half
// the eye spacing and the mouth height, measured in pixels on the contact sheet.
export const outfits:Outfit[]=[
  {top:0x4d5239,trim:0x33372a,trousers:0x4d5239,shoe:0x2a231d,hair:0x14100e,cloth:0,front:1,pattern:true,collar:0x4d5239,glove:0x23251f,hat:'cap',hatColor:0x515840,vest:0x3b3f30,rifle:true,face:[208,144,42,235]},
  {top:0x3a3c3f,trim:0x55606b,trousers:0x3f3a33,shoe:0x33271d,hair:0x2b1d14,cloth:4,front:2,collar:0x34373a,hat:'beanie',hatColor:0x4a4d51,prop:'glass',face:[606.5,149,43.5,240]},
  {top:0x3a3e30,trim:0x16171a,trousers:0x2a2c2e,shoe:0x1c1a19,hair:0x2a211c,cloth:0,front:1,collar:0x17181b,glove:0x191a1c,hat:'none',hatColor:0,vest:0x24262a,rifle:true,buzz:true,face:[996,151,43,243]},
  {top:0x27334f,trim:0x141b2c,trousers:0x23283a,shoe:0x191818,hair:0x4d4a47,cloth:0,front:1,collar:0x27334f,glove:0x17191d,hat:'cap',hatColor:0x222d49,vest:0x1c2029,rifle:true,face:[1396.5,148,43.5,242]},
  {top:0x18191c,trim:0x0d0d0f,trousers:0x17181b,shoe:0x0e0d0d,hair:0x15110f,cloth:3,front:3,collar:0x101113,hat:'none',hatColor:0,shades:true,prop:'case',face:[1792,154,43,243]},
  {top:0x7d1d20,trim:0x3c1114,trousers:0x2b2f38,shoe:0x3a2a1f,hair:0x0c0a09,cloth:4,front:2,collar:0x761a1d,hat:'none',hatColor:0,curl:.006,prop:'phone',face:[204,526,44.5,628]},
  {top:0xd6d5cf,trim:0xaaa9a4,trousers:0x34322f,shoe:0x3b2417,hair:0x0c0b0b,cloth:3,front:1,collar:0xdcdbd6,hat:'none',hatColor:0,prop:'case',face:[599,533,41,627]},
  {top:0x222327,trim:0x101114,trousers:0x2e3543,shoe:0x4a4a49,hair:0x0f0c0b,cloth:2,front:0,hood:true,hat:'none',hatColor:0,curl:.008,prop:'phone',face:[994,541,43.5,637]},
  {top:0x24386a,trim:0x121b36,trousers:0x4a443b,shoe:0x33251a,hair:0x3d2a1c,cloth:4,front:2,collar:0x20325f,hood:true,hat:'none',hatColor:0,curl:.004,prop:'phone',face:[1397,536,43,630]},
  {top:0x4c5138,trim:0x2c2f23,trousers:0x3d4030,shoe:0x1b1816,hair:0x100d0c,cloth:0,front:1,pattern:true,collar:0x4c5138,glove:0x15161a,hat:'beret',hatColor:0x6d141c,vest:0x2a2c26,rifle:true,face:[1794,533,44,632]},
  {top:0xd9591a,trim:0xd8dccb,trousers:0x35415c,shoe:0x7a5834,hair:0x2f1f15,cloth:5,front:2,collar:0xc64f16,glove:0xa9905e,hat:'hardhat',hatColor:0xff8b0d,skin:0xc98f6e},
  {top:0xd9591a,trim:0xd8dccb,trousers:0x3a3d44,shoe:0x6b4a2c,hair:0x120d0b,cloth:5,front:2,collar:0xc64f16,hat:'hardhat',hatColor:0xff8b0d,skin:0x7d4f38},
  {top:0xd9591a,trim:0xd8dccb,trousers:0x2c3a5b,shoe:0x7a5834,hair:0x54371f,cloth:5,front:2,collar:0xc64f16,glove:0x6e7176,hat:'hardhat',hatColor:0xff8b0d,skin:0xdaa688},
  {top:0xd9591a,trim:0xd8dccb,trousers:0x54503f,shoe:0x59402a,hair:0x1a1310,cloth:5,front:2,collar:0xc64f16,hat:'hardhat',hatColor:0xff8b0d,skin:0xa56f50}
]

export type Tailor=ReturnType<typeof tailor>
export function tailor(model:GLTF,faces:T.Texture){
  model.scene.updateMatrixWorld(true)
  const source=model.scene.getObjectByName('casual-walker') as T.SkinnedMesh,skeleton=source.skeleton
  // Undo mesh quantisation: this maps stored vertices to metres in the rest pose.
  const metric=new T.Matrix4().multiplyMatrices(skeleton.bones[0].matrixWorld,skeleton.boneInverses[0])
  const stored=metric.clone().invert()
  const base=source.geometry,count=base.attributes.position.count
  const rest=new Float32Array(count*3),p=new V()
  const parent=Int32Array.from({length:count},(_,i)=>i)
  const root=(i:number)=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
  const seen=new Map<string,number>(),index=base.index!
  for(let i=0;i<count;i++){
    p.fromBufferAttribute(base.attributes.position,i).applyMatrix4(metric).toArray(rest,i*3)
    const key=Math.round(p.x*1e5)+','+Math.round(p.y*1e5)+','+Math.round(p.z*1e5),same=seen.get(key)
    if(same===undefined)seen.set(key,i);else parent[root(i)]=root(same)
  }
  for(let i=0;i<index.count;i+=3){
    parent[root(index.getX(i))]=root(index.getX(i+1));parent[root(index.getX(i+2))]=root(index.getX(i+1))
  }
  const bounds=new Map<number,T.Box3>()
  for(let i=0;i<count;i++){
    const r=root(i)
    if(!bounds.has(r))bounds.set(r,new T.Box3())
    bounds.get(r)!.expandByPoint(p.fromArray(rest,i*3))
  }
  const labels=new Map<number,Kind>()
  for(const [id,{min,max}] of bounds){
    const w=max.x-min.x
    labels.set(id,max.y<.12?'shoe':max.y<.2?'ankle':w>1?'top':max.y>1.78?'hair':max.y>1.75?'skin':w<.03&&min.y>1.6?'eye':
      w<.03?'cord':min.x>.4||max.x<-.4?'hand':min.y>1.2?'hood':max.y-min.y>.5?'trousers':'ankle')
  }
  const kind=new Float32Array(count),label=(i:number)=>labels.get(root(i))!
  for(let i=0;i<count;i++)kind[i]=kinds[label(i)]

  const boneAt=(name:string)=>skeleton.bones.find(b=>b.name===name)!.matrixWorld
  const chain=(...names:string[])=>names.map(n=>new V().setFromMatrixPosition(boneAt(n+'_L'))),arm=chain('upperarm','forearm','hand'),leg=chain('thigh','calf','foot')
  // How strongly each vertex follows the arms.
  const armed=(()=>{
    const {skinIndex,skinWeight}=base.attributes,own=new Set(skeleton.bones.flatMap((b,i)=>/^(upperarm|forearm|hand)_/.test(b.name)?[i]:[]))
    return Float32Array.from({length:count},(_,i)=>[0,1,2,3].reduce((sum,k)=>sum+(own.has(skinIndex.getComponent(i,k))?skinWeight.getComponent(i,k):0),0))
  })()
  // Pull a limb towards a radius that varies along the bone. Folds keep a share
  // of their depth. "s" runs from the first joint, in metres.
  const near=new V(),reach=new V()
  function fit3(v:T.Vector3,[a,b,c]:T.Vector3[],radius:(s:number)=>number,keep:number,amount:number){
    const side=Math.sign(v.x)||1
    v.x*=side
    const upper=a.distanceTo(b)
    let s=reach.subVectors(b,a).dot(near.subVectors(v,a))/upper
    if(s<upper)near.copy(a).addScaledVector(reach,s/upper)
    else{
      const lower=b.distanceTo(c),t=reach.subVectors(c,b).dot(near.subVectors(v,b))/lower
      near.copy(b).addScaledVector(reach,t/lower);s=upper+Math.max(0,t)
    }
    const d=v.distanceTo(near),target=radius(s)
    if(d>1e-4)v.sub(near).multiplyScalar(1+((target+(d-target)*keep)/d-1)*amount).add(near)
    v.x*=side
  }
  const curve=(...keys:[number,number][])=>(s:number)=>{
    let i=0
    while(i<keys.length-2&&s>keys[i+1][0])i++
    return T.MathUtils.lerp(keys[i][1],keys[i+1][1],T.MathUtils.smoothstep(s,keys[i][0],keys[i+1][0]))
  }
  const sleeves=curve([-.02,.058],[.12,.057],[.3,.049],[.55,.039]),bareArm=curve([.05,.052],[.16,.046],[.3,.039],[.4,.039],[.55,.027])
  const trouser=curve([.05,.083],[.38,.066],[.8,.056]),bareLeg=curve([.1,.078],[.36,.055],[.42,.053],[.52,.056],[.8,.034])

  // Fit the balloon sleeves and the neck. Everything stays on the same bones.
  for(let i=0;i<count;i++){
    const k=i*3,x=rest[k],y=rest[k+1],z=rest[k+2],ax=abs(x),name=label(i)
    if(name==='top'&&armed[i]>.05){
      fit3(p.set(x,y,z),arm,sleeves,.3,T.MathUtils.smoothstep(armed[i],.12,.75))
      p.toArray(rest,k)
    }
    // Shoulders slope away from the neck.
    if((name==='top'||name==='hood'||name==='skin')&&ax<.3)rest[k+1]-=(name==='skin'?.05:.026)*T.MathUtils.smoothstep(ax,.05,.17)*T.MathUtils.smoothstep(rest[k+1],1.34,1.46)
    if((name==='top'&&ax<.21||name==='trousers')&&y<1.09){
      const amount=.095*T.MathUtils.smoothstep(1.09-y,0,.13)*T.MathUtils.smoothstep(y,.72,.86)
      rest[k]=x*(1-amount);rest[k+2]=z-(z+.02)*amount*.8
    }
    // Close the wide hood opening down to a fitted neckline.
    if(name==='top'&&y>1.41){
      const amount=.3*T.MathUtils.smoothstep(y,1.41,1.49)*(1-T.MathUtils.smoothstep(ax,.1,.165))
      rest[k]=x*(1-amount);rest[k+2]=z-(z+.02)*amount
    }
    if(name==='skin'&&y<1.575){
      const amount=.17*T.MathUtils.smoothstep(1.575-y,0,.04)
      rest[k]=x*(1-amount);rest[k+2]=z-(z+.02)*amount
    }
  }
  // Torso silhouette, sampled every centimetre, so gear follows the clothes.
  const slices=Array.from({length:75},()=>({x:.12,back:-.08,front:.08}))
  for(let i=0;i<count;i++){
    const k=i*3
    if(label(i)!=='top'||abs(rest[k])>.165)continue
    const s=slices[Math.round((rest[k+1]-.83)*100)]
    if(!s)continue
    s.x=Math.max(s.x,abs(rest[k]));s.front=Math.max(s.front,rest[k+2]);s.back=Math.min(s.back,rest[k+2])
  }
  const torso=(x:number,y:number,z:number,margin=0)=>{
    const f=T.MathUtils.clamp((y-.83)*100,0,73.99),i=Math.floor(f),t=f-i,a=slices[i],b=slices[i+1]
    const rx=a.x+(b.x-a.x)*t+margin,front=a.front+(b.front-a.front)*t+margin,back=a.back+(b.back-a.back)*t-margin
    const mid=(front+back)/2,rz=(front-back)/2
    const q=((abs(x)/rx)**2.5+(abs(z-mid)/rz)**2.5)**.4
    return (q-1)*Math.min(rx,rz)
  }

  // Author gear in rest space, then hand it to a bone.
  const fit=(g:T.BufferGeometry,bone:string)=>g.applyMatrix4(boneAt(bone).clone().invert())

  const vest=sculpt((x,y,z)=>{
    const skin=torso(x,y,z),ax=abs(x),front=z>0
    const webbing=y>1.13&&y<1.33&&ax<.116&&(y*40)%1<.55?.0022:0
    const plate=Math.max(abs(skin-.021)-.0125-webbing,ax-.128-Math.min(0,(1.33-y))*.55,y-(front?1.4:1.425),1.115-y)
    const belt=Math.max(abs(skin-.013)-.0065-((y*40)%1<.55?.0018:0),abs(y-1.185)-.06)
    let d=blend(plate,belt,.008)
    for(const s of [-1,1])for(const [a,b] of [[[.084,1.375,.122],[.094,1.478,.05]],[[.094,1.478,.05],[.092,1.485,-.05]],[[.092,1.485,-.05],[.084,1.39,-.128]]] as number[][][])
      d=blend(d,rod((x-s*a[0])*.42+s*a[0],y,z,[s*a[0],a[1],a[2]],[s*b[0],b[1],b[2]],.0095),.012)
    return d
  },[-.215,1.08,-.215],[.215,1.51,.215],.0056,(q)=>q.y>1.13&&q.y<1.33&&abs(q.x)<.116&&(q.y*40)%1<.55?0xffffff:0xd2d2d2)
  const belt=sculpt((x,y,z)=>Math.max(abs(torso(x,y,z)-.006)-.0045,abs(y-.955)-.021),[-.24,.92,-.2],[.24,.99,.2],.0052)

  // Headwear around the measured skull.
  const crown=(x:number,y:number,z:number,g=0)=>ball(x,y-1.7,z+.022,.0865+g,.0915+g,.1085+g)
  const hats:Record<Exclude<Hat,'none'>|Hair,()=>T.BufferGeometry>={
    cap:()=>sculpt((x,y,z)=>{
      const lift=(z+.02)*.1,shell=Math.max(abs(crown(x,y,z,.004))-.0042,1.703+lift-y)
      const seam=Math.min(abs(x),abs(x*.5+(z+.02)*.87),abs(x*.5-(z+.02)*.87))
      let d=shell+.0014*Math.exp(-((seam/.0016)**2))
      const bill=abs(y-(1.722-x*x*5.2-(z-.075)*.3))-.0036
      d=blend(d,Math.max(bill,Math.sqrt(x*x*1.32+(z-.062)**2)-.0985,.072-z),.007)
      return Math.min(d,ball(x,y-1.796,z+.022,.007,.004,.007))
    },[-.108,1.655,-.145],[.108,1.808,.172],.0036),
    beanie:()=>sculpt((x,y,z)=>{
      const a=Math.atan2(x,z+.022),rib=Math.sin(a*46)*.0013,low=1.688-(z+.02)*-.12
      const shell=Math.max(abs(crown(x,y,z,.0075+Math.max(0,y-1.75)*.09)+rib)-.0045,low-y)
      return blend(shell,Math.max(abs(crown(x,y,z,.0135)+rib)-.0048,abs(y-low-.026)-.024),.006)
    },[-.12,1.64,-.15],[.12,1.83,.115],.0034),
    beret:()=>sculpt((x,y,z)=>{
      const band=Math.max(abs(crown(x,y,z,.004))-.004,abs(y-1.718-z*.1)-.011)
      const cx=x+.024,cy=y-1.768-(x+.024)*.42+Math.max(0,-.06-x)**2*7
      const puff=ball(cx,cy,z+.016,.124,.042+.005*Math.sin(x*44+z*30),.123)
      const fill=ball(x,y-1.735,z+.02,.094,.05,.112)
      return blend(band,Math.max(blend(puff,fill,.03),-crown(x,y,z,.001)),.01)
    },[-.18,1.64,-.165],[.125,1.86,.13],.0042,q=>q.y<1.727+q.z*.1&&crown(q.x,q.y,q.z)<.0125?0x30292a:0xffffff),
    hardhat:()=>sculpt((x,y,z)=>{
      const low=1.712
      let d=Math.max(abs(ball(x,y-1.712,z+.022,.112,.104,.134))-.0044,low-y)
      for(const c of [-.03,0,.03])d=blend(d,rodArc(x-c,y,z),.007)
      const rim=Math.sqrt((x/.121)**2+((z+.02)/(z>-.02?.168:.143))**2)-1
      return blend(d,Math.max(abs(y-low-.003+Math.max(0,z-.08)*.22)-.0038,rim*.12,-ball(x,0,z+.022,.108,1,.13)),.006)
    },[-.132,1.67,-.172],[.132,1.834,.16],.0038),
    sunhat:()=>sculpt((x,y,z)=>{
      const r=Math.hypot(x,z+.02),weave=Math.sin(r*900)*.0006
      const top=Math.max(abs(ball(x,y-1.72,z+.022,.104,.105,.124))-.004,1.728-y)
      return blend(top,Math.max(abs(y-1.731+r*r*.55-Math.sin(Math.atan2(x,z)*3)*.004)-.0034+weave,r-.212,.088-r),.01)
    },[-.225,1.68,-.24],[.225,1.84,.205],.0052,q=>q.y>1.735&&q.y<1.757&&Math.hypot(q.x,q.z+.02)<.135?0x3a2a22:0xffffff),
    turban:()=>sculpt((x,y,z)=>{
      const a=Math.atan2(x,z+.02),wrap=Math.sin((y-1.7)*190+Math.sin(a+.6)*3.4)*.0032
      return Math.max(ball(x,y-1.757,z+.02,.121,.082,.136)+wrap,-ball(x,y-1.69,z+.018,.083,.075,.104))
    },[-.14,1.67,-.175],[.14,1.852,.13],.0042),
    bob:()=>hair(1.575),long:()=>hair(1.475),
    pony:()=>hair(1.68,(x,y,z)=>rod(x,y,z,[0,1.762,-.128],[0,1.55,-.158],.03,.013)),
    bun:()=>hair(1.68,(x,y,z)=>ball(x,y-1.775,z+.118,.044,.042,.04)),
    // A headscarf: close round the face, folded over the neck.
    scarf:()=>sculpt((x,y,z)=>{
      const fold=Math.sin(y*150+x*46)*.0022,shell=ball(x,y-1.702,z+.024,.101,.106,.124)
      const drape=Math.max((Math.sqrt((x/(.093+Math.max(0,1.55-y)*.28))**2+((z+.028)/(.094+Math.max(0,1.55-y)*.22))**2)-1)*.09,1.462-y,y-1.7)
      return carve(blend(shell,drape,.03)+fold,ball(x,y-1.648,z-.1,.057,.077,.085),.008)
    },[-.15,1.44,-.165],[.15,1.82,.125],.0046)
  }
  // Longer hair hangs behind the ears and stays clear of the face.
  function hair(length:number,extra?:Field){
    return sculpt((x,y,z)=>{
      const strand=Math.sin(Math.atan2(x,z+.03)*52+y*16)*.0013,shell=ball(x,y-1.703,z+.026,.0955,.099,.1165)
      const fall=Math.max((Math.sqrt((x/.095)**2+((z+.044)/.083)**2)-1)*.085,length+abs(x)*.12-y,y-1.71)
      let d=length<1.65?blend(shell,fall,.025):Math.max(shell,1.6-y+Math.max(0,z+.02)*.9)
      if(extra)d=blend(d,extra(x,y,z),.014)
      return carve(d+strand,ball(x,y-1.632,z-.108,.0665,.098,.114),.012)
    },[-.115,Math.min(length,1.54)-.02,-.21],[.115,1.83,.11],.0044,q=>q.y%.02<.01?0xffffff:0xe6e6e6)
  }
  const made=new Map<string,T.BufferGeometry>()
  const hat=(name:Exclude<Hat,'none'>|Hair)=>{
    if(!made.has(name))made.set(name,fit(hats[name](),'head'))
    return made.get(name)!
  }
  function rodArc(x:number,y:number,z:number){
    return Math.max(Math.sqrt(x*x+ball(0,y-1.712,z+.022,1,.1055,.1355)**2)-.0042,1.735-y)
  }

  // Shirt collar: a stand that folds over, open at the throat.
  function collar(){
    const rows=[[.0,1.462,.0],[.002,1.5,.0],[.004,1.52,-.003],[.0115,1.518,-.002],[.021,1.496,.006],[.029,1.474,.014]],steps=56
    const points:number[]=[],faces:number[]=[],gap=.2
    for(let i=0;i<=steps;i++){
      const a=gap+(Math.PI*2-2*gap)*i/steps,f=Math.max(0,Math.cos(a))
      rows.forEach(([r,y,z],j)=>{
        const tip=j>3?f**6*.02:0
        points.push(Math.sin(a)*(.08+r),y-f*.02+(1-f)*.012-tip,Math.cos(a)*(.08+r)-.012+z*f+f*.02+tip*.5)
      })
    }
    const n=rows.length
    for(let i=0;i<steps;i++)for(let j=0;j<n-1;j++){
      const a=i*n+j
      faces.push(a,a+n,a+1,a+1,a+n,a+n+1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(faces);g.computeVertexNormals()
    return g
  }
  const lapel=collar()

  // Builds and bare limbs. Shading and wounds still use the shared rest pose.
  function figure(o:Outfit,i:number){
    const name=label(i),bell=(v:number,at:number,width:number)=>Math.exp(-(((v-at)/width)**2)),limb=armed[i]
    const woman=o.build==='woman',stout=o.build==='stout',trunk=name==='top'||name==='trousers'
    if(name==='top'&&limb>.05){
      const t=(abs(p.x)-.182+1.437-p.y)*2.325,share=T.MathUtils.smoothstep(limb,.12,.75)
      if(o.sleeve&&t>o.sleeve)fit3(p,arm,s=>bareArm(s)*(woman?.86:stout?1.12:1),.12,share)
      else if(woman||o.build==='slim')fit3(p,arm,s=>sleeves(s)*.84,.75,share)
      else if(stout)fit3(p,arm,s=>sleeves(s)*1.16,.9,share)
    }
    if(name==='trousers'&&p.y<.86){
      const share=T.MathUtils.smoothstep(.86-p.y,0,.12),bare=o.skirt||o.knee&&p.y<o.knee
      if(bare)fit3(p,leg,s=>bareLeg(s)*(woman?.94:stout?1.12:1),.1,o.skirt?1:share)
      else if(woman||o.build==='slim')fit3(p,leg,trouser,.4,share)
    }
    if(woman){
      if(trunk){
        const k=(1-.15*bell(p.y,1.12,.085)+.05*bell(p.y,.9,.09)-.09*T.MathUtils.smoothstep(p.y,1.28,1.42)-1)*(1-limb)+1
        p.x*=k;p.z=(p.z+.02)*k-.02
        if(name==='top'&&p.z>0)p.z+=.034*bell(abs(p.x),.068,.05)*bell(p.y,1.272,.052)*(1-limb)
      }
      p.x-=Math.sign(p.x)*.016*T.MathUtils.smoothstep(limb,.05,.7)
      if(name==='skin'||name==='hair'||name==='eye'){
        const jaw=name==='skin'?.1*T.MathUtils.smoothstep(1.632-p.y,0,.05):0
        p.x*=.965-jaw;p.z=(p.z+.02)*(.975-(p.y<1.54?.1:0))-.02;p.y=1.7+(p.y-1.7)*.97
      }
    }
    if(stout&&trunk){
      const k=1+.14*bell(p.y,1.04,.15)*(1-limb)
      p.x*=k;p.z=(p.z+.02)*k-.02
      if(p.z>-.02)p.z+=.062*bell(p.y,1.045,.12)*bell(p.x,0,.13)*T.MathUtils.smoothstep(p.z,-.02,.06)*(1-limb)
    }
  }
  // A skirt hangs from the hips and follows both thighs.
  function skirt(o:Outfit){
    const {hem}=o.skirt!,rows=16,steps=40,top=.995,n=(rows+1)*(steps+1),position:number[]=[],kindOf:number[]=[],joints:number[]=[],weights:number[]=[],faces:number[]=[]
    const id=(name:string)=>skeleton.bones.findIndex(b=>b.name===name),[hips,l,r,cl,cr]=['hips','thigh_L','thigh_R','calf_L','calf_R'].map(id)
    for(let j=0;j<=rows;j++)for(let i=0;i<=steps;i++){
      const y=T.MathUtils.lerp(top,hem,j/rows),a=i/steps*Math.PI*2,down=top-y
      const flare=.04*T.MathUtils.smoothstep(down,.03,.17)+down*.085,pleat=Math.sin(a*11)*.03*T.MathUtils.smoothstep(down,.1,.5)*Math.min(1,down*2)
      const x=Math.sin(a)*(.126+flare)*(1+pleat),z=Math.cos(a)*(.092+flare)*(1+pleat)-.012
      position.push(x,y,z);kindOf.push(skirtKind)
      const still=T.MathUtils.smoothstep(y,.7,.93),left=T.MathUtils.smoothstep(x,-.13,.13),calf=.75*T.MathUtils.smoothstep(.5-y,-.05,.12)
      // Four influences are enough: the hips have let go before the calves begin.
      joints.push(l,r,still>0?hips:cl,cr)
      weights.push((1-still)*left*(1-calf),(1-still)*(1-left)*(1-calf),still>0?still:left*calf,still>0?0:(1-left)*calf)
      if(j<rows&&i<steps){const b=j*(steps+1)+i;faces.push(b,b+steps+1,b+1,b+1,b+steps+1,b+steps+2)}
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(faces);g.computeVertexNormals()
    g.setAttribute('rest',new T.Float32BufferAttribute(position,3));g.setAttribute('kind',new T.Float32BufferAttribute(kindOf,1))
    g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2),2))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    g.attributes.position.applyMatrix4(stored)
    return g
  }

  // One buffer per outfit. Cropped hair, curls and unused pieces differ.
  const normals=base.attributes.normal,q=new V()
  function shape(o:Outfit){
    const moved=new Float32Array(count*3)
    for(let i=0;i<count;i++){
      p.fromArray(rest,i*3)
      if(label(i)==='hair'){
        q.fromBufferAttribute(normals,i).normalize()
        if(o.crop)p.addScaledVector(q,-o.crop)
        if(o.curl)p.addScaledVector(q,(Math.sin(p.x*310+p.y*90)*Math.sin(p.y*290)*Math.sin(p.z*330)*.8+.5)*o.curl)
        if(o.hat!=='none'&&p.y>1.7){
          const over=crown(p.x,p.y,p.z,-.001)
          if(over>0)p.addScaledVector(q,-over-.001)
        }
      }
      if(o.build||o.sleeve||o.knee||o.skirt)figure(o,i)
      p.applyMatrix4(stored).toArray(moved,i*3)
    }
    const g=new T.BufferGeometry()
    for(const [name,a] of Object.entries(base.attributes))if(name!=='position')g.setAttribute(name,a)
    g.setAttribute('position',new T.BufferAttribute(moved,3))
    g.setAttribute('rest',restAttribute);g.setAttribute('kind',kindAttribute)
    const hide=new Set<Kind>(o.hood?o.cloth===2?[]:['cord']:['hood','cord'])
    if(o.buzz||o.style)hide.add('hair')
    const keep:number[]=[]
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i)
      if(!hide.has(label(a)))keep.push(a,index.getX(i+1),index.getX(i+2))
    }
    g.setIndex(keep)
    return g
  }
  const restAttribute=new T.BufferAttribute(rest,3),kindAttribute=new T.BufferAttribute(kind,1)

  const map=(source.material as T.MeshStandardMaterial)
  const sheet=document.createElement('canvas'),image=faces.image as HTMLImageElement
  sheet.width=image.width;sheet.height=image.height
  const ink=sheet.getContext('2d',{willReadFrequently:true})!
  ink.drawImage(image,0,0)
  // Match hands and neck to the lit skin in the portrait.
  function complexion([x,y,s,mouth]:number[],spots=[[-.62,.62],[.62,.62],[0,.45],[-.75,.4],[.75,.4]]){
    const c=new T.Color(),sum=new T.Color(0),px=image.width/1983
    for(const [dx,dy] of spots){
      const [r,g,b]=ink.getImageData(Math.round((x+dx*s*1.1)*px-4),Math.round((y+dy*(mouth-y))*px-4),8,8).data
      sum.add(c.setRGB(r/255,g/255,b/255,T.SRGBColorSpace))
    }
    return sum.multiplyScalar(1/spots.length)
  }

  function fabric(o:Outfit){
    const m=new T.MeshStandardMaterial({map:map.map,normalMap:map.normalMap,roughness:.9,side:T.DoubleSide,forceSinglePass:true})
    const tone=o.face?complexion(o.face).multiplyScalar(faceGain):new T.Color(o.skin)
    const uniforms={
      uTop:{value:new T.Color(o.top)},uTrim:{value:new T.Color(o.trim)},uPants:{value:new T.Color(o.trousers)},
      uShoe:{value:new T.Color(o.shoe)},uHair:{value:new T.Color(o.hair)},uSkin:{value:tone},
      uGlove:{value:new T.Color(o.glove??0)},uSkirt:{value:new T.Color(o.skirt?.color??0)},uWear:{value:new T.Vector4(o.sleeve??9,o.skirt?.9:o.knee??0,o.print??0,o.shirt?1:0)},uLook:{value:new T.Vector3(...(o.look??[0,0,0]))},uStyle:{value:new T.Vector4(o.cloth,o.front,o.pattern?1:0,o.glove?1:0)},
      uJaw:{value:o.face?complexion(o.face,[[-.98,1.02],[.98,1.02],[-.86,1.12],[.86,1.12]]).multiplyScalar(faceGain):tone},uFaces:{value:faces},uFace:{value:new T.Vector4(...(o.face??[0,0,0,0]))},
      uWound:{value:[0,1,2].map(()=>new T.Vector4(0,-9,0,0))},uXray:{value:0},uNoise:noiseMap,uFocus:{value:new T.Vector4(0,-9,0,0)}
    }
    m.userData.uniforms=uniforms
    m.customProgramCacheKey=()=>'figure'
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms)
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 rest;attribute float kind;varying vec3 vRest;varying float vKind;varying vec3 vBind;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=rest;vKind=kind;vBind=normal;')
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+header)
        .replace('#include <map_fragment>',surface)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=rough;')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief)
        .replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>')
    }
    return m
  }
  return {rest:metric,skeleton,fit,vest,belt,hat,lapel,shape,skirt,fabric,torso,boneAt}
}
const faceGain=1.55

// Noise comes from a small tiling volume. Evaluating it arithmetically made the
// shaders take most of a minute to compile through Direct3D.
export const noiseMap={value:(()=>{
  const n=32,data=new Uint16Array(n*n*n)
  let seed=7
  for(let i=0;i<data.length;i++){
    seed=(seed*1664525+1013904223)>>>0
    data[i]=T.DataUtils.toHalfFloat(seed/4294967296)
  }
  const map=new T.Data3DTexture(data,n,n,n)
  map.format=T.RedFormat;map.type=T.HalfFloatType
  map.minFilter=map.magFilter=T.LinearFilter
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping
  map.needsUpdate=true
  return map
})()}
export const noiseGLSL=`
  uniform highp sampler3D uNoise;
  float vnoise(vec3 x){vec3 i=floor(x),f=x-i;return textureLod(uNoise,(i+f*f*(3.-2.*f)+.5)/32.,0.).r;}
  float fbm(vec3 p){return vnoise(p)*.53+vnoise(p*2.03+4.1)*.27+vnoise(p*4.1+9.7)*.14+vnoise(p*8.3)*.06;}
`
const header=noiseGLSL+`
  varying vec3 vRest;varying float vKind;varying vec3 vBind;
  uniform vec3 uSkirt,uLook;uniform vec4 uWear;
  uniform vec3 uJaw,uTop,uTrim,uPants,uShoe,uHair,uSkin,uGlove;
  uniform vec4 uStyle,uFace,uWound[3],uFocus;
  uniform sampler2D uFaces;uniform float uXray;
  float pixel=.001;
  float line(float d,float w){return 1.-smoothstep(w,w+pixel,abs(d));}
  float boxline(vec2 p,vec2 b,float w){vec2 q=abs(p)-b;return line(max(q.x,q.y),w);}
  // Forearms below a short sleeve, and legs below shorts or a skirt.
  bool bare(vec3 p){
    if(vKind>6.5&&vKind<7.5)return p.y<uWear.y;
    return vKind>3.5&&vKind<4.5&&abs(p.x)>.2&&p.y>.98&&(abs(p.x)-.182+1.437-p.y)*2.325>uWear.x;
  }
  bool cloth(){return (vKind>3.5&&vKind<7.5||vKind>9.5)&&!bare(vRest);}
  // Distance along a sleeve: 0 at the shoulder, 1 at the elbow, 1.9 at the cuff.
  float sleeve(vec3 p){return (abs(p.x)-.182+1.437-p.y)*2.325;}
  float folds(vec3 p){
    float h=0.;
    if(vKind>9.5){
      float a=atan(p.x,p.z+.012);
      h+=(sin(a*11.)*.6+fbm(vec3(a*5.,p.y*4.,1.))-.5)*smoothstep(.98,.7,p.y);
    }else if(vKind<6.5){
      float t=sleeve(p);
      if(abs(p.x)>.2){
        float n=fbm(vec3(t*9.,p.z*17.,(abs(p.x)+p.y)*13.));
        h+=(1.-abs(n-.5)*4.)*(.45+.9*exp(-pow((t-1.)*3.6,2.))+.8*exp(-pow((t-1.75)*5.,2.)));
      }else{
        float n=fbm(vec3(p.x*9.+p.y*5.,p.y*13.-abs(p.x)*16.,p.z*9.));
        h+=(1.-abs(n-.5)*4.)*(.35+.75*smoothstep(1.2,.92,p.y)+.5*smoothstep(.1,.19,abs(p.x)));
      }
    }else{
      float side=abs(p.x)-.09;
      float n=fbm(vec3(p.x*17.,p.y*24.+side*22.*sign(p.y-.8),p.z*17.));
      h+=(1.-abs(n-.5)*4.)*(.3+.85*exp(-pow((p.y-.5)*9.,2.))+1.1*smoothstep(.27,.09,p.y)+.7*smoothstep(.72,.86,p.y));
    }
    return h;
  }
  float detail(vec3 p){
    float h=0.;
    if(cloth()){
      h=folds(p)*.0042;
      float fade=1.-smoothstep(.0004,.0014,pixel);
      if(uStyle.x>1.5&&uStyle.x<2.5&&vKind<6.5)h+=sin(p.x*2300.+p.z*2300.)*.00025*fade;
      else h+=sin((p.x+p.z)*3300.)*sin(p.y*3300.)*.00013*fade;
    }else if(vKind<.5||vKind>2.5&&vKind<3.5||vKind>8.5||bare(p))h=(vnoise(p*900.)*.6+vnoise(p*420.)*.4)*.00042;
    else if(vKind>.5&&vKind<1.5)h=vnoise(vec3(p.x*560.,p.y*70.,p.z*560.))*.0022+vnoise(p*190.)*.0022;
    else if(vKind>7.5&&vKind<9.5)h=fbm(p*110.)*.0016;
    return h;
  }
  float blood=0.,wet=0.;
`
const surface=`
  vec4 texel=texture2D(map,vMapUv);
  pixel=length(fwidth(vRest))+1e-5;
  vec3 q=vRest,albedo;float rough=.93;
  if(vKind>6.5&&vKind<7.5&&bare(q)&&abs(q.x)<.014)discard;
  float grain=fbm(q*46.),broad=fbm(q*9.+3.);
  float bright=dot(texel.rgb,vec3(.33));
  if(vKind<.5||vKind>2.5&&vKind<3.5||vKind>8.5&&vKind<9.5||bare(q)){
    // Skin
    float scalp=vKind<.5?1.-smoothstep(.2,.42,bright):0.;
    float gloved=step(2.5,vKind)*step(vKind,3.5)*uStyle.w;
    vec3 rel=bare(q)?vec3(1.):texel.rgb/vec3(.78,.46,.33);
    albedo=uSkin*mix(vec3(1.),clamp(rel,.35,1.25),uFace.z>0.?.12:1.)*(.86+.28*grain);
    albedo=mix(albedo,albedo*vec3(1.08,.9,.88),smoothstep(.5,.7,broad)*.4);
    rough=.56+.16*grain;
    if(vKind<.5&&q.y>1.525)albedo=mix(albedo,uJaw*(.85+.3*grain),smoothstep(1.625,1.59,q.y)*smoothstep(-.045,-.01,q.z)*.9);
    if(gloved>.5){
      albedo=uGlove*(.7+.6*grain);rough=.82;
    }
    albedo=mix(albedo,mix(uHair*1.25,uSkin,.2+.35*vnoise(q*1500.)),scalp);rough=mix(rough,.85,scalp);
    albedo*=1.-.5*smoothstep(1.56,1.5,q.y)*step(vKind,.5);
    if(uFace.z<=0.&&vKind<.5&&q.z>.02){
      // Faces without a portrait: brows, lashes, lips and stubble.
      float ax=abs(q.x),u=(ax-.033)/.021;
      float brow=smoothstep(.0042,.0018,abs(q.y-1.6735-.0045*(1.-u*u)))*smoothstep(1.05,.8,abs(u));
      albedo=mix(albedo,uHair*.7,brow*uLook.x*(.7+.3*vnoise(q*900.)));
      albedo*=1.-.45*uLook.x*smoothstep(1.35,.9,length(vec2((ax-.032)/.0185,(q.y-1.652)/.0095)));
      float lip=smoothstep(1.1,.75,length(vec2(q.x/.0235,(q.y-1.5795)/.0072)));
      albedo=mix(albedo,uSkin*vec3(.86,.42,.4),lip*uLook.y);
      albedo*=1.-.45*lip*smoothstep(.0016,.0004,abs(q.y-1.5795));
      float beard=smoothstep(1.612,1.592,q.y+(ax-.03)*-.35)*smoothstep(1.515,1.54,q.y)*(1.-lip);
      albedo=mix(albedo,uHair*(.6+.6*vnoise(q*1300.)),beard*uLook.z);
    }
  }else if(vKind<1.5){
    float strand=vnoise(vec3(q.x*620.,q.y*58.,q.z*620.));
    albedo=uHair*(.55+.95*strand);rough=.62+.2*strand;
  }else if(vKind<2.5){albedo=texel.rgb*.8;rough=.08;}
  else if(vKind>7.5&&vKind<9.5){
    albedo=mix(uShoe,uShoe*.35,step(q.y,.022))*(.72+.55*grain);
    albedo=mix(albedo,vec3(.23,.18,.13),smoothstep(.45,.75,broad)*smoothstep(.09,.01,q.y)*.6);
    rough=.5+.35*grain;
    float lace=step(abs(abs(q.x)-.112-(q.z-.05)*.09),.017)*step(.02,q.z)*step(q.z,.115);
    albedo*=1.-.45*lace*step(.55,fract(q.z*75.));
  }else{
    bool legs=vKind>6.5&&vKind<9.5;
    vec3 tone=legs?uPants:vKind>9.5?uSkirt:uTop;
    float style=legs?(uStyle.x==3.?3.:0.):uStyle.x;
    albedo=tone;
    if(uStyle.z>.5){
      // Woodland blotches, stretched sideways like printed ripstop.
      vec3 c=q*vec3(9.,15.,9.);
      float a=fbm(c+2.),b=fbm(c*1.25+13.),d=fbm(c*1.6+31.);
      albedo=mix(albedo,tone*vec3(.5,.56,.5),smoothstep(.5,.515,a));
      albedo=mix(albedo,tone*vec3(1.75,1.55,1.32),smoothstep(.56,.575,b));
      albedo=mix(albedo,tone*vec3(.23,.23,.24),smoothstep(.6,.612,d));
    }
    if(uWear.z>.5&&!legs){
      float a=vKind>9.5?atan(q.x,q.z+.012)*.16:q.x+q.z*.6;
      if(uWear.z<1.5)albedo=mix(albedo,uTrim,step(.5,fract(q.y*21.)));
      else if(uWear.z<2.5){
        vec2 c=vec2(a,q.y)*24.,cell=floor(c),d=fract(c)-.5-.3*(vec2(vnoise(vec3(cell,3.)),vnoise(vec3(cell,8.)))-.5);
        albedo=mix(albedo,mix(uTrim,vec3(.9,.86,.7),step(.5,vnoise(vec3(cell,5.)))),smoothstep(.34,.26,length(d)*(1.+.22*sin(atan(d.y,d.x)*5.))));
      }else albedo*=(.55+.45*step(.42,fract(a*17.)))*(.6+.4*step(.42,fract(q.y*17.)));
    }
    albedo*=.8+.4*grain;
    albedo*=mix(.62,1.06,smoothstep(-.7,.8,folds(q)));
    rough=style==4.?.52:style==3.?.78:.93;
    if(!legs){
      float ax=abs(q.x),front=step(.0,q.z);
      float t=sleeve(q)*step(.2,ax)*step(.98,q.y);
      albedo*=1.-.5*line(t-uWear.x+.03,.01);
      albedo*=1.-.5*line(t-1.86,.012);
      albedo*=1.-.45*line(q.y-.866,.0012);
      if(ax<.17&&front>.5&&vKind<9.5){
        if(uStyle.y==1.){
          albedo*=1.-.35*line(ax-.014,.0009);
          float b=length(vec2(q.x,mod(q.y+.02,.075)-.0375));
          albedo=mix(albedo,uTrim*.8,1.-smoothstep(.0042,.0056,b));
          vec2 pocket=vec2(ax-.078,q.y-1.305);
          albedo*=1.-.42*max(boxline(pocket,vec2(.037,.042),.0008),line(pocket.y-.022,.0009)*step(abs(pocket.x),.037));
        }else if(uStyle.y==2.){
          albedo=mix(albedo,uTrim,line(q.x,.0052));
          float teeth=step(.5,fract(q.y*260.));
          albedo=mix(albedo,vec3(.42,.4,.36)*(.4+.6*teeth),line(q.x,.0021));
          float slot=(ax-.105)*.9+(q.y-1.06)*.42;
          albedo*=1.-.55*line(slot,.0013)*step(abs(q.y-1.06),.07);
        }else if(uStyle.y==3.){
          float open=(q.y-1.13)*.27-ax;
          vec3 shirt=mix(vec3(.012,.012,.014),mix(vec3(.72,.73,.76),uTrim,step(ax,.011+max(0.,1.4-q.y)*.05)),uWear.w)*(.8+.4*grain);
          albedo=mix(albedo,shirt,step(0.,open)*step(1.13,q.y));
          albedo*=1.-.6*line(open,.0016)*step(1.13,q.y);
          float edge=(q.y-1.13)*.27+.043-max(0.,q.y-1.38)*.6-ax;
          albedo*=1.-.5*line(edge,.0011)*step(1.16,q.y);
          albedo*=1.-.5*line(q.x,.0009)*step(q.y,1.13);
          vec2 pocket=vec2(ax-.1,q.y-1.02);albedo*=1.-.4*line(pocket.y,.0012)*step(abs(pocket.x),.05);
        }
      }
      if(style==5.){
        // Retroreflective tape: two hoops, two braces and one band per sleeve.
        float tape=max(step(abs(q.y-1.02),.024),step(abs(q.y-1.16),.024))*step(ax,.2);
        tape=max(tape,step(abs(ax-.095),.023)*step(1.02,q.y)*step(ax,.17));
        tape=max(tape,step(abs(t-1.35),.11));
        float rim=max(max(step(abs(q.y-1.02),.034),step(abs(q.y-1.16),.034))*step(ax,.2),max(step(abs(ax-.095),.032)*step(1.02,q.y)*step(ax,.17),step(abs(t-1.35),.16)));
        albedo=mix(albedo,vec3(.62,.72,.06)*(.8+.4*grain),rim);
        albedo=mix(albedo,vec3(.58,.6,.6)*(.86+.2*step(.5,fract((q.x+q.y+q.z)*210.))),tape);
        rough=mix(rough,.35,tape);
      }
    }else{
      vec2 cargo=vec2(q.z+.005,q.y-.62);
      float outer=step(.105,abs(q.x));
      if(uStyle.x!=3.)albedo*=1.-.45*outer*max(boxline(cargo,vec2(.055,.066),.0011),line(cargo.y-.034,.001)*step(abs(cargo.x),.055));
      albedo*=1.-.35*line(q.z+.012,.0009)*outer;
      albedo*=1.-.4*step(q.y,.9)*smoothstep(.028,.004,abs(q.x))*smoothstep(.6,.85,q.y);
      albedo=mix(albedo,vec3(.2,.165,.12)*(.6+.8*grain),smoothstep(.36,.05,q.y)*smoothstep(.35,.7,broad)*.55*step(uStyle.x,2.5));
    }
    // Creases under the arms, between the legs and beneath the hem.
    albedo*=1.-.45*smoothstep(.03,.0,abs(abs(q.x)-.2))*smoothstep(1.32,1.24,q.y)*step(vKind,4.5)*step(1.1,q.y);
    if(vKind>5.5&&vKind<6.5)albedo=vec3(.5,.49,.46);
  }
  // Dossier portrait projected from the front, warped at the eyes and mouth.
  if(uFace.z>0.&&vKind<2.5){
    float scale=uFace.z/.032,eye=1.652,mouth=1.58;
    float py=q.y>eye?uFace.y-(q.y-eye)*scale:q.y>mouth?mix(uFace.w,uFace.y,(q.y-mouth)/(eye-mouth)):uFace.w+(mouth-q.y)*scale;
    vec2 uv=vec2(uFace.x+q.x*scale,py)/vec2(1983.,793.);
    vec3 photo=textureLod(uFaces,vec2(uv.x,1.-uv.y),clamp(log2(pixel*scale),0.,5.)).rgb*${faceGain.toFixed(2)};
    float facing=smoothstep(.05,.42,normalize(vBind).z);
    float mask=smoothstep(.07,.052,abs(q.x))*facing*smoothstep(1.512,1.535,q.y);
    float top=vKind>.5&&vKind<1.5?1.752:1.742;
    mask*=smoothstep(top,top-.022,q.y);
    if(vKind>1.5)mask=1.;
    // Carry the beard round the jaw, where the camera saw it edge-on.
    albedo=mix(albedo,photo,mask);
    rough=mix(rough,.55,mask);
  }
  float soakNoise=(fbm(q*58.)-.5)*.045,streak=(vnoise(vec3(q.x*150.,q.y*9.,q.z*150.))-.5)*.022,torn=(vnoise(q*420.)-.5)*.004;
  for(int i=0;i<3;i++){
    vec3 d=q-uWound[i].xyz;
    float w=uWound[i].w,on=step(.0001,w),hole=length(d)+torn;
    // Soak outwards, further along gravity than against it.
    float below=step(d.y,0.);
    d.y*=mix(1.25,.52,below);
    float r=length(d)+soakNoise*smoothstep(0.,.05,w)+streak*below;
    blood=max(blood,on*(1.-smoothstep(w*.72,w+.0001,r)));
    albedo=mix(albedo,vec3(.16,.012,.01),on*(1.-smoothstep(.008,.0125,hole)));
    albedo=mix(albedo,vec3(.004),on*(1.-smoothstep(.0042,.0062,hole)));
  }
  if(blood>0.){
    float soaked=cloth()?.16:.75;
    albedo=mix(albedo,mix(vec3(.13,.004,.004),vec3(.25,.008,.006),grain),blood*(cloth()?.93:.88));
    rough=mix(rough,.28,blood);
    wet=blood;
  }
  diffuseColor.rgb*=albedo;
`
const relief=`
  {
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
    float scale=1.12;
    float h=detail(vRest);
    vec2 dh=vec2(detail(vRest+dFdx(vRest))-h,detail(vRest+dFdy(vRest))-h)*scale;
    vec3 r1=cross(sy,normal),r2=cross(normal,sx);
    float det=dot(sx,r1)*faceDirection;
    vec3 g=sign(det)*(dh.x*r1+dh.y*r2);
    normal=normalize(abs(det)*normal-g*(1.-.55*wet));
  }
`
const finish=`
  {
    float rim=1.-abs(dot(normal,normalize(vViewPosition)));
    // Light scattering through thin skin at grazing angles.
    if(vKind<.5)outgoingLight+=diffuseColor.rgb*vec3(.3,.12,.07)*pow(rim,2.5)*.35;
    if(uXray>0.){
      float muscle=.5+.5*sin((vRest.y*1.0+vRest.x*.55+fbm(vRest*18.)*.05)*900.);
      vec3 flesh=mix(vec3(.2,.012,.012),vec3(.5,.07,.05),muscle)*(.35+.65*abs(normal.y*.4+normal.z*.6));
      float shell=pow(rim,2.2);
      vec3 ghost=mix(flesh*.55,vec3(.62,.78,.92),shell);
      float near=1.-smoothstep(uFocus.w*.6,uFocus.w,length(vRest-uFocus.xyz)+(fbm(vRest*34.)-.5)*.05);
      outgoingLight=mix(outgoingLight,ghost,uXray);
      diffuseColor.a=mix(1.,clamp(shell*.85+.06,0.,1.)*(1.-.7*near)+blood*.25,uXray);
    }
  }
`

const boxy=mergeVertices(new RoundedBoxGeometry(1,1,1,2,.13)),tube=new T.CylinderGeometry(.5,.5,1,18),orb=new T.SphereGeometry(.5,18,12)
const steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.72})
const gloss=new T.MeshStandardMaterial({vertexColors:true,roughness:.08,metalness:.35})
export const fabricGear=(color:number,rough=.88)=>new T.MeshStandardMaterial({color,vertexColors:true,roughness:rough,side:T.DoubleSide})

// Compact carbine. The muzzle points down -Z with the grip at the origin.
export function carbine(){
  const m=new Model(),black=0x1b1d1f,dark=0x111214,tan=0x6d624c
  m.box(0,.052,-.02,.04,.062,.215,black,boxy,steel)
  m.box(0,.02,-.045,.034,.05,.13,black,boxy,steel)
  m.part(0,-.032,.032,.033,.098,.044,dark,boxy)(-.3)
  m.part(0,-.058,-.088,.027,.148,.06,dark,boxy,steel)(.2)
  m.part(0,-.118,-.107,.029,.03,.064,dark,boxy)(.2)
  m.box(0,.054,-.232,.05,.056,.235,tan,boxy)
  for(let i=0;i<7;i++)for(const s of [-1,1])m.box(s*.0255,.054,-.145-i*.029,.004,.018,.017,dark,boxy)
  m.box(0,.09,-.13,.021,.011,.41,dark,boxy)
  for(let i=0;i<27;i++)m.box(0,.0965,.06-i*.0145,.021,.005,.0075,black,boxy)
  m.part(0,.054,-.42,.0165,.17,.0165,dark,tube,steel)(Math.PI/2)
  m.part(0,.054,-.522,.027,.058,.027,black,tube,steel)(Math.PI/2)
  m.part(0,.056,.135,.029,.11,.029,black,tube,steel)(Math.PI/2)
  m.box(0,.044,.215,.037,.092,.118,dark,boxy);m.box(0,.03,.278,.035,.122,.018,0x0c0c0d,boxy)
  m.box(0,.013,-.012,.008,.006,.058,black,boxy)
  // Red dot sight and vertical grip.
  m.box(0,.118,-.015,.037,.043,.062,black,boxy,steel);m.part(0,.125,-.049,.028,.006,.028,0x51201c,tube,gloss)(Math.PI/2)
  m.part(0,.004,-.262,.03,.082,.03,dark,boxy)(.12)
  return m.bake(false)
}
// A pistol held like the carbine: muzzle down -Z, grip at the origin.
export function pistol(){
  const m=new Model(),black=0x17191b,dark=0x0d0e0f
  m.box(0,.05,-.055,.026,.034,.185,black,boxy,steel);m.box(0,.026,-.05,.024,.018,.15,dark,boxy)
  m.part(0,-.022,.012,.028,.1,.046,dark,boxy)(-.22)
  m.box(0,.004,-.045,.008,.006,.05,dark,boxy);m.box(0,.07,-.135,.005,.009,.008,dark,boxy);m.box(0,.07,.03,.016,.008,.008,dark,boxy)
  const g=new T.Group()
  g.add(m.bake(false))
  return g
}
export function accessory(kind:Prop){
  const m=new Model()
  if(kind==='case'){
    m.box(0,.19,0,.09,.29,.4,0x2c1a11,boxy);m.box(0,.19,0,.094,.012,.404,0x151010,boxy)
    for(const s of [-1,1]){m.box(0,.335,s*.055,.018,.05,.014,0x9d8652,boxy,steel);m.box(.046,.27,s*.12,.008,.034,.03,0xa38b55,boxy,steel)}
    m.box(0,.362,0,.021,.017,.13,0x1a110c,boxy)
    m.position.y=-.36
  }else if(kind==='phone'){
    m.box(0,0,0,.071,.147,.009,0x0a0b0c,boxy,steel);m.box(0,0,.005,.065,.136,.002,0x18314a,boxy,gloss)
  }else if(kind==='glass'){
    for(const s of [-1,1]){
      m.part(s*.032,0,0,.05,.105,.05,0x1b1d1d,tube)();m.part(s*.032,-.061,0,.058,.03,.058,0x121313,tube)()
      m.part(s*.032,-.077,0,.05,.003,.05,0x24373f,tube,gloss)();m.part(s*.032,.059,0,.04,.018,.04,0x0e0f0f,tube)()
    }
    m.box(0,.02,0,.045,.036,.03,0x1b1d1d,boxy)
  }else if(kind==='cup'){
    m.part(0,0,0,.07,.1,.07,0xf2efe6,tube)(Math.PI/2);m.part(0,0,-.002,.074,.045,.074,0x7a4b2a,tube)(Math.PI/2);m.part(0,0,.052,.076,.012,.076,0x2a2422,tube)(Math.PI/2)
  }else if(kind==='bag'){
    m.box(0,-.27,0,.1,.3,.34,0xc9a66b,boxy);m.box(0,-.27,0,.104,.09,.3,0x7d2f2a,boxy)
    for(const s of [-1,1])for(const t of [-1,1])m.box(s*.03,-.07,t*.06,.008,.12,.014,0x6b4c2b,boxy)
  }else if(kind==='cigarette'){
    m.part(-.02,.165,.012,.007,.05,.007,0xf4f1e8,tube)(0,0,Math.PI/2);m.part(-.047,.165,.012,.008,.008,.008,0xff7a2a,tube,lamp)(0,0,Math.PI/2)
  }else if(kind==='camera'){
    m.box(0,0,0,.13,.08,.05,0x17181a,boxy);m.box(0,.046,0,.05,.025,.045,0x1f2123,boxy);m.part(0,-.003,.045,.062,.05,.062,0x0f1011,tube)(Math.PI/2);m.part(0,-.003,.071,.05,.003,.05,0x24373f,tube,gloss)(Math.PI/2)
  }else if(kind==='umbrella'){
    m.part(0,0,.42,.014,1,.014,0x2a2c2e,tube,steel)(Math.PI/2);m.part(0,0,-.1,.026,.12,.026,0x15120f,tube)(Math.PI/2)
  }else if(kind==='radio'){
    m.box(0,0,0,.058,.125,.034,0x16181a,boxy);m.part(.017,.112,0,.011,.12,.011,0x0c0d0e,tube)()
    m.part(-.015,.07,0,.014,.018,.014,0x222528,tube)();m.box(0,.028,.018,.04,.024,.004,0x3c4d42,boxy,gloss)
    for(let i=0;i<4;i++)m.box(0,-.012-i*.01,.018,.036,.003,.003,0x070808,boxy)
  }
  const g=new T.Group()
  g.add(m.bake(false))
  return g
}
// Eight panels stretched over ribs. The pole runs along +Z, out of the fist.
export function canopy(color:number){
  const points:number[]=[],faces:number[]=[],ribs=8,rows=5,wide=.56
  for(let i=0;i<=ribs*2;i++)for(let j=0;j<=rows;j++){
    const a=i/ribs*Math.PI,r=j/rows*wide*(i%2?.945:1)
    points.push(Math.sin(a)*r,Math.cos(a)*r,.9-(j/rows)**2*.24+(i%2?.012*j/rows:0))
    if(i<ribs*2&&j<rows){const k=i*(rows+1)+j;faces.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(faces);g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.5,side:T.DoubleSide}))
  // Wide open fabric is no part of the person underneath.
  mesh.raycast=()=>{}
  return mesh
}

// Pouches, holster, straps and eyewear, in rest space unless noted.
export function kit(t:Tailor,o:Outfit,id:number,bone:(name:string)=>T.Object3D){
  const made:T.Mesh[]=[]
  const put=(g:T.BufferGeometry,m:T.Material,name:string)=>{
    const mesh=new T.Mesh(g,m)
    mesh.castShadow=mesh.receiveShadow=true;bone(name).add(mesh);made.push(mesh)
    return mesh
  }
  const detail=(name:string,build:(m:Model)=>void)=>{
    const m=new Model();build(m);m.bake(false)
    for(const c of m.children as T.Mesh[])t.fit(c.geometry,name)
    bone(name).add(m)
  }
  const depth=(x:number,y:number,sign:number)=>{
    let z=0
    while(t.torso(x,y,z*sign)<.034&&z<.3)z+=.003
    return z*sign
  }
  if(o.vest!==undefined){
    const cloth=fabricGear(o.vest),shade=new T.Color(o.vest).multiplyScalar(.82).getHex(),light=new T.Color(o.vest).multiplyScalar(1.22).getHex()
    put(t.fit(t.vest.clone(),'chest'),cloth,'chest')
    put(t.fit(t.belt.clone(),'hips'),fabricGear(shade,.7),'hips')
    detail('chest',m=>{
      for(let i=-1;i<=1;i++){
        const x=i*.073,z=depth(x,1.18,1)
        m.box(x,1.175,z+.012,.066,.118,.036,o.vest!,boxy)
        m.box(x,1.222,z+.015,.068,.038,.04,light,boxy);m.box(x,1.198,z+.034,.017,.034,.004,shade,boxy)
        m.box(x,1.252,z-.002,.05,.05,.017,0x141518,boxy)
      }
      const z=depth(.06,1.34,1)
      m.box(.062,1.335,z+.004,.088,.052,.022,light,boxy)
      m.box(-.058,1.35,z-.001,.082,.028,.008,id===9?0x6d141c:id===3?0x3c5c8c:0x71653f,boxy)
      for(const s of [-1,1]){
        m.box(s*.176,1.18,.02,.034,.115,.082,o.vest!,boxy);m.box(s*.178,1.222,.02,.037,.03,.085,light,boxy)
        for(let j=0;j<2;j++)m.box(s*(.089),1.432-j*.02,.096+j*.013,.036,.009,.016,0x0f1011,boxy)
      }
      const b=depth(0,1.27,-1)
      m.box(0,1.26,b-.03,.18,.225,.07,o.vest!,boxy);m.box(0,1.2,b-.066,.145,.085,.028,light,boxy)
      for(let j=0;j<3;j++)m.box(0,1.285+j*.024,b-.066,.15,.011,.005,shade,boxy)
    })
    detail('hips',m=>{
      for(const [a,w,h] of [[-1.9,.07,.09],[-1.15,.05,.075],[1.2,.05,.08],[1.95,.075,.1],[2.65,.06,.07],[-2.6,.06,.07]]){
        const dx=Math.sin(a),dz=Math.cos(a);let r=.08
        while(t.torso(dx*r,.95,dz*r)<.012&&r<.3)r+=.004
        m.part(dx*(r+.012),.942,dz*(r+.012),w,h,.032,a>0?o.vest!:light,boxy)(0,a)
      }
      const z=depth(0,.955,1)-.014
      m.box(0,.955,z,.052,.036,.012,0x0c0d0e,boxy,steel)
    })
    detail('thigh_R',m=>{
      m.box(-.183,.79,-.005,.032,.15,.07,0x17181a,boxy);m.part(-.194,.878,-.018,.026,.085,.04,0x101112,boxy)(-.28)
      m.box(-.175,.75,0,.026,.022,.15,shade,boxy)
    })
    for(const S of ['L','R'])detail('calf_'+S,m=>{
      const s=S==='L'?1:-1
      m.box(s*.092,.497,.083,.108,.142,.03,shade,boxy);m.box(s*.092,.5,.098,.078,.1,.02,0x1b1c1c,boxy)
      for(const y of [.545,.45])m.box(s*.092,y,.012,.155,.016,.15,0x18191a,boxy)
    })
  }else if(o.cloth===3||o.front===1)put(t.fit(t.belt.clone(),'hips'),fabricGear(0x17110d,.5),'hips').visible=false
  if(o.collar!==undefined)put(t.fit(t.lapel.clone(),'chest'),new T.MeshStandardMaterial({color:o.collar,roughness:.88,side:T.DoubleSide}),'chest')
  if(o.style)put(t.hat(o.style).clone(),fabricGear(o.style==='scarf'?o.hatColor:o.hair,o.style==='scarf'?.9:.62),'head').name='hair'
  if(o.hat!=='none')put(t.hat(o.hat).clone(),fabricGear(o.hatColor,o.hat==='hardhat'?.34:.95),'head').name='hat'
  if(o.helmet)put(t.hat('hardhat').clone(),fabricGear(0xff8b0d,.34),'head').name='helmet'
  if(o.wrap!==undefined)put(t.fit(new T.TorusGeometry(.082,.03,10,28).rotateX(Math.PI/2).scale(1,1.25,1.02).translate(0,1.505,-.008),'neck'),new T.MeshStandardMaterial({color:o.wrap,roughness:1}),'neck')
  if(o.shades||o.hat==='hardhat')detail('head',m=>{
    const clear=o.hat==='hardhat'&&id%2===1
    for(const s of [-1,1]){
      m.part(s*.032,1.6535,.0835,.047,.031,.009,clear?0x8f6a2b:0x060708,boxy,gloss)(0,s*.2)
      m.part(s*.0655,1.659,.026,.005,.0085,.1,0x0a0a0b,boxy)(0,-s*.12)
    }
    m.box(0,1.66,.0905,.02,.006,.007,0x0a0a0b,boxy)
  })
  if(o.hat==='hardhat')detail('chest',m=>{
    const z=depth(.075,1.31,1)
    m.box(.082,1.3,z-.028,.05,.068,.004,0xe8e6dc,boxy);m.box(.082,1.318,z-.0255,.044,.014,.003,0x2c5f8d,boxy)
  })
  return made
}
