import * as T from 'three'
import {Rifle} from './rifle'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {FlightLens} from './flight'
import {harbor} from './harbor'
import {cast,projectile,lanes,type Actor} from './actors'
import {optics} from './optics'
import {$,cash,pad,clock,career,sound,radio,type Result} from './profile'

const V=T.Vector3, clamp=T.MathUtils.clamp
const origin=new V(0,20,0)
const gear=(item:string)=>career.gear.includes(item)
type Flight={mark:Actor,point:T.Vector3,dir:T.Vector3,side:T.Vector3,elapsed:number,hit:boolean}

export class Game{
  private canvas=$('world') as HTMLCanvasElement
  private ctx=($('overlay') as HTMLCanvasElement).getContext('2d')!
  private renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:'high-performance'})
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(36,1,.19,1000)
  private port=harbor(this.scene)
  private actors:Actor[]
  private rifle=new Rifle(this.port.sky)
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
  private get capacity(){return gear('mag')?10:5}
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
      this.zoom=clamp(this.zoom-Math.sign(e.deltaY)*2,2,gear('optic')?18:12)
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
      if(e.key==='Shift')this.steady=true
      if(e.key==='Tab')this.scan=true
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
    const px=Math.min(1.6,devicePixelRatio)
    this.renderer.setPixelRatio(px)
    this.renderer.setSize(w,h,false)
    this.ctx.canvas.width=w*px;this.ctx.canvas.height=h*px
    this.ctx.setTransform(px,0,0,px,0,0)
  }
  start(){
    this.stop()
    this.resize()
    this.result={kills:0,shots:0,score:0,civilians:0,time:0,streak:0}
    const positions=[...lanes]
    this.port.yard.updateMatrixWorld(true)
    this.port.update(0);this.port.dust(2)
    this.clearIntel();this.bolt=false;this.transition=0
    this.port.cover.forEach(o=>o.updateMatrixWorld(true))
    for(const actor of this.actors){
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
    this.cursor.set(innerWidth/2,innerHeight/2)
    this.ammo=this.capacity;this.reserve=30-this.ammo
    this.zoom=this.cooldown=this.reload=this.streak=this.endDelay=0
    this.nextCall=2
    this.running=true
    this.notify('Choose 6 marks  •  Right-click to scope',4)
    this.resume()
  }
  stop(){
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
    radio(false)
    this.paused=true;this.steady=this.scan=false
    cancelAnimationFrame(this.frame)
    this.unlock()
    this.onPause()
  }
  resume(){
    this.paused=false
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
    const kick=Math.max(0,this.cooldown-.34)**2*.54
    this.transition=clamp(this.transition+(this.zoom?1:-1)*dt*4.4,0,1)
    if(this.transition>0||this.zoom){
      if(this.zoom&&!document.pointerLockElement){
        const edge=(x:number,size:number)=>x<12?1:x>size-12?-1:0
        this.yaw+=edge(this.cursor.x,innerWidth)*dt*.58/this.zoom
        this.pitch+=edge(this.cursor.y,innerHeight)*dt*.58/this.zoom
      }
      const sway=this.steady?0:(gear('stock')?.0007:.0014)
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
    if(this.reload||this.ammo===this.capacity||!this.reserve)return
    this.reload=gear('bolt')?.65:1.3
    sound('load')
  }
  private shoot(){
    if(this.cooldown>0||this.reload||(!this.zoom&&this.transition>0))return
    if(this.zoom)this.transition=1
    if(!this.ammo){this.load();return}
    this.view(0)
    this.setRay()
    this.ammo--;this.result.shots++
    this.cooldown=.62;this.bolt=true
    sound('shot')
    let mark:Actor|undefined,hit:T.Intersection|undefined
    for(const a of this.actors){
      if(!a.alive)continue
      const first=this.ray.intersectObject(a.body,true)[0]
      if(first&&(!hit||first.distance<hit.distance)){mark=a;hit=first}
    }
    const blocker=this.ray.intersectObjects(this.port.cover,true)[0]
    if(!mark||!hit||blocker?.distance<hit.distance){
      if(blocker){this.port.burst(blocker.point);sound('debris')}
      this.streak=0
      this.notify(mark?'Shot blocked':'Miss',.8)
      return
    }
    this.clearIntel()
    if(mark.value>0&&(career.camera==='all'||(career.camera==='valuable'&&mark.value>=1500))){
      const dir=this.ray.ray.direction.clone()
      this.flight={mark,dir,point:hit.point,side:dir.clone().cross(new V(0,1,0)).normalize(),elapsed:0,hit:false}
      sound('flight')
      this.notify('')
    }else this.impact(mark,hit.point,this.ray.ray.direction)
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
    this.streak++;r.kills++
    r.streak=Math.max(r.streak,this.streak)
    const multiplier=this.streak>=5?2:this.streak>=3?1.5:1
    const bonus=(mark.moving?.3:0)+(mark.body.position.distanceTo(origin)>105?.25:0)
    const award=Math.round(mark.value*(1+bonus)*multiplier)
    r.score+=award
    this.notify(mark.name+'  +'+cash(award)+(multiplier>1?'  •  '+multiplier+'× streak':''))
  }
  private endFlight(){
    if(this.flight&&!this.flight.hit)this.impact(this.flight.mark,this.flight.point,this.flight.dir)
    this.bullet.visible=false
    this.flight=undefined
    this.cooldown=.49
  }
  private chase(dt:number){
    const f=this.flight!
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
    c.lookAt(pos.clone().addScaledVector(f.dir,.28))
    c.fov=39-6*swing;c.updateProjectionMatrix()
    if(u===1&&!f.hit){this.impact(f.mark,f.point,f.dir);f.hit=true}
    if(f.hit){
      const pan=(f.elapsed-1.94)/1.2
      f.mark.update(this.result.time,dt*.72)
      this.port.dust(dt*.72)
      c.position.addScaledVector(f.side,angle*pan*.85)
      c.position.y+=pan*.47
      const center=f.mark.body.position.clone()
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
    const p=$('intel'),ready=this.dwell>=.42
    this.dwell+=dt
    p.hidden=false
    p.classList.toggle('protected',person.value<0)
    if(this.dwell<.42){
      p.innerHTML='<small>Scanning</small><progress max="0.42" value="'+this.dwell+'"></progress>'
      return
    }
    if(!ready)sound('lock')
    const meters=Math.round(origin.distanceTo(person.body.position))
    const status=person.moving?'Moving':'Stationary'
    const body='<small>'+(person.value<0?'Civilian • Hold fire':'Target identified')+'</small><strong>'+person.identity+'</strong><em>'+person.name+'</em>'+
        '<div>Range <b>'+meters+' M</b></div><div>'+(person.value<0?'Penalty':'Bounty')+' <b>'+cash(person.value)+'</b></div><div>Status <b>'+status+'</b></div>'
    if(p.innerHTML!==body)p.innerHTML=body
  }
  private hud(){
    const r=this.result
    $('hud').hidden=!!this.flight
    $('skip').hidden=!this.flight
    if(this.flight)return
    const count=pad(r.kills)+' / 06 targets'
    if($('count').textContent!==count)$('count').textContent=count
    const time=clock(career.timed?Math.ceil(Math.max(0,180-r.time)):r.time)
    if($('timer').textContent!==time)$('timer').textContent=time
    const amount=cash(r.score)
    if($('payout').textContent!==amount)$('payout').textContent=amount
    const ammo='<small>'+(this.reload?'Reloading':!this.ammo?'R • Reload':'M24')+'</small><br><strong>'+pad(this.ammo)+'</strong> / '+pad(this.reserve)
    if($('ammo').innerHTML!==ammo)$('ammo').innerHTML=ammo
    const guide=this.zoom?'RMB / Q / Esc Exit scope　 Wheel Zoom　 Shift Steady　 R Reload　 P Pause':'RMB Scope　 LMB Fire　 Tab Bounties　 R Reload　 Esc Pause'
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
      this.chase(Math.min(.25,delta))
    }else{
      if(!this.endDelay)r.time+=delta
      this.cooldown=Math.max(0,this.cooldown-dt)
      if(this.bolt&&this.cooldown<.49){sound('bolt');this.bolt=false}
      if(this.reload>0){
        this.reload=Math.max(0,this.reload-dt)
        if(!this.reload){
          const take=Math.min(this.capacity-this.ammo,this.reserve)
          this.ammo+=take;this.reserve-=take
        }
      }
      for(const a of this.actors)a.update(r.time,dt)
      this.port.update(r.time);this.port.dust(dt)
      if(r.time>=this.nextCall&&!this.endDelay){radio(true);this.nextCall=r.time+21+Math.random()*12}
      this.view(dt)
      if(this.transition>0&&this.transition<1){
        this.ctx.clearRect(0,0,innerWidth,innerHeight)
      }else{
        const person=optics(this.ctx,this.camera,this.actors,this.aim,this.zoom,this.steady,this.scan,Math.max(0,this.cooldown-.52)*4)
        this.identify(person,dt)
      }
      if(r.kills===6||(career.timed&&r.time>=180)||(!this.ammo&&!this.reserve)){
        this.endDelay+=dt
        if(this.endDelay>1.3){
          r.score=Math.max(0,Math.round(r.score*(career.timed&&r.kills===6?1.25:1)*(r.kills===6&&r.shots===6?1.5:1)))
          this.stop();this.onFinish(r);return
        }
      }
    }
    this.hud()
    if(this.flight&&!this.flight.hit)this.lens.render(this.renderer,this.scene,this.camera,this.flight.elapsed/1.94)
    else this.renderer.render(this.scene,this.camera)
    if(!this.flight)this.rifle.render(this.renderer,this.cursor,r.time,dt,this.transition,this.cooldown,this.reload/(gear('bolt')?.65:1.3))
    this.frame=requestAnimationFrame(this.tick)
  }
}
