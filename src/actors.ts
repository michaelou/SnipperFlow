import * as T from 'three'
import {Model} from './harbor'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
const round=mergeVertices(new RoundedBoxGeometry(1,1,1,1,.22))
const oval=new T.SphereGeometry(.5,14,12), cyl=new T.CylinderGeometry(.5,.5,1,16)
const dark=0x171b21, tan=0x695a41
const roles:[string,number,number][]=[
  ['Guard',250,0x59614a],['Patrol leader',500,0x434d5b],
  ['Arms dealer',1500,0x9e442c],['High value',3000,0xe7d9bb],
  ['Elite',5000,0x262730],['Civilian',-2000,0xf39219]
]
export const lanes=[
  [-22,59,3],[-8,60,4],[9,58,4],[22,59,3],
  [-34,85,4],[-16,88,5],[-5,85,3],[13,87,5],[33,86,5],
  [-38,111,6],[-20,112,5],[4,110,4],[22,110,4],[39,110,5]
]
export class Actor{
  body=new Model()
  limbs:Model[]=[]
  knees:Model[]=[]
  shadow=new T.Mesh(new T.CircleGeometry(1,20),new T.MeshBasicMaterial({color:0x100b09,transparent:true,opacity:.46,depthWrite:false}))
  alive=true
  fall=0
  phase=0
  lane=lanes[0]
  moving=false
  name:string
  value:number
  speed:number
  constructor(public role:number,scene:T.Scene){
    const [name,value,coat]=roles[role]
    this.name=name;this.value=value
    this.speed=[0,.97,.55,.72,1.43,.57][role]
    const b=this.body, worker=role===5, uniform=role<2||role===4
    const skin=[0xb17a52,0xc38963,0x98603f,0xa86d50,0x995332,0xbf8458][role]
    const pants=role===0?0x484739:worker?0x40516a:0x252731
    b.box(0,.92,0,.39,.25,.27,pants,round)
    b.box(0,1.23,0,.475,.59,.31,coat,round)
    b.box(0,1.001,0,.45,.097,.325,dark,round)
    b.box(0,1,.163,.09,.07,.02,tan)
    b.box(0,1.54,0,.157,.18,.16,skin,cyl)
    b.box(0,1.69,.019,.25,.322,.265,skin,round)
    b.box(0,1.672,.15,.046,.069,.056,skin,oval)
    b.box(0,1.722,.146,.248,.055,.04,dark,round)
    b.box(0,1.797,-.007,.269,.126,.29,0x302721,round)
    b.box(0,1.68,-.076,.259,.175,.16,0x302721,round)
    if(uniform||worker){
      const hat=worker?0xffc324:role===4?0x9b2820:dark
      b.box(0,1.818,0,.317,.194,.345,hat,oval)
      b.box(0,1.795,.037,.338,.039,.398,hat,oval)
    }
    if(uniform){
      b.box(0,1.258,.017,.444,.443,.365,role===0?0x303629:dark,round)
      for(let j=-1;j<=1;j++)b.box(.134*j,1.17,.218,.12,.19,.079,role===0?tan:0x303137,round)
      for(const s of [-1,1])b.box(.152*s,1.43,.06,.076,.2,.29,dark,round)
      b.box(0,1.345,.205,.168,.044,.023,0xd18c45)
      b.box(0,1.629,.106,.251,.136,.128,dark,round)
    }else if(worker){
      for(const x of [-.135,.135])b.box(x,1.287,0,.05,.48,.317,0xffeaaa)
      b.box(0,1.171,0,.474,.05,.323,0xffeaaa)
    }else{
      b.box(0,1.338,.155,.095,.349,.017,role===3?0x732422:0x272d32)
      b.box(0,1.582,.071,.241,.084,.173,0x47312b,round)
    }
    for(const s of [-1,1]){
      const thigh=new Model(), shin=new Model(), arm=new Model()
      thigh.position.set(.112*s,.923,0)
      thigh.box(0,-.213,0,.194,.484,.237,pants,round)
      thigh.box(.077*s,-.257,.01,.085,.173,.193,pants,round)
      shin.position.y=-.419
      shin.box(0,-.181,0,.158,.425,.193,pants,round)
      shin.box(0,-.04,.061,.161,.156,.129,dark,round)
      shin.box(0,-.39,.06,.185,.173,.32,0x241e1b,round)
      thigh.add(shin.bake(false))
      this.knees.push(shin)
      arm.position.set(s*.259,1.421,0)
      arm.box(0,-.132,0,.17,.37,.195,coat,round)
      if(uniform)arm.box(s*.007,-.131,0,.176,.07,.2,0xbc4622,round)
      arm.part(0,-.42,.052,.15,.306,.16,coat,round)(-.35)
      arm.box(0,-.609,.118,.128,.16,.154,uniform?dark:skin,round)
      b.add(thigh.bake(false),arm.bake(false))
      this.limbs.push(thigh,arm)
    }
    this.shadow.rotation.x=-Math.PI/2
    this.shadow.scale.set(.4,1.28,1)
    this.shadow.rotation.z=-.49
    scene.add(b.bake(false),this.shadow)
  }
  reset(lane:number[]){
    this.lane=lane;this.phase=Math.random()*6.28
    this.alive=this.body.visible=this.shadow.visible=true
    this.fall=0
    this.body.rotation.set(0,0,0,'YXZ')
    this.update(0,0)
  }
  update(time:number,dt:number){
    const b=this.body
    if(!this.alive){
      this.fall=Math.min(1,this.fall+dt*1.65)
      b.rotation.x=-1.52*this.fall*this.fall
      b.position.y=.17*this.fall
      if(this.fall===1)b.visible=this.shadow.visible=false
      return
    }
    const [x,z,r]=this.lane
    const angle=this.phase+time*this.speed/r
    const velocity=Math.cos(angle)*this.speed
    this.moving=Math.abs(velocity)>.18
    const gait=Math.sin(Math.sin(angle)*r*5)*Math.min(1,Math.abs(velocity)*2)
    b.position.set(x+r*Math.sin(angle),Math.abs(gait)*.034,-z)
    b.rotation.y=this.speed?Math.atan(velocity*5):Math.sin(this.phase+time*.6)*.6
    this.shadow.position.set(b.position.x-.24,.039,-z+.46)
    for(let i=0;i<2;i++){
      const swing=i?gait:-gait
      this.limbs[i*2].rotation.x=.44*swing
      this.knees[i].rotation.x=.09+Math.max(0,-swing)*.47
      this.limbs[i*2+1].rotation.x=-.37*swing-.08
    }
  }
}
export function cast(scene:T.Scene){
  return [0,0,0,1,1,1,2,2,3,4,5,5,5,5].map(role=>new Actor(role,scene))
}

export function projectile(){
  const shell=new T.Group()
  const profile=[[0,-.4],[.128,-.4],[.14,-.37],[.14,-.33],[.125,-.32],[.125,-.29],[.14,-.28],[.14,.046],[.13,.14],[.104,.23],[.066,.314],[.012,.405],[0,.409]]
  const metal=new T.MeshPhongMaterial({color:0xcc672e,specular:0xe9ca9f,shininess:36})
  const slug=new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48),metal)
  slug.rotation.x=-Math.PI/2
  shell.add(slug)
  for(const z of [.2,.235,.31]){
    const band=new T.Mesh(new T.TorusGeometry(.14,.009,8,40),new T.MeshPhongMaterial({color:0x904321}))
    band.position.z=z
    shell.add(band)
  }
  const streak=new T.Mesh(new T.ConeGeometry(.1,6,24),new T.MeshBasicMaterial({color:0xffb851,transparent:true,opacity:.3,depthWrite:false}))
  streak.rotation.x=Math.PI/2;streak.position.z=3.4;shell.add(streak)
  shell.visible=false
  return shell
}
