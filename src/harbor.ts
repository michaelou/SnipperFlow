import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const V=T.Vector3
function texture(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  paint(el.getContext('2d')!)
  const map=new T.CanvasTexture(el)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}
function grit(c:CanvasRenderingContext2D,n:number,w:number,h:number){
  for(let i=0;i<n;i++){
    c.fillStyle=Math.random()>.35?'#28181129':'#fff9dc25'
    c.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*2,Math.random()*3)
  }
}
function containerTexture(label:string){
  return texture(1024,256,c=>{
    c.fillStyle='#dedbd4';c.fillRect(0,0,1024,256)
    c.fillStyle='#ffffff';c.font='bold 80px Arial';c.fillText(label,80,150)
    c.fillStyle='#282725';c.fillRect(858,24,139,60)
    c.font='19px monospace';c.fillStyle='white'
    c.fillText('MSKU 682091',864,49);c.fillText('45G1',864,74)
    for(let i=12;i<1012;i+=32){
      c.fillStyle='#21181455';c.fillRect(i,0,5,256)
      c.fillStyle='#21181422';c.fillRect(i+5,0,14,256)
      c.fillStyle='#ffffff60';c.fillRect(i+19,0,4,256)
    }
    for(let i=0;i<800;i++){
      c.fillStyle='#45271123';c.fillRect(1024*Math.random(),Math.random()<.5?0:256,5,(Math.random()-.5)*140)
    }
    grit(c,25000,1024,256)
  })
}
const cube=new T.BoxGeometry(), pipe=new T.CylinderGeometry(.5,.5,1,16), oval=new T.SphereGeometry(.5,12,10)
const paint=new T.MeshStandardMaterial({roughness:.78,vertexColors:true})
const lamp=new T.MeshBasicMaterial({vertexColors:true})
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
const charcoal=0x25292e, steel=0x454954, ivory=0xd7cec0, yellow=0xec9626
export function harbor(scene:T.Scene){
  scene.fog=new T.FogExp2(0xffbb88,.0026)
  scene.background=new T.Color(0xf6ad7c)
  const sky=new T.TextureLoader().load('./horizon.png')
  sky.colorSpace=T.SRGBColorSpace
  const panorama=new T.Mesh(new T.PlaneGeometry(1240,413),new T.MeshBasicMaterial({map:sky,fog:false}))
  panorama.position.set(0,49,-470)
  scene.add(panorama)
  scene.add(new T.HemisphereLight(0xefedff,0xa4a4b9,1.17))
  const sun=new T.DirectionalLight(0xffbd80,3.8)
  sun.position.set(50,53,-161)
  sun.target.position.set(0,0,-88)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-80,right:80,top:58,bottom:-58,far:220})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.045;sun.shadow.bias=-.0002
  scene.add(sun,sun.target)
  // Channel below the player's rooftop, visible when the tracking camera turns sideways.
  const sea=texture(1024,512,c=>{
    c.fillStyle='#414755';c.fillRect(0,0,1024,512)
    for(let i=0;i<20000;i++){
      const len=Math.random()*45
      c.fillStyle=Math.random()>.62?'#ecb5843b':'#071c3263'
      c.fillRect(Math.random()*1024,Math.random()*512,len,Math.random()*2.9)
    }
  })
  sea.repeat.set(10,14)
  const channel=new T.Mesh(new T.PlaneGeometry(900,400),new T.MeshStandardMaterial({map:sea,roughness:.5}))
  channel.position.set(0,-3.15,105);channel.rotation.x=-Math.PI/2
  scene.add(channel)
  const yard=new Model()
  const box=yard.box.bind(yard),beam=yard.beam.bind(yard)
  const concrete=texture(1024,1024,c=>{
    c.fillStyle='#b8b2a7';c.fillRect(0,0,1024,1024)
    for(let i=0;i<450;i++){
      const x=Math.random()*1024,y=Math.random()*1024,r=Math.random()*100+4
      const spot=c.createRadialGradient(x,y,0,x,y,r)
      spot.addColorStop(0,'#1d141116');spot.addColorStop(1,'#362f2900')
      c.fillStyle=spot;c.fillRect(x-r,y-r,2*r,2*r)
    }
    grit(c,290000,1024,1024)
    c.fillStyle='#16151466'
    for(let i=0;i<1024;i+=256){c.fillRect(i,0,2,1024);c.fillRect(0,i,1024,2)}
  })
  concrete.repeat.set(10,6)
  box(0,-1.6,-86,158,3.2,96,0x99969a,cube,new T.MeshStandardMaterial({map:concrete,vertexColors:true,roughness:.84}))
  for(const z of [-49,-54,-64,-80,-92,-105,-116,-130]){
    box(0,.016,z,150,.018,.12,0xeeb15a)
    for(let x=-72;x<74;x+=6)box(x,.024,z+2,3,.023,.12,ivory)
  }
  for(const x of [-55,-30,0,30,55]){
    for(let z=-130;z<-40;z+=6)box(x,.015,z,.14,.02,3.2,ivory)
  }
  const mats=['NORTHSTAR','SEAWAY','ATLAS',''].map(t=>new T.MeshStandardMaterial({map:containerTexture(t),vertexColors:true}))
  const colors=[0xc84f29,0x366273,0x336569,0x9e3923,0x405071,0xddd5bb,0xbc781e]
  let seed=127
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const logos=['NORTHSTAR','SEAWAY','ATLAS',''].map(word=>{
    const map=texture(512,96,c=>{
      c.font='italic bold 75px Arial'
      c.fillStyle='#efe5cf'
      c.fillText(word,1,77,505)
      c.globalCompositeOperation='destination-out'
      for(let j=0;j<110;j++){
        c.fillStyle='#00000060'
        c.fillRect(Math.random()*512,0,Math.random()*5,96)
      }
    })
    return new T.MeshStandardMaterial({map,vertexColors:true,alphaTest:.39,roughness:.88})
  })
  const contact=texture(128,128,c=>{
    c.fillStyle='#ffffff'
    c.filter='blur(6px)'
    c.fillRect(12,12,104,104)
  })
  const ao=new T.MeshBasicMaterial({map:contact,transparent:true,color:0x100b08,opacity:.58,depthWrite:false})
  const plane=new T.PlaneGeometry()
  const grime=new Model()
  function shade(x:number,z:number,w:number,d:number){
    grime.part(x,.032,z,w*1.35,1,d*1.55,0xffffff,new T.PlaneGeometry().rotateX(-Math.PI/2),ao)()
  }
  function cargo(x:number,y:number,z:number){
    const col=colors[Math.floor(rand()*colors.length)]
    const logo=Math.floor(rand()*4)
    if(y===0)shade(x,z,12,2.5)
    box(x,y+1.32,z,11.9,2.61,2.49,col,cube,mats[logo])
    if(logo<3&&col!==0xddd5bb)box(x-1.6,y+1.31,z+1.254,5.9,1.08,1,0xccc6bc,plane,logos[logo])
    for(const dx of [-5.7,5.7]){
      box(x+dx,y+2.42,z+1.252,.28,.13,.022,yellow)
      box(x+dx,y+.2,z+1.252,.28,.13,.022,yellow)
    }
    for(const s of [-1,1]){
      box(x+s*5.94,y+1.32,z,.13,2.64,2.54,col)
      box(x,y+1.32+s*1.25,z,12,.09,2.57,col)
      for(const k of [-1,-.38,.38,1])box(x+s*6.02,y+1.31,z+k,.05,2.52,.045,ivory)
    }
  }
  for(const [z,xs,layers] of [
    [-44,[-37,-24,-10,5,21,34],1],[-49,[-33,-17,14,31],1],
    [-70,[-49,-36,-23,-7,7,23,36,49],1],[-74,[-49,-36,-20,3,21,37,49],1],
    [-94,[-53,-39,-23,0,24,48,61],1],[-97,[-53,-39,-24,0,25,48,61],1],
    [-121,[-65,-52,-39,-19,-6,9,38,51,64],2],[-125,[-65,-52,-39,-19,-6,9,38,51,64],3]
  ] as [number,number[],number][]){
    for(const x of xs)for(let y=0;y<layers;y++)cargo(x,y*2.65,z)
  }
  function warehouse(x:number,z:number,w:number,h:number){
    shade(x,z,w,13)
    box(x,h/2,z,w,h,13,0x807d75)
    for(const side of [-1,1]){
      const wall=x+side*w/2
      for(let i=-6;i<=6;i++){
        box(wall,h/2,z+i,.24,h,.11,steel)
        if(i%2===0)box(wall,h-1.6,z+i,.25,1.3,1.78,0x283342)
      }
    }
    for(let i=-w/2;i<w/2;i+=.42)box(x+i,h/2,z+6.53,.08,h,.09,0x666360)
    for(let i=-w/2+3;i<w/2;i+=7){
      box(x+i,2.25,z+6.6,4.7,4.5,.15,charcoal)
      for(let j=0;j<20;j++)box(x+i,.23*j,z+6.69,4.55,.19,.09,steel)
      box(x+i,5,z+6.8,1,.12,.33,0xffd69f,cube,lamp)
      for(let n=-2;n<=2;n++)box(x+i+n,h-1.6,z+6.6,.9,1.3,.12,rand()>.86?0xd39b60:0x263645)
    }
    box(x,h,z,w+.65,.32,13.7,steel)
    for(let i=-w/2;i<w/2;i+=1.2)box(x+i,h+.18,z,.09,.09,13.7,0x565960)
    for(const i of [-1,1]){
      box(x+w*.35*i,h+.8,z-3,3.4,1.6,2.2,0x96928a)
      box(x+w*.35*i,h+.8,z-1.89,3,1,.04,steel)
    }
  }
  warehouse(-58,-85,28,10);warehouse(57,-85,27,9);warehouse(25,-123,19,8)
  function crane(x:number,z:number,s:number){
    const col=0xb4542a
    for(const k of [-1,1]){
      for(const side of [-1,1]){
        const xx=x+side*5,zz=z+k*4
        box(xx,.8,zz,2,1.6,4,steel)
        beam([xx,1,zz],[x+side*2,22,z+k*2],1.2,col)
        beam([xx,3,zz],[x-side*2,18,z+k*2],.32,col)
      }
      beam([x-2,21,z+k*2],[x,34,z+k*2],.7,col)
      beam([x+2,21,z+k*2],[x,34,z+k*2],.7,col)
      for(const end of [-10,13,23,32])beam([x,34,z+k*2],[x+end*s,22,z+k*2],.086,charcoal)
      box(x+11*s,21.5,z+k*2,43,1.2,.65,col)
      for(let j=-10;j<32;j+=2){
        beam([x+j*s,22,z+k*2],[x+(j+1)*s,23.1,z+k*2],.09,col)
        beam([x+(j+1)*s,23.1,z+k*2],[x+(j+2)*s,22,z+k*2],.09,col)
      }
      box(x+11*s,23.1,z+k*2,43,.12,.12,col)
      for(const m of [14,18])box(x+m*s,16,z+k*1.2,.055,11,.055,charcoal)
    }
    box(x+16*s,10.5,z,6,.45,3,yellow)
    box(x-6*s,22,z,8,4,5,steel)
    box(x+5*s,20,z,3,3,3,ivory)
    box(x+5*s,20,z+1.54,2.75,2,.1,charcoal)
    box(x,34,z,1,.4,4.7,charcoal)
    box(x,34.4,z,.3,.45,.3,0xff4314,cube,lamp)
  }
  crane(-43,-129,1);crane(57,-129,-1);crane(-90,-165,1)
  // Freighter with a deck, bridge, radar masts and stacks.
  box(-38,-1.5,-169,95,7,18,0x202730)
  box(-38,2,-169,95,.5,18.3,0x842e20)
  for(let x=-65;x<6;x+=12.2)for(let j=0;j<1+Math.floor(rand()*3);j++)cargo(x,2.3+2.65*j,-163)
  for(let i=0;i<4;i++){
    box(-77,4+i*2.8,-169,12,2.8,12,ivory)
    box(-77,5+i*2.8,-169,13,.2,13,steel)
    for(let k=-5;k<6;k++)box(-77+k,4+i*2.8,-162.9,.7,1,.2,charcoal)
  }
  box(-77,17,-169,.3,9,.3,steel)
  box(-77,20,-169,6,.22,.22,ivory)
  const glow=texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,1,64,64,64)
    g.addColorStop(0,'#fffed9');g.addColorStop(.12,'#ffb05295');g.addColorStop(1,'#ff701000')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const halo=new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false})
  for(const z of [-65,-98,-128])for(const x of [-45,-27,1,27,45]){
    box(x,5,z,.16,10,.16,steel,pipe)
    box(x,10,z,2.4,.15,.3,steel)
    for(const i of [-1,1]){
      box(x+i*.9,9.82,z+.12,.6,.35,.32,0xffedb5,cube,lamp)
      const sprite=new T.Sprite(halo)
      sprite.position.set(x+i*.9,9.82,z+.36);sprite.scale.setScalar(3.1)
      scene.add(sprite)
    }
  }
  for(let i=0;i<100;i++){
    const x=rand()*100-50,z=[-67,-76,-94,-118][i%4]
    const height=rand()+.4
    shade(x,z,1.22,1.1)
    box(x,height/2,z,1.15,height,1.1,0x927050)
    for(const k of [-1,1]){
      box(x,height/2+k*(height/2-.055),z,1.18,.107,1.126,0xb49670)
    }
    box(x+.13,height*.57,z+.552,.234,.16,.012,ivory)
    box(x+.13,height*.57,z+.56,.15,.06,.012,charcoal)
    for(const dx of [-.39,.39])box(x+dx,height/2,z,.05,height+.04,1.13,charcoal)
  }
  for(const z of [-54,-90,-116]){
    for(const x of [-40,-26,0,26,40]){
      box(x,.34,z,3.8,.66,.48,0xb3a99a)
      box(x,.12,z,3.84,.22,.71,0x898581)
      for(let i=-3;i<=3;i++){
        box(x+i*.49,.48,z+.245,.49,.28,.022,i%2===0?yellow:charcoal)
      }
      shade(x,z,4,.65)
    }
  }
  scene.add(yard.bake(),grime.bake(false))
  const truck=new Model()
  truck.box(0,.78,0,8,.35,2.5,charcoal)
  truck.box(2.85,1.8,0,2.1,2.4,2.45,ivory)
  truck.box(3,2.25,0,1.7,.8,2.5,0x293443)
  truck.box(-1.3,2.1,0,6,2.3,2.5,0x9a5836,cube,mats[1])
  truck.box(3.82,1.2,0,.39,.45,2.48,steel)
  for(const k of [-1,1]){
    truck.box(4.05,1.23,k*.93,.08,.28,.46,0xffebb5,cube,lamp)
    truck.box(3.68,2.2,k*1.39,.16,.4,.21,charcoal)
    truck.box(2.48,1.64,k*1.24,.34,.075,.05,steel)
  }
  for(const x of [-3,-2,2.8])truck.part(x,.55,0,1.1,2.6,1.1,charcoal,pipe)(Math.PI/2)
  truck.bake(false);scene.add(truck)
  return {yard,truck}
}
