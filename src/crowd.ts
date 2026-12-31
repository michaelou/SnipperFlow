import * as T from 'three'
import {scare,leaves,type Scare,type Injury} from './content'
import type {Actor} from './actors'
import type {Ground,Spot} from './ground'
import type {Vec} from './ballistics'

const rand=(a:number,b:number)=>a+Math.random()*(b-a)
// Seconds a mark needs to call for help during a silent contract.
const report=4.5

// Decides how everyone reacts to shots, near misses, bodies and each other.
export class Crowd{
  alarm=false
  private inbox:{who:Actor,force:number,at:number}[]=[]
  private time=0
  private turn=0
  private found=new Set<string>()
  private tasks=new Map<Actor,()=>void>()
  // How far sound and sight carry right now, set by the weather and the lamps.
  hearing=()=>1
  sight=(_:T.Vector3)=>1
  constructor(private ground:Ground,private actors:Actor[],private difficulty:number,private alert:boolean,private noise:number,
    private origin:T.Vector3,readonly events:{escaped:(a:Actor)=>void,expired:(a:Actor)=>void,calling:(a:Actor)=>void,drip:(a:Actor)=>void}){}
  // A new wave starts calm, against people with steadier or weaker nerves.
  reset(difficulty:number){
    this.difficulty=difficulty;this.inbox=[];this.found.clear();this.alarm=false
  }
  get waiting(){return this.actors.some(a=>a.alive&&a.value>0&&a.bleed>0)}
  private tell(who:Actor,kind:Scare,distance:number,delay=0){
    const force=scare(kind,distance,this.difficulty,this.noise*(kind==='shot'?this.hearing():1))
    if(force>0&&who.alive)this.inbox.push({who,force,at:this.time+delay+rand(.22,.6)})
  }
  // The report travels at the speed of sound. The round itself arrives first.
  heard(){
    for(const a of this.actors){
      const far=a.body.position.distanceTo(this.origin)
      this.tell(a,'shot',far,far/343)
    }
  }
  // A round that hit nobody still cracks past people and strikes something.
  passed(path:Vec[],end:T.Vector3){
    const p=new T.Vector3(),line=new T.Line3(),near=new T.Vector3()
    for(const a of this.actors){
      if(!a.alive)continue
      p.copy(a.body.position);p.y+=1.2
      let miss=end.distanceTo(p)
      for(let i=1;i<path.length;i++){
        line.start.copy(path[i-1] as T.Vector3);line.end.copy(path[i] as T.Vector3)
        miss=Math.min(miss,line.closestPointToPoint(p,true,near).distanceTo(p))
      }
      this.tell(a,'near',miss)
    }
  }
  // Something crashed or blew up here.
  startle(at:T.Vector3,reach=1){
    for(const a of this.actors)this.tell(a,'near',a.body.position.distanceTo(at)/reach)
  }
  // Walk somewhere on business, stay a while, then carry on or go home.
  send(a:Actor,to:Spot|((x:number,z:number,index:number)=>boolean),stay:number,face?:T.Vector3,done?:()=>void){
    const path=this.ground.route(a.body.position,typeof to==='function'?to:(x,z)=>Math.hypot(x-to.x,z-to.z)<.5)
    if(!path)return false
    a.go('errand',path);a.stay=stay;a.face=face
    if(done)this.tasks.set(a,done);else this.tasks.delete(a)
    return true
  }
  fell(body:Actor){
    for(const a of this.actors)if(a!==body&&a.alive)this.look(a,body,22)
  }
  hurt(a:Actor,wound:Injury){
    a.wounded=wound;a.bleed=wound.bleed;a.stagger=.55
    this.panic(a)
    this.fell(a)
  }
  private look(a:Actor,body:Actor,range:number){
    // Nobody in the street can look onto a roof. A lookout up there sees most of the street.
    if(body.perch&&body.perch!==a.perch)return
    const key=a.id+':'+body.id,above=a.perch&&!body.perch?1.8:1,far=a.body.position.distanceTo(body.body.position)/above
    if(far>range*this.sight(body.body.position)||this.found.has(key)||!a.perch&&!this.ground.sees(a.body.position,body.body.position))return
    this.found.add(key)
    this.tell(a,'body',far)
  }
  // From a roof or a balcony the only way is through the door.
  private indoors(a:Actor){
    const {x,z}=a.perch!.door
    return [new T.Vector3(x,a.level,z)]
  }
  private hide(a:Actor){
    if(a.perch){
      // Too badly hurt to walk: stay down behind the railing.
      if(a.wounded&&a.wounded.region!=='arm'){a.plan='hide';a.timer=6}else a.go('run',this.indoors(a))
      return
    }
    const {x,z}=a.body.position
    const free=(px:number,pz:number)=>this.actors.every(o=>o===a||!o.alive||Math.hypot(o.goal.x-px,o.goal.z-pz)>1.1)
    const path=this.ground.route(a.body.position,(px,pz)=>Math.hypot(px-x,pz-z)>2.5&&this.ground.covered(px,pz)&&free(px,pz))
    if(path){a.go('run',path);return}
    a.plan='hide';a.timer=rand(5,8)
  }
  private leave(a:Actor){
    if(a.perch){a.go('leave',this.indoors(a));return}
    const {exit}=a,path=this.ground.route(a.body.position,exit?(x,z)=>Math.hypot(x-exit.x,z-exit.z)<.8:this.ground.exit)
    if(path)a.go('leave',path);else this.home(a)
  }
  // Someone who was held gets away from there as fast as they can.
  free(a:Actor){a.release();this.leave(a)}
  private home(a:Actor){
    const to=a.post
    if(to.distanceTo(a.body.position)<.3){a.plan='patrol';return}
    const path=a.perch?[]:this.ground.route(a.body.position,(x,z)=>Math.hypot(x-to.x,z-to.z)<.8)
    if(a.plan==='hide')a.fear=.2
    if(path)a.go('return',[...path,to]);else {a.plan='hide';a.timer=6}
  }
  private panic(a:Actor){
    // The script decides what a gunman and a hostage do.
    if(a.grip)return
    a.fear=1;a.panics++
    // Hardened marks pay less attention to a stranger screaming than to one of their own.
    for(const o of this.actors)if(o!==a&&o.alive)this.tell(o,'shout',o.body.position.distanceTo(a.body.position)*(a.local&&!o.local?1.8:1),.3)
    if(this.alert&&a.value>0&&!a.wounded){
      a.plan='call';a.timer=report;this.events.calling(a)
    }else if(a.exit&&!a.wounded)this.leave(a)
    else this.hide(a)
  }
  update(dt:number){
    this.time+=dt
    for(const m of this.inbox)if(m.at<=this.time&&m.who.alive)m.who.fear+=m.force
    this.inbox=this.inbox.filter(m=>m.at>this.time)
    // One person looks around each frame.
    const watcher=this.actors[this.turn++%this.actors.length]
    if(watcher.alive&&watcher.plan!=='hide')for(const o of this.actors)if(!o.alive&&!o.gone){
      const to=o.body.position.clone().sub(watcher.body.position)
      if(to.x*Math.sin(watcher.body.rotation.y)+to.z*Math.cos(watcher.body.rotation.y)>0)this.look(watcher,o,13)
    }
    for(const a of this.actors){
      if(a.inside>0){
        // Out of sight behind a door. Come back out, or be gone for good.
        a.inside-=dt
        if(a.inside>0)continue
        if(leaves(this.difficulty,a.panics,a.value)){this.events.escaped(a);continue}
        a.alive=a.body.visible=true;a.gone=false;a.shadow.visible=a.perch?.kind==='roof'
        a.fear=.2;this.home(a)
      }
      if(!a.alive)continue
      if(a.bleed>0){
        a.bleed-=dt;a.drip-=dt
        if(a.drip<=0){a.drip=rand(.5,1.1);this.events.drip(a)}
        if(a.bleed<=0){this.events.expired(a);continue}
      }
      a.timer-=dt
      const calm=a.plan==='patrol'||a.plan==='freeze'||a.plan==='return'||a.plan==='errand'
      if(calm){
        a.fear=Math.max(0,a.fear-.05*dt)
        if(a.fear>=1)this.panic(a)
        else if(a.plan!=='freeze'&&a.fear>.25&&a.fear>a.noticed+.12){a.plan='freeze';a.timer=rand(2.5,5);a.noticed=a.fear}
        else if(a.plan==='freeze'&&a.timer<=0)this.home(a)
        else if(a.plan==='errand'&&!a.path.length&&(a.stay-=dt)<=0){
          const next=this.tasks.get(a)
          this.tasks.delete(a)
          if(next)next();else this.home(a)
        }
        a.noticed=Math.min(a.noticed,a.fear)
      }else if(a.plan==='call'){
        if(a.timer<=0){this.alarm=true;this.hide(a)}
      }else if(a.plan==='run'){
        if(!a.path.length){
          a.plan='hide';a.timer=rand(5,9)
          if(a.perch){a.inside=a.timer;a.alive=false;a.gone=true;a.body.visible=a.shadow.visible=false}
        }
      }else if(a.plan==='hide'){
        // A round striking close by keeps them pinned.
        if(a.fear>1.3){a.timer=Math.max(a.timer,rand(3,5));a.fear=1}
        if(a.timer<=0){
          if(a.wounded&&a.wounded.region!=='arm')a.timer=5
          else if(a.exit||a.wary||leaves(this.difficulty,a.panics,a.value))this.leave(a)
          else this.home(a)
        }
      }else if(a.plan==='leave'&&!a.path.length){
        a.gone=true;a.alive=false;a.body.visible=a.shadow.visible=false
        this.events.escaped(a)
      }
    }
  }
}
