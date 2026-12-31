import * as T from 'three'
import {car as build,drivable} from './cars'
import {Model,pipe,cube,lamp} from './model'
import {casefile,type Contract} from './content'
import type {Actor} from './actors'
import type {Crowd} from './crowd'
import type {Ground,Spot} from './ground'
import type {Solid} from './solid'

const V=T.Vector3
const rand=(a:number,b:number)=>a+Math.random()*(b-a)
const pick=<X>(list:X[])=>list[Math.floor(Math.random()*list.length)]
const time=(s:number)=>Math.floor(Math.max(0,s)/60)+':'+String(Math.floor(Math.max(0,s)%60)).padStart(2,'0')
export type Stage={
  // The regular cast follows the script. Everyone includes the residents.
  scene:T.Scene,actors:Actor[],everyone:Actor[],ground:Ground,solid:Solid,crowd:Crowd,origin:T.Vector3,mission:Contract,
  cover:T.Object3D[],props:T.Mesh[],obstacles:T.Box3[],traffic:number[],long:boolean,
  tell(text:string,seconds?:number):void,sound(kind:'blast'|'drop'|'lock'|'debris',at?:T.Vector3):void,
  burst(at:T.Vector3,size:number):void,lose():void,spent():void,crush(a:Actor,from:T.Vector3):void,
  // Someone other than the player shoots a hostage.
  execute(a:Actor,from:T.Vector3):void
}
type Errand={who:Actor,at:()=>Spot|undefined,face:T.Vector3,next:number}
type Hazard={kind:'load'|'fuel',at:T.Vector3,meshes:T.Mesh[],rope?:T.Mesh,state:'ready'|'falling'|'used',speed:number}

// Runs the contracts that follow a script: who the marks are, what they do and
// when they get away. The crowd still decides how everyone reacts to danger.
export class Scenario{
  targets=new Set<Actor>()
  // Hide names, bounties and markers. The player has to work out who is who.
  hidden=false
  clues:string[]=[]
  note=''
  private errands:Errand[]=[]
  private hazards:Hazard[]=[]
  private spots:Spot[]=[]
  private clock=0
  private deadline=Infinity
  private area:(x:number,z:number)=>number
  private main=0
  private script=(_dt:number)=>{}
  private fire?:{light:T.PointLight,flames:T.Sprite[],age:number,at:T.Vector3}
  constructor(private s:Stage){
    this.area=s.ground.areas()
    this.gather();
    [this.lineup,this.meeting,this.arrival,this.accident,this.standoff][s.mission.mode-7].call(this)
    // A scripted mark who has been scared never comes back.
    for(const a of this.targets)a.wary=true
  }
  // Ground the script needs: around its props, and along the road the car takes.
  busy(x:number,z:number){return this.spots.some(p=>Math.hypot(p.x-x,p.z-z)<5)||this.road!==undefined&&Math.abs(z-this.road)<3}
  private road?:number
  isTarget(a:Actor){return this.targets.has(a)}
  private get pressure(){return this.s.mission.difficulty}
  private near(x:number,z:number){return this.s.ground.open(x,z)&&this.area(x,z)===this.main}
  // Containers can split a map. Bring everyone into the largest open part in view.
  private gather(){
    const {actors,long}=this.s,[side,near,far]=long?[50,338,392]:[32,50,110],open:Spot[]=[],size=new Map<number,number>()
    for(let x=-side;x<=side;x+=2)for(let z=-far;z<=-near;z+=2)if(this.s.ground.open(x,z)&&this.seen(x,z)){
      open.push({x,z});const n=this.area(x,z);size.set(n,(size.get(n)??0)+1)
    }
    this.main=[...size].sort((a,b)=>b[1]-a[1])[0]?.[0]??0
    for(const a of actors){
      if(this.near(a.body.position.x,a.body.position.z))continue
      const free=open.filter(p=>[-1.5,0,1.5].every(d=>this.near(p.x+d,p.z)&&this.seen(p.x+d,p.z))&&
        actors.every(o=>o===a||Math.hypot(o.lane[0]-p.x,-o.lane[1]-p.z)>4))
      const to=pick(free.length?free:open)
      if(to)a.reset([to.x,-to.z,1.5])
    }
  }
  private seen(x:number,z:number,y=1.1){return this.s.solid.cast(this.s.origin,new V(x,y,z))===undefined}
  // An open, visible patch that does not hide or trap anyone already standing about.
  private find(w:number,d:number,tall:number,accept=(_x:number,_z:number)=>true):Spot{
    const {ground,long,traffic,actors}=this.s,[side,near,far]=long?[50,338,392]:[32,57,110],list:Spot[]=[]
    for(let pass=0;pass<3&&!list.length;pass++)for(let x=-side;x<=side;x+=1.5)for(let z=-far;z<=-near;z+=1.5){
      if(!ground.free(x,z,w,d+1.5)||!this.near(x,z+d/2+1)||!accept(x,z)||![-.6,0,.6].every(i=>this.seen(x+i,z+d/2+1)&&this.seen(x+i,z+.5)&&this.seen(x+i,z,.5)&&this.seen(x+i,z-.3,1.6)))continue
      if(!this.seen(x,z,tall))continue
      if(traffic.some(t=>Math.abs(z+t)<d/2+3))continue
      if(this.spots.some(p=>Math.hypot(p.x-x,p.z-z)<(pass?7:13)))continue
      const crowded=actors.some(a=>{
        const dz=-a.lane[1]-z,dx=Math.abs(a.lane[0]-x)
        return dx<w/2+a.lane[2]+.8&&dz<d/2+2.2&&dz>-(tall>1?tall*4.5:d/2+1)
      })
      if(!crowded||pass>1)list.push({x,z})
    }
    const spot=pick(list)??{x:0,z:long?-365:-86}
    this.spots.push(spot)
    return spot
  }
  // Places to stand around something, in front of it where the shooter can see.
  private beside(x:number,z:number,r:number,slot:number):Spot|undefined{
    for(let i=0;i<9;i++){
      const a=[0,.7,-.7,1.3,-1.3,1.8,-1.8,2.4,-2.4][(slot+i)%9],px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r
      if(this.near(px,pz)&&this.seen(px,pz))return {x:px,z:pz}
    }
  }
  private park(){
    const p=this.find(5.4,2.4,1.9),van=new Model()
    build('van',van,van,0,0,{color:0xe9e6dc,night:true});van.bake()
    van.position.set(p.x,0,p.z);this.s.scene.add(van);this.s.cover.push(van);this.s.ground.block(p.x,p.z,5,2,2.3)
    this.s.obstacles.push(new T.Box3(new V(p.x-2.5,0,p.z-1),new V(p.x+2.5,2.3,p.z+1)))
    return p
  }
  private visit(who:Actor,at:Errand['at'],face:T.Vector3,next:number){this.errands.push({who,at,face,next})}
  private runErrands(){
    for(const e of this.errands){
      if(!e.who.alive||e.who.plan!=='patrol'||this.clock<e.next)continue
      const to=e.at()
      if(to&&this.s.crowd.send(e.who,to,rand(11,16),e.face))e.next=this.clock+rand(50,75)
      else e.next=this.clock+5
    }
  }
  // Walk off the map. Reaching the edge ends the contract.
  private depart(a:Actor){
    if(a.alive&&(a.plan==='patrol'||a.plan==='errand'))this.s.crowd.send(a,this.s.ground.exit,0,undefined,()=>this.gone(a))
  }
  private gone(a:Actor){
    a.gone=true;a.alive=false;a.body.visible=a.shadow.visible=false
    this.s.lose()
  }

  // One of ten people fits the clues. Others look alike or act alike, never both.
  private lineup(){
    const {actors}=this.s,file=casefile(),van=this.park(),target=actors[file.target],partner=actors[file.partner]
    const worker=actors.filter(a=>a.value<0&&this.seen(a.lane[0],-a.lane[1])).sort((a,b)=>Math.hypot(a.lane[0]-van.x,a.lane[1]+van.z)-Math.hypot(b.lane[0]-van.x,b.lane[1]+van.z))[0]??actors[10]
    this.hidden=true;this.targets.add(target)
    this.clues=file.clues.slice(0,2)
    for(const still of [partner,worker])still.speed=0
    const slots=[0,0,0]
    file.errands.forEach((errand,id)=>{
      if(errand<0)return
      const slot=slots[errand]++,who=actors[id],host=[partner,undefined,worker][errand]
      const face=host?host.body.position:new V(van.x,0,van.z)
      this.visit(who,()=>host&&!host.alive?undefined:host?this.beside(host.body.position.x,host.body.position.z,1.35,slot):{x:van.x+(slot%4-1.5)*1.3,z:van.z+2.2},face,
        who===target?rand(9,20):rand(3,32))
    })
    this.deadline=210-this.pressure*12
    let told=file.clues.length<3||this.pressure>2,leaving=false
    this.script=()=>{
      this.runErrands()
      if(!told&&this.clock>50){
        told=true;this.clues.push(file.clues[2]);this.s.tell('New intel  •  '+file.clues[2],3);this.s.sound('lock')
      }
      const left=this.deadline-this.clock
      this.note=left>0?'Mark leaves in '+time(left):'The mark is leaving'
      if(left<=0){
        if(!leaving){leaving=true;this.errands=this.errands.filter(e=>e.who!==target);this.s.tell('The mark is leaving',2.4)}
        if(target.plan==='patrol'||target.plan==='errand'&&target.face)this.depart(target)
      }
    }
  }

  // Two people nobody can name yet meet at the van, talk, then go separate ways.
  private meeting(){
    const {actors,crowd}=this.s,van=this.park(),ids=[...Array(10).keys()].sort(()=>Math.random()-.5),pair=ids.slice(0,2).map(i=>actors[i])
    this.hidden=true;pair.forEach(a=>this.targets.add(a))
    this.clues=['Two people meet at the white van','Ignore anyone there alone']
    const face=new V(van.x,0,van.z+2.2),place=(i:number)=>({x:van.x+(i?.75:-.75),z:van.z+2.2})
    // Someone passes the van early, and two others talk elsewhere.
    const early=actors[ids[2]],worker=actors.filter(a=>a.value<0)[0]
    this.visit(early,()=>this.clock<30?{x:van.x+.5,z:van.z+2.2}:undefined,new V(van.x,0,van.z),4)
    worker.speed=0
    for(const [i,id] of ids.slice(3,5).entries())this.visit(actors[id],()=>this.beside(worker.body.position.x,worker.body.position.z,1.35,i),worker.body.position,rand(8,25))
    let stage=0,until=40
    this.script=()=>{
      this.runErrands()
      const calm=(a:Actor)=>a.plan==='patrol'||a.plan==='errand'
      if(stage===0){
        this.note='Meeting in '+time(until-this.clock)
        if(this.clock>=until){stage=1;until=this.clock+75;this.s.tell('They are on their way to the van',2.4)}
      }
      if(stage===1||stage===2){
        pair.forEach((a,i)=>{if(a.alive&&a.plan==='patrol')crowd.send(a,place(i),999,face)})
        const left=until-this.clock,there=pair.every(a=>a.alive&&a.plan==='errand'&&!a.path.length)
        if(stage===1){
          this.note='Meeting about to start'
          if(there||left<=0){stage=2;until=this.clock+34-this.pressure*3;this.s.tell('The meeting has started',2.4);this.s.sound('lock')}
        }else{
          this.note='They split up in '+time(left)
          if(left<=0){stage=3;this.s.tell('They are splitting up',2.4)}
        }
        // Once one of them is down, the other does not wait around.
        if(pair.some(a=>!a.alive))stage=3
      }
      if(stage===3){
        this.note='They are getting away'
        for(const a of pair)if(calm(a)&&(a.plan==='patrol'||a.stay>1))this.depart(a)
      }
    }
  }

  // A car brings the mark in, waits, and takes them out again.
  private arrival(){
    const {actors,crowd,ground,scene,cover,long,traffic}=this.s,edge=long?150:62
    const vip=actors[pick([6,8,9])],guards=[actors[2],actors[3]]
    this.targets.add(vip)
    let best:{x:number,z:number,side:number,rank:number}|undefined
    const [near,far]=long?[336,394]:[48,112],half=long?122:58
    for(let z=-far;z<=-near;z+=.5)for(const side of [-1,1]){
      if(traffic.some(t=>Math.abs(z+t)<4))continue
      let x=side*half
      // Skip what stands at the very edge, then drive as far in as the way is clear.
      while(Math.abs(x)>(long?60:36)&&!ground.free(x,z,1,2.2))x-=side
      const from=x
      while(Math.abs(x)<=half&&side*x>-8&&ground.free(x,z,1,2.2))x-=side
      x+=side*3.5
      const people=actors.filter(a=>Math.abs(a.lane[1]+z)<1.9&&side*(a.lane[0]-x)>-a.lane[2]).length
      const stop=side*Math.max(side*x,rand(2,16))
      if(side*(from-stop)<9||!this.seen(stop,z+1.9)||!this.near(stop,z+1.9)||Math.abs(stop)>(long?48:31))continue
      const rank=people*20+Math.abs(stop)*.3+(half-Math.abs(from))*.6+rand(0,6)
      if(!best||rank<best.rank)best={x:stop,z,side,rank}
    }
    const stop=best??{x:0,z:long?-345:-52,side:1,rank:0},door=new V(stop.x,0,stop.z+1.95)
    this.spots.push(stop);this.road=stop.z
    const dest=this.find(3,2,1,(x,z)=>{const d=Math.hypot(x-stop.x,z-stop.z);return d>8&&d<24})
    const {model:car,roll}=drivable('sedan',{color:0x14161a,night:true},true)
    if(stop.side>0)car.rotation.y=Math.PI
    car.position.set(stop.side*edge,0,stop.z);car.visible=false;scene.add(car);cover.push(car)
    vip.alive=false;vip.gone=true;vip.body.visible=vip.shadow.visible=false
    let stage=0,until=22,from=0
    const drive=(u:number)=>{const x=car.position.x=T.MathUtils.lerp(stop.side*edge,stop.x,u);roll(-stop.side*x)}
    const length=Math.abs(stop.side*edge-stop.x)/8.5
    this.clues=['Wait for the car','A scare sends them back to it']
    guards.forEach((g,i)=>this.visit(g,()=>stage>1?this.beside(dest.x,dest.z,1.5,i*3+1):undefined,new V(dest.x,0,dest.z),0))
    this.script=()=>{
      const left=until-this.clock
      if(stage>1&&stage<5)this.runErrands()
      if(stage===0){
        this.note='Car arrives in '+time(left)
        if(left<=0){stage=1;from=this.clock;car.visible=true;this.s.tell('Car approaching',2.4);this.s.sound('lock')}
      }else if(stage===1){
        this.note='Car approaching'
        const u=Math.min(1,(this.clock-from)/length)
        drive(1-(1-u)**1.6)
        if(u===1){
          stage=2;ground.block(stop.x,stop.z,4.6,1.7,1.5)
          vip.reset([dest.x,-dest.z,.2]);vip.speed=0;vip.wary=true;vip.exit=door
          vip.body.position.copy(door);vip.goal.copy(door);vip.body.visible=true
          this.s.tell(vip.identity+' has arrived',2.6)
          crowd.send(vip,dest,999,new V(dest.x,0,dest.z+4))
          until=this.clock+58-this.pressure*5
        }
      }else if(stage===2){
        this.note=vip.identity+' leaves in '+time(left)
        if(left<=0){stage=3;this.s.tell(vip.identity+' is heading back to the car',2.4)}
        else if(vip.plan==='patrol'&&vip.alive&&vip.body.position.distanceTo(door)<4)crowd.send(vip,dest,999)
      }else if(stage===3){
        this.note=vip.identity+' is going back to the car'
        if(vip.alive&&(vip.plan==='patrol'||vip.plan==='errand'&&vip.stay>1))crowd.send(vip,(x,z)=>Math.hypot(x-door.x,z-door.z)<.8,.6,undefined,()=>this.gone(vip))
      }else if(stage===4){
        this.note='The car is leaving'
        const u=(this.clock-from)/length
        drive(Math.max(0,1-u**1.6))
        if(u>1){car.visible=false;stage=5}
      }
      // Aboard, on foot or by panic: either way the car pulls out.
      if(stage>1&&stage<4&&vip.gone){stage=4;from=this.clock}
    }
  }

  // Loads on ropes and a fuel store. The mark passes under and beside them in turn.
  private accident(){
    const {actors,crowd,scene,props,ground,obstacles}=this.s,target=actors[this.s.mission.wanted!]
    this.targets.add(target)
    this.clues=['Drop a load or blow the fuel','Never hit anyone with a bullet']
    const steel=new T.MeshStandardMaterial({color:0x35383b,roughness:.6,metalness:.5}),wood=new T.MeshStandardMaterial({color:0xb07a3c,roughness:.8}),
      red=new T.MeshStandardMaterial({color:0xb4231a,roughness:.5,metalness:.3})
    const add=(shape:T.BufferGeometry,mat:T.Material,name:string,x:number,y:number,z:number)=>{
      const m=new T.Mesh(shape,mat)
      m.name=name;m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;scene.add(m);props.push(m);m.userData.hazard=true
      return m
    }
    // Close enough to walk between, and to keep in view.
    let first:Spot|undefined
    const close=(x:number,z:number)=>!first||Math.hypot(x-first.x,z-first.z)<24
    for(let i=0;i<2;i++){
      const p=this.find(4.2,2.6,.9,close),frame=new Model(),mast=p.x+2.1
      first??=p
      frame.box(mast,3.3,p.z-.6,.3,6.6,.3,0xd89a2b);frame.beam([mast,6.5,p.z-.6],[p.x-.5,6.5,p.z],.24,0xd89a2b);frame.beam([mast,5,p.z-.6],[p.x+.7,6.45,p.z-.2],.13,0x33363a)
      frame.box(mast,.12,p.z-.6,1.1,.24,1.1,0x6b6963);scene.add(frame.bake())
      ground.block(mast,p.z-.6,.5,.5,1)
      const crate=add(new T.BoxGeometry(1.5,1.15,1.3),wood,'Load',p.x,4.5,p.z),rope=add(new T.CylinderGeometry(.05,.05,1.4,8),steel,'Rope',p.x,5.8,p.z)
      for(const y of [-.45,.45]){const strap=new T.Mesh(new T.BoxGeometry(1.54,.12,1.34),steel);strap.position.y=y;crate.add(strap)}
      this.hazards.push({kind:'load',at:new V(p.x,0,p.z),meshes:[crate,rope],rope,state:'ready',speed:0})
    }
    const f=this.find(3.4,2.6,1,close),drums=[-.42,.42].map(dx=>add(new T.CylinderGeometry(.36,.36,1.05,20),red,'Fuel',f.x+dx,.53,f.z))
    for(const d of drums){const band=new T.Mesh(new T.CylinderGeometry(.365,.365,.16,20),new T.MeshBasicMaterial({color:0xf2c230}));band.position.y=.12;d.add(band)}
    ground.block(f.x,f.z,1.6,.7,1.1);obstacles.push(new T.Box3(new V(f.x-.8,0,f.z-.4),new V(f.x+.8,1.05,f.z+.4)))
    this.hazards.push({kind:'fuel',at:new V(f.x,0,f.z),meshes:drums,state:'ready',speed:0})
    const light=new T.PointLight(0xff8a2a,0,40);light.position.set(f.x,2,f.z+.5);scene.add(light)
    const flames=Array.from({length:16},(_,i)=>{
      const sprite=new T.Sprite(new T.SpriteMaterial({map:glow(),color:i<9?0xffa23c:0x3a3532,transparent:true,opacity:0,depthWrite:false,blending:i<9?T.AdditiveBlending:T.NormalBlending}))
      sprite.userData.v=new V(rand(-1,1),rand(.5,1.6),rand(-1,1)).multiplyScalar(i<9?3:1.3)
      sprite.visible=false;scene.add(sprite);return sprite
    })
    this.fire={light,flames,age:9,at:new V(f.x,.6,f.z)}
    // Stand right under a load, or next to the drums.
    const post=(h:Hazard):Spot=>h.kind==='load'?h.at:{x:h.at.x,z:h.at.z+1.5}
    const tour=(a:Actor,step:number,wait:number)=>{
      const live=this.hazards.filter(h=>h.state==='ready')
      if(!live.length||!a.alive)return
      const h=live[step%live.length],to=post(h),aside=a===target?0:1
      if(!crowd.send(a,(x,z)=>Math.hypot(x-to.x-aside,z-to.z)<.5,wait,new V(h.at.x,0,h.at.z+(h.kind==='fuel'?0:5)),()=>tour(a,step+1,wait)))begin.set(a,this.clock+4)
      turn.set(a,step)
    }
    // A worker makes the same rounds, so check who else is standing there.
    const turn=new Map<Actor,number>(),worker=actors[11],stay=10-this.pressure
    const begin=new Map([[target,6],[worker,3]])
    turn.set(target,0);turn.set(worker,1)
    this.deadline=240-this.pressure*15
    let leaving=false
    this.script=dt=>{
      for(const [a,at] of begin)if(!leaving&&this.clock>at&&a.alive&&a.plan==='patrol')tour(a,turn.get(a)!,a===target?stay:6)
      for(const h of this.hazards)if(h.state==='falling')this.drop(h,dt)
      const left=this.deadline-this.clock
      this.note=target.identity+' leaves in '+time(left)
      if(left<=0){leaving=true;this.note=target.identity+' is leaving';if(target.plan==='patrol'||target.plan==='errand'&&target.face)this.depart(target)}
      if(target.alive&&this.hazards.every(h=>h.state==='used')&&this.fire!.age>1)this.s.spent()
    }
  }
  // A gunman behind a hostage. The gunman leans out to look around, ducks back,
  // and gives up waiting sooner for every shot that comes close.
  freed?:Actor
  private pair?:{gunman:Actor,hostage:Actor}
  private standoff(){
    const {actors,ground,scene,origin}=this.s,spot=this.find(5,2.4,1.8),gunman=actors[pick([1,4,5,6,7,8])],hostage=pick(actors.filter(a=>a.value<0))
    this.targets.add(gunman);this.pair={gunman,hostage}
    this.clues=['A gunman is holding a hostage','Fire only when the head is clear']
    const at=new V(spot.x,0,spot.z),to=at.clone(),look=new V(origin.x,0,origin.z)
    for(const a of [gunman,hostage]){a.speed=0;a.reset([at.x,-at.z,.6]);a.face=look;a.body.position.copy(at)}
    gunman.seize(hostage)
    const flash=new T.Sprite(new T.SpriteMaterial({map:glow(),color:0xffd28a,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    flash.scale.setScalar(.9);flash.visible=false;scene.add(flash)
    const exposed=[3.4,2.8,2.2,1.8,1.5][this.pressure]
    let left=75-8*this.pressure,low=.5,side=Math.random()<.5?-1:1,peek=0,out=false,until=rand(2.5,4),warned=false,fatal=Infinity
    // Drag the hostage a few steps along, but never behind something.
    const shift=()=>{
      const x=spot.x+rand(-1.4,1.4)
      if(this.pressure&&[x-.5,x,x+.5].every(v=>ground.open(v,spot.z)&&this.seen(v,spot.z,.8)))to.x=x
    }
    const place=(a:Actor,x:number,z:number,dt:number)=>a.drift.set(x-a.body.position.x,0,z-a.body.position.z).divideScalar(Math.max(dt,.001))
    this.script=dt=>{
      if(flash.visible)flash.visible=false
      if(!hostage.alive||!gunman.alive)return
      const scared=gunman.fear
      gunman.fear=0;left-=dt+scared*12
      if(scared>.6){out=false;until=this.clock+rand(3.2,4.6);this.s.tell('The gunman is spooked',1.8)}
      if(this.clock>=until){
        out=!out;until=this.clock+(out?exposed*rand(.85,1.2):rand(1.8,3.4))
        if(out)side=Math.random()<.5?-1:1;else shift()
      }
      peek=T.MathUtils.damp(peek,Number(out),6.5,dt)
      at.x+=T.MathUtils.clamp(to.x-at.x,-.34*dt,.34*dt)
      const f=look.clone().sub(at).setY(0).normalize(),aside=side*(.02+.2*peek)
      place(hostage,at.x,at.z,dt);place(gunman,at.x-f.x*.27+f.z*aside,at.z-f.z*.27-f.x*aside,dt)
      // Seen from above, a tall gunman has to crouch deeper to disappear.
      if(peek<.2){
        const top=(a:Actor)=>a.head.getWorldPosition(new V()).y
        low=T.MathUtils.clamp(low+(top(gunman)-top(hostage)+.27*origin.y/Math.hypot(origin.x-at.x,origin.z-at.z)+.04)*dt*6,.3,1)
      }
      gunman.grip!.tip=-side*.15*peek;gunman.grip!.duck=T.MathUtils.lerp(low,.24,peek)
      this.note='Gunman shoots in '+time(Math.ceil(left))
      if(left<10&&!warned){warned=true;this.s.tell('The gunman is running out of patience',2.4);this.s.sound('lock')}
      if(gunman.wounded&&fatal===Infinity)fatal=this.clock+.45
      if(left<=0||this.clock>=fatal){
        const head=hostage.head.getWorldPosition(new V())
        flash.position.copy(head).addScaledVector(f,.12);flash.visible=true
        gunman.release();this.s.execute(hostage,gunman.body.position)
      }
    }
  }
  isHostage(a:Actor){return this.pair?.hostage===a}
  // Somebody went down. A hostage whose captor falls makes a run for it.
  fell(a:Actor){
    const {gunman,hostage}=this.pair??{}
    if(a!==gunman||!hostage?.alive)return
    this.freed=hostage;this.s.crowd.free(hostage)
  }
  // The player hit something that can hurt people. True when it was handled here.
  trip(mesh:T.Mesh){
    const h=this.hazards.find(h=>h.meshes.includes(mesh))
    if(!h)return false
    if(h.state!=='ready')return true
    const {props}=this.s
    for(const m of h.meshes)if(props.includes(m))props.splice(props.indexOf(m),1)
    if(h.kind==='load'){h.state='falling';h.rope!.visible=false;return true}
    h.state='used';for(const m of h.meshes)m.visible=false
    this.fire!.age=0;this.s.sound('blast',h.at);this.s.burst(h.at.clone().setY(.6),3)
    this.harm(h.at,4.2)
    return true
  }
  private drop(h:Hazard,dt:number){
    const crate=h.meshes[0]
    h.speed+=9.81*dt;crate.position.y-=h.speed*dt;crate.rotation.z+=dt*.12
    if(crate.position.y>1.9)return
    if(h.speed<90){
      // Anyone underneath is hit on the way down.
      this.harm(h.at,1.25,true);h.speed=Math.max(h.speed,6)
    }
    if(crate.position.y>.58)return
    crate.position.y=.58;h.state='used'
    this.s.ground.block(h.at.x,h.at.z,1.4,1.2,1.1)
    this.s.sound('drop',h.at);this.s.sound('debris',h.at);this.s.burst(h.at.clone().setY(.2),2.4)
    this.s.crowd.startle(h.at,1.3)
  }
  private harm(at:T.Vector3,radius:number,quiet=false){
    for(const a of this.s.everyone)if(a.alive&&Math.hypot(a.body.position.x-at.x,a.body.position.z-at.z)<radius)this.s.crush(a,at)
    if(!quiet)this.s.crowd.startle(at,2.4)
  }
  update(dt:number){
    this.clock+=dt
    this.script(dt)
    const f=this.fire
    if(!f||f.age>4)return
    f.age+=dt
    f.light.intensity=900*Math.max(0,1-f.age/.7)**2
    f.flames.forEach((sprite,i)=>{
      const smoke=i>8,life=smoke?3.6:.75,k=f.age/life
      sprite.visible=k<1
      sprite.position.copy(f.at).addScaledVector(sprite.userData.v,smoke?f.age**.7:f.age**.5)
      sprite.scale.setScalar(smoke?1.4+k*4.5:1.2+k*3.4)
      ;(sprite.material as T.SpriteMaterial).opacity=(smoke?.5:.95)*(1-k)
    })
  }
}
function glow(){
  const c=document.createElement('canvas');c.width=c.height=64
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,1,32,32,32)
  g.addColorStop(0,'#fff');g.addColorStop(.4,'#fffa');g.addColorStop(1,'#fff0');ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
  return new T.CanvasTexture(c)
}
