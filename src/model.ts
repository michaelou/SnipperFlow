import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const V=T.Vector3
export const cube=new T.BoxGeometry(), pipe=new T.CylinderGeometry(.5,.5,1,16), oval=new T.SphereGeometry(.5,12,10)
const paint=new T.MeshStandardMaterial({roughness:.78,vertexColors:true})
export const lamp=new T.MeshBasicMaterial({vertexColors:true})
// Batch rigid parts by material, keeping each articulated joint independent.
export class Model extends T.Group{
  private parts=new Map<T.Material,T.BufferGeometry[]>()
  part(x:number,y:number,z:number,w:number,h:number,d:number,color:number,shape:T.BufferGeometry=cube,mat:T.Material=paint){
    const g=shape.clone().scale(w,h,d)
    const rgb=new T.Color(color)
    const a=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<a.count;i++)a.setXYZ(i,rgb.r,rgb.g,rgb.b)
    g.setAttribute('color',a)
    if(!this.parts.has(mat))this.parts.set(mat,[])
    this.parts.get(mat)!.push(g)
    return (rx=0,ry=0,rz=0)=>g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,shape=cube as T.BufferGeometry,mat:T.Material=paint){
    this.part(x,y,z,w,h,d,color,shape,mat)()
  }
  beam(a:number[],b:number[],w:number,col:number){
    const from=new V(...a),to=new V(...b),dir=to.clone().sub(from)
    const p=from.lerp(to,.5)
    this.part(p.x,p.y,p.z,w,dir.length(),w,col)().translate(-p.x,-p.y,-p.z)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize())).translate(p.x,p.y,p.z)
  }
  bake(casts=true){
    for(const [mat,parts] of this.parts){
      const mesh=new T.Mesh(mergeGeometries(parts),mat)
      mesh.castShadow=casts&&mat!==lamp;mesh.receiveShadow=mat!==lamp
      this.add(mesh)
      for(const g of parts)g.dispose()
    }
    this.parts.clear()
    return this
  }
}
