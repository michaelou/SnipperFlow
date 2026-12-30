import {identities,bounties,classes} from './content'
import * as T from 'three'
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Model} from './model'
import {Fall} from './fall'

const callSigns=[...identities,'Crew 04','Crew 07','Crew 11','Crew 12']
const V=T.Vector3
export const lanes=[
  [-22,59,3],[-8,60,4],[9,58,4],[22,59,3],
  [-34,85,4],[-16,88,5],[-5,85,3],[13,87,5],[33,86,5],
  [-38,111,6],[-20,112,5],[4,110,4],[22,110,4],[39,110,5]
]

export function loadPeople(){
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./walker.glb')
}

// Tint fabric by the bones influencing it, retaining the original skin and denim textures.
function uniform(mesh:T.SkinnedMesh,role:number){
  const g=mesh.geometry.clone(),joints=g.attributes.skinIndex,weights=g.attributes.skinWeight
  const colors=new T.BufferAttribute(new Float32Array(joints.count*3),3)
  const coat=new T.Color([0x8b925a,0x7191a9,0xc55833,0xffefd6,0x56545a,0xff8a16][role])
  const denim=new T.Color(role===5?0xffffff:0x716955)
  const tint=new T.Color(),white=new T.Color()
  for(let i=0;i<joints.count;i++){
    let top=0,bottom=0
    for(let k=0;k<4;k++){
      const bone=mesh.skeleton.bones[joints.getComponent(i,k)].name
      if(/spine|chest|arm|shoulder/.test(bone))top+=weights.getComponent(i,k)
      if(/hips|thigh|calf|foot|toe/.test(bone))bottom+=weights.getComponent(i,k)
    }
    tint.copy(white).lerp(coat,top).lerp(denim,bottom)
    colors.setXYZ(i,tint.r,tint.g,tint.b)
  }
  g.setAttribute('color',colors)
  return g
}
export class Actor{
  body=new T.Group()
  private mixer:T.AnimationMixer
  private actions:T.AnimationAction[]
  private mesh:T.SkinnedMesh
  private fall?:Fall
  private velocity=0
  private pace=1.08
  private gear=new Model()
  private scene:T.Scene
  private chest:T.Object3D
  private head:T.Object3D
  private scale:number
  private talk=0
  shadow=new T.Mesh(new T.CircleGeometry(1,20),new T.MeshBasicMaterial({color:0x100b09,transparent:true,opacity:.46,depthWrite:false}))
  alive=true
  phase=0
  lane=lanes[0]
  moving=false
  name:string
  value:number
  speed:number
  identity:string
  constructor(public role:number,scene:T.Scene,model:GLTF,public id:number,cache:Map<number,T.BufferGeometry>){
    this.scene=scene
    this.identity=callSigns[id]
    this.name=classes[id]??'Civilian';this.value=bounties[id]??-2000
    this.speed=[0,1.08,.82,.96,1.52,.88][role]
    this.scale=1+(id%4)*.016
    const rig=clone(model.scene)
    this.body.add(rig)
    this.body.scale.set(this.scale+(id%3)*.035,this.scale,this.scale)
    this.mesh=rig.getObjectByName('casual-walker') as T.SkinnedMesh
    if(!cache.has(role))cache.set(role,uniform(this.mesh,role))
    this.mesh.geometry=cache.get(role)!
    const mat=(this.mesh.material as T.MeshStandardMaterial).clone()
    mat.vertexColors=true;mat.roughness=.92
    this.mesh.material=mat;this.mesh.receiveShadow=true
    // Conservative bounds cover both upright and fallen poses.
    this.mesh.boundingSphere=new T.Sphere(new V(0,.8,0),4)
    this.head=rig.getObjectByName('head')!
    this.head.scale.setScalar(1)
    this.chest=rig.getObjectByName('chest')!
    const helmet=new Model(),vest=new Model(),sphere=new T.SphereGeometry(.5,24,16)
    const dark=0x202428,work=role===5
    if(role!==2&&role!==3){
      const color=work?0xffbe15:role===4?0x9f2819:0x34362f
      helmet.box(0,.114,0,.259,.191,.287,color,sphere)
      helmet.box(0,.09,.038,.27,.029,.347,color,sphere)
      if(work)helmet.box(0,.192,.006,.063,.029,.179,color,sphere)
      else for(const s of [-1,1])helmet.box(.112*s,.029,.004,.045,.112,.081,dark,sphere)
      this.head.add(helmet.bake(false))
      const strap=work?0xffedac:0x383c34
      for(const s of [-1,1]){
        vest.box(.117*s,.07,.131,.047,.29,.037,strap)
        vest.box(.117*s,.07,-.118,.047,.29,.037,strap)
      }
      if(work){
        vest.box(0,-.045,.011,.384,.05,.284,strap)
      }else{
        vest.box(0,.004,.033,.353,.287,.278,dark)
        for(let i=-1;i<=1;i++)vest.box(i*.106,-.073,.187,.095,.134,.067,strap)
        vest.box(0,.08,.177,.118,.032,.01,role===4?0xad2720:0xc39a5a)
      }
      this.chest.add(vest.bake(false))
    }
    // Radio clipped at the belt, released into the world on impact.
    this.gear.box(0,0,0,.094,.157,.058,dark)
    this.gear.box(.03,.113,0,.014,.101,.014,dark)
    this.gear.box(0,.027,.03,.072,.036,.006,0x97aaa4)
    this.gear.bake(false)
    this.mixer=new T.AnimationMixer(rig)
    this.actions=['idle','look_around','walk'].map(name=>this.mixer.clipAction(T.AnimationClip.findByName(model.animations,name)!).play())
    this.shadow.rotation.x=-Math.PI/2
    this.shadow.rotation.z=-.49
    scene.add(this.body,this.shadow)
  }
  setDifficulty(index:number){
    this.pace=[1,1.08,1.05,1.02,1][index]
    this.speed=index===0||index<3&&this.id<3?0:(.85+this.id%4*.19)*[0,1,1.35,1.75,2.1][index]
  }
  thermal(enabled:boolean){
    const material=this.mesh.material as T.MeshStandardMaterial
    material.emissive.setHex(enabled?0xffb664:0)
    material.fog=!enabled
  }
  reset(lane:number[]){
    this.lane=lane;this.phase=Math.random()*6.28
    this.alive=true;this.fall=undefined
    this.chest.add(this.gear)
    this.gear.position.set(.182,-.132,.109);this.gear.rotation.set(0,.57,0);this.gear.scale.setScalar(1)
    this.shadow.scale.set(.4,1.28,1)
    this.actions.forEach(a=>a.time=this.phase%a.getClip().duration)
    this.update(0,0)
  }
  hit(point:T.Vector3,dir:T.Vector3,boxes:T.Box3[]){
    this.alive=false
    this.scene.attach(this.gear)
    this.fall=new Fall(this.body,point,dir,this.velocity,this.gear,boxes.filter(b=>b.distanceToPoint(this.body.position)<3.5))
    this.shadow.scale.set(.62,1.14,1)
  }
  update(time:number,dt:number){
    if(this.fall){this.fall.update(dt);return}
    const [x,z,r]=this.lane
    const angle=this.phase+time*this.speed/(r*1.32)
    const lanePos=this.pace*Math.sin(angle)
    this.velocity=Math.abs(lanePos)>=1?0:Math.cos(angle)*this.speed*.82
    this.moving=Math.abs(this.velocity)>.12
    this.body.position.set(x+r*T.MathUtils.clamp(lanePos,-1,1),0,-z)
    this.body.rotation.y=this.speed?Math.atan(Math.cos(angle)*8):Math.sin(this.phase+time*.6)*.6
    this.shadow.position.set(this.body.position.x-.24,.039,-z+.46)
    const walking=Math.min(1,Math.abs(this.velocity)*2.8)
    const glance=.5+.5*Math.sin(this.phase+time*.59)
    this.actions[0].weight=(1-walking)*(1-glance)
    this.actions[1].weight=(1-walking)*glance
    this.actions[2].weight=walking
    this.actions[2].timeScale=Math.max(.4,Math.abs(this.velocity)/1.21)
    this.mixer.update(dt)
    this.talk=!this.moving&&Math.sin(time*.9+this.phase)>.45?.13:0
    this.head.rotateY(Math.sin(time*1.47+this.phase)*this.talk)
    this.head.rotateX(Math.sin(time*7)*this.talk*.26)
    this.body.updateMatrixWorld(true)
  }
}
export function cast(scene:T.Scene,model:GLTF){
  const cache=new Map<number,T.BufferGeometry>()
  return [0,0,0,1,1,1,2,2,3,4,5,5,5,5].map((role,id)=>new Actor(role,scene,model,id,cache))
}

export function projectile(){
  const shell=new T.Group()
  const profile=[[0,-.4],[.128,-.4],[.14,-.37],[.14,-.33],[.125,-.32],[.125,-.29],[.14,-.28],[.14,.046],[.13,.14],[.104,.23],[.066,.314],[.012,.405],[0,.409]]
  const metal=new T.MeshPhongMaterial({color:0xcc672e,specular:0xe9ca9f,shininess:36})
  const slug=new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48),metal)
  slug.rotation.x=-Math.PI/2
  shell.add(slug)
  for(const z of [.2,.235,.31]){
    const band=new T.Mesh(new T.TorusGeometry(.14,.009,8,40),new T.MeshPhongMaterial({color:0x904321}))
    band.position.z=z
    shell.add(band)
  }
  const streak=new T.Mesh(new T.ConeGeometry(.1,6,24),new T.MeshBasicMaterial({color:0xffb851,transparent:true,opacity:.3,depthWrite:false}))
  streak.rotation.x=Math.PI/2;streak.position.z=3.4;shell.add(streak)
  shell.visible=false
  return shell
}
