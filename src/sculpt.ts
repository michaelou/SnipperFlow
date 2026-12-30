import * as T from 'three'

// Small signed distance toolkit. Shapes that boxes and lathes cannot express
// are described as distance functions, then meshed once with surface nets.
export type Field=(x:number,y:number,z:number)=>number
export const blend=(a:number,b:number,k:number)=>{
  const h=Math.max(k-Math.abs(a-b),0)/k
  return Math.min(a,b)-h*h*k*.25
}
export const carve=(a:number,b:number,k:number)=>-blend(-a,b,k)
export const ball=(x:number,y:number,z:number,rx:number,ry=rx,rz=rx)=>{
  const u=x/rx,v=y/ry,w=z/rz,a=Math.sqrt(u*u+v*v+w*w)
  const p=u/rx,q=v/ry,r=w/rz,b=Math.sqrt(p*p+q*q+r*r)
  return b<1e-6?-Math.min(rx,ry,rz):a*(a-1)/b
}
export const rod=(x:number,y:number,z:number,a:number[],b:number[],r:number,s=r)=>{
  const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2]
  const t=Math.min(1,Math.max(0,(px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz)))
  const u=px-bx*t,v=py-by*t,w=pz-bz*t
  return Math.sqrt(u*u+v*v+w*w)-r-(s-r)*t
}
const hash=(x:number,y:number,z:number)=>{
  const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453
  return s-Math.floor(s)
}
export function noise(x:number,y:number,z:number){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  const f=(t:number)=>t*t*(3-2*t),u=f(x-i),v=f(y-j),w=f(z-k)
  let sum=0
  for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)
    sum+=hash(i+a,j+b,k+c)*(a?u:1-u)*(b?v:1-v)*(c?w:1-w)
  return sum
}
export function sculpt(field:Field,min:number[],max:number[],cell:number,color?:(p:T.Vector3,n:T.Vector3)=>number|T.Color){
  const n=min.map((v,i)=>Math.ceil((max[i]-v)/cell)+1),[nx,ny,nz]=n
  const values=new Float32Array(nx*ny*nz),slot=new Int32Array(nx*ny*nz).fill(-1)
  const at=(i:number,j:number,k:number)=>i+nx*(j+ny*k)
  // Skip blocks that lie well clear of the surface.
  const block=5,reach=cell*block*2.1
  for(let k=0;k<nz;k+=block)for(let j=0;j<ny;j+=block)for(let i=0;i<nx;i+=block){
    const far=field(min[0]+(i+2)*cell,min[1]+(j+2)*cell,min[2]+(k+2)*cell),skip=Math.abs(far)>reach
    for(let c=k;c<Math.min(nz,k+block);c++)for(let b=j;b<Math.min(ny,j+block);b++)for(let a=i;a<Math.min(nx,i+block);a++)
      values[at(a,b,c)]=skip?far:field(min[0]+a*cell,min[1]+b*cell,min[2]+c*cell)
  }
  const points:number[]=[],index:number[]=[]
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    let count=0,x=0,y=0,z=0
    for(let e=0;e<12;e++){
      // Each axis owns four of the twelve cell edges.
      const axis=e>>2,p=e&1,q=e>>1&1
      const a=[0,0,0];a[(axis+1)%3]=p;a[(axis+2)%3]=q
      const b=[...a];b[axis]=1
      const va=values[at(i+a[0],j+a[1],k+a[2])],vb=values[at(i+b[0],j+b[1],k+b[2])]
      if(va<0===vb<0)continue
      const t=va/(va-vb);count++
      x+=a[0]+(b[0]-a[0])*t;y+=a[1]+(b[1]-a[1])*t;z+=a[2]+(b[2]-a[2])*t
    }
    if(!count)continue
    slot[at(i,j,k)]=points.length/3
    points.push(min[0]+(i+x/count)*cell,min[1]+(j+y/count)*cell,min[2]+(k+z/count)*cell)
  }
  const step=[1,nx,nx*ny]
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const o=at(i,j,k),inside=values[o]<0
    for(let axis=0;axis<3;axis++){
      if(inside===values[o+step[axis]]<0)continue
      const u=step[(axis+1)%3],v=step[(axis+2)%3]
      const a=slot[o],b=slot[o-u],c=slot[o-u-v],d=slot[o-v]
      if(Math.min(a,b,c,d)<0)continue
      if(inside)index.push(a,b,c,a,c,d);else index.push(a,c,b,a,d,c)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(index)
  // Gradient normals keep fine relief that averaged faces would lose.
  const normals=new Float32Array(points.length),h=cell*.4,normal=new T.Vector3()
  const colors=new Float32Array(points.length),p=new T.Vector3(),rgb=new T.Color()
  for(let i=0;i<points.length;i+=3){
    p.fromArray(points,i)
    normal.set(field(p.x+h,p.y,p.z)-field(p.x-h,p.y,p.z),field(p.x,p.y+h,p.z)-field(p.x,p.y-h,p.z),field(p.x,p.y,p.z+h)-field(p.x,p.y,p.z-h)).normalize()
    normal.toArray(normals,i)
    // A second probe along the normal darkens sockets, folds and seams.
    const reachOut=.011,open=field(p.x+normal.x*reachOut,p.y+normal.y*reachOut,p.z+normal.z*reachOut)/reachOut
    rgb.set(color?color(p,normal):0xffffff).multiplyScalar(Math.min(1,.3+.7*Math.max(0,open))).toArray(colors,i)
  }
  g.setAttribute('normal',new T.BufferAttribute(normals,3))
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  return g
}
