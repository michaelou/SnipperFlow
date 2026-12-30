import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ball,blend,carve,noise,rod,sculpt} from './sculpt'

const V=T.Vector3
type Weights=string|((p:T.Vector3)=>[string,number][])
type Layer=T.BufferGeometry[]
export type Part={name:string,start:number,count:number}
export type Anatomy={bone:T.BufferGeometry,organ:T.BufferGeometry,parts:{bone:Part[],organ:Part[]}}
const abs=Math.abs

// Every part is modelled around the walker's rest pose in metres, then bound
// to its skeleton. The bullet path is stored in the same space, so a wound on
// the jacket, a fractured rib and a pierced lung all line up.
export function anatomy(skeleton:T.Skeleton,rest:T.Matrix4):Anatomy{
  const bones:Layer=[],organs:Layer=[],parts={bone:[] as Part[],organ:[] as Part[]}
  let tag='Skull'
  const ids=new Map(skeleton.bones.map((b,i)=>[b.name,i]))
  const at=(name:string)=>{
    const bone=skeleton.bones[ids.get(name)!]
    return new V().setFromMatrixPosition(bone.matrixWorld)
  }
  function add(layer:Layer,g:T.BufferGeometry,weights:Weights,tint?:number){
    const p=g.attributes.position,n=p.count,v=new V()
    if(!g.index)g.setIndex([...Array(n).keys()])
    g.deleteAttribute('uv')
    if(tint!==undefined){
      const c=new T.Color(tint),colors=new Float32Array(n*3)
      for(let i=0;i<n;i++)c.toArray(colors,i*3)
      g.setAttribute('color',new T.BufferAttribute(colors,3))
    }
    g.setAttribute('rest',p.clone())
    const joints=new Uint16Array(n*4),share=new Float32Array(n*4)
    for(let i=0;i<n;i++){
      const list=typeof weights==='string'?[[weights,1]] as [string,number][]:weights(v.fromBufferAttribute(p,i))
      list.forEach(([name,w],k)=>{joints[i*4+k]=ids.get(name)!;share[i*4+k]=w})
    }
    g.setAttribute('skinIndex',new T.BufferAttribute(joints,4))
    g.setAttribute('skinWeight',new T.BufferAttribute(share,4))
    g.applyMatrix4(rest)
    const list=layer===bones?parts.bone:parts.organ,last=list.at(-1),start=last?last.start+last.count:0
    if(last?.name===tag)last.count+=n;else list.push({name:tag,start,count:n})
    layer.push(g)
  }
  const ivory=(p:T.Vector3)=>new T.Color(0xe3d3b2).lerp(new T.Color(0xa98a62),noise(p.x*70,p.y*70,p.z*70)*.55)
  const torso=(p:T.Vector3):[string,number][]=>{
    const names=['hips','spine','spine1','chest'],y=[1,1.09,1.2]
    const i=y.filter(h=>p.y>h).length
    if(i===3)return [['chest',1]]
    const w=T.MathUtils.smoothstep(p.y,y[i]-.05,y[i])*.5
    return [[names[i],1-w],[names[i+1],w]]
  }
  const curve=(points:number[][])=>new T.CatmullRomCurve3(points.map(p=>new V(...p)))
  const tube=(points:number[][],r:number,steps=24,sides=8)=>new T.TubeGeometry(curve(points),steps,r,sides)
  const mirror=(p:number[],s:number)=>[p[0]*s,p[1],p[2]]

  // Cranium, brow, cheekbones and upper jaw, hollowed for the brain.
  add(bones,sculpt((sx,y,z)=>{
    const x=abs(sx)
    let d=ball(x,y-1.7,z+.021,.0685,.0725,.0875)
    d=blend(d,ball(x,y-1.655,z-.032,.05,.045,.04),.03)
    d=blend(d,ball(x,y-1.607,z-.041,.028,.03,.034),.022)
    d=blend(d,rod(x,y,z,[.026,1.633,.071],[.061,1.638,.018],.0075,.006),.013)
    d=blend(d,rod(x,y,z,[.061,1.638,.018],[.066,1.645,-.02],.0055),.008)
    d=blend(d,rod(x,y,z,[.008,1.673,.075],[.043,1.672,.06],.0075,.007),.013)
    d=blend(d,rod(x,y,z,[.05,1.655,-.028],[.052,1.606,-.022],.014,.0065),.014)
    d=carve(d,ball(x-.0305,y-1.651,z-.074,.0185,.0165,.036),.006)
    d=carve(d,ball(x-.0045,y-1.62,z-.076,.0085,.0155,.026),.004)
    d=carve(d,ball(x-.083,y-1.648,z-.04,.022,.03,.027),.012)
    d=Math.max(d,-ball(x,y-1.702,z+.022,.062,.064,.081))
    d=Math.max(d,-rod(x,y,z,[0,1.65,-.03],[0,1.55,-.03],.017))
    return d+(noise(x*130,y*130,z*130)-.5)*.0009
  },[-.08,1.575,-.122],[.08,1.783,.1],.0026,p=>{
    const x=abs(p.x),socket=Math.min(ball(x-.0305,p.y-1.651,p.z-.05,.0185,.0165,.021),ball(x-.004,p.y-1.62,p.z-.056,.0095,.0165,.02))
    return ivory(p).multiplyScalar(.16+.84*T.MathUtils.smoothstep(socket,-.003,.004))
  }),'head')
  const jaw=(sx:number,y:number,z:number)=>{
    const x=abs(sx)
    let d=rod(x,y,z,[0,1.547,.069],[.02,1.551,.061],.0125,.0115)
    d=blend(d,rod(x,y,z,[.02,1.551,.061],[.047,1.573,.01],.0115,.0095),.01)
    d=blend(d,rod(x,y,z,[.047,1.573,.01],[.057,1.632,-.006],.0098,.0055),.012)
    return blend(d,ball(x,y-1.565,z-.054,.0245,.012,.016),.008)
  }
  tag='Jaw'
  add(bones,sculpt(jaw,[-.075,1.522,-.03],[.075,1.65,.095],.0026,ivory),'head')
  for(let i=-7;i<=7;i++)if(i)for(const low of [0,1]){
    const a=(i-Math.sign(i)*.5)*.21,r=low?.0265:.0285
    const tooth=new T.SphereGeometry(1,8,6).scale(.0032,.0066,.0028)
      .translate(Math.sin(a)*r,1.5785+(low?-.0054:.0054),.044+Math.cos(a)*r*1.08)
    add(bones,tooth,'head',0xefe6cf)
  }

  // Vertebral column.
  tag='Spine'
  const column=curve([[0,.955,-.062],[0,1.04,-.046],[0,1.14,-.058],[0,1.26,-.083],[0,1.38,-.082],[0,1.47,-.052],[0,1.592,-.03]])
  for(let i=0;i<24;i++){
    const p=column.getPointAt(i/23),t=column.getTangentAt(i/23),size=T.MathUtils.lerp(.0195,.0105,i/23)
    const turn=new T.Quaternion().setFromUnitVectors(new V(0,1,0),t),body=[
      new T.LatheGeometry([[.001,-.0105],[size,-.01],[size*.84,0],[size,.01],[.001,.0105]].map(([r,y])=>new T.Vector2(r,y)),14).toNonIndexed(),
      ...[-1,1].map(s=>new T.CapsuleGeometry(.0036,size*1.4,3,6).rotateZ(Math.PI/2-s*.3).translate(s*size*1.35,0,-size*.9).toNonIndexed()),
      new T.CapsuleGeometry(.0038,size*1.5,3,6).rotateX(.96).translate(0,-size*.42,-size*1.9).toNonIndexed()
    ]
    const part=mergeGeometries(body)!
    part.applyQuaternion(turn).translate(p.x,p.y,p.z)
    const name=p.y<1?'hips':p.y<1.09?'spine':p.y<1.2?'spine1':p.y<1.455?'chest':'neck'
    add(bones,part,name,i%2?0xdccaa6:0xd3bf98)
    if(i<23)add(bones,new T.CylinderGeometry(size*.88,size*.88,.006,12).applyQuaternion(turn).translate(...column.getPointAt((i+.5)/23).toArray()),name,0x9fb0ad)
  }

  // Twelve pairs of ribs, joined to the breastbone by cartilage.
  tag='Ribs'
  const widths=[.058,.083,.099,.109,.116,.12,.121,.12,.115,.107,.093,.076]
  for(const s of [-1,1])widths.forEach((w,i)=>{
    const y=1.437-i*.0252,drop=.035+i*.004,depth=Math.min(.082,.052+i*.007)
    const back=column.getPointAt(T.MathUtils.clamp((y-.955)/.637,0,1)).z
    const path=[[.012,y,back],[w*.55,y+.005,back-.03],[w*.92,y-drop*.3,-.062],[w,y-drop*.62,-.012]]
    if(i<10)path.push([w*.88,y-drop*.95,depth*.55])
    if(i<11)path.push([w*.66,y-drop*1.15,depth])
    const rib=new T.TubeGeometry(curve(path.map(p=>mirror(p,s))),34,.0053,8)
    const p=rib.attributes.position,n=rib.attributes.normal
    // Real ribs are flat ribbons. Widen each tube vertically.
    for(let k=0;k<p.count;k++)p.setY(k,p.getY(k)+n.getY(k)*.0024)
    add(bones,rib,'chest',i%2?0xe0cfab:0xd8c49c)
    add(bones,new T.SphereGeometry(.0062,8,6).translate(...mirror(path.at(-1)!,s) as [number,number,number]),'chest',0xd8c49c)
    if(i<10){
      const join=Math.max(1.262,y-drop*.9+(i>5?(i-5)*.014:0)),end=path.at(-1)!
      add(bones,tube([end,[w*.36,(end[1]+join)/2-.004,depth+.006],[.011,join,.079]].map(p=>mirror(p,s)),.0045,14,7),'chest',0xa9bab8)
    }
  })
  tag='Breastbone'
  add(bones,sculpt((x,y,z)=>{
    const d=blend(ball(x,y-1.404,z-.066,.026,.024,.009),ball(x,y-1.325,z-.079,.0165,.072,.0075),.012)
    return blend(d,ball(x,y-1.248,z-.082,.006,.022,.005),.008)
  },[-.034,1.215,.048],[.034,1.436,.096],.0035,ivory),'chest')
  tag='Shoulder'
  for(const s of [-1,1]){
    const S=s>0?'L':'R'
    add(bones,tube([[.017,1.421,.063],[.055,1.434,.066],[.105,1.45,.026],[.155,1.457,-.012]].map(p=>mirror(p,s)),.0066,24,8),'shoulder_'+S,0xdfcfac)
    add(bones,sculpt((sx,y,z)=>{
      const x=sx*s,back=z+.104-(x-.11)*.42
      const edge=Math.max((x-.147)+(1.42-y)*.36,.068-x+(y-1.3)*.09,y-1.43,1.275-y)
      let d=Math.max(edge,abs(back)-.0036)
      d=blend(d,rod(x,y,z,[.072,1.386,-.13],[.158,1.45,-.045],.0055,.0085),.01)
      return blend(d,ball(x-.158,y-1.432,z+.032,.0125,.019,.012),.012)
    },s>0?[.055,1.26,-.15]:[-.185,1.26,-.15],s>0?[.185,1.475,-.01]:[-.055,1.475,-.01],.0036,ivory),'shoulder_'+S)
  }

  tag='Pelvis'
  add(bones,sculpt((sx,y,z)=>{
    const x=abs(sx)
    const wing=Math.max(abs(ball(x,y-1.01,z+.006,.123,.112,.092))-.0052,y-1.045+x*x*2.2,z-.052+(y-.94)*.55,.912-y,.026-x)
    let d=blend(wing,rod(x,y,z,[0,1.0,-.081],[0,.905,-.094],.026,.008),.014)
    d=blend(d,ball(x-.081,y-.905,z+.004,.026,.028,.027),.014)
    d=blend(d,rod(x,y,z,[.075,.9,.014],[.008,.893,.056],.0105,.0125),.012)
    d=blend(d,rod(x,y,z,[.074,.888,-.02],[.05,.838,-.012],.0135,.0125),.012)
    d=blend(d,rod(x,y,z,[.05,.838,-.012],[.012,.882,.05],.008),.01)
    return carve(d,ball(x-.098,y-.9,z,.02),.004)
  },[-.142,.815,-.125],[.142,1.055,.09],.0044,ivory),'hips')

  // Limbs. The profile flares at both joints and narrows through the shaft.
  function long(a:T.Vector3,b:T.Vector3,shaft:number,top:number,base:number,bone:string,shift=new V()){
    const length=a.distanceTo(b),shape=[[0,-.012],[top*.75,-.009],[top,.008],[top*.82,.03],[shaft*1.16,.075],[shaft,length*.4],[shaft*1.04,length*.68],[shaft*1.2,length-.066],[base*.86,length-.028],[base,length-.008],[base*.7,length+.007],[0,length+.009]]
    const g=new T.LatheGeometry(new T.SplineCurve(shape.map(([r,y])=>new T.Vector2(r,y))).getPoints(34).map(p=>new T.Vector2(Math.max(0,p.x),p.y)),14)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),b.clone().sub(a).normalize())).translate(a.x+shift.x,a.y+shift.y,a.z+shift.z)
    add(bones,g,bone,0xdccba6)
  }
  for(const S of ['L','R']){
    const s=S==='L'?1:-1
    const shoulder=at('upperarm_'+S),elbow=at('forearm_'+S),wrist=at('hand_'+S)
    const hip=at('thigh_'+S),knee=at('calf_'+S),ankle=at('foot_'+S),toe=at('toe_'+S)
    tag='Upper arm'
    long(shoulder,elbow,.0098,.021,.02,'upperarm_'+S)
    tag='Forearm'
    long(elbow,wrist,.0062,.0105,.0125,'forearm_'+S,new V(0,.004,.013))
    long(elbow,wrist,.006,.0135,.0072,'forearm_'+S,new V(0,-.004,-.011))
    tag='Thigh bone'
    const outer=hip.clone().add(new V(.024*s,-.012,0))
    long(outer,knee,.0128,.023,.03,'thigh_'+S)
    add(bones,sculpt((x,y,z)=>blend(ball(x-.094*s,y-.901,z+.003,.0185),rod(x,y,z,[.094*s,.901,-.003],[outer.x,outer.y,outer.z],.0115,.015),.01),
      [.07*s-(s<0?.075:0),.85,-.045],[.07*s+(s>0?.075:0),.94,.045],.0045,ivory),'thigh_'+S)
    tag='Shin bone'
    long(knee,ankle,.0112,.028,.0175,'calf_'+S,new V(0,-.018,0))
    long(knee,ankle,.0052,.0095,.0105,'calf_'+S,new V(.027*s,-.03,-.014))
    add(bones,new T.SphereGeometry(1,14,10).scale(.0205,.0225,.0115).translate(knee.x,knee.y+.006,knee.z+.043),'calf_'+S,0xe2d3b1)
    tag='Foot'
    add(bones,sculpt((x,y,z)=>{
      const q=[ankle.x,.05,ankle.z],heel=ball(x-q[0],y-.038,z+.052,.0195,.022,.033)
      return blend(heel,ball(x-q[0]-.004*s,y-.056,z-.012,.022,.018,.04),.014)
    },[ankle.x-.034,.01,-.1],[ankle.x+.034,.09,.065],.0045,ivory),'foot_'+S)
    for(let i=0;i<5;i++){
      const u=(i-2)*.0125,start=[ankle.x+u*.8,.05,.03],end=[toe.x+u*1.24,.026,toe.z+.01-abs(i-1)*.006]
      add(bones,tube([start,[(start[0]+end[0])/2,.045,(start[2]+end[2])/2],end],.0052,8,7),'foot_'+S,0xdac7a0)
      add(bones,new T.CapsuleGeometry(.0048,.024,3,7).rotateX(Math.PI/2).translate(end[0],.022,end[2]+.022),'toe_'+S,0xe0cfab)
    }
    tag='Hand'
    for(const finger of ['thumb','index','middle','ring','pinky']){
      const joints=[1,2,3].map(i=>at(finger+'_0'+i+'_'+S)),from=wrist.clone().lerp(joints[0],.16)
      if(finger!=='thumb')add(bones,new T.TubeGeometry(new T.LineCurve3(from,joints[0]),4,.0041,7),'hand_'+S,0xdac7a0)
      joints.push(joints[2].clone().add(joints[2].clone().sub(joints[1]).multiplyScalar(.8)))
      for(let i=0;i<3;i++)add(bones,new T.TubeGeometry(new T.LineCurve3(joints[i],joints[i].clone().lerp(joints[i+1],.92)),3,.0038-.0005*i,7),finger+'_0'+(i+1)+'_'+S,0xe0cfab)
    }
    for(let i=0;i<8;i++)add(bones,new T.SphereGeometry(.0068,8,6).translate(...wrist.clone().add(new V(((i%4)-1.5)*.0085*s,(i%4-1.5)*.0085-(i>>2)*.011,((i%4)-1.5)*.009)).toArray()),'hand_'+S,0xd3bf98)
  }

  // Soft tissue. Low frequency noise breaks up colour, high frequency adds veins.
  const flesh=(a:number,b:number,scale=48,vein=0x5a0d10,amount=.5)=>(p:T.Vector3)=>{
    const c=new T.Color(a).lerp(new T.Color(b),T.MathUtils.smoothstep(noise(p.x*scale,p.y*scale,p.z*scale),.25,.78))
    const line=1-abs(noise(p.x*scale*1.7+7,p.y*scale*1.7,p.z*scale*1.7)-.5)*2
    return c.lerp(new T.Color(vein),T.MathUtils.smoothstep(line,.93,1)*amount)
  }
  tag='Brain'
  add(organs,sculpt((x,y,z)=>{
    let d=ball(x,y-1.704,z+.022,.0585,.0565,.077)
    const q=noise(x*52+noise(x*30,y*30,z*30)*3,y*52+noise(z*30,x*30,y*30)*3,z*52)
    d+=(1-Math.min(1,abs(q-.5)*7))*.0055
    d+=.012*Math.exp(-((x/.0032)**2))
    return blend(d,blend(ball(abs(x)-.022,y-1.653,z+.063,.026,.019,.024)+Math.sin(y*1500)*.0011,rod(x,y,z,[0,1.66,-.03],[0,1.585,-.034],.0125,.008),.01),.005)
  },[-.07,1.58,-.11],[.07,1.772,.066],.0024,flesh(0xd8a294,0xc4857b,34,0x8c2023,.75)),'head')
  tag='Lung'
  for(const s of [-1,1])add(organs,sculpt((sx,y,z)=>{
    const x=sx*s
    let d=ball(x-.058,y-1.315,z+.008-(y-1.3)*.1,.044+(1.36-y)*.1,.108,.064)
    d=Math.max(d,-ball(sx-.017,y-1.283,z-.032,.05,.055,.042))
    d=carve(d,ball(x-.05,y-1.185,z-.01,.075,.044,.08),.012)
    const cut=abs((y-1.3)+(z-.0)*.8)-.0012
    return Math.max(d,-Math.max(cut,-d-.007))+(noise(x*150,y*150,z*150)-.5)*.0012
  },s>0?[-.005,1.19,-.09]:[-.125,1.19,-.09],s>0?[.125,1.435,.075]:[.005,1.435,.075],.0038,flesh(0xd0928b,0xae5f5f,60,0x6b2a34,.55)),'chest')
  tag='Heart'
  add(organs,sculpt((x,y,z)=>{
    let d=rod(x,y,z,[.004,1.303,.018],[.041,1.248,.045],.0325,.0125)
    d=blend(d,rod(x,y,z,[-.012,1.296,.028],[.024,1.255,.05],.022,.012),.012)
    d=blend(d,ball(x+.022,y-1.315,z-.012,.019,.023,.019),.009)
    d=blend(d,ball(x-.026,y-1.328,z-.007,.017,.013,.016),.008)
    d=blend(d,rod(x,y,z,[.006,1.318,.032],[.02,1.358,.012],.0115,.01),.008)
    return d+(noise(x*90,y*90,z*90)-.5)*.0018
  },[-.052,1.225,-.024],[.066,1.378,.078],.0024,p=>{
    const fat=T.MathUtils.smoothstep(noise(p.x*150,p.y*110+4,p.z*150)*.6+noise(p.x*48,p.y*48,p.z*48)*.4,.56,.7)*T.MathUtils.smoothstep(p.y,1.255,1.32)
    return flesh(0x9c1f1f,0x6d0e12,70,0x3d060c,.8)(p).lerp(new T.Color(0xc99a62),fat*.6)
  }),'chest')
  tag='Liver'
  add(organs,sculpt((x,y,z)=>{
    const d=ball(x+.034-(y-1.17)*.4,y-1.172-x*.18,z-.012,.086,.045-Math.max(0,x)*.2,.062)
    return carve(d,ball(x+.02,y-1.112,z+.01,.08,.032,.06),.01)
  },[-.128,1.11,-.06],[.066,1.232,.086],.0036,flesh(0x74261c,0x4d140f,40,0x2b0809,.5)),torso)
  tag='Stomach'
  add(organs,sculpt((x,y,z)=>{
    let d=rod(x,y,z,[.034,1.196,-.014],[.068,1.158,.012],.021,.029)
    d=blend(d,rod(x,y,z,[.068,1.158,.012],[.026,1.118,.036],.029,.018),.02)
    return blend(d,rod(x,y,z,[.026,1.118,.036],[-.018,1.124,.026],.018,.0105),.01)
  },[-.034,1.085,-.045],[.106,1.225,.062],.0036,flesh(0xd49a86,0xb96a5e)),torso)
  tag='Kidney'
  for(const s of [-1,1])add(organs,sculpt((sx,y,z)=>carve(ball(sx*s-.052,y-1.108,z+.052,.0195,.034,.0165),ball(sx*s-.03,y-1.108,z+.05,.012,.014,.014),.008),
    [s*.05-.026,1.068,-.075],[s*.05+.026,1.148,-.03],.0034,flesh(0x7c2a20,0x5b1712)),torso)
  tag='Spleen'
  add(organs,sculpt((x,y,z)=>ball(x-.092,y-1.182,z+.045,.017,.034,.026),[.07,1.142,-.076],[.114,1.222,-.014],.004,flesh(0x5f1a2a,0x43101d)),torso)
  tag='Intestines'
  const coil:number[][]=[]
  for(let i=0;i<=150;i++){
    const t=i/150,y=1.08-t*.142,a=i*.78
    const w=.06*(1-.35*t)
    coil.push([Math.sin(a)*w+Math.sin(i*2.1)*.008,y+Math.cos(i*1.7)*.01,.018+Math.cos(a*.5+i)*.024+Math.sin(i*.9)*.012])
  }
  const gut=new T.TubeGeometry(curve(coil),760,.0098,9)
  const shade=flesh(0xd99c8a,0xbd7064,60,0x8a2b2c,.6),paint=(g:T.BufferGeometry,fn:(p:T.Vector3)=>T.Color)=>{
    const p=g.attributes.position,c=new Float32Array(p.count*3),v=new V()
    for(let i=0;i<p.count;i++)fn(v.fromBufferAttribute(p,i)).toArray(c,i*3)
    g.setAttribute('color',new T.BufferAttribute(c,3))
    return g
  }
  add(organs,paint(gut,shade),torso)
  const colon=new T.TubeGeometry(curve([[-.076,.955,.024],[-.084,1.02,.012],[-.08,1.094,.012],[-.03,1.088,.05],[.03,1.09,.05],[.08,1.1,.006],[.085,1.02,.006],[.076,.962,.012],[.02,.936,-.02]]),180,.0165,12)
  const cp=colon.attributes.position,cn=colon.attributes.normal
  for(let i=0;i<cp.count;i++){
    const bulge=abs(Math.sin(Math.floor(i/13)*.42))*.0052-.002
    cp.setXYZ(i,cp.getX(i)+cn.getX(i)*bulge,cp.getY(i)+cn.getY(i)*bulge,cp.getZ(i)+cn.getZ(i)*bulge)
  }
  add(organs,paint(colon,flesh(0xcf8d7b,0xb16355,45)),torso)
  tag='Windpipe'
  const wind=new T.TubeGeometry(curve([[0,1.565,.012],[0,1.47,-.006],[0,1.39,-.018],[0,1.355,-.022]]),90,.0092,12)
  add(organs,paint(wind,p=>new T.Color(Math.sin(p.y*1150)>0?0xd9c7b8:0xb98176)),p=>p.y>1.5?[['neck',1]]:p.y>1.42?[['neck',.4],['chest',.6]]:[['chest',1]])

  // Main arteries and veins.
  tag='Artery'
  const red=0x9b1218,blue=0x33466f
  const upper=(p:T.Vector3):[string,number][]=>p.y>1.56?[['head',1]]:p.y>1.46?[['neck',1]]:torso(p)
  add(organs,tube([[.012,1.33,.018],[.014,1.375,.012],[.006,1.396,-.014],[.012,1.375,-.045],[.012,1.28,-.058],[.008,1.15,-.034],[.004,1.03,-.024]],.0088,60,10),upper,red)
  add(organs,tube([[-.022,1.4,.012],[-.024,1.32,.006],[-.02,1.2,-.028],[-.013,1.1,-.032],[-.012,1.03,-.026]],.0085,50,10),upper,blue)
  for(const s of [-1,1]){
    const S=s>0?'L':'R',side=(list:number[][])=>list.map(p=>mirror(p,s)),off=(p:T.Vector3,z=0)=>[p.x*s-(z===.025||z===-.03?.012:0),p.y,p.z+z]
    add(organs,tube(side([[.006,1.392,.0],[.02,1.44,.004],[.028,1.51,.004],[.032,1.585,-.002],[.03,1.625,-.012]]),.0036,30,7),upper,red)
    add(organs,tube(side([[.018,1.405,.014],[.034,1.45,.012],[.039,1.52,.006],[.041,1.6,-.006]]),.0044,30,7),upper,blue)
    const shoulder=at('upperarm_'+S),elbow=at('forearm_'+S),wrist=at('hand_'+S)
    const hip=at('thigh_'+S),knee=at('calf_'+S),ankle=at('foot_'+S)
    for(const [c,d] of [[red,.017],[blue,.025]]){
      add(organs,tube(side([[.01,1.4,.002],[.075,1.425,d],off(shoulder,d)]),.0036,18,7),'chest',c)
      add(organs,tube(side([off(shoulder,d),off(shoulder.clone().lerp(elbow,.5),d),off(elbow,d)]),.0031,18,7),'upperarm_'+S,c)
      add(organs,tube(side([off(elbow,d),off(elbow.clone().lerp(wrist,.5),d*.9),off(wrist,d*.6)]),.0024,18,6),'forearm_'+S,c)
      add(organs,tube(side([[.004,1.035,-.024],[.04,.985,-.006],[.07,.93,d+.006]]),.0054,18,8),'hips',c)
      add(organs,tube(side([[.07,.93,d+.006],off(hip.clone().lerp(knee,.4),d),off(knee,-d*1.2)]),.0043,24,7),'thigh_'+S,c)
      add(organs,tube(side([off(knee,-d*1.2),off(knee.clone().lerp(ankle,.5),-d*.8),off(ankle,.005)]),.003,24,6),'calf_'+S,c)
    }
  }
  const join=(layer:Layer)=>{
    const g=mergeGeometries(layer)!
    for(const part of layer)part.dispose()
    return g
  }
  return {bone:join(bones),organ:join(organs),parts}
}
