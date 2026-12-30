import {identities,bounties,classes,type Injury} from './content'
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
// What a person is doing. Everyone starts on patrol.
export type Plan='patrol'|'errand'|'freeze'|'call'|'run'|'hide'|'leave'|'return'
type Leg={thigh:T.Object3D,calf:T.Object3D,foot:T.Object3D,side:string}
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
  private velocity=new V()
  private legs:Leg[]
  private hips:T.Object3D
  private spine:T.Object3D
  private beat=0
  private crouch=0
  private lean=0
  plan:Plan='patrol'
  fear=0
  noticed=0
  panics=0
  timer=0
  path:T.Vector3[]=[]
  goal=new V()
  wounded?:Injury
  bleed=0
  drip=0
  stagger=0
  gone=false
  // Scripted contracts: time left at a stop, who to face, a private way out,
  // whether a scare makes them quit the area, and the player's own mark.
  stay=0
  face?:T.Vector3
  exit?:T.Vector3
  wary=false
  tagged=false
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
    this.hips=bone('hips');this.spine=bone('spine')
    this.legs=['L','R'].map(side=>({thigh:bone('thigh_'+side),calf:bone('calf_'+side),foot:bone('foot_'+side),side}))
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
    this.alive=true;this.fall=undefined;this.gone=this.wary=this.tagged=false
    this.exit=this.face=undefined
    this.plan='patrol';this.path=[];this.wounded=undefined
    this.beat=this.fear=this.noticed=this.panics=this.timer=this.bleed=this.drip=this.stagger=this.crouch=this.lean=0
    this.home.parent.add(this.gear)
    this.gear.position.copy(this.home.position);this.gear.quaternion.copy(this.home.rotation);this.gear.scale.setScalar(1)
    this.shadow.scale.set(.52,1.35,1);this.shadow.visible=true
    for(const w of this.fabric.uWound.value as T.Vector4[])w.set(0,-9,0,0)
    this.actions.forEach(a=>a.time=this.phase%a.getClip().duration)
    this.goal.copy(this.post);this.body.position.copy(this.post)
    this.update(0,0)
  }
  hit(point:T.Vector3,dir:T.Vector3,boxes:T.Box3[]){
    this.alive=false
    this.scene.attach(this.gear)
    this.fall=new Fall(this.body,point,dir,this.velocity,this.gear,boxes.filter(b=>b.distanceToPoint(this.body.position)<3.5))
    this.shadow.scale.set(1.1,1.25,1)
  }
  // Where the patrol would have this person right now.
  get post(){
    const [x,z,r]=this.lane
    return new V(x+r*T.MathUtils.clamp(this.pace*Math.sin(this.phase+this.beat*this.speed/(r*1.32)),-1,1),0,-z)
  }
  get status(){
    return this.wounded?'Wounded':({patrol:this.moving?'Moving':'Stationary',errand:this.moving?'Moving':'Stationary',freeze:'Suspicious',call:'Raising alarm',
      run:'Fleeing',hide:'Hiding',leave:'Escaping',return:'Moving'})[this.plan]
  }
  go(plan:Plan,path:T.Vector3[]){
    this.plan=plan;this.path=path;this.goal.copy(path[path.length-1]??this.body.position)
  }
  // Look a moment ahead, then put everything back.
  remember(){
    const position=this.body.position.clone(),turn=this.body.rotation.y,path=[...this.path],velocity=this.velocity.clone()
    const {beat,plan,crouch,lean,stagger,moving}=this,clips=this.actions.map(a=>[a.time,a.weight,a.timeScale])
    return ()=>{
      this.body.position.copy(position);this.body.rotation.y=turn;this.path=path;this.velocity.copy(velocity)
      Object.assign(this,{beat,plan,crouch,lean,stagger,moving})
      this.actions.forEach((a,i)=>{[a.time,a.weight,a.timeScale]=clips[i]})
    }
  }
  get drift(){return this.velocity}
  private walk(dt:number){
    const p=this.body.position,run=this.plan==='run'||this.plan==='leave'
    let left=(this.wounded?this.wounded.pace:run?3+this.id%3*.25:this.plan==='errand'?1.55:1.25)*dt
    if(this.stagger>0)left=0
    const before=p.clone()
    while(left>0&&this.path.length){
      const to=this.path[0],d=Math.hypot(to.x-p.x,to.z-p.z)
      if(d<=left){p.set(to.x,0,to.z);this.path.shift();left-=d}
      else{p.x+=(to.x-p.x)/d*left;p.z+=(to.z-p.z)/d*left;left=0}
    }
    if(dt>0)this.velocity.subVectors(p,before).divideScalar(dt)
    if(this.plan==='return'&&!this.path.length)this.plan='patrol'
  }
  update(time:number,dt:number){
    if(this.fall){this.fall.update(dt);return}
    const p=this.body.position,run=this.plan==='run'||this.plan==='leave'
    this.stagger=Math.max(0,this.stagger-dt)
    let facing=this.body.rotation.y
    if(this.plan==='patrol'){
      this.beat+=dt
      const angle=this.phase+this.beat*this.speed/(this.lane[2]*1.32)
      p.copy(this.post)
      this.velocity.set(Math.abs(this.pace*Math.sin(angle))>=1?0:Math.cos(angle)*this.speed*.82,0,0)
      facing=this.speed?Math.atan(Math.cos(angle)*8):Math.sin(this.phase+time*.6)*.6
    }else if(run||this.plan==='return'||this.plan==='errand'){
      this.walk(dt)
      if(this.velocity.lengthSq()>.01)facing=Math.atan2(this.velocity.x,this.velocity.z)
      else if(this.face)facing=Math.atan2(this.face.x-p.x,this.face.z-p.z)
    }else{
      this.velocity.set(0,0,0)
      // Search for the source of the sound, or keep low and look back.
      facing=Math.sin(this.phase+time*1.1)*(this.plan==='freeze'?.75:.4)+Math.atan2(-p.x,-p.z)
    }
    const turn=T.MathUtils.euclideanModulo(facing-this.body.rotation.y+Math.PI,Math.PI*2)-Math.PI
    this.body.rotation.y=dt?this.body.rotation.y+turn*(1-Math.exp(-9*dt)):facing
    const speed=this.velocity.length(),fast=run&&!this.wounded&&speed>1.5
    this.moving=speed>.12
    this.shadow.position.set(p.x-.24,.039,p.z+.46)
    const walking=Math.min(1,speed*2.8)
    const glance=this.plan==='freeze'?1:.5+.5*Math.sin(this.phase+time*.59)
    this.actions[0].weight=(1-walking)*(1-glance)
    this.actions[1].weight=(1-walking)*glance
    this.actions[2].weight=walking
    this.actions[2].timeScale=fast?1.85:Math.max(this.wounded?.75:.4,speed/1.21)
    this.mixer.update(dt)
    this.talk=(this.plan==='patrol'||this.plan==='errand')&&!this.moving&&Math.sin(time*.9+this.phase)>.45?.13:0
    this.head.rotateY(Math.sin(time*1.47+this.phase)*this.talk)
    this.head.rotateX(Math.sin(time*7)*this.talk*.26)
    const low=this.stagger>0?.5:this.plan==='hide'?1:this.plan==='call'?.45:this.plan==='freeze'?.22:this.wounded&&this.wounded.region!=='arm'?.3:0
    const bend=this.stagger>0?.5:this.wounded&&this.wounded.region!=='arm'?.45:fast?.36:this.plan==='hide'?.3:this.plan==='call'?.18:0
    this.crouch=dt?T.MathUtils.damp(this.crouch,low,7,dt):low
    this.lean=dt?T.MathUtils.damp(this.lean,bend,8,dt):bend
    this.stance(fast)
    this.pose()
    this.body.updateMatrixWorld(true)
  }
  // The rig has no running, crouching or limping clips. Shape them from the walk.
  private stance(fast:boolean){
    if(this.crouch<.004&&this.lean<.004&&!fast)return
    this.body.updateMatrixWorld(true)
    const across=new V(1,0,0).applyQuaternion(this.body.quaternion),q=new T.Quaternion(),parent=new T.Quaternion(),axis=new V()
    const tilt=(bone:T.Object3D,angle:number)=>{
      bone.parent!.getWorldQuaternion(parent).invert()
      bone.quaternion.premultiply(q.setFromAxisAngle(axis.copy(across).applyQuaternion(parent),angle))
      bone.updateMatrixWorld(true)
    }
    const swing=(top:T.Object3D,end:T.Object3D)=>{
      const d=end.getWorldPosition(new V()).sub(top.getWorldPosition(new V())),forward=new V(0,0,1).applyQuaternion(this.body.quaternion)
      return Math.atan2(d.dot(forward),-d.y)
    }
    const drop=this.crouch*1.02
    for(const {thigh,calf,foot,side} of this.legs){
      const stiff=this.wounded?.region==='leg'&&side==='R'
      // Longer strides and higher heels turn the walk into a run.
      const reach=swing(thigh,calf),knee=swing(thigh,calf)-swing(calf,foot)
      const extra=fast?reach*.55:stiff?-reach*.7:0,fold=fast?Math.max(0,knee)*.6:stiff?-knee*.6:0
      tilt(thigh,-extra-drop)
      tilt(calf,2*drop+fold)
      tilt(foot,-drop)
    }
    const length=this.legs[0].thigh.getWorldPosition(new V()).distanceTo(this.legs[0].calf.getWorldPosition(new V()))
    const at=this.hips.getWorldPosition(new V())
    at.y-=2*length*(1-Math.cos(drop))
    this.hips.position.copy(this.hips.parent!.worldToLocal(at))
    this.hips.updateMatrixWorld(true)
    tilt(this.spine,this.lean)
    if(!fast||this.aim)return
    for(const arm of this.arms){
      const back=swing(arm.upper,arm.fore)
      tilt(arm.upper,-back*.7);tilt(arm.fore,-.95)
    }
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
