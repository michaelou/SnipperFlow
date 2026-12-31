import {identities,bounties,classes,type Injury} from './content'
import * as T from 'three'
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {tailor,outfits,kit,carbine,pistol,accessory,canopy,type Tailor,type Outfit} from './figure'
import {anatomy,type Anatomy} from './anatomy'
import {Fall} from './fall'
import {rails,type Perch} from './perch'

const callSigns=[...identities,'Crew 04','Crew 07']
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
type V3=[number,number,number]
// What a person is doing. Everyone starts on patrol.
export type Plan='patrol'|'errand'|'freeze'|'call'|'run'|'hide'|'leave'|'return'|'hold'|'captive'
// What someone does while they stand or sit in one place.
export type Act='talk'|'listen'|'phone'|'text'|'smoke'|'drink'|'arms'|'watch'|'look'|'rest'
type Leg={thigh:T.Object3D,calf:T.Object3D,foot:T.Object3D,side:string}
type Arm={upper:T.Object3D,fore:T.Object3D,hand:T.Object3D,fingers:{bone:T.Object3D,rest:T.Quaternion}[],side:number}
export class Actor{
  body=new T.Group()
  mesh:T.SkinnedMesh
  chest:T.Object3D
  head:T.Object3D
  outfit:Outfit
  private mixer:T.AnimationMixer
  private gait=0
  private rush=0
  private held:{bone:T.Object3D,turn:T.Quaternion}[]
  private clean:{bone:T.Bone,turn:T.Quaternion,at:T.Vector3}[]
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
  // Everyday life: an activity, a seat and somebody to look at.
  act?:Act
  seat=0
  toward?:T.Vector3
  wall=false
  // A roof or balcony, and how long someone stays inside after leaving through its door.
  perch?:Perch
  inside=0
  // Whether the body goes over the railing, and whether it has reached the street.
  over=false
  landed=false
  // Two people locked together: the one who holds, and the one who is held.
  // Tip leans the whole body sideways and duck bends the knees.
  grip?:{other:Actor,tip:number,duck:number}
  private sidearm?:T.Group
  private resting=0
  private leader?:Actor
  private shown?:Act
  private settle=0
  private sitting=0
  private stride=0
  private hats:{own?:T.Object3D,helmet?:T.Object3D,head:T.Object3D}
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
  constructor(public role:number,scene:T.Scene,people:People,public id:number,wear=outfits[id],title=callSigns[id]){
    const {model,tailor:t}=people
    this.scene=scene
    this.identity=title
    this.name=classes[id]??'Civilian';this.value=bounties[id]??-2000
    this.speed=[0,1.08,.82,.96,1.52,.88][role]??0
    this.scale=(.985+(id*7%5)*.014)*(wear.build==='woman'?.935:1)
    this.body.rotation.order='YXZ'
    const rig=clone(model.scene),o=this.outfit=wear
    this.body.add(rig)
    this.body.scale.set(this.scale*(.97+(id*3%4)*.028),this.scale,this.scale*(.98+(id%3)*.03))
    this.mesh=rig.getObjectByName('casual-walker') as T.SkinnedMesh
    this.mesh.geometry=t.shape(o)
    this.mesh.material=t.fabric(o)
    this.mesh.castShadow=this.mesh.receiveShadow=true
    // Conservative bounds cover both upright and fallen poses.
    this.mesh.boundingSphere=new T.Sphere(new V(0,.8,0),4)
    if(o.skirt){
      const skirt=new T.SkinnedMesh(t.skirt(o),this.mesh.material)
      skirt.name='skirt';skirt.castShadow=skirt.receiveShadow=true;skirt.boundingSphere=this.mesh.boundingSphere.clone()
      this.mesh.parent!.add(skirt)
      skirt.position.copy(this.mesh.position);skirt.quaternion.copy(this.mesh.quaternion);skirt.scale.copy(this.mesh.scale)
      skirt.bind(this.mesh.skeleton,this.mesh.bindMatrix)
    }
    const bone=(name:string)=>rig.getObjectByName(name)!
    this.head=bone('head');this.chest=bone('chest')
    const pieces=kit(t,o,id,bone)
    this.hats={own:pieces.find(m=>m.name==='hat'),helmet:pieces.find(m=>m.name==='helmet'),head:this.head}
    this.hats.helmet?.removeFromParent()
    this.hips=bone('hips');this.spine=bone('spine')
    this.legs=['L','R'].map(side=>({thigh:bone('thigh_'+side),calf:bone('calf_'+side),foot:bone('foot_'+side),side}))
    this.arms=['L','R'].map(S=>{
      const hand=bone('hand_'+S)
      const fingers=['index','middle','ring','pinky'].flatMap(f=>[1,2,3].map(i=>bone(f+'_0'+i+'_'+S))).map(b=>({bone:b,rest:b.quaternion.clone()}))
      return {upper:bone('upperarm_'+S),fore:bone('forearm_'+S),hand,fingers,side:S==='L'?1:-1}
    })
    this.held=this.arms.flatMap(a=>[a.upper,a.fore,a.hand]).map(bone=>({bone,turn:bone.quaternion.clone().normalize()}))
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
      const held=(x:number,y:number,z:number)=>place(bone('hand_R'),new T.Matrix4().makeTranslation(x,y,z))
      if(o.prop==='umbrella'){this.gear.add(canopy(o.trim));this.home=held(-.03,.085,0)}
      else if(o.prop==='cup')this.home=held(-.045,.09,.01)
      else if(o.prop==='cigarette'||o.prop==='none')this.home=held(0,0,0)
      else if(o.prop==='camera')this.home=inRest('chest',new V(0,1.2,.17),spin)
      else if(o.prop==='case'||o.prop==='bag')this.home=place(bone('hand_R'),new T.Matrix4().compose(new V(.024,.1,0),spin.setFromAxisAngle(X,Math.PI),new V(1,1,1)))
      else if(o.prop==='phone')this.home=place(bone('hand_R'),new T.Matrix4().compose(new V(-.032,.1,.012),spin.setFromAxisAngle(new V(0,1,0),-Math.PI/2),new V(1,1,1)))
      else if(o.prop==='glass')this.home=inRest('chest',new V(0,1.26,.185),spin.setFromAxisAngle(X,-.16))
      else this.home=inRest('hips',new V(-.2,.99,.03),spin.setFromAxisAngle(new V(0,1,0),-1.45))
    }
    this.gear.userData.flat=!!o.rifle||o.prop==='case'
    this.gear.traverse(m=>{m.castShadow=true})
    this.mixer=new T.AnimationMixer(rig)
    this.clean=this.mesh.skeleton.bones.map(bone=>({bone,turn:bone.quaternion.clone(),at:bone.position.clone()}))
    this.actions=['idle','look_around','walk'].map(name=>this.mixer.clipAction(T.AnimationClip.findByName(model.animations,name)!).play())
    this.shadow.rotation.x=-Math.PI/2
    this.shadow.rotation.z=-.49
    scene.add(this.body,this.shadow)
  }
  get fabric(){return (this.mesh.material as T.Material).userData.uniforms as Record<string,T.IUniform>}
  // Free what belongs to this person alone. Fabric textures are shared.
  dispose(){
    this.body.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();for(const m of [o.material].flat())m.dispose()}})
    this.shadow.geometry.dispose();(this.shadow.material as T.Material).dispose();this.mesh.skeleton.dispose()
    this.body.removeFromParent();this.shadow.removeFromParent()
  }
  get local(){return this.id>11}
  // Beginners can tell every civilian by the orange helmet.
  helmet(on:boolean){
    const {own,helmet,head}=this.hats
    if(!helmet)return
    if(on){head.add(helmet);own?.removeFromParent()}else{helmet.removeFromParent();if(own)head.add(own)}
  }
  setDifficulty(index:number){
    if(this.local)return
    this.pace=[1,1.08,1.05,1.02,1][index]
    this.speed=index===0||index<3&&this.id<3?0:(.85+this.id%4*.19)*[0,1,1.35,1.75,2.1][index]
  }
  // The painted shadow is only contact shade once the sun casts a real one.
  soften(real:boolean){
    (this.shadow.material as T.MeshBasicMaterial).opacity=real?.3:.62
    // Shadows drawn once would stay behind when their owner walks off.
    this.body.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=real})
  }
  thermal(enabled:boolean){
    const material=this.mesh.material as T.MeshStandardMaterial
    material.emissive.setHex(enabled?0xffb664:0)
    material.fog=!enabled
  }
  reset(lane:number[]){
    this.lane=lane;this.phase=Math.random()*6.28
    this.alive=true;this.fall=undefined;this.gone=this.wary=this.tagged=false
    this.exit=this.face=this.act=this.toward=this.shown=undefined
    this.seat=this.settle=this.sitting=this.stride=this.resting=0;this.wall=false;this.leader=undefined
    this.plan='patrol';this.path=[];this.wounded=undefined
    this.beat=this.fear=this.noticed=this.panics=this.timer=this.bleed=this.drip=this.stagger=this.crouch=this.lean=0
    this.loose();this.perch=undefined;this.inside=0;this.over=this.landed=false
    this.home.parent.add(this.gear)
    this.gear.position.copy(this.home.position);this.gear.quaternion.copy(this.home.rotation);this.gear.scale.setScalar(1)
    this.shadow.scale.set(.52,1.35,1);this.shadow.visible=true
    for(const w of this.fabric.uWound.value as T.Vector4[])w.set(0,-9,0,0)
    this.actions.forEach(a=>a.time=this.phase%a.getClip().duration)
    this.goal.copy(this.post);this.body.position.copy(this.post)
    this.update(0,0)
  }
  // How high the floor is that this person stands on.
  get level(){return this.perch?.y??0}
  // Take up a place above the street.
  mount(perch:Perch,x:number,range:number){
    this.lane=[x,-perch.walk[2],range];this.perch=perch
    if(perch.kind==='balcony')this.shadow.visible=false
    this.goal.copy(this.post);this.body.position.copy(this.post);this.update(0,0)
  }
  hit(point:T.Vector3,dir:T.Vector3,boxes:T.Box3[],floor?:(x:number,y:number,z:number)=>number){
    this.alive=false
    const item=this.sidearm??this.gear
    this.grip=undefined
    this.scene.attach(item)
    this.fall=new Fall(this.body,point,dir,this.velocity,item,this.around(boxes),floor,this.edge)
    this.shadow.scale.set(1.1,1.25,1)
  }
  // How far a body has to travel to go over the railing, when it does.
  get edge(){return this.over&&this.perch?this.perch.slab[3]-this.body.position.z:0}
  // What a falling body can run into, on the way down and in the street below.
  around(boxes:T.Box3[]){
    const {perch,over}=this,at=this.body.position.clone().setY(0)
    return [...boxes.filter(b=>b.distanceToPoint(at)<3.5),...perch?.wall?[perch.wall]:[],...perch&&!over?rails(perch):[]]
  }
  // Pull somebody close and hold a pistol to their head.
  seize(other:Actor){
    this.plan='hold';this.grip={other,tip:0,duck:.5};this.gear.removeFromParent()
    const gun=this.sidearm=pistol(),{hand}=this.arms[1]
    // A round that clips the pistol carries on. Only the gunman counts.
    gun.traverse(o=>{o.raycast=()=>{};o.castShadow=true})
    gun.position.set(-.03,.088,.004);gun.rotation.x=Math.PI/2;gun.userData.flat=true;hand.add(gun)
    other.plan='captive';other.grip={other:this,tip:0,duck:.2}
  }
  // Let go of whoever is held, or of whoever is holding on.
  release(){
    this.grip=undefined;this.plan='freeze';this.body.rotation.z=0
  }
  private loose(){
    this.grip=undefined;this.body.rotation.z=0
    this.sidearm?.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})
    this.sidearm?.removeFromParent();this.sidearm=undefined
  }
  // Keep step with someone important, a couple of paces away.
  escort(leader:Actor,dx:number,dz:number){
    const [x,z,r]=leader.lane
    this.lane=[x+dx,z+dz,r];this.phase=leader.phase;this.pace=leader.pace;this.speed=leader.speed;this.beat=leader.beat
    this.leader=leader
    this.goal.copy(this.post);this.body.position.copy(this.post);this.update(0,0)
  }
  // After an interruption, walk a little faster or slower until both match again.
  private march(dt:number){
    const o=this.leader
    if(!o||!o.alive||o.plan!=='patrol'||!this.speed)return
    const lap=Math.PI*2*this.lane[2]*1.32/this.speed,gap=T.MathUtils.euclideanModulo(o.beat-this.beat+lap/2,lap)-lap/2
    this.beat+=T.MathUtils.clamp(gap,-.4*dt,.4*dt)
  }
  // Where the patrol would have this person right now.
  get post(){
    const [x,z,r]=this.lane
    return new V(x+r*T.MathUtils.clamp(this.pace*Math.sin(this.phase+this.beat*this.speed/(r*1.32)),-1,1),this.level,-z)
  }
  get status(){
    return this.wounded?'Wounded':({patrol:this.moving?'Moving':'Stationary',errand:this.moving?'Moving':'Stationary',freeze:'Suspicious',call:'Raising alarm',
      run:'Fleeing',hide:'Hiding',leave:'Escaping',return:'Moving',hold:'Armed',captive:'Held at gunpoint'})[this.plan]
  }
  go(plan:Plan,path:T.Vector3[]){
    this.plan=plan;this.path=path;this.goal.copy(path[path.length-1]??this.body.position)
  }
  // Look a moment ahead, then put everything back.
  remember(){
    const position=this.body.position.clone(),turn=this.body.rotation.y,path=[...this.path],velocity=this.velocity.clone()
    const {beat,plan,crouch,lean,stagger,moving,settle,sitting,shown,stride,resting,gait,rush,talk}=this,clips=this.actions.map(a=>[a.time,a.weight,a.timeScale]),held=this.held.map(h=>h.turn.clone())
    return ()=>{
      this.body.position.copy(position);this.body.rotation.y=turn;this.path=path;this.velocity.copy(velocity)
      Object.assign(this,{beat,plan,crouch,lean,stagger,moving,settle,sitting,shown,stride,resting,gait,rush,talk})
      this.actions.forEach((a,i)=>{[a.time,a.weight,a.timeScale]=clips[i]})
      this.held.forEach((h,i)=>h.turn.copy(held[i]))
    }
  }
  get drift(){return this.velocity}
  private walk(dt:number){
    const p=this.body.position,run=this.plan==='run'||this.plan==='leave'
    let left=(this.wounded?this.wounded.pace:run?3+this.id%3*.25:this.plan==='errand'?(this.local?1.05+this.id%4*.12:1.55):1.25)*dt
    if(this.stagger>0)left=0
    const before=p.clone()
    while(left>0&&this.path.length){
      const to=this.path[0],d=Math.hypot(to.x-p.x,to.z-p.z)
      if(d<=left){p.set(to.x,this.level,to.z);this.path.shift();left-=d}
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
      this.beat+=dt;this.march(dt)
      const angle=this.phase+this.beat*this.speed/(this.lane[2]*1.32)
      p.copy(this.post)
      this.velocity.set(Math.abs(this.pace*Math.sin(angle))>=1?0:Math.cos(angle)*this.speed*.82,0,0)
      facing=this.speed?Math.atan(Math.cos(angle)*8):Math.sin(this.phase+time*.6)*.6
      if(!this.speed&&this.toward)facing=Math.atan2(this.toward.x-p.x,this.toward.z-p.z)+Math.sin(this.phase+time*.37)*(this.seat?.06:.16)
    }else if(run||this.plan==='return'||this.plan==='errand'){
      this.walk(dt)
      if(this.velocity.lengthSq()>.01)facing=Math.atan2(this.velocity.x,this.velocity.z)
      else if(this.face)facing=Math.atan2(this.face.x-p.x,this.face.z-p.z)
    }else if(this.grip){
      // The script sets the pace. Both face the street.
      p.addScaledVector(this.velocity,dt)
      if(this.face)facing=Math.atan2(this.face.x-p.x,this.face.z-p.z)
    }else{
      this.velocity.set(0,0,0)
      // Search for the source of the sound, or keep low and look back.
      facing=Math.sin(this.phase+time*1.1)*(this.plan==='freeze'?.75:.4)+Math.atan2(-p.x,-p.z)
    }
    const turn=T.MathUtils.euclideanModulo(facing-this.body.rotation.y+Math.PI,Math.PI*2)-Math.PI
    this.body.rotation.y=dt?this.body.rotation.y+turn*(1-Math.exp(-9*dt)):facing
    this.body.rotation.z=this.grip?.tip??0
    const speed=this.velocity.length(),fast=run&&!this.wounded&&speed>1.5
    this.moving=speed>.12
    this.shadow.position.set(p.x-.24,p.y+.039,p.z+.46)
    // Ease in and out of a stride. Speed can change within a single frame.
    const ease=(from:number,to:number,rate:number)=>dt?T.MathUtils.damp(from,to,rate,dt):to
    const walking=this.gait=ease(this.gait,Math.min(1,speed*2.8),11)
    this.rush=ease(this.rush,Number(fast),12)
    const glance=this.plan==='freeze'?1:.5+.5*Math.sin(this.phase+time*.59)
    this.actions[0].weight=(1-walking)*(1-glance)
    this.actions[1].weight=(1-walking)*glance
    this.actions[2].weight=walking
    this.stride+=dt*speed*Math.PI*2/2.5
    this.actions[2].timeScale=fast?1.85:Math.max(this.wounded?.75:.4,speed/1.21)
    // The mixer leaves a joint alone while its clip holds still. Take off whatever the
    // last frame added first, or poses pile up and limbs spin.
    for(const {bone,turn,at} of this.clean){bone.quaternion.copy(turn);bone.position.copy(at)}
    this.mixer.update(dt)
    for(const {bone,turn,at} of this.clean){turn.copy(bone.quaternion);at.copy(bone.position)}
    this.talk=ease(this.talk,(this.plan==='patrol'||this.plan==='errand')&&!this.moving&&Math.sin(time*.9+this.phase)>.45?.13:0,6)
    this.head.rotateY(Math.sin(time*1.47+this.phase)*this.talk)
    this.head.rotateX(Math.sin(time*7)*this.talk*.26)
    const low=this.grip?this.grip.duck:this.stagger>0?.5:this.plan==='hide'?1:this.plan==='call'?.45:this.plan==='freeze'?.22:this.wounded&&this.wounded.region!=='arm'?.3:0
    const bend=this.grip?this.plan==='hold'?.14:-.04:this.stagger>0?.5:this.wounded&&this.wounded.region!=='arm'?.45:fast?.36:this.plan==='hide'?.3:this.plan==='call'?.18:0
    this.crouch=dt?T.MathUtils.damp(this.crouch,low,7,dt):low
    this.lean=dt?T.MathUtils.damp(this.lean,bend,8,dt):bend
    this.stance(this.rush)
    this.occupy(time,dt)
    if(this.grip)this.grapple(time,this.grip.other)
    // A hand on its way past the shoulder can flip the elbow. Nobody's arm moves that fast.
    if(!this.aim)for(const {bone,turn} of this.held){
      bone.quaternion.normalize()
      if(dt)turn.rotateTowards(bone.quaternion,12*dt);else turn.copy(bone.quaternion)
      bone.quaternion.copy(turn)
    }
    this.pose()
    this.body.updateMatrixWorld(true)
  }
  // The rig has no running, crouching or limping clips. Shape them from the walk.
  private stance(rush:number){
    const fast=rush>.01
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
      const reach=swing(thigh,calf),knee=reach-swing(calf,foot)
      if(fast){
        // A run has its own cycle: a driving knee, a heel that folds up behind and a push off the toes.
        const a=this.stride+(side==='L'?0:Math.PI),up=.3+.78*Math.sin(a),fold=.32+1.5*Math.max(0,Math.cos(a-.25))**1.3
        tilt(thigh,(reach-up)*rush);tilt(calf,(swing(calf,foot)-(up-fold))*rush)
        tilt(foot,.55*Math.max(0,-Math.sin(a+.5))*rush)
        if(!drop)continue
      }
      const extra=stiff?-reach*.7:0,fold=stiff?-knee*.6:0
      tilt(thigh,-extra-drop)
      tilt(calf,2*drop+fold)
      tilt(foot,-drop)
    }
    const length=this.legs[0].thigh.getWorldPosition(new V()).distanceTo(this.legs[0].calf.getWorldPosition(new V()))
    const at=this.hips.getWorldPosition(new V())
    at.y-=2*length*(1-Math.cos(drop))
    if(fast){
      // Keep the lower foot on the ground, with a short flight between steps.
      const low=Math.min(...this.legs.map(l=>l.foot.getWorldPosition(new V()).y))
      at.y+=(.085*this.scale+this.level-low+.05*Math.abs(Math.cos(this.stride)))*rush
    }
    this.hips.position.copy(this.hips.parent!.worldToLocal(at))
    this.hips.updateMatrixWorld(true)
    tilt(this.spine,this.lean)
    if(!fast||this.aim)return
    for(const arm of this.arms){
      const want=-.25-.62*Math.sin(this.stride+(arm.side>0?0:Math.PI))
      tilt(arm.upper,(swing(arm.upper,arm.fore)-want)*rush);tilt(arm.fore,(swing(arm.fore,arm.hand)-(want+1.5))*rush)
    }
  }
  // One arm across the hostage's chest and a pistol at the temple. The hostage
  // pulls at the arm. Everything is measured on the hostage, who stays put.
  private grapple(time:number,other:Actor){
    this.body.updateMatrixWorld(true)
    const holding=this.plan==='hold',held=holding?other:this,turn=held.body.quaternion,t=time+this.phase*5
    const chest=held.chest.getWorldPosition(new V()),head=held.head.getWorldPosition(new V())
    const from=(o:V3,base:T.Vector3)=>new V(...o).multiplyScalar(held.scale).applyQuaternion(turn).add(base),way=(o:V3)=>new V(...o).applyQuaternion(turn).normalize()
    const put=(arm:Arm,to:T.Vector3,along:V3,palm:V3,elbow?:V3)=>{
      this.reach(arm,to,elbow&&way(elbow))
      const y=way(along),x=way(palm).multiplyScalar(arm.side);x.addScaledVector(y,-x.dot(y)).normalize()
      this.turn(arm.hand,new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,new V().crossVectors(x,y))))
    }
    const [left,right]=this.arms
    if(holding){
      this.head.rotateZ(-this.body.rotation.z*.8);this.head.rotateY(Math.sin(t*.8)*.22);this.head.updateMatrixWorld(true)
      put(left,from([-.05,.1,.17],chest),[-1,.18,-.05],[0,0,-1],[.7,-.45,.8])
      put(right,from([-.29,.045+Math.sin(t*2.3)*.006,-.01],head),[1,.05,.12],[0,-.1,-1],[-1,-.7,-.2])
    }else{
      this.head.rotateX(-.1+Math.sin(t*9)*.012);this.head.rotateY(Math.sin(t*1.3)*.16);this.head.updateMatrixWorld(true)
      const pull=Math.sin(t*2.6)*.012
      put(left,from([.13,.05+pull,.23],chest),[-.55,.8,-.1],[0,-.1,-1]);put(right,from([-.12,.03-pull,.23],chest),[.5,.8,-.1],[0,-.1,-1])
    }
  }
  // The activity that fits this moment. Marks use what they carry now and then.
  private habit(time:number):Act|undefined{
    if(this.moving||this.stagger>0||this.plan!=='patrol'&&this.plan!=='errand')return
    if(this.plan==='errand'&&this.path.length)return
    if(this.act)return this.act
    if(this.plan==='errand'&&this.face)return Math.sin(time*.42+this.id*2.1)>-.2?'talk':'listen'
    const turn=Math.sin(time*.21+this.phase*3)
    switch(this.outfit.prop){
      case 'phone':return turn>.1?'phone':turn<-.45?'text':undefined
      case 'glass':case 'camera':return turn>-.1?'look':undefined
      case 'case':return turn>.72?'watch':undefined
    }
  }
  private occupy(time:number,dt:number){
    const want=this.habit(time),steady=(from:number,to:number,rate:number)=>dt?T.MathUtils.damp(from,to,rate,dt):to
    // Lower the hands before starting something else.
    if(want!==this.shown){
      this.settle=steady(this.settle,0,8)
      if(this.settle<.06||!dt){this.shown=want;if(!dt)this.settle=want?1:0}
    }else this.settle=steady(this.settle,want?1:0,5)
    const home=this.plan==='patrol'&&!this.moving&&this.seat>0
    this.sitting=steady(this.sitting,home?1:0,5)
    if(this.sitting<.004&&this.sitting>0)this.sitting=0
    const umbrella=this.outfit.prop==='umbrella'&&(this.plan==='patrol'||this.plan==='errand'||this.plan==='return')
    // Leaning back tips the whole body about the heels. One foot rests on the wall.
    this.resting=steady(this.resting,this.wall&&this.plan==='patrol'&&!this.moving?1:0,4)
    this.body.rotation.x=-.13*this.resting
    if(this.resting>.01)this.prop(this.resting)
    if(this.sitting)this.sit(this.sitting)
    // Binoculars and cameras rise from the chest to the eyes.
    if(this.outfit.prop==='glass'||this.outfit.prop==='camera'){
      this.gear.position.copy(this.home.position);this.gear.quaternion.copy(this.home.rotation)
    }
    const s=this.settle*T.MathUtils.clamp(this.settle*1.2,0,1)
    if(!this.aim&&(s>.01||umbrella))this.gesture(time,s,umbrella)
    else if(s>.01){
      const calm=this.shown==='talk'?.1:.05
      this.head.rotateX(Math.sin(time*2.3+this.phase)*calm*s);this.head.rotateY(Math.sin(time*.8+this.phase)*.14*s)
    }
  }
  private prop(k:number){
    this.head.rotateX(.1*k)
    this.body.updateMatrixWorld(true)
    const across=new V(1,0,0).applyQuaternion(this.body.quaternion),parent=new T.Quaternion(),{thigh,calf}=this.legs[this.id%2]
    for(const [bone,angle] of [[thigh,-.62],[calf,1.32]] as const){
      bone.parent!.getWorldQuaternion(parent).invert()
      bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(across.clone().applyQuaternion(parent),angle*k));bone.updateMatrixWorld(true)
    }
  }
  private sit(k:number){
    this.body.updateMatrixWorld(true)
    const across=new V(1,0,0).applyQuaternion(this.body.quaternion),q=new T.Quaternion(),parent=new T.Quaternion()
    const tilt=(bone:T.Object3D,angle:number)=>{
      bone.parent!.getWorldQuaternion(parent).invert()
      bone.quaternion.premultiply(q.setFromAxisAngle(across.clone().applyQuaternion(parent),angle));bone.updateMatrixWorld(true)
    }
    const at=this.hips.getWorldPosition(new V()),forward=new V(0,0,1).applyQuaternion(this.body.quaternion)
    at.y=T.MathUtils.lerp(at.y,this.seat+.115*this.scale,k);at.addScaledVector(forward,-.4*k)
    this.hips.position.copy(this.hips.parent!.worldToLocal(at));this.hips.updateMatrixWorld(true)
    const bend=(1.5+(this.id%3-1)*.05)*k
    this.legs.forEach(({thigh,calf},i)=>{const out=(this.id+i)%3*.07*k;tilt(thigh,-bend);tilt(calf,bend-out)})
    tilt(this.spine,-.09*k)
  }
  // Hands go where the activity needs them, measured from the chest or the head.
  private gesture(time:number,k:number,umbrella:boolean){
    this.body.updateMatrixWorld(true)
    const turn=this.body.quaternion,chest=this.chest.getWorldPosition(new V()),t=time+this.phase*7
    const from=(o:V3,base=chest)=>new V(...o).multiplyScalar(this.scale).applyQuaternion(turn).add(base)
    const way=(o:V3)=>new V(...o).applyQuaternion(turn).normalize()
    const [left,right]=this.arms
    const put=(arm:Arm,to:T.Vector3,along:V3,palm:V3,amount=k)=>{
      if(amount<.01)return
      const now=arm.hand.getWorldPosition(new V()),held=arm.hand.getWorldQuaternion(new T.Quaternion())
      this.reach(arm,now.lerp(to,amount))
      const y=way(along),x=way(palm).multiplyScalar(arm.side);x.addScaledVector(y,-x.dot(y)).normalize()
      this.turn(arm.hand,held.slerp(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,new V().crossVectors(x,y))),amount))
    }
    const nod=(x:number,y=0)=>{this.head.rotateX(x*k);this.head.rotateY(y*k);this.head.updateMatrixWorld(true)}
    if(umbrella)put(right,from([-.15,-.06,.25]),[.12,.05,1],[1,0,0],1)
    // How far a cup or a cigarette is on its way to the mouth.
    const sip=T.MathUtils.smoothstep(Math.sin(t*.55),.55,.85),free=!umbrella
    const knees=()=>{if(this.sitting)put(left,from([.12,-.27,.3]),[-.05,-.15,1],[0,-1,0],k*this.sitting)}
    switch(this.shown){
      case 'phone':
        nod(.05+Math.sin(t*1.9)*.03,-.12)
        if(free)put(right,from([-.125,-.035,.075],this.head.getWorldPosition(new V())),[.22,.95,-.3],[1,.05,.1]);knees()
        break
      case 'text':
        nod(.42,-.08)
        if(free)put(right,from([-.09,-.07,.27]),[.3,.55,.6],[.1,.75,-.65]);knees()
        break
      case 'smoke':case 'drink':{
        const mouth=this.head.getWorldPosition(new V()),smoke=this.shown==='smoke'
        nod(-.12*sip,0)
        if(free)put(right,from(smoke?[-.2,-.2,.16]:[-.17,-.13,.24]).lerp(from(smoke?[-.1,-.115,.16]:[-.085,-.075,.19],mouth),sip),
          smoke?[.5,.2+.65*sip,.8-1.1*sip]:[.25,.1+.25*sip,1-.5*sip],smoke?[.6,-.2,-.6*sip-.2]:[1,0,-.2])
        knees()
        break
      }
      case 'arms':
        nod(Math.sin(t*.7)*.05,Math.sin(t*.43)*.3)
        put(left,from([-.075,-.045,.195]),[-1,.12,-.12],[0,0,-1]);put(right,from([.075,-.09,.175]),[1,.18,-.2],[0,0,-1])
        break
      case 'watch':
        nod(.36,.16)
        put(left,from([.03,-.03,.27]),[-1,.12,.12],[0,-1,-.2])
        break
      case 'look':{
        const eyes=this.head.getWorldPosition(new V())
        nod(.04,Math.sin(t*.31)*.35)
        // The gear follows the head, so carry it there by the same amount.
        const lift=from(this.outfit.prop==='camera'?[0,.045,.17]:[0,.05,.165],eyes),spin=turn.clone()
        if(this.outfit.prop==='glass')spin.multiply(new T.Quaternion().setFromAxisAngle(X,-Math.PI/2))
        const chestTurn=this.chest.getWorldQuaternion(new T.Quaternion()).invert()
        this.gear.position.lerp(this.chest.worldToLocal(lift.clone()),k);this.gear.quaternion.slerp(chestTurn.multiply(spin),k)
        put(left,lift.clone().add(way([.085,-.075,-.02]).multiplyScalar(.115)),[-.25,.75,.6],[-1,0,.2]);put(right,lift.clone().add(way([-.085,-.075,-.02]).multiplyScalar(.115)),[.25,.75,.6],[1,0,.2])
        break
      }
      case 'talk':{
        const beat=Math.sin(t*2.7)*.5+Math.sin(t*4.3+1)*.3,wide=.03*Math.sin(t*1.7)
        nod(Math.sin(t*3.1)*.06,Math.sin(t*.9)*.12)
        put(left,from([.17+wide,-.15+.055*beat,.24]),[-.2,.3,.9],[-.5,.8,.1]);if(free&&!this.carries)put(right,from([-.17-wide,-.13-.06*beat,.25]),[.2,.35,.9],[.5,.8,.1])
        break
      }
      case 'listen':
        nod(.05+.07*Math.max(0,Math.sin(t*2.1))**3,Math.sin(t*.5)*.08);knees()
        break
      case 'rest':
        nod(.05+Math.sin(t*.4)*.06,Math.sin(t*.27)*.5);knees()
        if(this.sitting&&free&&!this.carries)put(right,from([-.12,-.27,.3]),[.05,-.15,1],[0,-1,0],k*this.sitting)
        break
    }
  }
  private get carries(){return !!this.outfit.prop&&['cup','case','bag','cigarette','umbrella'].includes(this.outfit.prop)}
  private pose(){
    for(const arm of this.arms){
      const holding=!!this.aim||!!this.grip||arm.side<0&&!!this.outfit.prop&&!['glass','camera','none','cigarette'].includes(this.outfit.prop)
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
  private reach(arm:Arm,target:T.Vector3,elbowed?:T.Vector3){
    const a=arm.upper.getWorldPosition(new V()),b=arm.fore.getWorldPosition(new V()),c=arm.hand.getWorldPosition(new V())
    const l1=a.distanceTo(b),l2=b.distanceTo(c),line=target.clone().sub(a),d=Math.min(line.length(),(l1+l2)*.995)
    line.normalize()
    const out=elbowed?.clone()??new V(arm.side*.55,-1,-.25).transformDirection(this.chest.matrixWorld)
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
  return [0,0,0,1,1,1,2,2,3,4,5,5].map((role,id)=>new Actor(role,scene,people,id))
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
