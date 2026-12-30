import * as T from 'three'

const bin=4
// Sorts the scenery's triangles into columns so a bullet only tests what it passes.
export class Solid{
  private data:Float32Array
  private start:Uint32Array
  private items:Uint32Array
  private seen:Uint32Array
  private stamp=0
  private left:number
  private back:number
  private columns:number
  private rows:number
  constructor(root:T.Object3D){
    const list:number[]=[],v=new T.Vector3()
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
    root.updateMatrixWorld(true)
    root.traverse(o=>{
      // Painted lettering and contact shadows do not stop anything.
      if(!(o instanceof T.Mesh)||(o.material as T.Material).transparent||(o.material as T.Material).alphaTest)return
      const p=o.geometry.attributes.position,index=o.geometry.index,n=index?index.count:p.count
      for(let i=0;i<n;i++){
        v.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld)
        list.push(v.x,v.y,v.z)
        left=Math.min(left,v.x);right=Math.max(right,v.x);back=Math.min(back,v.z);front=Math.max(front,v.z)
      }
    })
    const d=this.data=Float32Array.from(list),count=d.length/9
    this.left=left;this.back=back
    const columns=this.columns=Math.max(1,Math.floor((right-left)/bin)+1),rows=this.rows=Math.max(1,Math.floor((front-back)/bin)+1)
    const cells=(k:number,visit:(cell:number)=>void)=>{
      const i=k*9,xs=[d[i],d[i+3],d[i+6]],zs=[d[i+2],d[i+5],d[i+8]]
      const x1=Math.floor((Math.max(...xs)-left)/bin),z1=Math.floor((Math.max(...zs)-back)/bin)
      for(let z=Math.floor((Math.min(...zs)-back)/bin);z<=z1&&z<rows;z++)
        for(let x=Math.floor((Math.min(...xs)-left)/bin);x<=x1&&x<columns;x++)visit(z*columns+x)
    }
    this.start=new Uint32Array(columns*rows+1);this.seen=new Uint32Array(count)
    for(let k=0;k<count;k++)cells(k,c=>this.start[c+1]++)
    for(let i=1;i<this.start.length;i++)this.start[i]+=this.start[i-1]
    this.items=new Uint32Array(this.start[columns*rows])
    const next=this.start.slice()
    for(let k=0;k<count;k++)cells(k,c=>{this.items[next[c]++]=k})
  }
  // Every surface crossed between two points: +1 going in, -1 coming out.
  private cross(a:T.Vector3,b:T.Vector3,visit:(distance:number,side:number)=>void,nearest?:()=>number){
    const length=a.distanceTo(b),dx=(b.x-a.x)/length,dy=(b.y-a.y)/length,dz=(b.z-a.z)/length,d=this.data
    const stamp=++this.stamp,{columns,rows}=this
    let x=Math.floor((a.x-this.left)/bin),z=Math.floor((a.z-this.back)/bin)
    const sx=dx>0?1:-1,sz=dz>0?1:-1
    let tx=dx?((x+(dx>0?1:0))*bin+this.left-a.x)/dx:Infinity,tz=dz?((z+(dz>0?1:0))*bin+this.back-a.z)/dz:Infinity
    for(let entry=0;entry<=length&&entry<=(nearest?.()??Infinity);){
      if(x>=0&&z>=0&&x<columns&&z<rows)for(let i=this.start[z*columns+x];i<this.start[z*columns+x+1];i++){
        const k=this.items[i]
        if(this.seen[k]===stamp)continue
        this.seen[k]=stamp
        const j=k*9,ax=d[j],ay=d[j+1],az=d[j+2]
        const ux=d[j+3]-ax,uy=d[j+4]-ay,uz=d[j+5]-az,vx=d[j+6]-ax,vy=d[j+7]-ay,vz=d[j+8]-az
        const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx,det=ux*px+uy*py+uz*pz
        if(Math.abs(det)<1e-9)continue
        const qx=a.x-ax,qy=a.y-ay,qz=a.z-az,u=(qx*px+qy*py+qz*pz)/det
        if(u<0||u>1)continue
        const rx=qy*uz-qz*uy,ry=qz*ux-qx*uz,rz=qx*uy-qy*ux,v=(dx*rx+dy*ry+dz*rz)/det
        if(v<0||u+v>1)continue
        const t=(vx*rx+vy*ry+vz*rz)/det
        if(t>=0&&t<=length)visit(t,det>0?1:-1)
      }
      if(tx<tz){entry=tx;tx+=bin*sx/dx;x+=sx}else{entry=tz;tz+=bin*sz/dz;z+=sz}
    }
  }
  // Distance to the first surface that faces the shooter.
  cast(a:T.Vector3,b:T.Vector3):number|undefined{
    let best=Infinity
    this.cross(a,b,(t,side)=>{if(side>0&&t<best)best=t},()=>best)
    return best<Infinity?best:undefined
  }
  // How much material a round entering here must get through, up to a limit.
  thickness(at:T.Vector3,dir:T.Vector3,limit:number):number|undefined{
    const crossings:[number,number][]=[],lead=.02
    this.cross(at.clone().addScaledVector(dir,-lead),at.clone().addScaledVector(dir,limit),(t,side)=>crossings.push([t-lead,side]))
    crossings.sort((p,q)=>p[0]-q[0]||q[1]-p[1])
    let depth=0
    for(const [t,side] of crossings){
      depth+=side
      if(depth<=0)return Math.max(0,t)
    }
  }
}
