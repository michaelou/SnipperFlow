import {identities,bounties,classes} from './content'
import * as T from 'three'
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {tailor,outfits,kit,carbine,accessory,type Tailor,type Outfit} from './figure'
import {anatomy,type Anatomy} from './anatomy'
import {Fall} from './fall'

const callSigns=[...identities,'Crew 04','Crew 07','Crew 11','Crew 12']
const V=T.Vector3
export const lanes=[
  [-22,59,3],[-8,60,4],[9,58,4],[22,59,3],
  [-34,85,4],[-16,88,5],[-5,85,3],[13,87,5],[33,86,5],
  [-38,111,6],[-20,112,5],[4,110,4],[22,110,4],[39,110,5]
]

export type People={model:GLTF,tailor:Tailor,anatomy:()=>Anatomy}
export async function loadPeople():Promise<People>{
  // The stylesheet already carries the dossier sheet, so read its resolved URL
  // and avoid embedding a second copy in the portable file.
  const probe=document.createElement('i')
  probe.className='face';document.body.append(probe)
  const url=getComputedStyle(probe).backgroundImage.replace(/^url\(["']?|["']?\)$/g,'')
  probe.remove()
  const [model,faces]=await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./walker.glb'),
    new T.TextureLoader().loadAsync(url)
  ])
  faces.colorSpace=T.SRGBColorSpace;faces.anisotropy=8
  const suit=tailor(model,faces)
  let organs:Anatomy|undefined
  return {model,tailor:suit,anatomy:()=>organs??=anatomy(suit.skeleton,suit.rest.clone().invert())}
}
const softShadow=(()=>{
  let map:T.Texture|undefined
  return ()=>{
    if(map)return map
    const c=document.createElement('canvas');c.width=c.height=128
    const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#fff');g.addColorStop(.3,'#b0b0b0');g.addColorStop(.7,'#2c2c2c');g.addColorStop(1,'#000')
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
    return map=new T.CanvasTexture(c)
  }
})()
const X=new V(1,0,0)
type Arm={upper:T.Object3D,fore:T.Object3D,hand:T.Object3D,fingers:{bone:T.Object3D,rest:T.Quaternion}[],side:number}
export class Actor{
  body=new T.Group()
  mesh:T.SkinnedMesh
  chest:T.Object3D
  head:T.Object3D
  outfit:Outfit
  private mixer:T.AnimationMixer
  private actions:T.AnimationAction[]
  private fall?:Fall
  private velocity=0
  private pace=1.08
  private gear:T.Object3D
  private home:{parent:T.Object3D,position:T.Vector3,rotation:T.Quaternion}
  private scene:T.Scene
  private arms:Arm[]
  private aim?:T.Matrix4
  private scale:number
  private talk=0
  shadow=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({color:0x0b0a0a,alphaMap:softShadow(),transparent:true,opacity:.62,depthWrite:false}))
  alive=true
  phase=0
  lane=lanes[0]
  moving=false
  name:string
  value:number
  speed:number
  identity:string
  constructor(public role:number,scene:T.Scene,people:People,public id:number){
    const {model,tailor:t}=people
    this.scene=scene
    this.identity=callSigns[id]
    this.name=classes[id]??'Civilian';this.value=bounties[id]??-2000
    this.speed=[0,1.08,.82,.96,1.52,.88][role]
    this.scale=.985+(id*7%5)*.014
    const rig=clone(model.scene),o=this.outfit=outfits[id]
    this.body.add(rig)
    this.body.scale.set(this.scale*(.97+(id*3%4)*.028),this.scale,this.scale*(.98+(id%3)*.03))
    this.mesh=rig.getObjectByName('casual-walker') as T.SkinnedMesh
    this.mesh.geometry=t.shape(o)
    this.mesh.material=t.fabric(o)
    this.mesh.receiveShadow=true
    // Conservative bounds cover both upright and fallen poses.
    this.mesh.boundingSphere=new T.Sphere(new V(0,.8,0),4)
    const bone=(name:string)=>rig.getObjectByName(name)!
    this.head=bone('head');this.chest=bone('chest')
    kit(t,o,id,bone)
    this.arms=['L','R'].map(S=>{
      const hand=bone('hand_'+S)
      const fingers=['index','middle','ring','pinky'].flatMap(f=>[1,2,3].map(i=>bone(f+'_0'+i+'_'+S))).map(b=>({bone:b,rest:b.quaternion.clone()}))
      return {upper:bone('upperarm_'+S),fore:bone('forearm_'+S),hand,fingers,side:S==='L'?1:-1}
    })
    // One loose item leaves the body on impact: the rifle, a case, a phone or a radio.
    const place=(parent:T.Object3D,matrix:T.Matrix4)=>{
      const position=new V(),rotation=new T.Quaternion()
      matrix.decompose(position,rotation,new V())
      return {parent,position,rotation}
    }
    const inRest=(name:string,p:T.Vector3,q:T.Quaternion)=>place(bone(name),t.boneAt(name).clone().invert().multiply(new T.Matrix4().compose(p,q,new V(1,1,1))))
    if(o.rifle){
      this.gear=carbine()
      const muzzle=new V(.66,-.64,.4).normalize(),up=new V(.55,.75,.2),right=new V().crossVectors(muzzle,up).normalize()
      const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,new V().crossVectors(right,muzzle),muzzle.clone().negate()))
      this.home=inRest('chest',new V(-.075,1.135,.285),q)
      this.aim=new T.Matrix4()
    }else{
      this.gear=accessory(o.prop??'radio')
      const spin=new T.Quaternion()
      if(o.prop==='case')this.home=place(bone('hand_R'),new T.Matrix4().compose(new V(.024,.1,0),spin.setFromAxisAngle(X,Math.PI),new V(1,1,1)))
      else if(o.prop==='phone')this.home=place(bone('hand_R'),new T.Matrix4().compose(new V(-.032,.1,.012),spin.setFromAxisAngle(new V(0,1,0),-Math.PI/2),new V(1,1,1)))
      else if(o.prop==='glass')this.home=inRest('chest',new V(0,1.26,.185),spin.setFromAxisAngle(X,-.16))
      else this.home=inRest('hips',new V(-.2,.99,.03),spin.setFromAxisAngle(new V(0,1,0),-1.45))
    }
    this.gear.userData.flat=!!o.rifle||o.prop==='case'
    this.mixer=new T.AnimationMixer(rig)
    this.actions=['idle','look_around','walk'].map(name=>this.mixer.clipAction(T.AnimationClip.findByName(model.animations,name)!).play())
    this.shadow.rotation.x=-Math.PI/2
    this.shadow.rotation.z=-.49
    scene.add(this.body,this.shadow)
  }
  get fabric(){return (this.mesh.material as T.Material).userData.uniforms as Record<string,T.IUniform>}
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
    this.home.parent.add(this.gear)
    this.gear.position.copy(this.home.position);this.gear.quaternion.copy(this.home.rotation);this.gear.scale.setScalar(1)
    this.shadow.scale.set(.52,1.35,1);this.shadow.visible=true
    for(const w of this.fabric.uWound.value as T.Vector4[])w.set(0,-9,0,0)
    this.actions.forEach(a=>a.time=this.phase%a.getClip().duration)
    this.update(0,0)
  }
  hit(point:T.Vector3,dir:T.Vector3,boxes:T.Box3[]){
    this.alive=false
    this.scene.attach(this.gear)
    this.fall=new Fall(this.body,point,dir,this.velocity,this.gear,boxes.filter(b=>b.distanceToPoint(this.body.position)<3.5))
    this.shadow.scale.set(1.1,1.25,1)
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
    this.pose()
    this.body.updateMatrixWorld(true)
  }
  private pose(){
    for(const arm of this.arms){
      const holding=!!this.aim||arm.side<0&&!!this.outfit.prop&&this.outfit.prop!=='glass'
      arm.fingers.forEach(({bone,rest},i)=>{
        const bend=(this.aim?[1.05,1.15,.6]:holding?[.95,1.1,.7]:[.32,.42,.3])[i%3]+(i>>2)*.05
        const trigger=this.aim&&arm.side<0&&i<3?.35:1
        bone.quaternion.copy(rest).multiply(new T.Quaternion().setFromAxisAngle(new V(0,0,1),-arm.side*bend*trigger))
      })
    }
    if(!this.aim)return
    this.body.updateMatrixWorld(true)
    const m=this.gear.matrixWorld,right=new V(),up=new V(),back=new V()
    m.extractBasis(right,up,back)
    right.normalize();up.normalize();back.normalize()
    for(const arm of this.arms){
      let grip:T.Vector3,palm:T.Vector3,along:T.Vector3
      if(arm.side<0){
        along=back.clone().multiplyScalar(-.86).addScaledVector(up,-.5).normalize()
        palm=right.clone()
        grip=new V(.026,-.022,.032).applyMatrix4(m).addScaledVector(along,-.082)
      }else{
        palm=up.clone().multiplyScalar(.86).addScaledVector(right,.5).normalize()
        along=back.clone().multiplyScalar(-.8).addScaledVector(right,.6).normalize()
        along.addScaledVector(palm,-along.dot(palm)).normalize()
        grip=new V(-.02,.004,-.2).applyMatrix4(m).addScaledVector(along,-.075).addScaledVector(palm,-.012)
      }
      this.reach(arm,grip)
      const basis=new T.Matrix4().makeBasis(palm,along,new V().crossVectors(palm,along))
      this.turn(arm.hand,new T.Quaternion().setFromRotationMatrix(basis))
    }
  }
  private turn(bone:T.Object3D,world:T.Quaternion){
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(world))
    bone.updateMatrixWorld(true)
  }
  // Two-bone inverse kinematics with the elbow kept low and slightly out.
  private reach(arm:Arm,target:T.Vector3){
    const a=arm.upper.getWorldPosition(new V()),b=arm.fore.getWorldPosition(new V()),c=arm.hand.getWorldPosition(new V())
    const l1=a.distanceTo(b),l2=b.distanceTo(c),line=target.clone().sub(a),d=Math.min(line.length(),(l1+l2)*.995)
    line.normalize()
    const out=new V(arm.side*.55,-1,-.25).transformDirection(this.chest.matrixWorld)
    out.addScaledVector(line,-out.dot(line)).normalize()
    const along=(l1*l1-l2*l2+d*d)/(2*d),rise=Math.sqrt(Math.max(0,l1*l1-along*along))
    const elbow=a.clone().addScaledVector(line,along).addScaledVector(out,rise)
    const swing=(bone:T.Object3D,from:T.Vector3,to:T.Vector3)=>
      this.turn(bone,new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()).multiply(bone.getWorldQuaternion(new T.Quaternion())))
    swing(arm.upper,b.sub(a),elbow.clone().sub(a))
    const e=arm.fore.getWorldPosition(new V())
    swing(arm.fore,arm.hand.getWorldPosition(new V()).sub(e),target.clone().sub(e))
  }
}
export function cast(scene:T.Scene,people:People){
  return [0,0,0,1,1,1,2,2,3,4,5,5,5,5].map((role,id)=>new Actor(role,scene,people,id))
}

export function projectile(){
  const shell=new T.Group()
  const profile=[[0,-.4],[.128,-.4],[.14,-.37],[.14,-.33],[.125,-.32],[.125,-.29],[.14,-.28],[.14,.046],[.13,.14],[.104,.23],[.066,.314],[.012,.405],[0,.409]]
  const metal=new T.MeshStandardMaterial({color:0xc27a48,metalness:.95,roughness:.27})
  const slug=new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48),metal)
  slug.rotation.x=-Math.PI/2
  shell.add(slug)
  for(const z of [.2,.235,.31]){
    const band=new T.Mesh(new T.TorusGeometry(.14,.009,8,40),new T.MeshStandardMaterial({color:0x7d4526,metalness:.95,roughness:.4}))
    band.position.z=z
    shell.add(band)
  }
  const streak=new T.Mesh(new T.ConeGeometry(.1,6,24),new T.MeshBasicMaterial({color:0xffd9a0,transparent:true,opacity:.13,depthWrite:false}))
  streak.rotation.x=Math.PI/2;streak.position.z=3.4;shell.add(streak)
  shell.visible=false
  return shell
}
