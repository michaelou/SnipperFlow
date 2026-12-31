import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Fall} from './fall'
import {type Contract,type Kit,type Region,type Injury,equipment,objective,evaluate,progress,injury,limit,maps,visions,difficulties,scripted,rescue,rewards,muffle,sight,thunder,storm} from './content'
import {Ground} from './ground'
import {Solid} from './solid'
import {Sway} from './sway'
import {fly,reach,solve,tilt,zero,breeze,gust,tick as grain,type Step,type Vec} from './ballistics'
import {Crowd} from './crowd'
import {Scenario} from './scenario'
import {Gore,Interior,autopsy,type Autopsy,type Wound} from './gore'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {ambience,cinema,radio,sound} from './audio'
import * as T from 'three'
import {Rifle} from './rifle'
import {FlightLens} from './flight'
import {world,dispose,plates} from './world'
import {cast,projectile,lanes,type Actor,type People} from './actors'
import {Locals} from './locals'
import {support} from './perch'
import {Life} from './life'
import {optics} from './optics'
import {$,cash,pad,clock,career,type Result} from './profile'

const V=T.Vector3, clamp=T.MathUtils.clamp
const origin=new V(0,20,0)

// The path is kept twice: in world space for cameras and particles, and in the
// character's rest pose for clothing, bones and organs.
type Path=Wound&{from:T.Vector3,to:T.Vector3,graze?:T.Vector3}
type Flight={route:Step[],mark:Actor,point:T.Vector3,dir:T.Vector3,side:T.Vector3,elapsed:number,hit:boolean,path:Path,xray:boolean,
  report:Autopsy,wound:Injury,staged?:boolean,exited?:boolean,front?:number,seat?:T.Vector3,ghost?:T.Object3D,fall?:Fall,beating?:boolean,landed?:boolean}
// A bullet on its way. Its whole path is known when it leaves the barrel;
// people keep moving until it reaches them.
type Hole={t:number,point:T.Vector3,power:number,prop?:T.Mesh}
type Round={path:Step[],t:number,power:number,holes:Hole[],end:{t:number,point:T.Vector3,kind:'wall'|'floor'|'plate'|'sky',prop?:T.Mesh},
  intended?:Actor,scoped:boolean,call:string,streak:T.Line}
const gathering=[[-46,342,4],[-24,344,4],[-3,341,4],[19,343,4],[42,342,4],[-36,362,4],[-13,364,4],[9,361,4],[31,363,4],[52,362,4],[-46,382,4],[-22,384,4],[2,381,4],[26,383,4]]
const approach=1.94,dissection=3.1,aftermath=2.3,spin=42
const pace=()=>[1.8,1,.62][career.duration]
// Seconds for a sound at the mark to reach the shooter.
const lag=(p:T.Vector3)=>origin.distanceTo(p)/343

// Reports how far a mission has loaded, from 0 to 1, and waits for the screen to draw it.
// Before a long job, pass where it will end and about how many seconds it takes.
export type Progress=(done:number,doing?:string,seconds?:number)=>Promise<void>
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
  private sway=new Sway(6)
  private solid!:Solid
  private rounds:Round[]=[]
  private wind=breeze(0)
  // Turret settings in mils. Up and right move the point of impact that way.
  private dial={up:0,right:0}
  private lastShot?:Flight
  private returnToReport?:()=>void
  get canReplay(){return !!this.lastShot}
  private crowd?:Crowd
  private scenario?:Scenario
  private ground!:Ground
  private stormy=0
  get clues(){return this.scenario?.clues??[]}
  private get unlimited(){return !!this.mission.range}
  // Silent contracts and staged accidents issue subsonic rounds.
  private get quiet(){return this.mission.mode===4||this.mission.mode===10}
  // Nobody is named or marked while the player has to work out who is who.
  private get hidden(){return !!this.scenario?.hidden}
  private get supply(){return this.mission.difficulty===4?10:30}
  // Each Endless wave is one step harder than the last.
  private get difficulty(){return Math.min(4,this.mission.difficulty+Math.max(0,this.result.wave-1))}
  private get recoil(){return this.cooldown/this.spec.cycle*.62}
  private get capacity(){return this.spec.capacity}
  private get holding(){return this.steady&&!this.sway.winded&&this.sway.breath>0}
  private get air(){return gust(this.wind,this.result.time)}
  private get shake(){return [0,.5,1.3][career.shake]}
  // The ten marks and two workers who play every contract, then everyone present.
  private regulars:Actor[]
  private actors:Actor[]
  private locals:Locals
  private life?:Life
  private rifle!:Rifle
  private transition=0
  private lensFov=6
  private focus?:Actor
  private under?:Actor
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
  private shaded=0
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
  private gasped=false
  private result!:Result

  private get active(){return this.running&&!this.paused}
  constructor(private onPause:()=>void,private onFinish:(r:Result)=>void,private people:People){
    this.actors=this.regulars=cast(this.scene,people)
    this.locals=new Locals(this.scene,people)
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
      if(e.code.startsWith('Arrow')&&this.zoom&&!this.flight){
        e.preventDefault()
        this.turn(e.code==='ArrowUp'?1:e.code==='ArrowDown'?-1:0,e.code==='ArrowRight'?1:e.code==='ArrowLeft'?-1:0,e.repeat?.2:.1)
        return
      }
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
      if(e.code==='Digit0'&&this.zoom){this.dial={up:0,right:0};sound('click')}
      if(e.code==='KeyV'&&!this.endDelay)this.replay()
      if(e.code==='KeyN'&&this.spec.vision){
        this.vision=(this.vision+1)%(this.spec.vision+1)
        this.notify(visions[this.vision])
      }
      if(e.key==='Shift')this.steady=true
      if(e.key==='Tab'&&this.difficulty<4&&!this.hidden)this.scan=true
      if(e.code==='KeyF')this.tag()
      if(e.code==='KeyR')this.load()
      if(e.code==='KeyQ')this.scope()
    })
    window.addEventListener('keyup',e=>{
      if(e.key==='Shift')this.steady=false
      if(e.key==='Tab')this.scan=false
    })
  }
  // Mark a suspect, so they can be followed around the scene.
  private tag(){
    const a=this.zoom?this.focus:this.under
    if(!a||!a.alive)return
    a.tagged=!a.tagged;sound('click')
    this.notify(a.tagged?'Tagged':'Tag removed',.9)
  }
  private turn(up:number,right:number,step:number){
    const set=(v:number,d:number,limit:number)=>Math.round(clamp(v+d*step,-limit,limit)*10)/10
    this.dial={up:set(this.dial.up,up,15),right:set(this.dial.right,right,6)}
    sound('click')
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
  // Each step hands the screen back, so the loading screen can draw between them.
  async start(m:Contract,kit:Kit,step:Progress){
    this.stop()
    await step(this.rifle?0:.18,'Building '+maps[m.map],1.2)
    this.mission=m
    this.spec=equipment(kit)
    this.vision=0;this.sway=new Sway(this.spec.breath)
    this.dial={up:0,right:0};this.wind=breeze(m.weather)
    this.lastShot=undefined
    this.actors.forEach(a=>{a.reset(a.lane);a.body.removeFromParent();a.shadow.removeFromParent()})
    this.gore.group.removeFromParent()
    dispose(this.scene);this.scene.clear();this.rifle?.dispose()
    this.renderer.shadowMap.enabled=career.quality>0
    // From High up people cast real shadows, which are redrawn as they move.
    this.renderer.shadowMap.needsUpdate=true;this.shaded=0
    this.actors=[...this.regulars,...m.range?[]:this.locals.gather(m.map,m.weather,career.quality)]
    this.port=world(this.scene,m,career.quality)
    // The canyon is shot from a high rim. Every other post is a rooftop.
    origin.y=this.port.long?60:20
    this.camera.far=this.port.long?2200:1000
    this.solid=new Solid(this.port.yard)
    this.gore.floor=this.floor
    await step(.19,'Loading your rifle')
    this.rifle=new Rifle(this.port.sky,this.spec)
    ambience(m.map,m.weather,this.spec.gun)
    cinema.prepare(approach/pace(),spin/Math.PI/2)
    this.scene.add(this.gore.group);this.gore.clear();this.gore.level=career.gore
    for(const a of this.actors){
      this.scene.add(a.body,a.shadow)
      a.body.visible=a.shadow.visible=!m.range
      a.soften(career.quality>1);a.setDifficulty(m.difficulty);a.helmet(m.difficulty===0)
    }
    await this.prepare(step)
    await step(.97,'Sending people out')
    this.result={kills:0,shots:0,score:0,civilians:0,time:0,streak:0,ids:[],moving:0,far:0,broken:0,reason:'',won:false,
      escaped:[],headshots:0,wave:Number(m.mode===6),alarm:false,targets:0,wrong:0,lost:false,exposed:false,spent:false,taken:false}
    this.scenario=undefined;this.stormy=0
    this.port.update(0);this.port.dust(2)
    this.wave()
    this.crowd=m.range?undefined:this.populate()
    if(this.crowd&&m.mode>=scripted)this.scenario=this.script(this.crowd)
    this.life=this.crowd&&new Life({scene:this.scene,regulars:this.regulars,locals:this.actors.slice(this.regulars.length),ground:this.ground,solid:this.solid,crowd:this.crowd,
      origin,map:m.map,cover:this.port.cover,obstacles:this.port.obstacles,traffic:this.port.traffic,long:!!this.port.long,
      lanes:this.positions,busy:(x,z)=>!!this.scenario?.busy(x,z)})
    if(m.mode<scripted)this.life?.escort(this.difficulty)
    this.cursor.set(innerWidth/2,innerHeight/2)
    const supply=m.mode===5?m.goal:this.supply
    this.ammo=Math.min(this.capacity,supply);this.reserve=supply-this.ammo
    this.zoom=this.cooldown=this.reload=this.streak=this.endDelay=0
    this.nextCall=2
    this.running=true
    $('objective').querySelector('small')!.textContent=maps[m.map]+' • '+m.name
    this.notify(objective(m),5)
    this.resume()
    // The player may have left while it loaded.
    if(document.hidden||!document.hasFocus())this.pause()
  }
  private populate(){
    this.ground=new Ground(this.port.yard,origin,this.port.long)
    const climate=this.mission.weather
    const crowd=new Crowd(this.ground,this.actors,this.difficulty,this.mission.mode===4,this.quiet?Math.max(0,this.spec.noise-1):this.spec.noise,origin,{
      escaped:a=>{
        if(this.scenario?.isTarget(a))this.result.lost=true
        if(a.value<0||this.hidden)return
        this.result.escaped.push(a.id)
        this.notify(a.identity+' escaped'+(this.mission.mode===6?'  •  '+this.result.escaped.length+' of '+limit:''),2)
      },
      expired:a=>this.expire(a),
      calling:a=>{this.notify(a.identity+' is raising the alarm',2.4);sound('lock')},
      drip:a=>{
        const at=a.chest.getWorldPosition(new V());at.y=a.level+(at.y-a.level)*(a.wounded?.region==='leg'?.6:.9)
        this.gore.spray(at,new V(0,-1,0),.5,5,.6)
      }
    })
    crowd.hearing=()=>muffle(climate,this.result.time)
    crowd.sight=at=>sight(climate,this.port.lit(at))
    return crowd
  }
  private script(crowd:Crowd){
    const {port,result}=this
    return new Scenario({scene:this.scene,actors:this.regulars,everyone:this.actors,ground:this.ground,solid:this.solid,crowd,origin,mission:this.mission,
      cover:port.cover,props:port.props,obstacles:port.obstacles,traffic:port.traffic,long:!!port.long,
      tell:(text,seconds)=>this.notify(text,seconds),sound:(kind,at)=>sound(kind,1,at?lag(at):0),
      burst:(at,size)=>port.burst(at,size),lose:()=>{result.lost=true},spent:()=>{result.spent=true},crush:(a,from)=>this.crush(a,from),execute:(a,from)=>this.execute(a,from)})
  }
  private advance(){
    const r=this.result
    r.wave++
    for(const a of this.actors)a.setDifficulty(this.difficulty)
    this.wave();this.crowd!.reset(this.difficulty)
    this.life!.revive();this.life!.escort(this.difficulty)
    this.reserve+=Math.min(15,this.supply)
    this.notify('Wave '+r.wave+'  •  '+difficulties[this.difficulty],2.4)
  }
  // Build the anatomy and compile its shaders before the first shot needs them.
  private async prepare(step:Progress){
    const {renderer,camera,lens}=this,inside=career.gore>1&&!this.interior
    camera.near=.19;camera.updateProjectionMatrix()
    await step(.25,'Preparing the graphics')
    // Ask for every shader first, so the driver can build them side by side.
    renderer.compile(this.scene,camera);renderer.compile(lens.closeup,camera);this.rifle.compile(renderer)
    if(inside)await step(.57,undefined,2)
    const organs=this.people.anatomy()
    const mark=this.actors[0],still=new V(),view=camera.clone(),at=mark.body.position
    const f={mark,path:{entry:still,exit:still,from:still,to:still},report:{fractures:[]}} as unknown as Flight
    // Look inside someone, unseen.
    const peek=(draw:()=>void)=>{
      this.stage(f)
      const seen=mark.body.visible;mark.body.visible=this.bullet.visible=true
      draw()
      this.bullet.visible=false;mark.body.visible=seen
      this.unstage(f)
    }
    if(inside){
      this.interior=new Interior(organs,this.env)
      view.position.set(at.x,at.y+1.2,at.z+4);view.lookAt(at.x,at.y+1,at.z);view.updateMatrixWorld()
      peek(()=>renderer.compile(lens.closeup,view))
    }
    const shaders=renderer.info.programs as unknown as {isReady():boolean}[],waiting=()=>shaders.filter(p=>!p.isReady()).length
    const total=waiting(),since=performance.now()
    for(let left=total;left||!this.port.sky.image&&performance.now()-since<4000;left=waiting()){
      // The last few shaders take the longest, so time counts for half.
      const ready=1-left/Math.max(1,total),waited=1-Math.exp((since-performance.now())/1200)
      await step(.57+.3*(ready+waited)/2)
    }
    await step(.87)
    // Draw everything once, so the geometry is on the graphics card as well.
    lens.render(renderer,this.scene,camera,0)
    if(inside){await step(.93);peek(()=>lens.xray(renderer,this.scene,view,1))}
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
  // Everywhere a mark may stand or patrol on this map.
  private get positions(){
    // Scripted contracts need everyone within walking distance of each other.
    const near=this.port.long&&this.mission.mode>=scripted?gathering:undefined
    return (near??this.port.lanes??lanes).map(([x,z,r],i)=>{
      if(!this.mission.map||this.mission.range||this.port.long)return [x,z,r]
      const shift=Math.sin(i*17+this.mission.map*13)
      return [x+shift*1.35,z+shift*(z<65?1.7:2.7),r]
    })
  }
  private wave(){
    const {positions}=this
    this.port.yard.updateMatrixWorld(true)
    this.clearIntel();this.bolt=false;this.transition=0
    this.port.cover.forEach(o=>o.updateMatrixWorld(true))
    for(const actor of this.regulars){
      if(this.mission.range){actor.alive=false;continue}
      let index=Math.floor(Math.random()*positions.length)
      // A stationary mark cannot walk out of cover. Require an open torso sightline.
      for(let attempt=0;attempt<24;attempt++){
        actor.reset(positions[index])
        if(actor.speed)break
        const clear=[-.13,0,.13].every(x=>{
          const torso=actor.body.position.clone().add(new V(x,1.12,0))
          return this.solid.cast(origin,torso)===undefined
        })
        if(clear)break
        index=(index+1)%positions.length
      }
      positions.splice(index,1)
    }
    this.elevate()
  }
  // Send a few marks up to a roof or a balcony, where the player can see all of their walk.
  private elevate(){
    const {port,mission,regulars}=this
    if(!port.perches?.length||mission.range||mission.mode>=scripted)return
    const clear=(x:number,y:number,z:number)=>Math.abs(x/z)<.62&&[1.15,1.6].every(up=>this.solid.cast(origin,new V(x,y+up,z))===undefined)
    // Palm fronds stop no bullets, but they hide whoever is behind them.
    const veiled=(x:number,y:number,z:number)=>port.fronds?.some(p=>p.z>z&&Math.abs(p.x-x*p.z/z)<2.3&&Math.abs(p.y-.4-origin.y-(y+1.3-origin.y)*p.z/z)<1.7)
    // Try a few places on each one, since trees and chimneys block some of them.
    const free=port.perches.flatMap(perch=>Array.from({length:5},()=>{
      const [x0,x1,z]=perch.walk,range=Math.min((x1-x0)/2,perch.kind==='roof'?2+Math.random()*1.6:1.2+Math.random()*1.4),x=x0+range+Math.random()*(x1-x0-2*range)
      const steps=[-1,-.5,0,.5,1].map(k=>x+k*range)
      return {perch,x,range,hidden:steps.every(at=>clear(at,perch.y,z))?steps.filter(at=>veiled(at,perch.y,z)).length+Math.random()*.9:9}
    }).sort((a,b)=>a.hidden-b.hidden)[0]).filter(f=>f.hidden<3).sort((a,b)=>b.hidden-a.hidden)
    // Guards and the people they walk with stay in the street. The lookout likes a view.
    const pool=[0,1,4,5,6,7].sort(()=>Math.random()-.5),wanted=mission.wanted
    if(Math.random()<.6)pool.sort((a,b)=>Number(b===1)-Number(a===1))
    if(wanted!==undefined&&Math.random()<.5){const i=pool.indexOf(wanted);if(i>=0)pool.splice(i,1);pool.unshift(wanted)}
    for(const id of pool.slice(0,[1,1,2,2,3][this.difficulty])){
      const spot=free.pop()
      if(!spot)return
      // One person to a building.
      for(let i=free.length;i--;)if(Math.abs(free[i].x-spot.x)<9)free.splice(i,1)
      regulars[id].mount(spot.perch,spot.x,spot.range)
      regulars[id].body.userData.narrow=spot.perch.kind==='balcony'
    }
  }
  private floor=(x:number,y:number,z:number)=>support(this.port.perches,x,y,z)
  // A body that went over the railing reaches the street, in front of everyone there.
  private thud(a:Actor){
    if(!a.over||a.landed)return
    const at=a.chest.getWorldPosition(new V())
    if(at.y>.7)return
    a.landed=true;sound('drop',.8,this.flight?0:lag(at));this.crowd?.startle(at,1.6)
  }
  // Half of those shot at a railing go over it, unless another building stands right in front.
  private topple(mark:Actor){
    const {perch}=mark,x=mark.body.position.x
    mark.over=!!perch&&Math.random()<.5&&!this.port.perches!.some(({slab:[x0,x1,back]})=>back>perch.slab[3]-.1&&back<perch.slab[3]+9&&x>x0-2&&x<x1+2)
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
    this.rounds.forEach(r=>this.spend(r));this.rounds=[]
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
    // Clothes lie millimetres above skin. From up here only a distant near plane can tell them apart.
    c.near=this.port.long?8:3
    const kick=Math.max(0,this.recoil-.34)**2*.54*this.shake*(1.6-this.spec.stability/110)
    this.transition=clamp(this.transition+(this.zoom?1:-1)*dt*4.4,0,1)
    if(this.transition>0||this.zoom){
      if(this.zoom&&!document.pointerLockElement){
        const edge=(x:number,size:number)=>x<12?1:x>size-12?-1:0
        this.yaw+=edge(this.cursor.x,innerWidth)*dt*.58/this.zoom
        this.pitch+=edge(this.cursor.y,innerHeight)*dt*.58/this.zoom
      }
      const sway=.0016*this.spec.sway*[.16,1,1.3,1.55,1.85][this.difficulty]
      this.yaw=clamp(this.yaw,-.66,.66)
      this.pitch=clamp(this.pitch,-.47,.1)
      const f=T.MathUtils.smoothstep(this.transition,0,1)
      if(this.zoom)this.lensFov=T.MathUtils.damp(this.lensFov,36/this.zoom,23,dt)
      c.rotation.set(T.MathUtils.lerp(-.166,this.pitch+this.sway.up*sway,f)+kick,(this.yaw-this.sway.across*sway)*f,0)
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
    sound('shot',1,0,this.quiet?.4:this.spec.noise<.6?.5:1)
    this.sway.startle()
    const round=this.launch(this.ray.ray.direction.clone())
    this.crowd?.heard()
    // The cinematic starts at the muzzle, so find out now whether this round kills.
    const ahead=career.camera==='off'?undefined:this.foresee(round)
    if(ahead){
      const {mark,t}=ahead,{wound,path}=ahead.shot
      if(mark.value>0&&wound.lethal&&(career.camera==='all'||mark.value>=1500||path.entry.y>1.54)){
        for(const a of this.actors)this.advanceActor(a,t)
        this.result.time+=t;this.port.update(this.result.time)
        const shot=this.touch(mark,round)??ahead.shot
        for(const h of round.holes)if(h.t<t)this.puncture(h)
        this.spend(round);this.clearIntel()
        this.lastShot={...shot,ghost:clone(mark.body)}
        this.flight=this.examine(shot);cinema.begin(approach/pace(),spin/Math.PI/2);this.notify('')
        return
      }
    }
    this.rounds.push(round)
  }
  // Work out where a round goes, what it pierces and where it stops.
  private launch(sight:T.Vector3):Round{
    const scoped=!!this.zoom,{spec}=this,stray=()=>(Math.random()+Math.random()+Math.random()-1.5)*1.1*spec.spread
    const dir=tilt(sight,zero(spec)+(scoped?this.dial.up:0)+stray(),(scoped?this.dial.right:0)+stray())
    const path=fly(spec,origin,dir,this.air,this.port.long?1.7:.6),holes:Hole[]=[]
    const last=path[path.length-1]
    let end:Round['end']={t:last.t,point:new V(last.x,last.y,last.z),kind:'sky'},pierce=spec.pierce,power:number=spec.power
    const from=new V(),to=new V(),along=new V()
    scan:for(let i=0;i<path.length-1;i+=5){
      const p=path[i],q=path[Math.min(i+5,path.length-1)]
      from.set(p.x,p.y,p.z);to.set(q.x,q.y,q.z)
      const span=from.distanceTo(to);along.copy(to).sub(from).divideScalar(span)
      const start=from.clone(),when=(d:number)=>p.t+(q.t-p.t)*d/span
      for(let covered=0;covered<span;){
        from.copy(start).addScaledVector(along,covered)
        const left=span-covered
        this.ray.set(from,along);this.ray.far=left
        const wall=this.solid.cast(from,to)??Infinity
        const moving=this.ray.intersectObjects(this.port.cover.slice(1),true)[0]?.distance??Infinity
        const prop=this.ray.intersectObjects(this.port.props.filter(o=>!holes.some(h=>h.prop===o)),false)[0]
        const floor=to.y<0?from.y/-along.y:Infinity
        this.ray.far=Infinity
        const near=Math.min(wall,moving,prop?.distance??Infinity,floor)
        if(near>left)break
        const point=from.clone().addScaledVector(along,near),t=when(covered+near)
        if(near===prop?.distance){
          if(this.mission.range){end={t,point,kind:'plate',prop:prop.object as T.Mesh};break scan}
          holes.push({t,point,power,prop:prop.object as T.Mesh});covered+=near+.05;continue
        }
        const thick=near===floor?undefined:near===wall?this.solid.thickness(point,along,pierce):pierce>3?2.7:undefined
        if(thick===undefined){end={t,point,kind:near===floor?'floor':'wall'};break scan}
        // Getting through costs the round some of its power.
        pierce-=thick;power=Math.max(1,power-1)
        holes.push({t,point,power});covered+=near+thick+.02
      }
    }
    // The person this shot was meant for, so a miss can be called.
    let intended:Actor|undefined,best=3
    const chest=new V(),line=new T.Ray(origin,sight)
    for(const a of this.actors)if(a.alive){
      chest.copy(a.body.position);chest.y+=1.2
      const d=line.distanceToPoint(chest)
      if(d<best){best=d;intended=a}
    }
    const streak=new T.Line(new T.BufferGeometry().setFromPoints([origin,origin]),new T.LineBasicMaterial({color:0xffe2b0,transparent:true,opacity:.6,blending:T.AdditiveBlending,depthWrite:false}))
    streak.frustumCulled=false;streak.visible=false;this.scene.add(streak)
    return {path,t:0,power:spec.power,holes,end,intended,scoped,call:'',streak}
  }
  private spend(r:Round){r.streak.removeFromParent();r.streak.geometry.dispose();(r.streak.material as T.Material).dispose()}
  private advanceActor(a:Actor,seconds:number){
    const n=Math.max(1,Math.ceil(seconds/.034))
    for(let i=1;i<=n;i++)a.update(this.result.time+seconds*i/n,seconds/n)
  }
  // Test a round against one person where they stand. The delay corrects for
  // steps they took since it passed.
  private touch(mark:Actor,r:Round,late=0):Flight|undefined{
    const p=mark.body.position,s=reach(r.path,origin,Math.hypot(p.x-origin.x,p.z-origin.z))
    if(!s||s.t>r.end.t+.02)return
    const speed=Math.hypot(s.vx,s.vy,s.vz),dir=new V(s.vx,s.vy,s.vz).divideScalar(speed),at=new V(s.x,s.y,s.z)
    if(at.distanceTo(new V(p.x,p.y+1,p.z))>2.4)return
    this.ray.set(at.addScaledVector(dir,-3).addScaledVector(mark.drift,late),dir);this.ray.far=6
    mark.body.updateMatrixWorld(true)
    const hit=this.ray.intersectObject(mark.body,true)[0]
    this.ray.far=Infinity
    const when=s.t+((hit?.distance??0)-3)/speed
    if(!hit||when>r.end.t)return
    const path=this.trace(mark,hit.point,dir),report=autopsy(this.people.anatomy(),path)
    const power=r.holes.reduce((v,h)=>h.t<when?h.power:v,r.power)
    const wound=injury(this.region(path),[...report.organs,...report.bones],power,!!mark.wounded||mark.value<0)
    return {mark,dir,report,wound,point:hit.point,side:dir.clone().cross(new V(0,1,0)).normalize(),elapsed:0,hit:false,path,xray:false,route:r.path}
  }
  private foresee(r:Round){
    let first:{mark:Actor,t:number,shot:Flight}|undefined
    for(const mark of this.actors){
      if(!mark.alive)continue
      const p=mark.body.position,s=reach(r.path,origin,Math.hypot(p.x-origin.x,p.z-origin.z))
      if(!s||first&&s.t>first.t||Math.hypot(s.x-p.x,s.z-p.z,s.y-p.y-1)>2.4+4*s.t)continue
      const undo=mark.remember()
      this.advanceActor(mark,s.t)
      const shot=this.touch(mark,r)
      undo()
      if(shot)first={mark,t:s.t,shot}
    }
    return first
  }
  private puncture(h:Hole){
    this.port.burst(h.point,this.scatter(h.point));sound('debris',1,lag(h.point))
    if(h.prop&&this.scenario?.trip(h.prop)){this.result.broken++;this.notify(h.prop.name==='Fuel'?'Fuel detonated':'Load released',1);return}
    if(h.prop&&h.prop.visible){this.port.smash(h.prop);this.result.broken++;this.notify(h.prop.name+' destroyed',.8)}
  }
  private scatter(p:T.Vector3){return Math.max(1,origin.distanceTo(p)/170)}
  private follow(dt:number){
    for(const r of [...this.rounds]){
      const before=r.t
      r.t+=dt
      for(const h of r.holes)if(h.t>before&&h.t<=r.t)this.puncture(h)
      let first:Flight|undefined,soonest=Infinity
      for(const a of this.actors){
        if(!a.alive)continue
        const p=a.body.position,s=reach(r.path,origin,Math.hypot(p.x-origin.x,p.z-origin.z))
        if(!s||s.t<=before-.01||s.t>r.t||s.t>=soonest)continue
        const shot=this.touch(a,r,r.t-s.t)
        if(shot){first=shot;soonest=s.t}
        else if(a===r.intended&&s.t<r.end.t)r.call=this.callout(s,a)
      }
      if(first){
        this.done(r);this.clearIntel()
        if(first.mark.value>0&&first.wound.lethal)this.lastShot={...first,ghost:clone(first.mark.body)}
        this.impact(first)
      }else if(r.t>=r.end.t)this.land(r)
      else if(this.port.long&&this.zoom){
        const at=(t:number)=>r.path[clamp(Math.floor(t/grain),0,r.path.length-1)]
        const line=r.streak.geometry.attributes.position as T.BufferAttribute,a=at(r.t-.025),b=at(r.t)
        line.setXYZ(0,a.x,a.y,a.z);line.setXYZ(1,b.x,b.y,b.z);line.needsUpdate=true
        r.streak.visible=r.t>.06
      }
    }
  }
  private done(r:Round){this.rounds.splice(this.rounds.indexOf(r),1);this.spend(r)}
  // A spotter's correction, relative to the middle of the chest.
  private callout(s:Vec,a:Actor){
    const p=a.body.position,n=Math.hypot(p.x,p.z),up=s.y-p.y-1.2,right=((s.x-p.x)*-p.z+(s.z-p.z)*p.x)/n
    const part=(v:number,plus:string,minus:string)=>Math.abs(v)<.1?'':Math.abs(v).toFixed(1)+' m '+(v>0?plus:minus)
    return [part(up,'high','low'),part(right,'right','left')].filter(Boolean).join(', ')
  }
  private land(r:Round){
    const {end,intended}=r
    this.done(r)
    if(end.kind==='plate'){
      this.port.smash(end.prop!);this.port.burst(end.point,this.scatter(end.point));sound('debris',1,lag(end.point))
      this.notify('Plate destroyed  •  '+Math.round(origin.distanceTo(end.point))+' m',1.2)
      this.result.kills++
      return
    }
    if(end.kind!=='sky'){this.port.burst(end.point,this.scatter(end.point));sound('debris',1,lag(end.point))}
    this.crowd?.passed(r.path.filter((p,i)=>i%5===0&&p.t<end.t),end.point)
    this.streak=0
    if(intended?.alive&&!r.call){
      // A round that lands short still crosses the mark's distance, below ground.
      const p=intended.body.position,s=reach(r.path,origin,Math.hypot(p.x-origin.x,p.z-origin.z))
      if(s)r.call=this.callout(s,intended)
    }
    // Hitting something on purpose is no miss.
    if(r.holes.some(h=>h.prop))return
    const blocked=end.kind==='wall'&&intended?.alive&&end.point.distanceTo(origin)<intended.body.position.distanceTo(origin)-1
    this.notify(blocked?'Shot blocked':'Miss'+(r.scoped&&r.call&&this.difficulty<3?'  •  '+r.call:''),blocked?.8:1.6)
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
    this.topple(mark)
    mark.hit(point,dir,this.port.obstacles,this.floor)
    this.dropped(mark)
    this.wound(f,false)
    if(!f.xray)this.wound(f,true)
    // Without the camera, the slap of the hit has to travel back.
    sound('hit',f.xray?.52:1,this.flight?0:lag(point),this.flight?1:.5)
    const r=this.result
    r.exposed=true
    if(this.mourn(mark)||this.blown())return
    this.streak++;r.kills++;r.ids.push(mark.id)
    if(wound.region==='head')r.headshots++
    if(mark.moving)r.moving++
    const range=mark.body.position.distanceTo(origin)
    if(range>105)r.far++
    r.streak=Math.max(r.streak,this.streak)
    const multiplier=this.streak>=5?2:this.streak>=3?1.5:1
    const bonus=wound.bonus+(mark.moving?.3:0)+(range>280?.5:range>105?.25:0)
    const award=Math.round(this.worth(mark)*(1+bonus)*multiplier)
    r.score+=award
    this.notify((wound.bonus?wound.title:mark.name)+'  +'+cash(award)+(multiplier>1?'  •  '+multiplier+'× streak':''))
  }
  // Civilians cost money. In a hunt for one person, so does everyone else.
  private mourn(mark:Actor){
    const r=this.result,wrong=this.hidden&&!this.scenario!.isTarget(mark)
    if(this.scenario?.isTarget(mark))r.targets!++
    if(this.scenario?.isHostage(mark)&&!this.scenario.freed)r.taken=true
    if(mark.value>0&&!wrong)return false
    this.streak=0
    if(mark.value<0){r.civilians++;r.score+=mark.value;this.notify('Civilian  •  '+cash(mark.value))}
    else{r.wrong!++;this.notify('Wrong person  •  '+mark.identity,2.4)}
    return true
  }
  private dropped(mark:Actor){this.crowd?.fell(mark);this.scenario?.fell(mark)}
  // The gunman ran out of patience, or lived through a hit.
  private execute(mark:Actor,from:T.Vector3){
    const at=mark.head.getWorldPosition(new V()),dir=mark.body.position.clone().sub(from).setY(0).normalize()
    sound('shot',1.15,lag(at),.32)
    mark.hit(at,dir,this.port.obstacles)
    if(career.gore){this.gore.spray(at,dir,2.4,60,.5);this.gore.settle(mark.body)}
    this.dropped(mark);this.result.taken=true
    this.notify('The hostage is dead',2.4)
  }
  // A bullet earns nothing when the client paid for an accident.
  private blown(){
    if(this.mission.mode!==10)return false
    this.result.kills++;this.notify('That was no accident',2.4)
    return true
  }
  private worth(mark:Actor){return this.scenario?.isTarget(mark)?rewards[this.mission.mode]:mark.value}
  // Hit by a falling load or a blast. Nobody suspects a rifle.
  private crush(mark:Actor,from:T.Vector3){
    const r=this.result,dir=mark.body.position.clone().sub(from).setY(0)
    if(dir.lengthSq()<.04)dir.set(.4,0,1)
    mark.hit(mark.chest.getWorldPosition(new V()),dir.normalize().setY(.12),this.port.obstacles)
    if(career.gore)this.gore.settle(mark.body)
    this.dropped(mark);sound('hit',.8,lag(mark.body.position),.5)
    if(this.mourn(mark))return
    r.kills++;r.ids.push(mark.id);r.score+=this.worth(mark)
    this.notify((this.scenario!.isTarget(mark)?'Tragic accident':mark.name)+'  +'+cash(this.worth(mark)),2)
  }
  // A limb or gut shot leaves the mark running, bleeding or both.
  private injure(f:Flight){
    const {mark,path,wound,dir}=f
    this.result.exposed=true
    this.crowd!.hurt(mark,wound)
    if(career.gore){
      this.gore.bleed(mark.fabric,path,mark.body,false)
      this.gore.spray(path.from,dir.clone().negate(),1.4,26,.7);this.gore.spray(path.to,dir,3,60,.5)
    }else this.port.burst(f.point)
    sound('hit',1.1,lag(f.point),.4)
    this.notify(wound.title+'  •  '+mark.identity+' wounded',2)
  }
  private expire(a:Actor){
    const r=this.result,award=Math.round(this.worth(a)*.5)
    a.hit(a.chest.getWorldPosition(new V()),new V(0,-.3,.25),this.port.obstacles,this.floor)
    this.gore.settle(a.body);this.dropped(a)
    if(this.mourn(a)||this.blown())return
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
  // Where the round was after a share of its trip, on the arc it really flew.
  private along(f:Flight,share:number){
    const far=Math.hypot(f.point.x-origin.x,f.point.z-origin.z),now=reach(f.route,origin,far*share),last=reach(f.route,origin,far)
    if(!now||!last)return origin.clone().lerp(f.point,share)
    return new V(now.x,now.y,now.z).addScaledVector(f.point.clone().sub(new V(last.x,last.y,last.z)),share)
  }
  private chase(dt:number){
    const f=this.flight!
    dt*=pace()
    f.elapsed+=dt
    this.camera.near=.19
    const u=Math.min(1,f.elapsed/approach)
    if(f.xray&&u===1&&f.elapsed<approach+dissection){this.dissect(f,(f.elapsed-approach)/dissection,dt);return}
    if(f.staged){
      // Cut to the wide shot as the slowed spray returns to full speed.
      this.unstage(f)
      cinema.release(lag(f.point))
      this.gore.spray(f.path.to,f.dir,4.6,120,.5)
    }
    const progress=.02+.98*(1-(1-u)**1.4)
    const pos=this.along(f,progress)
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
      if(!f.ghost)this.scenario?.freed?.update(this.result.time,dt*.72)
      this.port.dust(dt*.72);this.gore.update(dt*.72)
      c.position.addScaledVector(f.side,angle*pan*.85)
      c.position.y+=pan*.47
      c.position.x+=Math.sin(pan*90)*this.shake*.055*(1-pan)**5
      const hips=(f.ghost??f.mark.body).getObjectByName('chest')!.getWorldPosition(new V())
      if(!f.ghost)this.thud(f.mark)
      if(hips.y<this.floor(hips.x,hips.y,hips.z)+.5&&!f.landed&&!f.mark.over){f.landed=true;sound('drop',.86)}
      if(f.mark.over){
        // Out over the street, to follow the body down.
        f.seat??=this.street(f,hips,angle)
        c.position.copy(f.seat).addScaledVector(f.side,-angle*pan*.6)
        c.lookAt(hips);c.fov=46-pan*6;c.updateProjectionMatrix();c.updateMatrixWorld()
      }else if(career.gore){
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
  // A place in front of the building, just above the railing so that the backdrop fills the view, with a clear view of the railing and the ground below it.
  private street(f:Flight,from:T.Vector3,angle:number){
    const {slab,y}=f.mark.perch!,ground=new V(from.x,.5,slab[3]+1.6),up=y+2.4,far=new V()
    let best=new V(from.x,up,slab[3]+7)
    for(const [s,d] of [[3.2,6],[-3.2,6],[1,7.5],[-1,7.5],[5.5,4],[-5.5,4]]){
      const p=new V(from.x+angle*s,up,slab[3]+d)
      if([from,ground].some(at=>this.solid.cast(p,far.copy(at))!==undefined))continue
      if(!this.port.fronds?.some(t=>Math.hypot(t.x-p.x,t.y-p.y,t.z-p.z)<3.5))return p
      best=p
    }
    return best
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
      f.fall=new Fall(f.ghost,f.point,f.dir,new V(),new T.Object3D(),f.mark.around(this.port.obstacles),this.floor,f.mark.edge)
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
      if(!f.ghost)this.scenario?.freed?.update(this.result.time,slow*.5)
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
  // The turret settings for a point, with the arrows matching the keys.
  private solution(to:Vec){
    const s=solve(this.spec,origin,to,this.air)
    if(!s)return
    const show=(v:number,plus:string,minus:string)=>Math.abs(v)<.05?'':(v>0?plus:minus)+Math.abs(v).toFixed(1)
    return {...s,text:[show(s.up,'↑','↓'),show(s.right,'→','←')].filter(Boolean).join(' ')||'0.0'}
  }
  private coach(){
    let best=140,mark:{x:number,y:number,p:T.Vector3}|undefined
    for(const o of this.port.props){
      const p=o.position.clone().project(this.camera),x=(p.x+1)*innerWidth/2,y=(1-p.y)*innerHeight/2,d=Math.hypot(x-this.aim.x,y-this.aim.y)
      if(d<best){best=d;mark={x,y,p:o.position}}
    }
    if(!mark)return
    const text=Math.round(origin.distanceTo(mark.p))+' M  •  DIAL '+(this.solution(mark.p)?.text??'—'),c=this.ctx
    c.save();c.textAlign='center';c.textBaseline='middle';c.font='600 17px "Barlow Condensed",sans-serif'
    const w=c.measureText(text).width+24,y=mark.y-Math.max(44,this.zoom*5)
    c.fillStyle='#080d11d9';c.fillRect(mark.x-w/2,y-13,w,26)
    c.fillStyle='#ffad39';c.fillText(text,mark.x,y);c.restore()
  }
  private clearIntel(){
    this.focus=undefined;this.dwell=0;$('intel').hidden=true
  }
  // Range changes the shot beyond 150 metres. Experts work it out themselves.
  private advice(a:Actor,meters:number){
    if(meters<150||this.difficulty>2)return ''
    const p=a.body.position,s=this.solution({x:p.x,y:p.y+1.25,z:p.z})
    if(!s)return ''
    const n=Math.hypot(p.x,p.z),lead=(a.drift.x*-p.z+a.drift.z*p.x)/n*s.time/meters*1000
    return '<div>Dial <b>'+s.text+'</b></div>'+(Math.abs(lead)>.1?'<div>Lead <b>'+(lead>0?'→':'←')+Math.abs(lead).toFixed(1)+' mil</b></div>':'')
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
    const unknown=this.hidden&&person.value>0
    const meters=Math.round(origin.distanceTo(person.body.position))
    const status=person.status
    const body=unknown?'<small>'+(person.tagged?'Tagged suspect':'Unidentified')+'</small><strong>Unknown</strong><em>Check the clues</em>'+
      '<div>Range <b>'+meters+' M</b></div>'+this.advice(person,meters)+'<div>Status <b>'+status+'</b></div><div>F <b>'+(person.tagged?'Remove tag':'Tag suspect')+'</b></div>':
      (person.value>0?'<i class="face" style="background-position:'+person.id%5*25+'% '+(person.id<5?0:100)+'%"></i>':'')+'<small>'+(person.plan==='captive'?'Hostage • Hold fire':person.value<0?'Civilian • Hold fire':'Target identified')+'</small><strong>'+person.identity+'</strong>'+(person.value<0?'':'<em>'+person.name+'</em>')+
        '<div>Range <b>'+meters+' M</b></div>'+(person.value>0?this.advice(person,meters):'')+'<div>'+(person.value<0?'Penalty':'Bounty')+' <b>'+cash(this.worth(person))+'</b></div><div>Status <b>'+status+'</b></div>'
    if(p.innerHTML!==body)p.innerHTML=body
  }
  private hud(){
    const r=this.result
    $('hud').hidden=!!this.flight
    $('skip').hidden=!this.flight
    if(this.flight)return
    const m=this.mission,done=progress(m,r)
    this.put('count',m.mode===6?pad(r.kills)+' marks • Wave '+r.wave+' • '+r.escaped.length+' / '+limit+' escaped':m.mode===1?cash(r.score)+' / '+cash(m.goal):
      pad(done)+' / '+pad(m.goal)+(m.mode>=scripted?m.mode===8?' targets':' target':m.wanted!==undefined||m.security?' • '+objective(m):m.range?' plates':' marks'))
    // One notch for each mark, or a scale when the goal is money.
    this.put('progress',m.mode===6||m.goal===1?'':m.mode===1?'<span class="mil gold" style="--v:'+Math.max(0,Math.min(100,Math.floor(done/m.goal*100)))+'%"></span>':
      Array.from({length:m.goal},(_,i)=>'<i'+(i<done?' class="on"':'')+'></i>').join(''))
    this.put('clues',this.clues.map(c=>'<li>'+c+'</li>').join(''))
    this.put('note',[this.scenario?.note,thunder(m.weather,r.time)?'Thunder • Shots go unheard':''].filter(Boolean).join('  •  '))
    const left=m.seconds?Math.ceil(Math.max(0,m.seconds-r.time)):Infinity
    this.put('timer',clock(left<Infinity?left:r.time))
    $('timer').classList.toggle('late',left<=20)
    if(this.put('payout',cash(r.score))&&r.score!==this.paid){
      const gain=r.score>this.paid
      if(r.time>.1)$('payout').animate([{color:gain?'#ffa52d':'#ff785e',transform:'scale(1.35)'},{color:'#faf8f1',transform:'none'}],{duration:620,easing:'ease-out'})
      this.paid=r.score
    }
    this.put('ammo','<small'+(this.ammo?'':' class="late"')+'>'+(this.reload?'Reloading':!this.ammo?'<kbd>R</kbd> Reload':this.spec.name)+'</small><div><strong>'+pad(this.ammo)+'</strong> / '+(this.unlimited?'∞':pad(this.reserve))+'</div><span class="rounds'+(this.reload?' loading':'')+'">'+
      Array.from({length:this.capacity},(_,i)=>'<i'+(i<this.ammo?' class="on"':'')+'></i>').join('')+'</span>')
    if(this.reload)$('ammo').style.setProperty('--loaded',Math.round(100-this.reload/this.spec.reload*100)+'%')
    const key=(k:string,what:string)=>'<span>'+k.split(' ').map(x=>'<kbd>'+x+'</kbd>').join(' ')+' '+what+'</span>'
    this.put('guide',(this.zoom?key('RMB','Exit scope')+key('Wheel','Zoom')+key('Shift','Steady')+(this.hidden?key('F','Tag'):'')+(this.port.long?key('Arrows','Dial')+key('0','Zero'):'')+key('R','Reload')+key('P','Pause'):
      key('RMB','Scope')+key('LMB','Fire')+(this.hidden?key('F','Tag'):this.difficulty<4?key('Tab','Bounties'):'')+key('R','Reload')+key('Esc','Pause'))+(this.canReplay?key('V','Replay'):'')+(this.spec.vision?key('N','Vision'):''))
  }
  private shown=new Map<string,string>()
  private paid=0
  // The page is only touched when what it shows has changed.
  private put(id:string,html:string){
    if(this.shown.get(id)===html)return false
    this.shown.set(id,html);$(id).innerHTML=html;return true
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
      const strike=Math.floor(r.time/storm)
      if(this.mission.weather===2&&strike>this.stormy)sound('thunder')
      this.stormy=strike
      this.sway.update(dt,this.steady&&!!this.zoom)
      // A pounding pulse is the cue to fire between beats, or to let go.
      if(this.sway.beat&&this.zoom&&(this.sway.winded||this.holding&&this.sway.breath<this.spec.breath*.6))sound('heart',1.15,0,.35)
      if(this.sway.winded&&!this.gasped){this.notify('Out of breath',1.2)}
      this.gasped=this.sway.winded
      if(!this.endDelay){
        this.scenario?.update(dt)
        this.life?.update(dt);this.crowd?.update(dt);r.alarm=!!this.crowd?.alarm
        if(this.mission.mode===6&&r.escaped.length<limit&&this.actors.every(a=>a.value<0||!a.alive&&!(a.inside>0)))this.advance()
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
      for(const a of this.actors){a.update(r.time,dt);this.thud(a)}
      this.port.update(r.time);this.port.dust(dt);this.gore.update(dt)
      const air=this.air
      this.port.breeze?.(air.x,air.z)
      if(!this.endDelay)this.follow(dt)
      if(r.time>=this.nextCall&&!this.endDelay){radio(true);this.nextCall=r.time+21+Math.random()*12}
      this.view(dt)
      if(this.transition>0&&this.transition<1){
        this.ctx.clearRect(0,0,innerWidth,innerHeight)
      }else{
        const person=optics(this.ctx,this.camera,this.actors,this.aim,this.zoom,this.holding,this.scan,Math.max(0,this.recoil-.52)*4,this.difficulty,this.spec.gun,this.sway.breath,this.mission.weather===2,r.time,this.hidden,this.scenario?.targets,
          {mil:innerHeight/2/Math.tan(this.camera.fov*Math.PI/360)/1000,dial:this.dial,wind:air,winded:this.sway.winded,lungs:this.spec.breath,show:!!this.port.long||!!this.dial.up||!!this.dial.right})
        if(this.mission.range&&this.port.long&&this.zoom)this.coach()
        this.under=person
        this.identify(person,dt)
      }
      // A bleeding mark or a round in the air can still finish the contract.
      const reason=evaluate(this.mission,r,this.ammo+this.reserve+Number(!!this.crowd?.waiting)+this.rounds.length)
      if(reason){
        this.endDelay+=dt
        // Long enough to see a hostage get away.
        if(this.endDelay>(this.scenario?.freed?2.6:1.3)){
          r.reason=reason;r.won=reason==='Mission complete'
          this.stop();this.onFinish(r);return
        }
      }
    }
    const vision=this.zoom&&!this.flight?this.vision:0
    this.canvas.style.filter=['','brightness(1.9) grayscale(1) sepia(1) hue-rotate(63deg) saturate(3)','grayscale(1) contrast(1.8) brightness(.85)'][vision]
    for(const a of this.actors)a.thermal(vision===2)
    this.hud()
    // The eye cannot tell a shadow one frame late, so skip redraws on fast screens.
    if(career.quality>1&&now-this.shaded>[0,0,30,14][career.quality]){this.shaded=now;this.renderer.shadowMap.needsUpdate=true}
    if(this.flight?.staged)this.lens.xray(this.renderer,this.scene,this.camera,Math.min(1,(this.flight.elapsed-approach)*6)*.92)
    else if(this.flight&&!this.flight.hit)this.lens.render(this.renderer,this.scene,this.camera,this.flight.elapsed/approach)
    else this.renderer.render(this.scene,this.camera)
    if(!this.flight)this.rifle.render(this.renderer,this.cursor,r.time,dt,this.transition,this.recoil,this.reload/this.spec.reload)
    this.frame=requestAnimationFrame(this.tick)
  }
}
