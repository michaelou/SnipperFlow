import * as T from 'three'
import {Model} from './model'

export function activity(scene:T.Scene){
  const forklift=new Model()
  const steel=0x32353a, yellow=0xf09b25
  const wheel=new T.CylinderGeometry(.5,.5,1,16),sphere=new T.SphereGeometry(.5,12,10)
  forklift.box(0,.63,0,2.4,.74,1.35,yellow)
  forklift.box(-.65,1.09,0,1.1,.38,1.32,yellow)
  forklift.box(0,2.33,0,1.68,.11,1.45,steel)
  for(const s of [-1,1]){
    for(const x of [-.74,.72])forklift.box(x,1.58,s*.62,.082,1.42,.082,steel)
    forklift.box(1.34,1.46,s*.48,.18,2.8,.12,steel)
    forklift.box(1.86,.57,s*.48,1.42,.1,.132,steel)
    forklift.part(s*.79,.39,0,.785,1.55,.785,0x151619,wheel)(Math.PI/2)
  }
  forklift.box(.01,1.45,0,.39,.61,.48,0xce601e,sphere)
  forklift.box(.065,1.87,0,.27,.31,.26,0x93664a,sphere)
  forklift.box(.065,2,0,.34,.17,.33,yellow,sphere)
  forklift.box(1.96,1.115,0,1.12,1,1.24,0xb38456)
  forklift.bake(false)
  const birds=Array.from({length:11},()=>{
    const gull=new Model()
    gull.box(0,0,0,.68,.16,.2,0xddd2bb,sphere)
    const wings=[-1,1].map(s=>{
      const wing=new Model()
      wing.part(0,.074,s*.37,.26,.055,.83,0xd3cdbf,sphere)(-.19*s)
      wing.part(-.09,.12,s*.847,.155,.04,.39,steel,sphere)(.25*s,-.42*s)
      gull.add(wing.bake(false))
      return wing
    })
    scene.add(gull.bake(false))
    return {gull,wings}
  })
  const smoke=document.createElement('canvas')
  smoke.width=smoke.height=96
  const c=smoke.getContext('2d')!,gradient=c.createRadialGradient(48,48,1,48,48,48)
  gradient.addColorStop(0,'#fff');gradient.addColorStop(1,'#ffffff00')
  c.fillStyle=gradient;c.fillRect(0,0,96,96)
  const cloud=new T.CanvasTexture(smoke)
  function puff(color:number){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:cloud,transparent:true,color,depthWrite:false}))
    scene.add(sprite)
    return sprite
  }
  const plumes=Array.from({length:22},()=>puff(0xb7afac))
  const grit=Array.from({length:26},()=>({sprite:puff(0xdac297),v:new T.Vector3(),age:2}))
  const stack=new Model()
  for(const x of [-56,56]){
    stack.box(x,11,-89,.87,6,.87,steel,wheel)
    stack.box(x,14,-89,1.09,.37,1.09,0x161b1f,wheel)
  }
  scene.add(stack.bake(),forklift)
  return {
    forklift,
    burst(point:T.Vector3,_size=1){
      for(const {sprite,v} of grit){
        sprite.position.copy(point)
        v.set((Math.random()-.5)*2,Math.random()*1.7,(Math.random()-.5)*2)
      }
      grit.forEach(p=>p.age=0)
    },
    dust(dt:number){
      grit.forEach((p,i)=>{
        p.age+=dt
        const {sprite,v,age}=p
        sprite.visible=age<.85
        if(!sprite.visible)return
        sprite.position.addScaledVector(v,dt)
        v.y-=(i%2?1:6)*dt
        sprite.material.opacity=(.85-age)*(i%2?.38:1)
        sprite.scale.setScalar(i%2?.1+age*.53:.04)
      })
    },
    move(t:number){
      const u=t*.058
      forklift.position.set(33*Math.sin(u),0,-103)
      forklift.rotation.y=Math.atan2(.06,Math.cos(u))
      plumes.forEach((p,i)=>{
        const k=(i/22+t*.105)%1
        p.position.set((i%2?56:-56)-k*10,14+k*11,-89+Math.sin(k*8))
        p.material.opacity=(1-k)*.22
        p.scale.setScalar(1+8*k)
      })
      birds.forEach(({gull,wings},i)=>{
        const phase=t*.17+i*1.87
        gull.position.set(58*Math.sin(phase),24+Math.sin(i*17)*5+Math.cos(phase*3),-122+Math.cos(phase)*26)
        gull.rotation.y=Math.atan2(.5*Math.sin(phase),Math.cos(phase))
        wings.forEach((w,k)=>w.rotation.x=(k?1:-1)*Math.sin(t*5+i)*(.24+.27*Math.cos(phase*3)))
      })
    }
  }
}
