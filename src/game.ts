import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Fall} from './fall'
import {type Contract,type Kit,equipment,objective,evaluate,progress,maps,visions} from './content'
import {ambience} from './profile'
import * as T from 'three'
import {Rifle} from './rifle'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {FlightLens} from './flight'
import {world,dispose} from './world'
import {cast,projectile,lanes,type Actor} from './actors'
import {optics} from './optics'
import {$,cash,pad,clock,career,sound,radio,type Result} from './profile'

const V=T.Vector3, clamp=T.MathUtils.clamp
const origin=new V(0,20,0)

type Flight={mark:Actor,point:T.Vector3,dir:T.Vector3,side:T.Vector3,elapsed:number,hit:boolean,ghost?:T.Object3D,fall?:Fall}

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
  private get unlimited(){return this.mission.range||this.mission.mode===6}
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
  private lens=new FlightLens(this.bullet)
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
  constructor(private onPause:()=>void,private onFinish:(r:Result)=>void,people:GLTF){
    this.actors=cast(this.scene,people)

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
      if(e.key==='Tab'&&this.mission.difficulty<4)this.scan=true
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
    dispose(this.scene);this.scene.clear();this.rifle?.dispose()
    this.renderer.shadowMap.enabled=career.quality>0
    this.renderer.shadowMap.needsUpdate=true
    this.port=world(this.scene,m,career.quality)
    this.rifle=new Rifle(this.port.sky,this.spec)
    ambience(m.map,m.weather)
    for(const a of this.actors){
      this.scene.add(a.body,a.shadow)
      a.body.visible=a.shadow.visible=!m.range
      a.setDifficulty(m.difficulty)
    }
    this.result={kills:0,shots:0,score:0,civilians:0,time:0,streak:0,ids:[],moving:0,far:0,broken:0,reason:'',won:false}
    this.port.update(0);this.port.dust(2)
    this.wave()
    this.cursor.set(innerWidth/2,innerHeight/2)
    const supply=m.mode===5?m.goal:m.difficulty===4?10:30
    this.ammo=Math.min(this.capacity,supply);this.reserve=supply-this.ammo
    this.zoom=this.cooldown=this.reload=this.streak=this.endDelay=0
    this.nextCall=2
    this.running=true
    $('objective').querySelector('small')!.textContent=maps[m.map]+' • '+m.name
    this.notify(objective(m),5)
    this.resume()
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
    this.removeGhost()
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
    radio(false)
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
      const sway=this.holding?0:.0014*this.spec.sway*[.16,1,1.3,1.55,1.85][this.mission.difficulty]*75/this.spec.accuracy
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
    if(this.mission.mode===4&&this.result.shots>this.result.kills)return
    if(this.cooldown>0||this.reload||(!this.zoom&&this.transition>0))return
    if(this.zoom)this.transition=1
    if(!this.ammo){this.load();return}
    this.view(0)
    this.setRay()
    this.ammo--;this.result.shots++
    this.cooldown=this.spec.cycle;this.bolt=true
    sound('shot',this.spec.gun)
    let mark:Actor|undefined,hit:T.Intersection|undefined
    for(const a of this.actors){
      if(!a.alive)continue
      const first=this.ray.intersectObject(a.body,true)[0]
      if(first&&(!hit||first.distance<hit.distance)){mark=a;hit=first}
    }
    const blocker=this.ray.intersectObjects(this.port.cover,true)[0]
    const prop=this.ray.intersectObjects(this.port.props,false)[0]
    if(prop&&(!hit||prop.distance<hit.distance)&&(!blocker||prop.distance<blocker.distance)){
      this.port.smash(prop.object as T.Mesh);this.port.burst(prop.point);sound('debris')
      this.notify(prop.object.name+' destroyed',.8)
      if(this.mission.range)this.result.kills++
      else{this.result.broken++;this.streak=0}
      return
    }
    if(!mark||!hit||blocker?.distance<hit.distance){
      if(blocker){this.port.burst(blocker.point);sound('debris')}
      this.streak=0
      this.notify(mark?'Shot blocked':'Miss',.8)
      return
    }
    this.clearIntel()
    const dir=this.ray.ray.direction.clone()
    const shot={mark,dir,point:hit.point,side:dir.clone().cross(new V(0,1,0)).normalize(),elapsed:0,hit:false}
    if(mark.value>0){
      this.lastShot={...shot,ghost:clone(mark.body)}
      if(career.camera==='all'||career.camera==='valuable'&&mark.value>=1500){
        this.flight=shot;sound('flight');this.notify('');return
      }
    }
    this.impact(mark,hit.point,dir)
  }
  replay(done?:()=>void){
    const shot=this.lastShot
    if(!shot||this.flight)return
    this.clearIntel()
    const ghost=clone(shot.ghost!)
    this.scene.add(ghost)
    shot.mark.body.visible=false
    this.flight={...shot,ghost}
    this.returnToReport=done
    this.notify('');sound('flight')
    if(done){this.running=true;this.zoom=0;this.resume()}
  }
  private removeGhost(){
    if(this.flight?.ghost){
      this.flight.ghost.removeFromParent()
      this.flight.mark.body.visible=true
    }
  }
  private impact(mark:Actor,point:T.Vector3,dir:T.Vector3){
    mark.hit(point,dir,this.port.obstacles)
    this.port.burst(point)
    sound('hit')
    const r=this.result
    if(mark.value<0){
      this.streak=0;r.civilians++;r.score+=mark.value
      this.notify('Civilian  •  '+cash(mark.value))
      return
    }
    this.streak++;r.kills++;r.ids.push(mark.id)
    if(mark.moving)r.moving++
    if(mark.body.position.distanceTo(origin)>105)r.far++
    r.streak=Math.max(r.streak,this.streak)
    const multiplier=this.streak>=5?2:this.streak>=3?1.5:1
    const bonus=(mark.moving?.3:0)+(mark.body.position.distanceTo(origin)>105?.25:0)
    const award=Math.round(mark.value*(1+bonus)*multiplier)
    r.score+=award
    this.notify(mark.name+'  +'+cash(award)+(multiplier>1?'  •  '+multiplier+'× streak':''))
  }
  private endFlight(){
    const replay=this.flight?.ghost
    this.removeGhost()
    if(this.flight&&!replay&&!this.flight.hit)this.impact(this.flight.mark,this.flight.point,this.flight.dir)
    this.bullet.visible=false
    this.flight=undefined
    if(!replay)this.cooldown=this.spec.cycle*.74
    if(this.returnToReport){
      const done=this.returnToReport;this.stop();done()
    }
  }
  private chase(dt:number){
    const f=this.flight!
    dt*=[1.8,1,.62][career.duration]
    f.elapsed+=dt
    const u=Math.min(1,f.elapsed/1.94)
    const progress=.02+.98*(1-(1-u)**1.4)
    const pos=origin.clone().lerp(f.point,progress)
    const c=this.camera
    this.bullet.position.copy(pos)
    this.bullet.quaternion.setFromUnitVectors(new V(0,0,-1),f.dir)
    this.bullet.rotateZ(u*42)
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
      if(f.ghost){
        f.fall=new Fall(f.ghost,f.point,f.dir,0,new T.Object3D(),this.port.obstacles)
        this.port.burst(f.point);sound('hit')
      }else this.impact(f.mark,f.point,f.dir)
      f.hit=true
    }
    if(f.hit){
      const pan=(f.elapsed-1.94)/1.2
      if(f.fall)f.fall.update(dt*.72)
      else f.mark.update(this.result.time,dt*.72)
      this.port.dust(dt*.72)
      c.position.addScaledVector(f.side,angle*pan*.85)
      c.position.y+=pan*.47
      c.position.x+=Math.sin(pan*90)*this.shake*.055*(1-pan)**5
      const center=(f.ghost??f.mark.body).position.clone()
      center.y+=1.05-.74*pan
      c.lookAt(center.addScaledVector(f.dir,.34*pan))
      c.fov=40+pan*8;c.updateProjectionMatrix()
    }
    if(f.elapsed>=3.14)this.endFlight()
  }
  private clearIntel(){
    this.focus=undefined;this.dwell=0;$('intel').hidden=true
  }
  private identify(person:Actor|undefined,dt:number){
    if(!person||this.transition<1||!this.zoom||this.scan){this.clearIntel();return}
    if(this.focus!==person){this.clearIntel();this.focus=person}
    const delay=this.spec.dwell*(1+this.mission.difficulty*.23),p=$('intel'),ready=this.dwell>=delay
    this.dwell+=dt
    p.hidden=false
    p.classList.toggle('protected',person.value<0)
    if(this.dwell<delay){
      p.innerHTML='<small>Scanning</small><progress max="'+delay+'" value="'+this.dwell+'"></progress>'
      return
    }
    if(!ready)sound('lock')
    const meters=Math.round(origin.distanceTo(person.body.position))
    const status=person.moving?'Moving':'Stationary'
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
    const count=m.mode===6?pad(r.kills)+' marks':m.mode===1?cash(r.score)+' / '+cash(m.goal):
      pad(progress(m,r))+' / '+pad(m.goal)+(m.wanted!==undefined||m.security?' • '+objective(m):m.range?' plates':' marks')
    if($('count').textContent!==count)$('count').textContent=count
    const time=clock(m.seconds?Math.ceil(Math.max(0,m.seconds-r.time)):r.time)
    if($('timer').textContent!==time)$('timer').textContent=time
    const amount=cash(r.score)
    if($('payout').textContent!==amount)$('payout').textContent=amount
    const ammo='<small>'+(this.reload?'Reloading':!this.ammo?'R • Reload':this.spec.name)+'</small><br><strong>'+pad(this.ammo)+'</strong> / '+(this.unlimited?'∞':pad(this.reserve))
    if($('ammo').innerHTML!==ammo)$('ammo').innerHTML=ammo
    const guide=(this.zoom?'RMB / Q / Esc Exit scope　 Wheel Zoom　 Shift Steady　 R Reload　 P Pause':'RMB Scope　 LMB Fire　 '+(m.difficulty<4?'Tab Bounties　 ':'')+'R Reload　 Esc Pause')+(this.canReplay?'　 V Replay':'')+(this.spec.vision?'　 N Vision':'')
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
      if(this.mission.mode===6&&r.kills>=10&&this.actors.every(a=>a.value<0||!a.alive)){
        this.wave();this.notify('Next wave',2)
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
      this.port.update(r.time);this.port.dust(dt)
      if(r.time>=this.nextCall&&!this.endDelay){radio(true);this.nextCall=r.time+21+Math.random()*12}
      this.view(dt)
      if(this.transition>0&&this.transition<1){
        this.ctx.clearRect(0,0,innerWidth,innerHeight)
      }else{
        const person=optics(this.ctx,this.camera,this.actors,this.aim,this.zoom,this.holding,this.scan,Math.max(0,this.recoil-.52)*4,this.mission.difficulty,this.spec.gun,this.breath,this.mission.weather===2,r.time)
        this.identify(person,dt)
      }
      const reason=evaluate(this.mission,r,this.ammo+this.reserve)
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
    if(this.flight&&!this.flight.hit)this.lens.render(this.renderer,this.scene,this.camera,this.flight.elapsed/1.94)
    else this.renderer.render(this.scene,this.camera)
    if(!this.flight)this.rifle.render(this.renderer,this.cursor,r.time,dt,this.transition,this.recoil,this.reload/this.spec.reload)
    this.frame=requestAnimationFrame(this.tick)
  }
}
