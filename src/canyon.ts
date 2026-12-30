import * as T from 'three'
import {Model,pipe,oval,cube,lamp} from './model'
import {debris} from './debris'
import {skies} from './content'

const V=T.Vector3,dark=0x2b2a2b,ivory=0xe4d5bc,rust=0x8f4526,yellow=0xdb9a2c,steel=0x6d6a66
// Patrol centers and half-lengths. Everyone is 300 to 600 metres away.
const lanes=[
  [-64,305,5],[-22,312,6],[26,307,5],[70,316,6],
  [-86,384,6],[-40,391,6],[6,380,7],[50,394,6],[92,386,5],
  [-68,468,7],[-12,475,6],[44,467,7],
  [-34,558,7],[26,582,6]
]
// An open copper mine seen from the rim, 60 metres above the pit floor.
export function canyon(scene:T.Scene){
  let seed=911
  const rand=(a=1,b=0)=>{seed=seed*16807%2147483647;return b+(a-b)*seed/2147483647}
  const sky=new T.TextureLoader().load(skies[6])
  sky.colorSpace=T.SRGBColorSpace
  const panorama=new T.Mesh(new T.PlaneGeometry(3300,1100),new T.MeshBasicMaterial({map:sky,fog:false}))
  panorama.position.set(0,150,-1250)
  const sun=new T.DirectionalLight()
  sun.position.set(150,170,-360);sun.target.position.set(0,0,-450)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-190,right:190,top:150,bottom:-150,far:480})
  sun.shadow.normalBias=.12;sun.shadow.bias=-.0003
  scene.add(sun,sun.target,new T.HemisphereLight(0xfff1df,0xa5785a,1.45),panorama)

  const tile=document.createElement('canvas');tile.width=tile.height=512
  const ctx=tile.getContext('2d')!
  ctx.fillStyle='#eee';ctx.fillRect(0,0,512,512)
  for(let i=0;i<30000;i++){
    ctx.fillStyle=Math.random()>.45?'#3a20121c':'#ffffff55'
    ctx.fillRect(Math.random()*512,Math.random()*512,1+Math.random()*4,1+Math.random()*2)
  }
  for(let i=0;i<80;i++){
    const x=Math.random()*512,y=Math.random()*512,r=12+Math.random()*70,g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,'#4a261322');g.addColorStop(1,'#4a261300');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  const surface=(x:number,y:number)=>{
    const t=new T.CanvasTexture(tile);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=8;return t
  }
  const floor=new T.Mesh(new T.PlaneGeometry(760,1000),new T.MeshStandardMaterial({map:surface(64,84),color:0xc79064,roughness:.95}))
  floor.rotation.x=-Math.PI/2;floor.position.z=-480;floor.receiveShadow=true;scene.add(floor)

  const yard=new Model(),rock=new T.MeshStandardMaterial({map:surface(6,2),vertexColors:true,roughness:.95})
  const obstacles:T.Box3[]=[],box=yard.box.bind(yard)
  const solid=(x:number,z:number,w:number,h:number,d:number)=>obstacles.push(new T.Box3(new V(x-w/2,0,z-d/2),new V(x+w/2,h,z+d/2)))
  const strata=[0xb87447,0xa35f3a,0xc58658,0x94543a,0xb06d49]
  // The pit wall: benches cut into the rock, broken up by erosion.
  const wave=(x:number,z:number)=>Math.sin(x*.043+z*.021)*5+Math.sin(z*.067-x*.013)*3.4+Math.sin(x*.17+z*.131)*1.3
  const slope=(x:number,z:number)=>{
    const d=Math.max(Math.abs(x)-126,-z-642,0)+(Math.abs(x)>112||z<-630?wave(x,z):-9)
    if(d<=0)return 0
    const bench=Math.floor(d/22),f=(d-bench*22)/22
    return Math.min(5,bench+Math.min(1,f*2.6))*15+Math.sin(x*.4)*Math.sin(z*.37)*.8
  }
  const wall=new T.PlaneGeometry(560,680,140,170).rotateX(-Math.PI/2).translate(0,0,-450),wp=wall.attributes.position
  const tint=new T.Color(),colors:number[]=[]
  for(let i=0;i<wp.count;i++){
    const x=wp.getX(i)+rand(1.4,-1.4),z=wp.getZ(i)+rand(1.4,-1.4),h=slope(x,z)
    wp.setXYZ(i,x,h-.4,z)
    tint.setHex(strata[Math.floor(h/6.3+wave(z,x)*.05+9)%5]).lerp(new T.Color(0xba7c52),.45).multiplyScalar(rand(1.06,.9))
    colors.push(tint.r,tint.g,tint.b)
  }
  wall.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const cliffs=new T.Mesh(wall,new T.MeshStandardMaterial({map:surface(70,80),vertexColors:true,flatShading:true,roughness:.96}))
  cliffs.receiveShadow=true
  for(let i=0;i<150;i++){
    // Rubble gathers along the walls and leaves the patrols clear.
    const s=rand()<.5?-1:1,r=rand(3.4,.7)
    yard.part(s*rand(126,108),r*.25,-rand(650,270),r*2,r*1.3,r*1.7,strata[i%5],oval,rock)(0,rand(6))
  }
  // Haul roads between the working levels.
  const road=(z:number,w:number)=>{
    box(0,.03,z,262,.05,w,0x9d7352)
    for(const k of [-1.6,1.6])box(0,.07,z+k,262,.03,.9,0x7f5a40)
  }
  road(-345,9);road(-430,11);road(-515,9)
  function cabin(x:number,z:number,color:number){
    box(x,1.35,z,12,2.7,3,color);box(x,2.78,z,12.4,.16,3.4,ivory);solid(x,z,12,2.7,3)
    for(const k of [-4,-1.4,3.6])box(x+k,1.6,z+1.52,1.3,.9,.05,0x35454d)
    box(x+1.2,1.05,z+1.52,.95,2,.05,dark)
    box(x-4.6,3.2,z,1.4,.7,1.1,steel)
  }
  function crate(x:number,z:number,h:number){
    box(x,h/2,z,1.4,h,1.4,0x916b43);solid(x,z,1.4,h,1.4)
    for(const y of [.08,h-.08])box(x,y,z,1.46,.13,1.46,0xb18a5b)
  }
  function drums(x:number,z:number){
    for(let i=0;i<4;i++)for(let k=0;k<2;k++)box(x+i*.75-1.1,.48,z+k*.72,.66,.96,.66,(i+k)%3?rust:0x3d5a63,pipe)
    solid(x,z+.3,3,.96,1.4)
  }
  function pipes(x:number,z:number){
    for(let row=0;row<3;row++)for(let i=0;i<5-row;i++)yard.part(x,.42+row*.7,z+(i-(4-row)/2)*.82,.78,9,.78,row%2?0x8b867f:steel,pipe)(0,0,Math.PI/2)
    solid(x,z,9,2.1,4)
  }
  function truck(x:number,z:number,parent=yard){
    const part=parent.box.bind(parent)
    part(x,1.5,z,8.4,.7,3.6,yellow);part(x-1,3.1,z,6,2.5,4.2,yellow);part(x+1.6,4.5,z,3.4,.3,4.3,yellow)
    part(x+3.3,2.7,z,1.9,2,3.4,0xc88822);part(x+4.28,3.1,z,.06,.9,2.8,0x23343c)
    part(x-1,4.3,z,5.6,.5,3.7,0x81573c)
    for(const [dx,s] of [[-2.6,-1],[-2.6,1],[2.9,-1],[2.9,1]])parent.part(x+dx,1.15,z+s*1.75,2.3,1.1,2.3,0x1c1b1b,pipe)(Math.PI/2)
    for(const s of [-1,1])part(x+4.3,1.6,z+s*1.2,.06,.3,.5,0xffedb8,cube,lamp)
  }
  // Rows stand just beyond each patrol, so people have somewhere to run.
  cabin(-52,-321,0x4d6a70);cabin(38,-323,0xb9b09c);crate(-30,-323,1.7);crate(-28.3,-323.4,1.1);drums(-6,-322);pipes(12,-326);truck(84,-329);solid(84,-329,8.4,4.6,4.2)
  cabin(-98,-399,0xa7503a);pipes(-66,-402);drums(-48,-402);crate(-27,-401,1.9);truck(-10,-404);solid(-10,-404,8.4,4.6,4.2);cabin(22,-397,0xc9bfa6);crate(38,-405,1.5);pipes(64,-406);cabin(100,-401,0x4d6a70)
  drums(-88,-482);cabin(-60,-486,0xb9b09c);crate(-34,-487,1.8);crate(-32.4,-487,1.2);pipes(-14,-490);truck(12,-489);solid(12,-489,8.4,4.6,4.2);cabin(42,-484,0xa7503a);drums(60,-482)
  cabin(-44,-575,0x4d6a70);pipes(-20,-577);drums(-2,-590);crate(8,-596,1.8);cabin(30,-598,0xb9b09c);crate(44,-594,1.4)
  // Crusher, stockpiles and tanks sit to the sides, clear of the sightlines.
  const cone=new T.ConeGeometry(.5,1,28)
  for(const [x,z,r,h] of [[-104,-545,30,13],[104,-470,26,11],[106,-560,34,15],[-106,-440,22,9]])box(x,h/2,z,r,h,r,strata[(r/2|0)%5],cone,rock)
  box(78,7,-528,11,14,10,0x9c968a);box(78,14.3,-528,12,.5,11,steel);box(78,16,-528,5,3,5,0x7d776d)
  yard.beam([78,13,-528],[104,12,-472],1.6,steel);yard.beam([78,15.2,-528],[106,16,-560],1.6,steel)
  for(const [x,z] of [[92,-499],[93,-545]])for(const s of [-1,1])yard.beam([x+s*1.6,0,z],[x,12.5,z],.35,dark)
  for(let i=0;i<3;i++){
    const x=-96+i*12,z=-622
    box(x,5,z,10,10,10,0xd6cbb3,pipe);box(x,10.2,z,10.3,.4,10.3,steel,pipe);box(x,3,z,10.1,.3,10.1,rust,pipe)
  }
  for(const x of [-74,-6,60])for(const z of [-338,-422,-506]){
    box(x,4,z,.18,8,.18,dark);box(x,8,z,1.7,.14,.3,dark)
    box(x,7.88,z+.05,1.5,.12,.26,0xffe2ae,cube,lamp)
  }
  scene.add(yard.bake())
  yard.add(cliffs)
  // Windsocks let the shooter read the breeze all the way to the target.
  const socks=[[-12,-332],[36,-414],[-52,-498],[4,-566]].map(([x,z])=>{
    const mast=new Model(),sock=new Model()
    mast.box(0,3.5,0,.14,7,.14,ivory,pipe);mast.position.set(x,0,z)
    for(let i=0;i<5;i++)sock.part(.5+i*.72,0,0,.95-i*.12,.74,.95-i*.12,i%2?0xf4ead7:0xe8551f,pipe)(0,0,Math.PI/2)
    sock.position.y=6.7;mast.add(sock.bake(false));scene.add(mast.bake(false))
    return sock
  })
  const hauler=new Model();truck(0,0,hauler);scene.add(hauler.bake(false))
  const {burst,dust}=debris(scene,0xd8a679)
  return {sky,yard,obstacles,cover:[yard,hauler] as T.Object3D[],burst,dust,lanes,traffic:[430],long:true,
    breeze(x:number,z:number){
      const speed=Math.hypot(x,z)
      socks.forEach((s,i)=>{
        s.rotation.set(0,Math.atan2(-z,x)+Math.sin(performance.now()*.002+i*2)*.12,-1.35*Math.exp(-speed*.42),'YXZ')
      })
    },
    update(t:number){hauler.position.set((t*6+40)%250-125,0,-430)}
  }
}
