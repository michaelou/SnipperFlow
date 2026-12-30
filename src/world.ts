import * as T from 'three'
import {Model,pipe,oval,cube,lamp} from './model'
import {harbor} from './harbor'
import {canyon} from './canyon'
import {debris} from './debris'
import {skies,storm,type Contract} from './content'

const V=T.Vector3, dark=0x252f39, ivory=0xe6dcc6
function district(scene:T.Scene,id:number){
  const sky=new T.TextureLoader().load(skies[id])
  sky.colorSpace=T.SRGBColorSpace
  const panorama=new T.Mesh(new T.PlaneGeometry(1152,384),new T.MeshBasicMaterial({map:sky,fog:false}))
  panorama.position.set(0,id===5?4:id===2?18:43,-450)
  const sun=new T.DirectionalLight()
  sun.position.set(52,68,-147);sun.target.position.set(0,0,-85)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-85,right:85,top:60,bottom:-60,far:240})
  sun.shadow.normalBias=.035;sun.shadow.bias=-.0002
  scene.add(sun,sun.target,new T.HemisphereLight(0xfffaff,0x939aad,1.58),panorama)
  const yard=new Model(),box=yard.box.bind(yard),obstacles:T.Box3[]=[]
  const city=id===1,desert=id===2,ice=id===3,neon=id===4,island=id===5
  const facade=[0,0xaeaaa2,0xbc905e,0x684d40,0x29304c,0xfff6dc][id]
  const ground=[0,0x938e88,0xe1b478,0xc3d3de,0x414458,0xddcdb3][id]
  const glass=neon?0x152438:island?0x457a80:0x374957
  const cone=new T.ConeGeometry(.5,1,12)
  // Tile the plaza with grain and joints that hold up in the scope.
  const tile=document.createElement('canvas')
  tile.width=tile.height=512
  const ctx=tile.getContext('2d')!
  ctx.fillStyle='#eee';ctx.fillRect(0,0,512,512)
  for(let i=0;i<32000;i++){
    ctx.fillStyle=Math.random()>.4?'#31222118':'#ffffff65'
    ctx.fillRect(Math.random()*512,Math.random()*512,Math.random()*4,Math.random()*3)
  }
  for(let i=0;i<94;i++){
    const x=Math.random()*512,y=Math.random()*512,r=10+Math.random()*73
    const stain=ctx.createRadialGradient(x,y,0,x,y,r)
    stain.addColorStop(0,'#2c201922');stain.addColorStop(1,'#2c201900')
    ctx.fillStyle=stain;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  if(!desert&&!ice){
    ctx.strokeStyle='#31262780';ctx.strokeRect(0,0,512,512)
    ctx.strokeRect(0,0,256,256);ctx.strokeRect(256,256,256,256)
  }
  const texture=new T.CanvasTexture(tile)
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(28,20);texture.anisotropy=8
  const plane=new T.Mesh(new T.PlaneGeometry(168,120),new T.MeshStandardMaterial({map:texture,color:ground,roughness:neon?.24:.87}))
  plane.rotation.x=-Math.PI/2;plane.position.z=-86;plane.receiveShadow=true;scene.add(plane)
  const shade=new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false,color:0x10131b})
  const shadow=new Model(),disc=new T.CircleGeometry(.5,16).rotateX(-Math.PI/2)
  const contact=(x:number,z:number,w:number,d:number)=>shadow.box(x,.044,z,w,1,d,0xffffff,disc,shade)
  const cladding=new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.7})
  const walls=new T.CanvasTexture(tile)
  walls.wrapS=walls.wrapT=T.RepeatWrapping;walls.repeat.set(3,2)
  cladding.map=walls
  function tree(x:number,z:number,h:number){
    contact(x,z,h*.67,h*.48)
    box(x,h/2,z,.36,h,.36,0x614738,pipe)
    if(ice){
      for(let j=0;j<11;j++){
        const w=h*(.41-j*.032),y=h*(.29+j*.073)
        box(x,y,z,w,h*.33,w,0x1e3333,cone)
        for(let k=0;k<6;k++){
          const a=k*1.047+j*1.7,r=w*(.22+Math.random()*.09)
          const bx=x+Math.sin(a)*r,bz=z+Math.cos(a)*r
          yard.part(bx,y,bz,r*.9,.32,r*2.35,0x21413f,oval)(.47,a)
          yard.part(bx,y+.16,bz,r*.83,.2,r*2.26,0xdbe2ed,oval)(.43,a)
        }
      }
    }else if(island||desert){
      for(let j=0;j<13;j++){
        const a=j*2.4,r=h*.25
        yard.part(x+Math.sin(a)*r,h+.35-j*.06,z+Math.cos(a)*r,.78,.28,r*2.5,j%2?0x708735:0x416338,oval)(j*.067-.23,a)
        yard.beam([x,h,z],[x+Math.sin(a)*r*1.8,h+.5-j*.1,z+Math.cos(a)*r*1.8],.07,0x718147)
      }
    }else for(let j=0;j<32;j++){
      const r=Math.random()*2.2
      box(x+Math.sin(j)*r,h-Math.random()*2.25,z+Math.cos(j)*r,1.9,1.76,1.6,[0x617141,0x42543a,0x36472a][j%3],oval)
    }
  }
  function building(x:number,z:number,floors:number){
    const h=floors*3.6
    box(x,h/2,z,15.7,h,10,facade,cube,cladding)
    for(const s of [-1,1]){
      box(x+7.61*s,h/2,z+5.1,.23,h,.19,ivory)
      for(let j=0;j<floors;j++)for(let k=-2;k<=2;k++)
        box(x+s*7.85,1.88+j*3.6,z+k*1.9,.15,2.25,1.54,glass)
    }
    if(!ice){
      box(x-3,h+1,z,4,1.8,3.5,dark)
      for(let k=0;k<8;k++)box(x-3,h+.62+k*.15,z+1.77,3.9,.06,.04,0x889399)
      box(x+3.1,h+1.8,z,.093,3.6,.12,dark)
      box(x+3.1,h+3.57,z,.16,.17,.16,0xff8844,cube,lamp)
    }
    box(x,h+.23,z,16.3,.46,10.6,ice?0xf7fbff:ivory)
    for(let i=0;i<floors;i++){
      const y=i*3.6+1.85
      for(let j=-3;j<=3;j++){
        box(x+j*2.1,y,z+5.03,desert?1.1:1.9,desert?1.38:2.5,.12,glass)
        if(city||neon||island){
          box(x+j*2.1,y,z+5.1,.043,2.5,.04,0x94a1a1)
          box(x+j*2.1,y+.69,z+5.1,1.9,.06,.04,0x849498)
          if(!i)box(x+j*2.1,y+.11,z+5.37,2,.1,.76,facade)
        }
        if((j+2*i+Math.round(x))%4===0)box(x+j*2.1,y+.75,z+5.11,1,.12,.02,0xffd69b,cube,lamp)
      }
      box(x,y+1.57,z+5.22,15.8,.22,island?3:.82,ice?ivory:facade)
      if(neon)box(x,y+1.5,z+5.64,15.8,.08,.05,i%2?0x16e9ff:0xff1a94,cube,lamp)
    }
    if(ice)for(const s of [-1,1])yard.part(x+s*4,h+1.62,z,9.4,.46,11.4,0xe3edf5)(0,0,-s*.4)
    if(desert){
      box(x,h+1.2,z,3.3,2.4,3.3,0x635749,pipe)
      for(let i=0;i<3;i++)box(x,h+.45+i*.82,z,3.4,.08,3.4,dark,pipe)
      box(x-6,h+3,z,.1,6,.1,dark)
    }
    if(island)for(const s of [-1,1])box(x+s*7,h/2,z+6,.45,h,.45,ivory)
  }
  for(const s of [-1,1]){
    for(let j=0;j<5;j++)building(s*(42+6*j),-56-j*16,city?5+j:neon?4+j%3:island?2:1+j%2)
    for(let j=0;j<3;j++)building(s*(23+17*j),-132,city?3+j:neon?2+j:1+j%2)
    for(let j=0;j<(ice?13:7);j++)tree(s*(15+Math.random()*55),-119-Math.random()*7,4+Math.random()*8)
    for(let j=0;j<4;j++)tree(s*(29+6*j),-53-j*14,6+j%3)
  }
  for(const z of [-49,-73,-98]){
    if(island){
      box(0,.026,z,33,.04,5,0x38b7bd)
      for(const s of [-1,1])box(0,.09,z+s*2.56,33,.17,.22,ivory)
      for(let i=0;i<95;i++)box(Math.random()*32-16,.05,z+Math.random()*4.8-2.4,1.3,.01,.04,0x9fe5e6)
    }else{
      box(0,.013,z,108,.02,7,desert?0xaa8159:ice?0x8899a6:neon?0x232138:0x46474b)
      for(let i=-12;i<=12;i++)box(i*4,.03,z,1.95,.013,.1,ivory)
      for(const s of [-1,1])box(0,.07,z+s*3.5,110,.14,.24,ground)
    }
    for(const x of [-35,-24,-10,10,24,35]){
      contact(x,z-4.8,5.1,1.92)
      box(x,.39,z-4.9,3.4,.78,1.2,facade)
      obstacles.push(new T.Box3(new V(x-1.7,0,z-5.5),new V(x+1.7,.79,z-4.3)))
      if(desert)for(let k=-2;k<=2;k++)box(x+k*.66,.93,z-4.9,.8,.42,1.1,0xa08c63,oval)
      else if(ice)box(x,.84,z-4.9,3.53,.14,1.29,ivory)
      else for(let j=-3;j<=3;j++)box(x+j*.43,.93,z-4.9,.94,.71,.99,0x49643d,oval)
    }
    // Side streets, parking bays and crosswalks.
    if(city||neon){
      for(const x of [-23,6,29]){
        for(let n=-4;n<=4;n++)box(x,.038,z+n*.72,3.4,.01,.28,0xbfb9ad)
        for(const s of [-1,1])box(x+s*2.22,.04,z,.2,.01,6.6,ivory)
      }
      for(let x=-42;x<=40;x+=3.2)box(x,.032,z+6,.084,.013,4,ivory)
    }
    if(city||neon)for(const s of [-1,1]){
      const x=19*s
      box(x,2.6,z,.13,5.2,.13,dark,pipe)
      box(x,5.25,z,2,.15,.4,dark)
      box(x,5.14,z,1.9,.13,.41,neon?(s===1?0x4afaff:0xff399a):0xffe6bc,cube,lamp)
      if(neon){
        const light=new T.PointLight(s===1?0x00eeff:0xff0080,90,17)
        light.position.set(x,3,z);scene.add(light)
      }
    }
  }
  const gondola=new Model()
  if(ice){
    for(const s of [-1,1])yard.beam([-101,33+s*.32,-145],[101,10+s*.32,-145],.071,dark)
    gondola.box(0,-1.42,0,.15,3,.14,dark)
    gondola.box(0,-3.3,0,4.65,2.46,2.2,0xa42c24)
    gondola.box(0,-3,0,4.7,1.29,2.25,glass)
    gondola.box(0,-2.03,0,4.92,.17,2.41,ivory)
    for(let i=-1;i<=1;i++)gondola.box(i*1.4,-3,1.14,.11,1.32,.08,dark)
    scene.add(gondola.bake(false))
  }
  if(desert||ice)for(const x of [-12,12]){
    for(const s of [-1,1])box(x+s*1.6,4,-121,.25,8,.25,dark)
    for(let j=0;j<3;j++)for(const s of [-1,1])yard.beam([x+s*1.6,j*2.6,-121],[x-s*1.6,j*2.6+2.6,-121],.14,dark)
    box(x,8.6,-121,5,2.4,4,facade);box(x,9,-121,5.1,.94,4.1,glass)
    box(x,10,-121,5.8,.4,4.9,ivory)
  }
  // Low pieces of scenery break up the patrol routes without closing off the sightlines.
  const layout=city?[-29,-15,2,32]:neon?[-39,-17,-5,9,24]:desert?[-23,-4,17,36]:ice?[-30,8,29]:[-21,3,28]
  for(const z of [-65,-94,-115])for(const offset of layout){
    const x=offset+Math.sin(z+offset)*4
    contact(x,z,6,3)
    if(city||neon){
      const paint=neon?0x1d2534:[0x57595c,0x962d23,0xe2d6c6,0xc18933][Math.floor(Math.random()*4)]
      box(x,.6,z,4.73,.8,1.88,paint)
      box(x-.18,1.16,z,2.8,.61,1.7,0x182531)
      box(x-.18,1.51,z,2.74,.11,1.73,paint)
      for(const s of [-1,1]){
        yard.part(x+s*1.47,.37,z,.78,1.97,.78,0x151719,pipe)(Math.PI/2)
        yard.part(x+s*1.47,.37,z,.46,1.99,.46,0x858984,pipe)(Math.PI/2)
        box(x-.23,1.2,z+s*.85,.13,.54,.04,paint)
        yard.part(x+s*1.67-.18,1.23,z,.67,.06,1.7,0x243546)(0,0,-s*.75)
        box(x+2.38,.71,z+s*.63,.06,.24,.47,0xffd791,cube,lamp)
      }
    }else if(island){
      for(const s of [-1,1]){
        box(x+s*1.35,.27,z,1.1,.41,2.4,ivory)
        yard.part(x+s*1.35,.64,z-.79,1.13,.14,1.27,0xd5a06e)(.73)
      }
      box(x,1.07,z,.087,2.14,.087,0x674535,pipe)
      box(x,2.18,z,3.92,.71,3.92,0xffead1,cone)
    }else if(desert){
      for(let n=0;n<3;n++){
        const bx=x+n-1
        box(bx,.65,z,.96,1.28,.96,0x7f4e33,pipe)
        for(const h of [.11,.43,.83,1.19])box(bx,h,z,1,.055,1,dark,pipe)
      }
      for(const s of [-1,1])box(x+s*2,.61,z,1.2,1.22,1.34,0x776747,cube,cladding)
    }else{
      for(let k=0;k<8;k++)box(x+Math.random()*5-2.5,.05,z+Math.random()*1.5,2.9,.81+Math.random(),2.3,0xe0e7f2,oval)
      box(x,.89,z,.08,1.78,.08,0xff4a17,pipe)
      box(x,1.49,z,.64,.26,.12,0xff5029)
    }
  }
  if(neon||city){
    for(const s of [-1,1])for(const z of [-109,-81,-59]){
      const x=s*(Math.abs(z)*.46)
      box(x,2.3,z,.21,4.6,.22,dark)
      box(x,4.6,z,5.3,2.1,.33,dark)
      const glow=neon?0xee2886:0xd9ab63
      for(const y of [3.69,5.5])box(x,y,z+.17,5,.06,.06,glow,cube,lamp)
      for(let i=-1;i<=1;i++)for(const t of [-1,1])
        yard.part(x+i*.93,4.6+t*.36,z+.22,1,.15,.08,glow,cube,lamp)(0,0,-t*.77)
    }
  }
  if(desert)for(let k=0;k<135;k++){
    const x=Math.random()*95-47,z=-54-Math.random()*60
    box(x,.02,z,.34+Math.random(),.09+Math.random()*.31,.53,0xab8058,oval)
  }
  scene.add(shadow.bake(false))
  const car=new Model()
  car.box(0,.65,0,4.9,.81,2,city?0xe4a338:facade)
  car.box(0,1.32,0,2.8,.64,1.8,glass)
  car.box(0,1.68,0,2.84,.12,1.89,ivory)
  for(const s of [-1,1]){
    car.part(s*1.58,.44,0,.84,2.1,.84,dark,pipe)(Math.PI/2)
    car.box(2.46,.78,s*.71,.04,.22,.46,0xffefbf,cube,lamp)
  }
  scene.add(yard.bake(),car.bake(false))
  const {burst,dust}=debris(scene,ivory)
  return {sky,yard,obstacles,cover:[yard,car] as T.Object3D[],traffic:island?[]:[73],burst,dust,
    update(t:number){
      car.position.set(island?200:(t*5+12)%110-55,0,-73)
      if(ice){
        const x=(t*4+75)%202-101
        gondola.position.set(x,21.5-x*23/202,-145)
      }
    }
  }
}
function halo(){
  const c=document.createElement('canvas');c.width=c.height=128
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(64,64,2,64,64,64)
  g.addColorStop(0,'#fff');g.addColorStop(.5,'#fff7');g.addColorStop(1,'#fff0')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}
type Place={sky:T.Texture,yard:Model,obstacles:T.Box3[],cover:T.Object3D[],traffic:number[],burst(p:T.Vector3,size?:number):void,dust(dt:number):void,
  update(t:number):void,lanes?:number[][],long?:boolean,breeze?(x:number,z:number):void}
export function world(scene:T.Scene,c:Contract,quality:number){
  const long=c.map===6,base:Place=long?canyon(scene):c.map?district(scene,c.map):harbor(scene)
  const climate=c.weather,rain=climate===2,snow=climate===4
  const tint=[0xffffff,0xffc28e,0xa0b0d7,0xcddef5,0xc4d3ff,0x596da0][climate]
  const skyColor=[0xb7cfe0,0xfcb689,0x526581,0xc5cfd7,0xc5d5e8,0x131e3b][climate]
  scene.background=new T.Color(skyColor)
  scene.fog=new T.FogExp2(skyColor,[.0021,.0026,.0048,.009,.0054,.003][climate]*(long?.2:1))
  const sun=scene.children.find(o=>o instanceof T.DirectionalLight) as T.DirectionalLight
  const size=[512,1024,2048,4096][quality]
  sun.shadow.mapSize.set(size,size);sun.color.setHex(tint)
  sun.intensity=[2.5,3.45,1.25,1.35,1.86,1.9][climate]
  if(c.map===4)sun.intensity*=.6
  scene.traverse(o=>{
    if(o instanceof T.HemisphereLight&&climate===5)o.intensity=.55
    if(o instanceof T.Mesh&&o.material.map===base.sky){
      o.material.color.setHex(tint)
      if(climate===3){o.material.transparent=true;o.material.opacity=.26}
    }
  })
  const power=sun.intensity
  const count=(rain||snow)?1200*(quality+1):0
  const stride=rain?6:3
  const particles=new Float32Array(count*stride),geometry=new T.BufferGeometry()
  for(let i=0;i<count;i++){
    const x=Math.random()*112-56,y=Math.random()*34,z=-Math.random()*116-10
    particles.set([x,y,z],i*stride)
    if(rain)particles.set([x+.081,y+.62,z],i*stride+3)
  }
  geometry.setAttribute('position',new T.BufferAttribute(particles,3))
  const drops=rain?new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xc2e3ff,opacity:.28,transparent:true,depthWrite:false})):
    new T.Points(geometry,new T.PointsMaterial({size:.146,opacity:.83,transparent:true,depthWrite:false}))
  drops.position.y=long?40:0
  if(count)scene.add(drops)
  const frames=new Model(),front=long?-333:-46
  const props:T.Mesh[]=[]
  function prop(x:number,y:number,z:number,kind:string,shape:T.BufferGeometry,color:number){
    const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({color}))
    mesh.name=kind;mesh.position.set(x,y,z);scene.add(mesh);props.push(mesh)
    return mesh
  }
  if(c.range){
    for(let i=0;i<10;i++){
      // The long range sets one plate every 33 metres out to 600.
      const p=long?prop([-22,30,-58,8,80,-34,24,-6,40,-20][i],1.5,-plates[i],'Plate',new T.CircleGeometry(.8,48),0xff6327):
        prop((i%5-2)*(i<5?9:13),2,i<5?-50:-81,'Plate',new T.CircleGeometry(1.34,48),0xff6327)
      if(long)p.scale.z=4
      for(const r of long?[.58,.39,.17]:[.97,.66,.29]){
        const ring=new T.Mesh(new T.CircleGeometry(r,48),new T.MeshBasicMaterial({color:r===.66||r===.39?0x1d2124:ivory}))
        ring.position.z=(1-r)*.05;p.add(ring)
      }
    }
  }else for(const x of [-17,0,17]){
    for(const s of [-1,1]){
      frames.box(x+1.46*s,1.31,front,.14,2.62,.21,dark)
      frames.box(x,1.19+1.16*s,front,3,.12,.19,dark)
    }
    frames.box(x,2.7,front,3.41,.2,.84,dark)

    prop(x,1.15,front,'Window',new T.BoxGeometry(2.8,2.3,.08),0x5d8796)
    prop(x,2.5,front,'Light',new T.BoxGeometry(1.35,.24,.25),0xffefba)
    prop(x+2,.36,front,'Bottle',new T.LatheGeometry([[0,-.36],[.18,-.36],[.18,.16],[.075,.26],[.075,.49],[0,.49]].map(([r,y])=>new T.Vector2(r,y))),0x2d6839)
  }
  // Work lamps at night. Whoever stands in one of these pools can be seen.
  const lamps:{prop:T.Mesh,light:T.PointLight,pool:T.Mesh}[]=[]
  if(climate===5&&!c.range)for(const [x,z] of long?[[-44,-316],[4,-318],[48,-320],[-62,-392],[-16,-396],[30,-394],[-40,-474],[20,-478]]:[[-27,-61],[1,-63],[27,-61],[-25,-90],[4,-91],[26,-89],[-14,-113],[16,-113]]){
    const reach=long?17:12
    frames.box(x,3.1,z-.5,.16,6.2,.16,dark,pipe);frames.box(x,6.35,z-.1,1.5,.14,.9,dark)
    const bulb=prop(x,6.1,z,'Lamp',new T.BoxGeometry(1.3,.34,.6),0xffe9b8)
    const light=new T.PointLight(0xffd79a,long?420:230,reach*2),pool=new T.Mesh(new T.CircleGeometry(reach,40),
      new T.MeshBasicMaterial({map:halo(),color:0xffc878,transparent:true,opacity:.3,blending:T.AdditiveBlending,depthWrite:false,fog:false}))
    light.position.set(x,5.6,z+.4);pool.rotation.x=-Math.PI/2;pool.position.set(x,.06,z)
    scene.add(light,pool);lamps.push({prop:bulb,light,pool})
  }
  if(!c.range)scene.add(frames.bake())
  let prev=0
  function smash(mesh:T.Mesh){
    props.splice(props.indexOf(mesh),1);mesh.visible=false
    const lamp=lamps.find(l=>l.prop===mesh)
    if(lamp){lamp.light.intensity=0;lamp.pool.visible=false}
  }
  const lit=(p:T.Vector3)=>lamps.some(({pool})=>pool.visible&&Math.hypot(p.x-pool.position.x,p.z-pool.position.z)<(long?17:12))
  return {...base,props,smash,lit,update(t:number){
    base.update(t)
    const dt=Math.min(.1,t-prev);prev=t
    if(rain)sun.intensity=t%storm>storm-.22?6:power
    if(count){
      for(let i=0;i<particles.length;i+=stride){
        particles[i+1]=(particles[i+1]+34-dt*(rain?24:2.6))%34
        if(rain)particles[i+4]=particles[i+1]+.62
      }
      geometry.attributes.position.needsUpdate=true
      drops.position.x=Math.sin(t*.6)*(rain?1:3)
    }
  }}
}
// Horizontal distance to each plate on the long range.
export const plates=[300,334,366,372,412,446,462,502,548,596]
export function dispose(root:T.Object3D){
  root.traverse(o=>{
    if(o instanceof T.DirectionalLight)o.shadow.dispose()
    if(o instanceof T.Mesh||o instanceof T.Sprite||o instanceof T.Points||o instanceof T.LineSegments){
      o.geometry.dispose()
      for(const mat of [o.material].flat()){
        mat.map?.dispose();mat.dispose()
      }
    }
  })
}
