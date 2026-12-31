import * as T from 'three'
import {career,cash} from './profile'
import type {Actor} from './actors'

const gold='#ffad39'
export function optics(ctx:CanvasRenderingContext2D,camera:T.PerspectiveCamera,actors:Actor[],point:T.Vector2,zoom:number,steady:boolean,scan:boolean,flash:number,difficulty:number,gun:number,breath:number,rain:boolean,time:number,hidden:boolean,wanted:ReadonlySet<Actor>|undefined,
  scope:{mil:number,dial:{up:number,right:number},wind:{x:number},winded:boolean,lungs:number,show:boolean}){
  const w=innerWidth,h=innerHeight,x=point.x,y=point.y
  const rad=Math.min(w,h)*.47
  ctx.clearRect(0,0,w,h)
  ctx.save()
  function line(a:number,b:number,c:number,d:number,width:number,color:string){
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d)
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
  }
  function ring(radius:number,width:number,color:string){
    ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function label(msg:string,px:number,py:number,color:string){
    ctx.fillStyle='#080d11d9'
    const size=ctx.measureText(msg).width+20,tall=Math.max(26,h*.031)
    ctx.fillRect(px-size/2,py-tall/2,size,tall)
    ctx.fillStyle=color;ctx.fillText(msg,px,py)
  }
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='600 '+Math.max(15,Math.round(h*.0205))+'px "Barlow Condensed",sans-serif'
  if(zoom){
    const lens=ctx.createRadialGradient(x,y,rad*.34,x,y,rad)
    lens.addColorStop(0,'#00000000');lens.addColorStop(.72,'#151c2b21');lens.addColorStop(.95,'#000b1994');lens.addColorStop(1,'#000b')
    ctx.fillStyle=lens;ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#040507f8'
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.arc(x,y,rad,0,Math.PI*2,true);ctx.fill()
    ring(rad+3,4,'#101114');ring(rad+7,2,'#564e44');ring(rad+11,4,'#16171a')
    ctx.save();ctx.translate(x,y)
    for(let i=0;i<180;i++){
      ctx.rotate(Math.PI/90)
      line(0,rad+8,0,rad+(i%5===0?16:12),1,'#8c867888')
    }
    ctx.restore()
    if(rain){
      for(let j=1;j<=48;j++){
        const u=Math.sin(j*51)*rad,v=((time*13+j*73)%(2*rad))-rad
        if(Math.hypot(u,v)>rad-8)continue
        ctx.strokeStyle='#cbe9ff70';ctx.beginPath()
        ctx.ellipse(x+u,y+v,1.5+j%3,3+j%5,.08,.2,3.8);ctx.stroke()
      }
    }
    if(gun%3===1)ring(rad*.16,1,'#ffb05b')
    if(gun%3===2)for(const d of [-1,1])line(x,y+3,x+d*14,y+16,2,gold)
    const ink='#0b0a09ef'
    for(const s of [-1,1]){
      const r=rad*s
      line(x+4*s,y,x+r,y,1.3,ink)
      line(x,y+4*s,x,y+r,1.3,ink)
      line(x+r*.51,y,x+r,y,5,ink)
      line(x,y+r*.51,x,y+r,s===1?5:1.4,ink)
      // True mil marks: they spread apart as the magnification rises.
      const every=scope.mil<9?2:1
      for(let j=every;j*scope.mil<rad*.5;j+=every){
        const d=j*scope.mil*s,t=j%10===0?11:j%(every*5)===0||j%(every*2)===0?7:3.5
        line(x+d,y-t,x+d,y+t,1.3,ink)
        line(x-t,y+d,x+t,y+d,1.3,ink)
      }
    }
    ring(2.2,2,'#1d0e06');ring(1,2.4,'#ff401e')
    label(zoom+'×',x-rad*.33,y+rad*.71,'white')
    // Breath drains around the lower right of the lens.
    const lung=Math.max(0,Math.min(1,breath/scope.lungs)),tone=scope.winded?'#ff785e':steady?gold:'#ffffffb0'
    if(steady||scope.winded||lung<.995){
      const arc=(from:number,to:number,color:string)=>{ctx.beginPath();ctx.arc(x,y,rad*.955,from,to);ctx.lineWidth=5;ctx.strokeStyle=color;ctx.stroke()}
      arc(.3,1.2,'#0009')
      if(lung)arc(1.2-.9*lung,1.2,tone)
    }
    label(scope.winded?'OUT OF BREATH':steady?'STEADY '+breath.toFixed(1)+'s':'SHIFT TO STEADY',x+rad*.27,y+rad*.71,scope.winded?'#ff785e':steady?gold:'white')
    if(scope.show){
      const {up,right}=scope.dial,way=(v:number,plus:string,minus:string)=>v?(v>0?plus:minus)+Math.abs(v).toFixed(1):'0.0'
      label('DIAL '+way(up,'↑','↓')+' '+way(right,'→','←')+'  •  WIND '+(scope.wind.x>0?'→':'←')+' '+Math.abs(scope.wind.x).toFixed(1)+' M/S',x,y+rad*.84,gold)
    }
  }else{
    for(const d of [-1,1]){
      for(const size of [4,2]){
        const col=size===4?'#0009':'white'
        line(x+5*d,y,x+16*d,y,size,col);line(x,y+5*d,x,y+16*d,size,col)
      }
    }
    ring(1.2,2,gold)
  }
  let best=Infinity,focus:Actor|undefined
  for(const a of actors){
    if(!a.alive)continue
    const p=a.body.position.clone()
    p.y+=1.2
    const distance=p.distanceTo(camera.position)
    const size=h/(2*Math.tan(camera.fov*Math.PI/360)*distance)
    p.project(camera)
    const px=(p.x+1)*w/2,py=(1-p.y)*h/2
    const diff=Math.hypot(px-x,py-y)
    if(zoom&&diff>rad-.8*size)continue
    if(diff<Math.max(size*1.35,zoom?65:24)&&diff<best){best=diff;focus=a}
    if(a.tagged||!hidden&&(!wanted||wanted.has(a))&&((career.assist&&(difficulty<2||difficulty===2&&a.id<5))||scan&&difficulty<4)&&a.value>0){
      const top=py-size*.89-9
      ctx.save();ctx.translate(px,top);ctx.rotate(Math.PI/4)
      ctx.fillStyle='#100c08aa';ctx.fillRect(-5,-5,10,10)
      ctx.lineWidth=1.8;ctx.strokeStyle=a.tagged?'#5fd4ff':a.plan==='patrol'||a.plan==='return'||a.plan==='errand'?gold:a.plan==='freeze'?'#ffe9a8':'#ff5b3d';ctx.strokeRect(-4,-4,8,8)
      ctx.restore()
      if(scan)label(cash(a.value),px,top-25,gold)
    }
    // Anyone calling for help stands out at every difficulty.
    if(a.plan==='call')label('ALARM '+Math.max(0,a.timer).toFixed(1)+'s',px,py-size*.89-34,'#ff785e')
  }
  if(focus&&!scan&&!zoom&&difficulty<3){
    const value=focus.value
    const meters=Math.round(focus.body.position.distanceTo(camera.position))
    label((hidden&&value>0?'UNKNOWN':focus.name.toUpperCase()+'  '+cash(value))+'  •  '+meters+' M',
      zoom?x:Math.min(w-140,Math.max(140,x)),zoom?y-rad*.62:Math.max(25,y-65),value<0?'#ff785e':gold)
  }
  if(flash>0){ctx.fillStyle='rgba(255,215,145,'+flash+')';ctx.fillRect(0,0,w,h)}
  ctx.restore()
  return focus
}
