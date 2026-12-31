import * as T from 'three'

const V=T.Vector3, Q=T.Quaternion
type Joint={bone:T.Object3D,pos:T.Vector3,prev:T.Vector3,radius:number,rotation:T.Quaternion}
type Constraint={a:Joint,b:Joint,length:number,minimum:boolean}
const step=1/90

// Position-based ragdoll. Take the pose directly from the animated skeleton,
// solve in world space, then transfer each segment's swing back to its bone.
export class Fall {
  private nodes=new Map<string,Joint>()
  private links:Constraint[]=[]
  private pivots:{a:Joint,b:Joint,axis:T.Vector3}[]=[]
  private elapsed=0
  private remainder=0
  private side=new V()
  private base=new Q()
  private gearVelocity=new V()
  private life:number
  // The floor gives the height below a point. A body that goes over a railing
  // starts with a push up and out, and needs longer to come to rest. Over is how
  // far away the edge is, or zero to stay where the shot landed.
  constructor(body:T.Object3D,point:T.Vector3,dir:T.Vector3,velocity:T.Vector3,private drop:T.Object3D,private obstacles:T.Box3[],
    private floor:(x:number,y:number,z:number)=>number=()=>0,over=0){
    body.updateMatrixWorld(true)
    const base=body.position.y
    this.life=base?5.5:2.7
    const joint=(name:string)=>{
      let j=this.nodes.get(name)
      if(!j){
        const bone=body.getObjectByName(name)!
        const pos=bone.getWorldPosition(new V())
        const radius=/hips|spine|chest/.test(name)?.16:/head|neck/.test(name)?.12:/toe|hand/.test(name)?.05:.085
        const power=.5+Math.max(0,1-pos.distanceTo(point))*2.2
        const impulse=dir.clone().multiplyScalar(power*Math.min(1,(pos.y-base)*1.25))
        impulse.addScaledVector(velocity,.7);impulse.x+=(name.endsWith('L')?.15:-.15)
        impulse.y-=.16
        if(over){const high=Math.min(1,(pos.y-base)/1.2);impulse.z=Math.max(2.1,over*2.5)+1.4*high;impulse.y+=2.7}
        j={bone,pos,prev:pos.clone().addScaledVector(impulse,-step),radius,rotation:bone.getWorldQuaternion(new Q())}
        this.nodes.set(name,j)
      }
      return j
    }
    const link=(x:string,y:string,ratio=1)=>{
      const a=joint(x),b=joint(y)
      this.links.push({a,b,length:a.pos.distanceTo(b.pos)*ratio,minimum:ratio!==1})
    }
    const chain=(...names:string[])=>{
      names.slice(1).forEach((name,i)=>{
        const a=joint(names[i]),b=joint(name)
        this.pivots.push({a,b,axis:b.pos.clone().sub(a.pos).normalize()})
        link(names[i],name)
      })
    }
    chain('hips','spine','spine1','chest','neck','head')
    link('hips','chest');link('spine','neck');link('chest','head',.88)
    for(const s of ['L','R']){
      chain('upperarm_'+s,'forearm_'+s,'hand_'+s)
      chain('thigh_'+s,'calf_'+s,'foot_'+s,'toe_'+s)
      link('neck','upperarm_'+s);link('chest','upperarm_'+s)
      link('hips','thigh_'+s);link('spine','thigh_'+s)
      link('thigh_'+s,'upperarm_'+s)
      link('thigh_'+s,'foot_'+s,.47)
      link('upperarm_'+s,'hand_'+s,.48)
      link('calf_'+s,'toe_'+s,.7)
    }
    link('upperarm_L','upperarm_R');link('thigh_L','thigh_R')
    link('calf_L','calf_R',.85)
    this.side.subVectors(joint('thigh_L').pos,joint('thigh_R').pos).normalize()
    this.base.copy(joint('hips').rotation)
    this.gearVelocity.copy(dir).multiplyScalar(1.35)
    this.gearVelocity.add(velocity);this.gearVelocity.x+=(Math.random()>.5?1:-1)
    this.gearVelocity.y=1
  }
  private integrate(){
    const d=new V()
    for(const j of this.nodes.values()){
      d.subVectors(j.pos,j.prev).multiplyScalar(.993)
      j.prev.copy(j.pos);j.pos.add(d);j.pos.y-=9.81*step*step
    }
    for(let i=0;i<8;i++){
      for(const {a,b,length,minimum} of this.links){
        d.subVectors(b.pos,a.pos)
        const len=d.length()||.00001
        if(minimum&&len>length)continue
        d.multiplyScalar((len-length)*.5/len)
        a.pos.add(d);b.pos.sub(d)
      }
      for(const {pos,prev,radius} of this.nodes.values()){
        for(const box of this.obstacles){
          box.clampPoint(pos,d);d.subVectors(pos,d)
          const depth=radius-d.length()
          if(depth>0)pos.addScaledVector(d.normalize(),depth)
        }
        const ground=this.floor(pos.x,pos.y,pos.z)+radius+.035
        if(pos.y<ground){
          pos.y=ground
          prev.lerp(pos,.34)
        }
      }
    }
    const item=this.drop,rest=this.floor(item.position.x,item.position.y,item.position.z)+.1
    if(item.position.y>rest||this.gearVelocity.y>0){
      this.gearVelocity.y-=9.81*step
      item.position.addScaledVector(this.gearVelocity,step)
      item.rotateX(5*step);item.rotateY(3*step)
      if(item.position.y<=rest){
        item.position.y=rest
        // Rifles and cases settle on their side, handhelds on their back.
        if(item.userData.flat)item.rotation.set(0,item.rotation.y,Math.PI/2)
        else item.rotation.set(Math.PI/2,item.rotation.y,.75)
        this.gearVelocity.multiplyScalar(.23);this.gearVelocity.y*=-1
        if(this.gearVelocity.y<.3)this.gearVelocity.y=0
      }
    }
  }
  update(dt:number){
    if(this.elapsed>this.life)return
    this.elapsed+=dt
    this.remainder+=dt
    while(this.remainder>=step){this.integrate();this.remainder-=step}
    const hips=this.nodes.get('hips')!
    hips.bone.position.copy(hips.bone.parent!.worldToLocal(hips.pos.clone()))
    const across=new V().subVectors(this.nodes.get('thigh_L')!.pos,this.nodes.get('thigh_R')!.pos).normalize()
    const turn=new Q().setFromUnitVectors(this.side,across)
    const delta=new Q(),target=new V(),parent=new Q()
    for(const {a,b,axis} of this.pivots){
      a.bone.parent!.getWorldQuaternion(parent).invert()
      target.subVectors(b.pos,a.pos).normalize()
      if(a===hips){
        delta.setFromUnitVectors(axis.clone().applyQuaternion(turn),target).multiply(turn).multiply(this.base)
      }else delta.setFromUnitVectors(axis,target).multiply(a.rotation)
      a.bone.quaternion.multiplyQuaternions(parent,delta)
    }
  }
}
