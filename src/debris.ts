import * as T from 'three'

// Chips and a puff of dust where a round strikes. Distant hits throw up more,
// so the shooter can read them through the scope.
export function debris(scene:T.Scene,color:number){
  const bits=Array.from({length:24},()=>{
    const shape=new T.Mesh(new T.BoxGeometry(.045,.07,.065),new T.MeshBasicMaterial({color}))
    scene.add(shape);shape.visible=false
    return {shape,v:new T.Vector3()}
  })
  const c=document.createElement('canvas');c.width=c.height=64
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,1,32,32,32)
  g.addColorStop(0,'#fff');g.addColorStop(1,'#fff0');ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
  const map=new T.CanvasTexture(c)
  const puffs=Array.from({length:7},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,depthWrite:false}))
    scene.add(sprite);sprite.visible=false
    return {sprite,v:new T.Vector3()}
  })
  let age=9,scale=1
  return {
    burst(p:T.Vector3,size=1){
      age=0;scale=size
      const r=(a:number)=>(Math.random()-.5)*a
      for(const {shape,v} of bits){shape.position.copy(p);v.set(r(4),Math.random()*3,r(4)).multiplyScalar(size**.5);shape.scale.setScalar(size)}
      for(const {sprite,v} of puffs){sprite.position.copy(p);v.set(r(1.2),.3+Math.random()*.9,r(1.2)).multiplyScalar(size**.5)}
    },
    dust(dt:number){
      age+=dt
      for(const {shape,v} of bits){
        shape.visible=age<.8
        shape.position.addScaledVector(v,dt);v.y-=9*dt;shape.rotation.x+=dt*13
      }
      for(const {sprite,v} of puffs){
        sprite.visible=age<1.5
        sprite.position.addScaledVector(v,dt);v.multiplyScalar(1-Math.min(.9,dt*1.6))
        sprite.scale.setScalar(scale*(.2+age*.75));sprite.material.opacity=Math.max(0,.55*(1-age/1.5))
      }
    }
  }
}
