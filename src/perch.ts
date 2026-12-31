import * as T from 'three'

// A roof or a balcony where a mark can stand above the street. The slab carries
// feet, bodies and blood. The walk is the clear strip along the front, and the
// door is where people come out and get away.
export type Perch={kind:'roof'|'balcony',y:number,slab:[x0:number,x1:number,z0:number,z1:number],walk:[x0:number,x1:number,z:number],door:{x:number,z:number},
  // What stops a falling body: the railing in front and the wall behind.
  rail:T.Box3,wall?:T.Box3}
// The height of whatever lies under a point: the street, or a floor above it.
export function support(perches:Perch[]|undefined,x:number,y:number,z:number){
  let top=0
  for(const p of perches??[]){
    const [x0,x1,z0,z1]=p.slab
    if(p.y>top&&y>p.y-.35&&x>x0&&x<x1&&z>z0&&z<z1)top=p.y
  }
  return top
}
// The railing in front and at both ends.
export function rails({rail,slab:[x0,x1,z0,z1],y}:Perch){
  const end=(x:number)=>new T.Box3(new T.Vector3(x-.05,y,z0),new T.Vector3(x+.05,rail.max.y,z1))
  return [rail,end(x0),end(x1)]
}
