import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Fall} from './fall'
import {type Contract,type Kit,type Region,type Injury,equipment,objective,evaluate,progress,injury,limit,maps,visions,difficulties} from './content'
import {Ground} from './ground'
import {Crowd} from './crowd'
import {Gore,Interior,autopsy,type Autopsy,type Wound} from './gore'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {ambience,cinema,radio,sound} from './audio'
import * as T from 'three'
import {Rifle} from './rifle'
import {FlightLens} from './flight'
import {world,dispose} from './world'
import {cast,projectile,lanes,type Actor,type People} from './actors'
import {optics} from './optics'
import {$,cash,pad,clock,career,type Result} from './profile'

const V=T.Vector3, clamp=T.MathUtils.clamp
const origin=new V(0,20,0)

// The path is kept twice: in world space for cameras and particles, and in the
// character's rest pose for clothing, bones and organs.
type Path=Wound&{from:T.Vector3,to:T.Vector3,graze?:T.Vector3}
type Flight={mark:Actor,point:T.Vector3,dir:T.Vector3,side:T.Vector3,elapsed:number,hit:boolean,path:Path,xray:boolean,
  report:Autopsy,wound:Injury,staged?:boolean,exited?:boolean,front?:number,seat?:T.Vector3,ghost?:T.Object3D,fall?:Fall,beating?:boolean,landed?:boolean}
const approach=1.94,dissection=3.1,aftermath=2.3,spin=42
const pace=()=>[1.8,1,.62][career.duration]
// Seconds for a sound at the mark to reach the shooter.
const lag=(p:T.Vector3)=>origin.distanceTo(p)/343

export class Game{
  private canvas=$('world') as HTMLCanvasElement
  private ctx=($('overlay') as HTMLCanvasElement).getContext('2d')!
  private renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:'high-performance'})
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(36,1,.19,1000)
  private port!:ReturnType<typeof world>
  private mission!:Contract
  private spec=equipment(career)
  private vision=0
  private breath=0
  private lastShot?:Flight
  private returnToReport?:()=>void
  get canReplay(){return !!this.lastShot}
  private crowd?:Crowd
  private get unlimited(){return !!this.mission.range}
  // Silent contracts issue subsonic rounds. Nobody hears the rifle.
  private get quiet(){return this.mission.mode===4}
  private get supply(){return this.mission.difficulty===4?10:30}
  // Each Endless wave is one step harder than the last.
  private get difficulty(){return Math.min(4,this.mission.difficulty+Math.max(0,this.result.wave-1))}
  private get recoil(){return this.cooldown/this.spec.cycle*.62}
  private get capacity(){return this.spec.capacity}
  private get holding(){return this.steady&&this.breath>0}
  private get shake(){return [0,.5,1.3][career.shake]}
  private actors:Actor[]
  private rifle!:Rifle
  private transition=0
  private lensFov=6
  private focus?:Actor
  private dwell=0
  private unlockedAt=-1000
  private bolt=false
  private bullet=projectile()
  private lens:FlightLens
  private gore:Gore
  private interior?:Interior
  private env:T.Texture
  // A hot trail marks the wound channel, even where bone hides the round.
  private trail=new T.Mesh(new T.CylinderGeometry(.0042,.0014,1,10,1,true).translate(0,-.5,0),
    new T.MeshBasicMaterial({color:0xff7a3a,transparent:true,opacity:.5,blending:T.AdditiveBlending,depthTest:false,depthWrite:false}))
  private swapped:{mesh:T.Mesh,material:T.Material|T.Material[]}[]=[]
  // Gear fades to a thin shell so it never hides the wound.
  private shell=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec3 n,v;void main(){float r=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(.32,.46,.58)*pow(r,2.6)*.42,1.);}'
  })
  private ray=new T.Raycaster()
  private cursor=new T.Vector2()
  private aim=new T.Vector2()
  private flight?:Flight
  private running=false
  private paused=false
  private nextCall=2
  private frame=0
  private last=0
  private zoom=0
  private yaw=0
  private pitch=0
  private fov=36
  private steady=false
  private scan=false
  private ammo=5
  private reserve=25
  private reload=0
  private cooldown=0
  private notice=0
  private streak=0
  private endDelay=0
  private result!:Result

  private get active(){return this.running&&!this.paused}
  constructor(private onPause:()=>void,private onFinish:(r:Result)=>void,private people:People){
    this.actors=cast(this.scene,people)
    const pmrem=new T.PMREMGenerator(this.renderer)
    this.env=pmrem.fromScene(new RoomEnvironment(),.04).texture
    pmrem.dispose()
    this.lens=new FlightLens(this.bullet,this.env)
    this.gore=new Gore(this.env)

    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate=false
    this.renderer.shadowMap.needsUpdate=true
    this.camera.rotation.order='YXZ'
    window.addEventListener('resize',()=>{if(this.running)this.resize()})
    window.addEventListener('blur',()=>this.pause())
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause()})
    this.canvas.oncontextmenu=e=>e.preventDefault()
    this.canvas.onmousemove=e=>{
      if(!this.active||this.flight)return
      if(!document.pointerLockElement)this.cursor.set(e.clientX,e.clientY)
      if(this.zoom){
        const scale=this.lensFov*Math.PI/180/innerHeight*career.sensitivity/100
        this.yaw-=e.movementX*scale
        this.pitch-=e.movementY*scale
      }
    }
    this.canvas.onmousedown=e=>{
      if(!this.active||this.flight||this.endDelay)return
      if(!this.zoom)this.cursor.set(e.clientX,e.clientY)
      if(e.button===2)this.scope()
      if(e.button===0)this.shoot()
    }
    this.canvas.onwheel=e=>{
      e.preventDefault()
      if(!this.active||this.flight||this.endDelay)return
      if(!this.zoom){this.scope();return}
      this.zoom=clamp(this.zoom-Math.sign(e.deltaY)*2,2,this.spec.zoom)
      sound('click')
    }
    document.addEventListener('pointerlockchange',()=>{
      if(!document.pointerLockElement&&this.active&&this.zoom){
        this.unlockedAt=performance.now()
        this.scope()
      }
    })
    window.addEventListener('keydown',e=>{
      if(!this.active)return
      if(e.key==='Tab')e.preventDefault()
      if(e.repeat)return
      if(this.returnToReport){if(e.code==='Space'||e.key==='Escape')this.endFlight();return}
      if(e.key==='Escape'){
        e.preventDefault()
        if(this.zoom)this.scope()
        else if(performance.now()-this.unlockedAt>120)this.pause()
        return
      }
      if(e.code==='KeyP'){this.pause();return}
      if(this.flight){
        if(e.code==='Space'){e.preventDefault();this.endFlight()}
        return
      }
      if(e.code==='KeyV'&&!this.endDelay)this.replay()
      if(e.code==='KeyN'&&this.spec.vision){
        this.vision=(this.vision+1)%(this.spec.vision+1)
        this.notify(visions[this.vision])
      }
      if(e.key==='Shift')this.steady=true
      if(e.key==='Tab'&&this.difficulty<4)this.scan=true
      if(e.code==='KeyR')this.load()
      if(e.code==='KeyQ')this.scope()
    })
    window.addEventListener('keyup',e=>{
      if(e.key==='Shift')this.steady=false
      if(e.key==='Tab')this.scan=false
    })
  }
  private resize(){
    const w=innerWidth,h=innerHeight
    this.camera.aspect=w/h
    this.fov=Math.max(36,T.MathUtils.radToDeg(2*Math.atan(.51/this.camera.aspect)))
    const px=Math.min([.72,1,1.6,2][career.quality],devicePixelRatio)
    this.renderer.setPixelRatio(px)
    this.renderer.setSize(w,h,false)
    this.ctx.canvas.width=w*px;this.ctx.canvas.height=h*px
    this.ctx.setTransform(px,0,0,px,0,0)
  }
  start(m:Contract,kit:Kit){
    this.stop()
    this.mission=m
    this.spec=equipment(kit)
    this.vision=0;this.breath=this.spec.breath
    this.lastShot=undefined
    this.actors.forEach(a=>{a.reset(a.lane);a.body.removeFromParent();a.shadow.removeFromParent()})
    this.gore.group.removeFromParent()
    dispose(this.scene);this.scene.clear();this.rifle?.dispose()
    this.renderer.shadowMap.enabled=career.quality>0
    this.renderer.shadowMap.needsUpdate=true
    this.port=world(this.scene,m,career.quality)
    this.rifle=new Rifle(this.port.sky,this.spec)
    ambience(m.map,m.weather,this.spec.gun)
    cinema.prepare(approach/pace(),spin/Math.PI/2)
    this.scene.add(this.gore.group);this.gore.clear();this.gore.level=career.gore
    this.prepare()
    for(const a of this.actors){
      this.scene.add(a.body,a.shadow)
      a.body.visible=a.shadow.visible=!m.range
      a.setDifficulty(m.difficulty)
    }
    this.result={kills:0,shots:0,score:0,civilians:0,time:0,streak:0,ids:[],moving:0,far:0,broken:0,reason:'',won:false,
      escaped:[],headshots:0,wave:Number(m.mode===6),alarm:false}
    this.port.update(0);this.port.dust(2)
    this.wave()
    this.crowd=m.range?undefined:this.populate()
    this.cursor.set(innerWidth/2,innerHeight/2)
    const supply=m.mode===5?m.goal:this.supply
    this.ammo=Math.min(this.capacity,supply);this.reserve=supply-this.ammo
    this.zoom=this.cooldown=this.reload=this.streak=this.endDelay=0
    this.nextCall=2
    this.running=true
    $('objective').querySelector('small')!.textContent=maps[m.map]+' • '+m.name
    this.notify(objective(m),5)
    this.resume()
  }
  private populate(){
    return new Crowd(new Ground(this.port.yard,origin),this.actors,this.difficulty,this.quiet,origin,{
      escaped:a=>{
        if(a.value<0)return
        this.result.escaped.push(a.id)
        this.notify(a.identity+' escaped'+(this.mission.mode===6?'  •  '+this.result.escaped.length+' of '+limit:''),2)
      },
      expired:a=>this.expire(a),
      calling:a=>{this.notify(a.identity+' is raising the alarm',2.4);sound('lock')},
      drip:a=>{
        const at=a.chest.getWorldPosition(new V());at.y*=a.wounded?.region==='leg'?.6:.9
        this.gore.spray(at,new V(0,-1,0),.5,5,.6)
      }
    })
  }
  private advance(){
    const r=this.result
    r.wave++
    for(const a of this.actors)a.setDifficulty(this.difficulty)
    this.wave();this.crowd!.reset(this.difficulty)
    this.reserve+=Math.min(15,this.supply)
    this.notify('Wave '+r.wave+'  •  '+difficulties[this.difficulty],2.4)
  }
  // Build the anatomy and compile its shaders before the first shot needs them.
  private prepare(){
    this.lens.render(this.renderer,this.scene,this.camera,0)
    this.people.anatomy()
    if(career.gore<2||this.interior)return
    this.interior=new Interior(this.people.anatomy(),this.env)
    const mark=this.actors[0],still=new V()
    const f={mark,path:{entry:still,exit:still,from:still,to:still},report:{fractures:[]}} as unknown as Flight
    this.stage(f)
    // Draw it once, unseen, so the geometry is on the graphics card as well.
    const view=this.camera.clone(),at=mark.body.position
    view.position.set(at.x,at.y+1.2,at.z+4);view.lookAt(at.x,at.y+1,at.z);view.updateMatrixWorld()
    this.bullet.visible=true
    this.lens.xray(this.renderer,this.scene,view,1)
    this.bullet.visible=false
    this.unstage(f)
  }
  private figure(f:Flight){
    const body=f.ghost??f.mark.body
    return {body,mesh:body.getObjectByName('casual-walker') as T.SkinnedMesh}
  }
  private stage(f:Flight){
    const {body,mesh}=this.figure(f),m=mesh.material as T.Material,u=m.userData.uniforms
    this.lens.closeup.add(body,this.gore.group,this.trail)
    this.trail.renderOrder=5;this.trail.visible=false
    m.transparent=true;m.depthWrite=false;m.needsUpdate=true
    u.uXray.value=1
    const middle=f.path.entry.clone().lerp(f.path.exit,.5)
    u.uFocus.value.set(middle.x,middle.y,middle.z,.26)
    body.traverse(o=>{
      if(o instanceof T.Mesh&&!(o instanceof T.SkinnedMesh)){this.swapped.push({mesh:o,material:o.material});o.material=this.shell}
    })
    this.interior!.attach(mesh,f.path,f.report)
    f.staged=true
  }
  private unstage(f:Flight){
    if(!f.staged)return
    const {body,mesh}=this.figure(f),m=mesh.material as T.Material
    this.interior!.detach();this.trail.removeFromParent()
    for(const {mesh,material} of this.swapped)mesh.material=material
    this.swapped=[]
    m.transparent=false;m.depthWrite=true;m.needsUpdate=true
    m.userData.uniforms.uXray.value=0
    this.scene.add(body,this.gore.group)
    this.bullet.scale.setScalar(1);this.bullet.children.at(-1)!.visible=true
    f.staged=false
  }
  private trace(mark:Actor,point:T.Vector3,dir:T.Vector3):Path{
    const hits=this.ray.intersectObject(mark.mesh,false),rest=mark.mesh.geometry.attributes.rest
    const local=(h:T.Intersection)=>{
      const out=new V(),v=new V(),{a,b,c}=h.face!,k=h.barycoord!
      return out.addScaledVector(v.fromBufferAttribute(rest,a),k.x).addScaledVector(v.fromBufferAttribute(rest,b),k.y).addScaledVector(v.fromBufferAttribute(rest,c),k.z)
    }
    if(hits.length){
      // An arm can cover the torso, and the two sit far apart in the rest pose.
      // Follow the longest stretch whose length agrees in both spaces.
      const marks=hits.map(h=>({at:h.distance,point:h.point,rest:local(h)}))
      let best:Path|undefined,reach=.03
      for(const a of marks)for(const b of marks){
        const d=b.at-a.at,k=a.rest.distanceTo(b.rest)/d
        if(d>reach&&d<.46&&k>.8&&k<1.25){reach=d;best={entry:a.rest,exit:b.rest,from:a.point.clone(),to:b.point.clone()}}
      }
      if(best){
        if(best.from.distanceTo(hits[0].point)>.05)best.graze=marks[0].rest
        return best
      }
    }
    // The round clipped equipment. Carry it through the nearest joint instead.
    const name=point.y-mark.body.position.y>1.55?'head':point.y-mark.body.position.y>.95?'chest':'thigh_R'
    const bone=mark.body.getObjectByName(name)!
    const inside=bone.worldToLocal(point.clone()).applyMatrix4(this.people.tailor.boneAt(name))
    const heading=dir.clone().transformDirection(bone.matrixWorld.clone().invert()).transformDirection(this.people.tailor.boneAt(name))
    return {entry:inside,exit:inside.clone().addScaledVector(heading,.22),from:point.clone(),to:point.clone().addScaledVector(dir,.22)}
  }
  // Which part of the body the round crossed, measured in the rest pose.
  private region({entry,exit}:Wound):Region{
    if(entry.y>1.54)return 'head'
    const middle=entry.clone().lerp(exit,.5),joint=(name:string)=>new V().setFromMatrixPosition(this.people.tailor.boneAt(name))
    const near=(names:string[])=>Math.min(...names.slice(1).map((name,i)=>
      new T.Line3(joint(names[i]),joint(name)).closestPointToPoint(middle,true,new V()).distanceTo(middle)))
    if(entry.y>1.45&&Math.abs(entry.x)<.1)return 'neck'
    if(['L','R'].some(s=>near(['upperarm_'+s,'forearm_'+s,'hand_'+s])<.07))return 'arm'
    return middle.y<joint('thigh_L').y-.04?'leg':'torso'
  }
  private wave(){
    const positions=lanes.map(([x,z,r],i)=>{
      if(!this.mission.map||this.mission.range)return [x,z,r]
      const shift=Math.sin(i*17+this.mission.map*13)
      return [x+shift*1.35,z+shift*(z<65?1.7:2.7),r]
    })
    this.port.yard.updateMatrixWorld(true)
    this.clearIntel();this.bolt=false;this.transition=0
    this.port.cover.forEach(o=>o.updateMatrixWorld(true))
    for(const actor of this.actors){
      if(this.mission.range){actor.alive=false;continue}
      let index=Math.floor(Math.random()*positions.length)
      // A stationary mark cannot walk out of cover. Require an open torso sightline.
      for(let attempt=0;attempt<24;attempt++){
        actor.reset(positions[index])
        if(actor.speed)break
        const clear=[-.13,0,.13].every(x=>{
          const torso=actor.body.position.clone().add(new V(x,1.12,0))
          const range=origin.distanceTo(torso)
          this.ray.set(origin,torso.sub(origin).normalize())
          const obstacle=this.ray.intersectObjects(this.port.cover,true)[0]
          return !obstacle||obstacle.distance>range
        })
        if(clear)break
        index=(index+1)%positions.length
      }
      positions.splice(index,1)
    }
  }
  bank(){
    if(this.flight)this.endFlight()
    const r=this.result
    r.won=r.kills>0;r.reason='Hunt banked'
    this.stop();this.onFinish(r)
  }
  stop(){
    cinema.end()
    if(this.flight)this.unstage(this.flight)
    this.removeGhost()
    $('autopsy').hidden=true
    this.canvas.style.filter=''
    this.returnToReport=undefined
    radio(false)
    this.running=false
    cancelAnimationFrame(this.frame)
    this.unlock()
    this.flight=undefined
    this.bullet.visible=false
    this.clearIntel()
    this.scan=this.steady=false
  }
  private pause(){
    if(!this.active)return
    if(this.returnToReport){this.endFlight();return}
    radio(false);cinema.end()
    this.paused=true;this.steady=this.scan=false
    cancelAnimationFrame(this.frame)
    this.unlock()
    this.onPause()
  }
  resume(){
    this.resize();this.paused=false
    if(this.zoom)this.lock()
    this.last=performance.now()
    this.tick(this.last)
  }
  private lock(){
    // Relative input is optional. Windowed browsers can also pan at the edges.
    try{this.canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
  }
  private unlock(){if(document.pointerLockElement===this.canvas)document.exitPointerLock()}
  private scope(){
    sound('scope')
    this.clearIntel()
    if(this.zoom){this.zoom=0;this.unlock();return}
    this.transition=0
    this.view(0)
    this.setRay()
    const angle=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,0,-1),this.ray.ray.direction),'YXZ')
    this.yaw=angle.y;this.pitch=angle.x
    this.zoom=6;this.lensFov=6;this.notify('')
    this.lock()
  }
  private view(dt:number){
    const c=this.camera
    c.position.copy(origin)
    const kick=Math.max(0,this.recoil-.34)**2*.54*this.shake*(1.6-this.spec.stability/110)
    this.transition=clamp(this.transition+(this.zoom?1:-1)*dt*4.4,0,1)
    if(this.transition>0||this.zoom){
      if(this.zoom&&!document.pointerLockElement){
        const edge=(x:number,size:number)=>x<12?1:x>size-12?-1:0
        this.yaw+=edge(this.cursor.x,innerWidth)*dt*.58/this.zoom
        this.pitch+=edge(this.cursor.y,innerHeight)*dt*.58/this.zoom
      }
      const sway=this.holding?0:.0014*this.spec.sway*[.16,1,1.3,1.55,1.85][this.difficulty]*75/this.spec.accuracy
      this.yaw=clamp(this.yaw,-.66,.66)
      this.pitch=clamp(this.pitch,-.47,.1)
      const f=T.MathUtils.smoothstep(this.transition,0,1)
      if(this.zoom)this.lensFov=T.MathUtils.damp(this.lensFov,36/this.zoom,23,dt)
      c.rotation.set(T.MathUtils.lerp(-.166,this.pitch+Math.sin(this.result.time*2)*sway,f)+kick,(this.yaw+Math.cos(this.result.time*1.53)*sway)*f,0)
      c.fov=T.MathUtils.lerp(this.fov,this.lensFov,f)
      this.aim.set(innerWidth/2,innerHeight/2)
    }else{
      c.fov=this.fov
      c.rotation.set(-.166+kick,0,0)
      this.aim.copy(this.cursor)
    }
    c.updateProjectionMatrix();c.updateMatrixWorld()
  }
  private setRay(){
    this.ray.setFromCamera(new T.Vector2(2*this.aim.x/innerWidth-1,1-2*this.aim.y/innerHeight),this.camera)
  }
  private notify(text:string,seconds=1.6){
    $('toast').textContent=text;this.notice=seconds
  }
  private load(){
    if(this.reload||this.ammo===this.capacity||!this.reserve&&!this.unlimited)return
    this.reload=this.spec.reload
    sound('load')
  }
  private shoot(){
    if(this.mission.mode===4&&this.result.alarm)return
    if(this.cooldown>0||this.reload||(!this.zoom&&this.transition>0))return
    if(this.zoom)this.transition=1
    if(!this.ammo){this.load();return}
    this.view(0)
    this.setRay()
    this.ammo--;this.result.shots++
    this.cooldown=this.spec.cycle;this.bolt=true
    sound('shot',1,0,this.quiet?.4:1)
    const dir=this.ray.ray.direction.clone()
    let mark:Actor|undefined,hit:T.Intersection|undefined
    for(const a of this.actors){
      if(!a.alive)continue
      const first=this.ray.intersectObject(a.body,true)[0]
      if(first&&(!hit||first.distance<hit.distance)){mark=a;hit=first}
    }
    const blocker=this.ray.intersectObjects(this.port.cover,true)[0]
    const prop=this.ray.intersectObjects(this.port.props,false)[0]
    if(prop&&(!hit||prop.distance<hit.distance)&&(!blocker||prop.distance<blocker.distance)){
      this.crowd?.shot(dir,prop.distance,prop.point)
      this.port.smash(prop.object as T.Mesh);this.port.burst(prop.point);sound('debris')
      this.notify(prop.object.name+' destroyed',.8)
      if(this.mission.range)this.result.kills++
      else{this.result.broken++;this.streak=0}
      return
    }
    if(!mark||!hit||blocker?.distance<hit.distance){
      if(blocker){this.port.burst(blocker.point);sound('debris')}
      const floor=dir.y<0?-origin.y/dir.y:400,reach=Math.min(blocker?.distance??400,floor)
      this.crowd?.shot(dir,reach,origin.clone().addScaledVector(dir,reach))
      this.streak=0
      this.notify(mark?'Shot blocked':'Miss',.8)
      return
    }
    this.clearIntel()
    this.crowd?.shot(dir,hit.distance,undefined,mark)
    const path=this.trace(mark,hit.point,dir),report=autopsy(this.people.anatomy(),path)
    const wound=injury(this.region(path),[...report.organs,...report.bones],this.spec.power,!!mark.wounded||mark.value<0)
    const shot:Flight={mark,dir,report,wound,point:hit.point,side:dir.clone().cross(new V(0,1,0)).normalize(),elapsed:0,hit:false,path,xray:false}
    if(mark.value>0&&wound.lethal){
      this.lastShot={...shot,ghost:clone(mark.body)}
      if(career.camera==='all'||career.camera==='valuable'&&(mark.value>=1500||path.entry.y>1.54)){
        this.flight=this.examine(shot);cinema.begin(approach/pace(),spin/Math.PI/2);this.notify('');return
      }
    }
    this.impact(shot)
  }
  private examine(f:Flight){
    f.xray=career.gore===2&&!!this.interior
    return f
  }
  replay(done?:()=>void){
    const shot=this.lastShot
    if(!shot||this.flight)return
    this.clearIntel()
    const ghost=clone(shot.ghost!)
    ;(ghost.getObjectByName('casual-walker') as T.SkinnedMesh).material=this.people.tailor.fabric(shot.mark.outfit)
    this.scene.add(ghost)
    shot.mark.body.visible=false
    this.flight=this.examine({...shot,ghost})
    this.returnToReport=done
    this.notify('');cinema.begin(approach/pace(),spin/Math.PI/2,true)
    if(done){this.running=true;this.zoom=0;this.resume()}
  }
  private removeGhost(){
    if(this.flight?.ghost){
      this.flight.ghost.removeFromParent()
      this.flight.mark.body.visible=!this.flight.mark.gone
    }
  }
  // Entry and exit are separate moments when the X-ray slows time between them.
  private wound(f:Flight,exit:boolean){
    if(!career.gore){if(!exit)this.port.burst(f.point);return}
    const {from,to}=f.path,head=f.path.entry.y>1.54
    if(exit){
      this.gore.spray(to,f.dir,head?5.6:4.4,head?190:130,.5)
      if(this.flight)sound('splat',f.xray?.5:1)
    }else{
      this.gore.bleed((this.figure(f).mesh.material as T.Material).userData.uniforms,f.path,this.figure(f).body,!f.ghost)
      if(f.path.graze)(this.figure(f).mesh.material as T.Material).userData.uniforms.uWound.value[2].set(...f.path.graze.toArray(),.05)
      this.gore.spray(from,f.dir.clone().negate(),1.7,46,.7)
    }
  }
  private impact(f:Flight){
    const {mark,point,dir,wound}=f
    if(!wound.lethal){this.injure(f);return}
    mark.hit(point,dir,this.port.obstacles)
    this.crowd?.fell(mark)
    this.wound(f,false)
    if(!f.xray)this.wound(f,true)
    // Without the camera, the slap of the hit has to travel back.
    sound('hit',f.xray?.52:1,this.flight?0:lag(point),this.flight?1:.5)
    const r=this.result
    if(mark.value<0){
      this.streak=0;r.civilians++;r.score+=mark.value
      this.notify('Civilian  •  '+cash(mark.value))
      return
    }
    this.streak++;r.kills++;r.ids.push(mark.id)
    if(wound.region==='head')r.headshots++
    if(mark.moving)r.moving++
    if(mark.body.position.distanceTo(origin)>105)r.far++
    r.streak=Math.max(r.streak,this.streak)
    const multiplier=this.streak>=5?2:this.streak>=3?1.5:1
    const bonus=wound.bonus+(mark.moving?.3:0)+(mark.body.position.distanceTo(origin)>105?.25:0)
    const award=Math.round(mark.value*(1+bonus)*multiplier)
    r.score+=award
    this.notify((wound.bonus?wound.title:mark.name)+'  +'+cash(award)+(multiplier>1?'  •  '+multiplier+'× streak':''))
  }
  // A limb or gut shot leaves the mark running, bleeding or both.
  private injure(f:Flight){
    const {mark,path,wound,dir}=f
    this.crowd!.hurt(mark,wound)
    if(career.gore){
      this.gore.bleed(mark.fabric,path,mark.body,false)
      this.gore.spray(path.from,dir.clone().negate(),1.4,26,.7);this.gore.spray(path.to,dir,3,60,.5)
    }else this.port.burst(f.point)
    sound('hit',1.1,lag(f.point),.4)
    this.notify(wound.title+'  •  '+mark.identity+' wounded',2)
  }
  private expire(a:Actor){
    const r=this.result,award=Math.round(a.value*.5)
    a.hit(a.chest.getWorldPosition(new V()),new V(0,-.3,.25),this.port.obstacles)
    this.gore.settle(a.body);this.crowd!.fell(a)
    r.kills++;r.ids.push(a.id);r.score+=award
    this.notify(a.identity+' bled out  +'+cash(award),2)
  }
  private endFlight(){
    cinema.end()
    const f=this.flight,replay=f?.ghost
    if(f){
      this.unstage(f)
      if(!replay&&!f.hit){f.xray=false;this.impact(f)}
    }
    this.removeGhost()
    $('autopsy').hidden=true
    this.bullet.visible=false
    this.flight=undefined
    if(!replay)this.cooldown=this.spec.cycle*.74
    if(this.returnToReport){
      const done=this.returnToReport;this.stop();done()
    }
  }
  private chase(dt:number){
    const f=this.flight!
    dt*=pace()
    f.elapsed+=dt
    const u=Math.min(1,f.elapsed/approach)
    if(f.xray&&u===1&&f.elapsed<approach+dissection){this.dissect(f,(f.elapsed-approach)/dissection,dt);return}
    if(f.staged){
      // Cut to the wide shot as the slowed spray returns to full speed.
      this.unstage(f)
      cinema.release(lag(f.point))
      this.gore.spray(f.path.to,f.dir,4.6,120,.5)
    }
    const progress=.02+.98*(1-(1-u)**1.4)
    const pos=origin.clone().lerp(f.point,progress)
    const c=this.camera
    this.bullet.position.copy(pos)
    this.bullet.quaternion.setFromUnitVectors(new V(0,0,-1),f.dir)
    this.bullet.rotateZ(u*spin)
    const angle=this.result.shots%2?1:-1
    this.bullet.visible=u<1
    const swing=Math.sin(u*Math.PI)
    c.position.copy(pos).addScaledVector(f.dir,-1.7+1.1*swing-1.6*u**5)
      .addScaledVector(f.side,angle*(.46+1.22*swing))
    c.position.y+=.36+.51*swing
    const view=career.angle||1+(this.result.shots-1)%4
    if(view===1)c.position.copy(pos).addScaledVector(f.dir,-2.1).addScaledVector(f.side,.4).y+=.46
    if(view===2)c.position.copy(pos).addScaledVector(f.side,2.1).addScaledVector(f.dir,-.35).y+=.28
    if(view===3)c.position.copy(pos).addScaledVector(f.dir,-.74).y+=2.2
    if(view===4&&u>.78)c.position.lerp(f.point.clone().addScaledVector(f.side,2.4).addScaledVector(f.dir,-1),T.MathUtils.smoothstep(u,.78,1))
    c.lookAt(pos.clone().addScaledVector(f.dir,.28))
    c.fov=39-6*swing;c.updateProjectionMatrix()
    if(u===1&&!f.hit){
      this.strike(f)
    }
    if(f.hit){
      const pan=(f.elapsed-approach-(f.xray?dissection:0))/aftermath
      if(f.fall)f.fall.update(dt*.72)
      else f.mark.update(this.result.time,dt*.72)
      this.port.dust(dt*.72);this.gore.update(dt*.72)
      c.position.addScaledVector(f.side,angle*pan*.85)
      c.position.y+=pan*.47
      c.position.x+=Math.sin(pan*90)*this.shake*.055*(1-pan)**5
      const hips=(f.ghost??f.mark.body).getObjectByName('chest')!.getWorldPosition(new V())
      if(hips.y<.5&&!f.landed){f.landed=true;sound('drop',.86)}
      if(career.gore){
        // Low, close seat with a clear view of the exit side.
        f.seat??=this.seat(f,hips,angle)
        c.position.copy(f.seat).addScaledVector(f.side,-angle*pan*.5)
        c.position.y+=pan*.3
        c.position.x+=Math.sin(pan*90)*this.shake*.03*(1-pan)**5
        c.lookAt(hips.addScaledVector(f.dir,.25))
        c.fov=40-pan*4;c.updateProjectionMatrix();c.updateMatrixWorld()
      }else{
        c.lookAt(hips.addScaledVector(f.dir,.34*pan))
        c.fov=40+pan*8;c.updateProjectionMatrix()
      }
    }
    if(f.elapsed>=approach+aftermath+(f.xray?dissection:0))this.endFlight()
  }
  private seat(f:Flight,target:T.Vector3,angle:number){
    const flat=new V(f.dir.x,0,f.dir.z).normalize(),look=new T.Raycaster()
    let best=target.clone(),room=0
    for(const [s,d,h] of [[2.5,.9,.5],[-2.5,.9,.5],[2.2,-1.5,.9],[-2.2,-1.5,.9],[.6,-2.7,1.3]]){
      const p=target.clone().addScaledVector(f.side,angle*s).addScaledVector(flat,d)
      p.y=Math.max(.7,target.y+h-.35)
      const line=p.clone().sub(target),far=line.length()
      look.set(target,line.normalize());look.far=far+.3
      const wall=look.intersectObjects(this.port.cover,true)[0]
      if(!wall)return p
      if(wall.distance>room){room=wall.distance;best=target.clone().addScaledVector(line,Math.max(.9,wall.distance-.35))}
    }
    return best
  }
  private strike(f:Flight){
    if(f.ghost){
      f.fall=new Fall(f.ghost,f.point,f.dir,new V(),new T.Object3D(),this.port.obstacles)
      this.wound(f,false);if(!f.xray)this.wound(f,true)
      sound('hit',f.xray?.52:1)
    }else this.impact(f)
    if(!f.xray)cinema.release(lag(f.point))
    f.hit=true
  }
  // Follow the round through the body with time almost stopped.
  private dissect(f:Flight,s:number,dt:number){
    const {from,to,entry,exit}=f.path,length=from.distanceTo(to),body=entry.distanceTo(exit),r=f.report
    const u=this.interior!.uniforms,c=this.camera,ease=(x:number)=>1-(1-x)**2
    const turn=this.result.shots%2?1:-1,head=entry.y>1.54
    if(!f.staged){
      this.stage(f);cinema.enter(dissection/pace());f.front=-1
      // Express the camera's side of the body in the rest pose.
      const name=head?'head':entry.y>.95?'chest':'hips',bone=this.figure(f).body.getObjectByName(name)!
      const side=f.side.clone().multiplyScalar(turn).transformDirection(bone.matrixWorld.clone().invert()).transformDirection(this.people.tailor.boneAt(name))
      u.uSide.value.copy(side)
      if(head){
        const p=entry.clone().lerp(exit,.5)
        p.set(0,T.MathUtils.clamp(p.y+.012,1.685,1.715),-.02).addScaledVector(side,.08)
        u.uCut.value.set(p.x,p.y,p.z,.062)
      }
    }
    const travel=s<.24?T.MathUtils.lerp(-.34,-.012,ease(s/.24)):s<.76?T.MathUtils.lerp(-.012,length+.035,(s-.24)/.52):
      length+.035+.8*((s-.76)/.24)**1.7
    const bullet=from.clone().addScaledVector(f.dir,travel),front=travel/length*body
    this.bullet.visible=true;this.bullet.scale.setScalar(.052);this.bullet.children.at(-1)!.visible=false
    this.bullet.position.copy(bullet)
    this.bullet.quaternion.setFromUnitVectors(new V(0,0,-1),f.dir);this.bullet.rotateZ(s*24)
    this.trail.visible=travel>0
    if(travel>0){
      this.trail.position.copy(bullet);this.trail.quaternion.setFromUnitVectors(new V(0,1,0),f.dir)
      this.trail.scale.set(1,Math.min(travel,length+.05),1)
      ;(this.trail.material as T.MeshBasicMaterial).opacity=.5*(1-T.MathUtils.smoothstep(s,.78,.95))
    }
    const heart=r.organs.includes('Heart')&&front>.02
    const beat=heart?0:Math.max(0,Math.sin(f.elapsed*7.4))**6
    u.uBeat.value=beat
    if(beat>.2&&!f.beating)sound('heart',.9)
    f.beating=beat>.2
    u.uFront.value=front
    if(!f.hit&&travel>-.012)this.strike(f)
    for(const at of r.fractures)if(front>=at&&f.front!<at){
      const p=from.clone().addScaledVector(f.dir,at/body*length)
      this.gore.splinter(p,f.dir,1.9,13);this.gore.spray(p,f.dir,1.5,14,.6);sound('crack',.55+Math.random()*.15)
    }
    f.front=front
    if(!f.exited&&travel>length){f.exited=true;this.wound(f,true)}
    const slow=dt*T.MathUtils.lerp(.075,.16,T.MathUtils.smoothstep(s,.76,1))
    if(f.hit){
      if(f.fall)f.fall.update(slow*.5);else f.mark.update(this.result.time,slow*.5)
      this.gore.update(slow)
    }
    // Swing from behind the round to a side view of the exit.
    const swing=T.MathUtils.lerp(.8,-.4,T.MathUtils.smoothstep(s,0,1))
    const distance=(head?.66:.86)*(1.1-.16*Math.sin(s*Math.PI))
    const focus=from.clone().lerp(to,.5).lerp(bullet,s<.76?.34:.34*(1-(s-.76)/.24)+.08)
    c.position.copy(focus).addScaledVector(f.side,turn*Math.cos(swing)*distance).addScaledVector(f.dir,-Math.sin(swing)*distance)
    c.position.y=Math.max(.28,c.position.y+.1+.06*s)
    const kick=f.hit?Math.exp(-Math.max(0,s-.24)*26)*this.shake*.012:0
    c.position.x+=Math.sin(s*900)*kick;c.position.y+=Math.cos(s*760)*kick
    c.lookAt(focus);c.fov=38;c.updateProjectionMatrix()
    const card=$('autopsy')
    if(card.hidden&&s>.3){
      card.innerHTML='<strong>'+r.title+'</strong><span>'+r.detail+'</span><small>'+f.mark.identity+'  •  '+Math.round(origin.distanceTo(f.point))+' M</small>'
      card.hidden=false
    }
  }
  private clearIntel(){
    this.focus=undefined;this.dwell=0;$('intel').hidden=true
  }
  private identify(person:Actor|undefined,dt:number){
    if(!person||this.transition<1||!this.zoom||this.scan){this.clearIntel();return}
    if(this.focus!==person){this.clearIntel();this.focus=person}
    const delay=this.spec.dwell*(1+this.difficulty*.23),p=$('intel'),ready=this.dwell>=delay
    this.dwell+=dt
    p.hidden=false
    p.classList.toggle('protected',person.value<0)
    if(this.dwell<delay){
      p.innerHTML='<small>Scanning</small><progress max="'+delay+'" value="'+this.dwell+'"></progress>'
      return
    }
    if(!ready)sound('lock')
    const meters=Math.round(origin.distanceTo(person.body.position))
    const status=person.status
    const body=(person.value>0?'<i class="face" style="background-position:'+person.id%5*25+'% '+(person.id<5?0:100)+'%"></i>':'')+'<small>'+(person.value<0?'Civilian • Hold fire':'Target identified')+'</small><strong>'+person.identity+'</strong><em>'+person.name+'</em>'+
        '<div>Range <b>'+meters+' M</b></div><div>'+(person.value<0?'Penalty':'Bounty')+' <b>'+cash(person.value)+'</b></div><div>Status <b>'+status+'</b></div>'
    if(p.innerHTML!==body)p.innerHTML=body
  }
  private hud(){
    const r=this.result
    $('hud').hidden=!!this.flight
    $('skip').hidden=!this.flight
    if(this.flight)return
    const m=this.mission
    const count=m.mode===6?pad(r.kills)+' marks • Wave '+r.wave+' • '+r.escaped.length+' / '+limit+' escaped':m.mode===1?cash(r.score)+' / '+cash(m.goal):
      pad(progress(m,r))+' / '+pad(m.goal)+(m.wanted!==undefined||m.security?' • '+objective(m):m.range?' plates':' marks')
    if($('count').textContent!==count)$('count').textContent=count
    const time=clock(m.seconds?Math.ceil(Math.max(0,m.seconds-r.time)):r.time)
    if($('timer').textContent!==time)$('timer').textContent=time
    const amount=cash(r.score)
    if($('payout').textContent!==amount)$('payout').textContent=amount
    const ammo='<small>'+(this.reload?'Reloading':!this.ammo?'R • Reload':this.spec.name)+'</small><br><strong>'+pad(this.ammo)+'</strong> / '+(this.unlimited?'∞':pad(this.reserve))
    if($('ammo').innerHTML!==ammo)$('ammo').innerHTML=ammo
    const guide=(this.zoom?'RMB / Q / Esc Exit scope　 Wheel Zoom　 Shift Steady　 R Reload　 P Pause':'RMB Scope　 LMB Fire　 '+(this.difficulty<4?'Tab Bounties　 ':'')+'R Reload　 Esc Pause')+(this.canReplay?'　 V Replay':'')+(this.spec.vision?'　 N Vision':'')
    if($('guide').textContent!==guide)$('guide').textContent=guide
  }
  private tick=(now:number)=>{
    if(!this.active)return
    const delta=Math.max(0,(now-this.last)/1000),dt=Math.min(.1,delta)
    this.last=now
    const r=this.result
    this.notice-=dt
    if(this.notice<=0&&$('toast').textContent)$('toast').textContent=''
    if(this.flight){
      this.ctx.clearRect(0,0,innerWidth,innerHeight)
      this.ctx.fillStyle='#050608'
      this.ctx.fillRect(0,0,innerWidth,innerHeight*.09)
      this.ctx.fillRect(0,innerHeight*.91,innerWidth,innerHeight*.1)
      this.chase(Math.min(.25,delta))
      if(!this.active)return
      if(!this.flight)this.view(0)
    }else{
      if(!this.endDelay)r.time+=delta
      this.breath=clamp(this.breath+(this.steady&&this.zoom?-dt:dt*1.6),0,this.spec.breath)
      if(!this.endDelay){
        this.crowd?.update(dt);r.alarm=!!this.crowd?.alarm
        if(this.mission.mode===6&&r.escaped.length<limit&&this.actors.every(a=>a.value<0||!a.alive))this.advance()
      }
      this.cooldown=Math.max(0,this.cooldown-dt)
      if(this.bolt&&this.cooldown<.49){sound('bolt');this.bolt=false}
      if(this.reload>0){
        this.reload=Math.max(0,this.reload-dt)
        if(!this.reload){
          const take=this.unlimited?this.capacity-this.ammo:Math.min(this.capacity-this.ammo,this.reserve)
          this.ammo+=take;if(!this.unlimited)this.reserve-=take
        }
      }
      for(const a of this.actors)a.update(r.time,dt)
      this.port.update(r.time);this.port.dust(dt);this.gore.update(dt)
      if(r.time>=this.nextCall&&!this.endDelay){radio(true);this.nextCall=r.time+21+Math.random()*12}
      this.view(dt)
      if(this.transition>0&&this.transition<1){
        this.ctx.clearRect(0,0,innerWidth,innerHeight)
      }else{
        const person=optics(this.ctx,this.camera,this.actors,this.aim,this.zoom,this.holding,this.scan,Math.max(0,this.recoil-.52)*4,this.difficulty,this.spec.gun,this.breath,this.mission.weather===2,r.time)
        this.identify(person,dt)
      }
      // A bleeding mark can still finish the contract after the last round.
      const reason=evaluate(this.mission,r,this.ammo+this.reserve+Number(!!this.crowd?.waiting))
      if(reason){
        this.endDelay+=dt
        if(this.endDelay>1.3){
          r.reason=reason;r.won=reason==='Mission complete'
          this.stop();this.onFinish(r);return
        }
      }
    }
    const vision=this.zoom&&!this.flight?this.vision:0
    this.canvas.style.filter=['','brightness(1.9) grayscale(1) sepia(1) hue-rotate(63deg) saturate(3)','grayscale(1) contrast(1.8) brightness(.85)'][vision]
    for(const a of this.actors)a.thermal(vision===2)
    this.hud()
    if(this.flight?.staged)this.lens.xray(this.renderer,this.scene,this.camera,Math.min(1,(this.flight.elapsed-approach)*6)*.92)
    else if(this.flight&&!this.flight.hit)this.lens.render(this.renderer,this.scene,this.camera,this.flight.elapsed/approach)
    else this.renderer.render(this.scene,this.camera)
    if(!this.flight)this.rifle.render(this.renderer,this.cursor,r.time,dt,this.transition,this.recoil,this.reload/this.spec.reload)
    this.frame=requestAnimationFrame(this.tick)
  }
}
