// Bullet flight with gravity, drag and wind. Angles are in milliradians: one
// mil covers 10 cm at 100 m and 50 cm at 500 m.
export type Vec={x:number,y:number,z:number}
export type Load={speed:number,drag:number}
export type Step=Vec&{t:number,vx:number,vy:number,vz:number}
export const tick=.01
export const still:Vec={x:0,y:0,z:0}
// Every scope leaves the armory zeroed at this range.
export const zeroRange=100

export function fly(load:Load,from:Vec,dir:Vec,wind:Vec=still,seconds=1.7):Step[]{
  let {x,y,z}=from,vx=dir.x*load.speed,vy=dir.y*load.speed,vz=dir.z*load.speed
  const path:Step[]=[{x,y,z,t:0,vx,vy,vz}]
  for(let i=1;i*tick<=seconds;i++){
    // Drag follows the air, so wind pushes the round along with it.
    const ax=vx-wind.x,ay=vy-wind.y,az=vz-wind.z,k=load.drag*Math.hypot(ax,ay,az)
    const nx=vx-k*ax*tick,ny=vy-(k*ay+9.81)*tick,nz=vz-k*az*tick
    x+=(vx+nx)*tick/2;y+=(vy+ny)*tick/2;z+=(vz+nz)*tick/2
    vx=nx;vy=ny;vz=nz
    path.push({x,y,z,t:i*tick,vx,vy,vz})
  }
  return path
}
// The moment a round has covered a horizontal distance.
export function reach(path:Step[],from:Vec,distance:number):Step|undefined{
  let before=0
  for(let i=1;i<path.length;i++){
    const p=path[i],q=path[i-1],now=Math.hypot(p.x-from.x,p.z-from.z)
    if(now>=distance){
      const f=(distance-before)/(now-before),mix=(a:number,b:number)=>a+(b-a)*f
      return {x:mix(q.x,p.x),y:mix(q.y,p.y),z:mix(q.z,p.z),t:mix(q.t,p.t),vx:p.vx,vy:p.vy,vz:p.vz}
    }
    before=now
  }
}
const right=(d:Vec)=>{const n=Math.hypot(d.x,d.z)||1;return {x:-d.z/n,z:d.x/n}}
// Tilt a line of sight up and to the right.
export function tilt(d:Vec,up:number,across:number):Vec{
  const r=right(d),flat=Math.hypot(d.x,d.z)||1,u={x:-d.x*d.y/flat,y:flat,z:-d.z*d.y/flat}
  const a=up/1000,b=across/1000
  const x=d.x+u.x*a+r.x*b,y=d.y+u.y*a,z=d.z+u.z*a+r.z*b,n=Math.hypot(x,y,z)
  return {x:x/n,y:y/n,z:z/n}
}
export function zero(load:Load){
  const p=reach(fly(load,still,{x:0,y:0,z:-1}),still,zeroRange)!
  return -p.y/zeroRange*1000
}
// The correction that puts a round on target, and how long it takes to arrive.
export function solve(load:Load,from:Vec,to:Vec,wind:Vec=still){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,far=Math.hypot(dx,dy,dz),d={x:dx/far,y:dy/far,z:dz/far}
  const p=reach(fly(load,from,tilt(d,zero(load),0),wind),from,Math.hypot(dx,dz))
  if(!p)return
  const r=right(d),flat=Math.hypot(d.x,d.z)
  return {up:(to.y-p.y)*flat/far*1000,right:-((p.x-to.x)*r.x+(p.z-to.z)*r.z)/far*1000,time:p.t}
}

// Wind strength by weather, in metres per second.
const winds=[[1,4],[0,3],[3,8],[0,1.5],[2,7],[0,4]]
export type Breeze={x:number,z:number,phase:number}
export function breeze(weather:number,random=Math.random):Breeze{
  const [low,high]=winds[weather],speed=low+(high-low)*random(),side=random()<.5?-1:1,slant=(random()-.5)*1.2
  return {x:side*speed*Math.cos(slant),z:speed*Math.sin(slant),phase:random()*40}
}
// Gusts come and go. Waiting for a lull is a valid way to deal with them.
export function gust({x,z,phase}:Breeze,time:number):Vec{
  const k=1+.24*Math.sin(time*.31+phase)+.11*Math.sin(time*.83+phase*2.3)
  return {x:x*k,y:0,z:z*k}
}
