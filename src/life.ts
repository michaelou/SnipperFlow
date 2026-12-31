import * as T from 'three'
import {Model,lamp} from './model'
import type {Actor,Act} from './actors'
import type {Crowd} from './crowd'
import type {Ground,Spot} from './ground'
import type {Solid} from './solid'

const V=T.Vector3
const rand=(a:number,b:number)=>a+Math.random()*(b-a)
const pick=<X>(list:X[])=>list[Math.floor(Math.random()*list.length)]
type Setting={scene:T.Scene,regulars:Actor[],locals:Actor[],ground:Ground,solid:Solid,crowd:Crowd,origin:T.Vector3,map:number,
  cover:T.Object3D[],obstacles:T.Box3[],traffic:number[],long:boolean,lanes:number[][],busy(x:number,z:number):boolean}
type Role='talk'|'bench'|'lean'|'stand'|'walk'
type Circle={people:Actor[],speaker:number,until:number}
type Walker={who:Actor,next:number,inside:boolean,door?:Spot}
// Doorways people come and go through. Each lies in front of a wall.
const entrances:[number,number,boolean][][]=[
  [[18.5,-115.4,false],[25.5,-115.4,false],[32.5,-115.4,false]],
  ...Array.from({length:5},():[number,number,boolean][]=>[[-25,-125.8,false],[25,-125.8,false],[-38,-49.8,false],[38,-49.8,false]]),
  [[39.2,-320.1,false],[-50.8,-318.1,false],[23.2,-394.1,false]]
]
// What each newcomer does, so even the smallest crowd is a mixed one.
const parts:Role[][]=[['talk','talk'],['walk'],['bench','bench'],['lean'],['walk'],['talk','talk','talk'],['stand'],['walk']]

// Everyday life around the marks: people talk, sit, lean, wait and pass through.
// The crowd still decides how they react once a shot is fired.
export class Life{
  private circles:Circle[]=[]
  private walkers:Walker[]=[]
  private homes=new Map<Actor,number[]>()
  private taken:Spot[]=[]
  private open:Spot[]=[]
  private doors:Spot[]=[]
  private time=0
  constructor(private s:Setting){
    const {ground,long,locals}=s,[side,near,far]=long?[56,303,400]:[33,50,113]
    for(let x=-side;x<=side;x+=1)for(let z=-far;z<=-near;z+=1)
      if(ground.open(x,z)&&!s.busy(x,z)&&!s.traffic.some(t=>Math.abs(z+t)<3.5)&&this.clear(x,z))this.open.push({x,z})
    if(!this.open.length){for(const a of locals){a.alive=false;a.gone=true;a.body.visible=a.shadow.visible=false}return}
    this.build()
    const queue=locals.slice()
    for(let i=0;queue.length;i++){
      const group=parts[i%parts.length]
      this.place(group[0],queue.splice(0,group.length))
    }
  }
  private seen(x:number,z:number,y=1.1){return this.s.solid.cast(this.s.origin,new V(x,y,z))===undefined}
  // Nobody may stand on a patrol, or in the line of fire just in front of one.
  private clear(x:number,z:number){
    const depth=this.s.long?4.5:3.4
    return [...this.s.lanes,...this.s.regulars.map(a=>a.lane)].every(l=>Math.abs(x-l[0])>l[2]+.9||z<-l[1]-1.6||z>-l[1]+depth)
  }
  private find(accept:(p:Spot)=>boolean,room=4.5):Spot|undefined{
    for(const gap of [room,room*.6]){
      // Try places in random order, since most of them qualify.
      for(let i=0;i<260;i++){
        const p=pick(this.open)
        if(this.taken.every(o=>Math.hypot(o.x-p.x,o.z-p.z)>gap)&&accept(p)){this.taken.push(p);return p}
      }
    }
  }
  private build(){
    const {map,ground,scene}=this.s
    for(const [x,z,frame] of entrances[map]){
      if(!ground.open(x,z)||!ground.route(this.open[0],(a,b)=>Math.hypot(a-x,b-z)<.6))continue
      this.doors.push({x,z})
      if(!frame)continue
      const m=new Model(),back=z-1.25
      m.box(x,1.2,back-.45,1.9,2.4,1,0x2a2f36);m.box(x,1.12,back+.05,1.5,2.2,.1,0x0e1317);m.box(x,1.12,back+.11,.05,2.2,.02,0x8f979c)
      for(const s of [-1,1])m.box(x+s*.12,1.1,back+.12,.03,.5,.03,0xb9bdc0)
      m.box(x,2.62,back+.5,2.5,.12,1.1,0x3a4048);m.box(x,2.52,back+.3,1.2,.05,.2,0xffe2ae,undefined,lamp)
      scene.add(m.bake())
    }
  }
  private bench(x:number,z:number){
    const {map,scene,ground,cover,obstacles}=this.s,m=new Model(),wood=[0,0x8a5f38,0x9a7a4c,0x7a5230,0x2b2f38,0xefe6d2][map]??0x916b43
    if(map===0||map===6){
      for(const s of [-1,1]){m.box(x+s*.62,.21,z,1.18,.42,.62,wood||0x927050);for(const k of [-1,1])m.box(x+s*.62,.21,z+k*.3,1.2,.07,.05,0xb49670)}
    }else{
      for(const s of [-1,0,1])m.box(x,.42,z+s*.16,2.3,.05,.14,wood)
      for(const y of [.62,.8])m.box(x,y,z-.3,2.3,.13,.04,wood)
      for(const s of [-1,1]){m.box(x+s*.95,.2,z,.07,.4,.44,0x23272b);m.box(x+s*.95,.6,z-.27,.06,.5,.05,0x23272b)}
    }
    scene.add(m.bake());cover.push(m)
    ground.block(x,z,2.3,.6,.9);obstacles.push(new T.Box3(new V(x-1.15,0,z-.3),new V(x+1.15,.45,z+.25)))
  }
  private settle(a:Actor,x:number,z:number,act:Act|undefined,toward:T.Vector3){
    const lane=[x,-z,.6]
    a.speed=0;a.reset(lane);a.phase=0
    a.act=act;a.toward=toward;this.homes.set(a,lane)
    a.goal.copy(a.post);a.body.position.copy(a.post)
  }
  // What somebody on their own does with whatever they brought.
  private alone(a:Actor):Act{
    const prop=a.outfit.prop
    return prop==='camera'?'look':prop==='cup'?'drink':prop==='cigarette'?'smoke':prop==='phone'?pick<Act>(['phone','text']):prop==='none'?'arms':'rest'
  }
  private place(role:Role,people:Actor[]):void{
    const {ground,solid}=this.s
    if(role==='talk'&&people.length>1){
      const n=people.length,r=n>2?.8:.6,turn=rand(-.45,.45)
      const at=(p:Spot,i:number)=>{const a=turn+(n>2?i/n*Math.PI*2+.5:i*Math.PI);return {x:p.x+Math.cos(a)*r,z:p.z+Math.sin(a)*r}}
      const spot=this.find(p=>people.every((_,i)=>{const o=at(p,i);return ground.open(o.x,o.z)&&this.seen(o.x,o.z)}))
      if(spot){
        people.forEach((a,i)=>{const o=at(spot,i);this.settle(a,o.x,o.z,i?'listen':'talk',new V(spot.x,0,spot.z))})
        this.circles.push({people,speaker:0,until:rand(3,7)});return
      }
    }
    if(role==='bench'){
      const spot=this.find(p=>ground.free(p.x,p.z-.2,2.8,1.8)&&this.seen(p.x-.5,p.z,.7)&&this.seen(p.x+.5,p.z,.7))
      if(spot){
        this.bench(spot.x,spot.z-.42)
        people.forEach((a,i)=>{
          this.settle(a,spot.x+(people.length>1?i-.5:.2)*1.02,spot.z,i?'listen':a.outfit.prop==='none'?'talk':this.alone(a),new V(spot.x+rand(-1.5,1.5),0,spot.z+7))
          a.seat=.445
        })
        if(people.length>1)this.circles.push({people,speaker:0,until:rand(3,7)})
        return
      }
    }
    for(const a of people){
      if(role==='lean'){
        // Look for a car, a container or a wall right behind.
        let back=0
        const spot=this.find(p=>{
          const gaps=[[-.2,1.25],[.2,1.25],[-.2,.55],[.2,.55]].map(([dx,y])=>solid.cast(new V(p.x+dx,y,p.z),new V(p.x+dx,y,p.z-1.7))??9)
          back=Math.min(...gaps)
          return Math.max(...gaps)-back<.34&&back<1.6&&this.seen(p.x,p.z)
        },3)
        if(spot){
          this.settle(a,spot.x,spot.z-back+.34,this.alone(a),new V(spot.x+rand(-2,2),0,spot.z+9))
          a.wall=true;continue
        }
      }
      const spot=this.find(p=>this.seen(p.x,p.z),3)??pick(this.open)
      this.settle(a,spot.x,spot.z,this.alone(a),new V(spot.x+rand(-6,6),0,spot.z+rand(2,8)))
      if(role==='walk')this.walkers.push({who:a,next:rand(.5,9),inside:false})
    }
  }
  // Bodyguards walk with whoever is worth the most.
  escort(difficulty:number){
    if(!difficulty)return
    const {regulars,ground}=this.s,guards=[regulars[3],regulars[2]]
    for(const vip of [regulars[9],regulars[8]].slice(0,difficulty>2?2:1)){
      const guard=guards.shift()!,[x,z,r]=vip.lane
      const fits=([dx,dz]:number[])=>[-1,-.5,0,.5,1].every(k=>ground.open(x+dx+k*r,-z-dz))
      const side=[[1.5,.6],[-1.5,.6],[1.6,0],[-1.6,0],[0,1.4]].find(fits)
      if(side&&vip.speed&&!vip.perch)guard.escort(vip,side[0],side[1])
    }
  }
  // A new wave brings back residents who fell or fled.
  revive(){
    for(const [a,lane] of this.homes){
      const w=this.walkers.find(w=>w.who===a)
      if(a.alive||w?.inside)continue
      const {act,toward,seat,wall}=a
      a.reset(lane);Object.assign(a,{act,toward,seat,wall});a.body.visible=true
      if(w)w.next=this.time+rand(1,6)
    }
  }
  private hide(w:Walker,inside:boolean){
    w.inside=inside;w.who.alive=!inside;w.who.gone=inside
    w.who.body.visible=w.who.shadow.visible=!inside
  }
  private stroll(w:Walker):boolean{
    const a=w.who,{crowd}=this.s,door=this.doors.length&&Math.random()<.5?pick(this.doors.filter(d=>d!==w.door)):undefined
    w.next=this.time+rand(6,10)
    a.act=undefined
    if(door){
      return crowd.send(a,door,0,undefined,()=>{w.door=door;w.next=this.time+rand(6,16);this.hide(w,true)})
    }
    const act=this.alone(a)
    a.act=act==='arms'?pick<Act>(['watch','arms','rest']):act
    return crowd.send(a,pick(this.open),rand(5,13),undefined,()=>this.stroll(w))
  }
  update(dt:number){
    this.time+=dt
    for(const c of this.circles){
      if(this.time<c.until)continue
      c.until=this.time+rand(2.5,7);c.speaker=(c.speaker+1+Math.floor(Math.random()*(c.people.length-1)))%c.people.length
      const company=c.people.filter(a=>a.alive&&a.plan==='patrol').length>1
      c.people.forEach((a,i)=>{a.act=company?i===c.speaker?'talk':'listen':this.alone(a)})
    }
    for(const w of this.walkers){
      if(this.time<w.next)continue
      if(w.inside){
        const {x,z}=w.door!
        this.hide(w,false);w.who.body.position.set(x,0,z)
        // Stay indoors when nothing outside can be reached.
        if(!this.stroll(w))this.hide(w,true)
      }else if(w.who.alive&&w.who.plan==='patrol')this.stroll(w)
    }
  }
}
