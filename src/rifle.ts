import type {equipment} from './content'
import {dispose} from './world'
import * as T from 'three'
import {Model} from './model'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

const rubber=0x1c1c19, steel=0x35373a, edge=0x545353, olive=0x6a654c
const round=mergeVertices(new RoundedBoxGeometry(1,1,1,1,.16))
const cyl=new T.CylinderGeometry(.5,.5,1,48)
const ball=new T.SphereGeometry(.5,24,16)
const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.57,roughness:.36})
function tube(m:Model,z:number,d:number,len:number,col:number,y=0){
  m.part(0,y,z,d,len,d,col,cyl,metal)(Math.PI/2)
}
function hand(m:Model,left:boolean){
  const fabric=0x39362b
  m.box(0,0,0,.088,.087,.139,fabric,ball)
  for(let i=0;i<4;i++){
    const z=i*.025-.04
    m.part(.045,.016,z,.026,.067,.026,rubber,round)(0,0,-.24)
    m.part(.032,-.01,z,.048,.03,.025,fabric,round)(0,0,.37)
    m.box(.051,.035,z,.02,.026,.022,0x514c3c,round)
  }
  m.part(-.028,.051,0,.044,.052,.11,fabric,ball)(.37,.17,-.2)
  m.part(-.048,-.036,.048,.094,.088,.108,rubber,round)(.3,-.48,.46)
  m.part(-.113,-.103,.123,.12,.128,.26,olive,round)(.57,-.56,.36)
  if(!left)m.scale.x=-1
  m.bake(false)
}

export class Rifle{
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(49,1,.008,4)
  private gun=new Model()
  private bolt=new Model()
  private magazine=new Model()
  private right=new Model()
  private flare=new T.PointLight(0xff9a34,0,1.3)
  private flash=new T.Mesh(new T.SphereGeometry(1,16,12),new T.MeshBasicMaterial({color:0xffe6a3}))

  private motion=new T.Vector2()
  private left=new Model()
  constructor(sky:T.Texture,private spec:ReturnType<typeof equipment>){
    const {gun,color:olive,capacity,bipod}=spec
    const metalFinish=metal.clone()
    const m=this.gun
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#f1efea';ctx.fillRect(0,0,256,256)
    for(let i=0;i<22000;i++){
      ctx.fillStyle=Math.random()>.5?'#12141830':'#fff9dd4d'
      ctx.fillRect(Math.random()*256,Math.random()*256,Math.random()*2,1.3)
    }
    const finish=new T.CanvasTexture(canvas)
    finish.wrapS=finish.wrapT=T.RepeatWrapping
    finish.repeat.set(3,1)
    metalFinish.map=finish;metalFinish.bumpMap=finish;metalFinish.bumpScale=.00025
    this.scene.add(m,new T.HemisphereLight(0xffefd7,0xb4b5c5,1.28))
    const sun=new T.DirectionalLight(0xffb05a,4.4)
    sun.position.set(.5,.75,-1)
    const rim=new T.DirectionalLight(0xacc5de,1.3)
    rim.position.set(-1,.4,.4)
    this.scene.add(sun,rim)
    const length=[.73,.63,.74,.77,.81,.76,.87,.8][gun]
    m.box(0,-.038,.18-length/2,.093,.092,length,olive,round,metalFinish)
    m.part(0,-.123,.042,.076,.166,.074,olive,round)(-.33)
    m.box(0,-.134,-.045,.028,.012,.157,steel,round)
    m.box(0,-.103,-.113,.022,.071,.013,steel,round)
    m.box(0,-.045,.32,.11,.152,.025,rubber,round)
    if([1,2,5,7].includes(gun)){
      for(const y of [-.03,-.104])m.box(0,y,.19,.075,.025,.25,olive,round)
      m.box(0,-.065,.284,.081,.11,.04,olive)
    }else
    m.box(0,-.053,.176,.108,.122,.27,olive,round)
    m.box(0,-.005,.177,.084,.056,.216,rubber,round)
    m.box(0,-.004,-.128,.074,.071,.38,steel,round,metal)
    m.box(0,.034,-.154,.06,.02,.287,rubber)
    for(let i=0;i<26;i++)m.box(0,.044,-.016-i*.011,.07,.009,.006,edge)
    tube(m,-.564,gun>5?.056:.035,.56,steel)
    if(gun===6){
      m.box(0,0,-.893,.134,.093,.146,steel,round)
      for(let i=0;i<3;i++)m.box(0,0,-.85-i*.042,.136,.061,.023,0x131618)
    }
    if([2,5,7].includes(gun))tube(m,-.59,.094,.27,olive)
    if(gun===1||gun===4)tube(m,-.827,.081,.213,steel)
    if(gun>2)for(let i=0;i<14;i++)m.box(0,.026,-.4-i*.015,.083,.012,.008,edge)
    for(const s of [-1,1]){
      if(gun===2||gun===5||gun===6)m.box(.048*s,-.013,-.492,.014,.046,.255,rubber,round)
      if(bipod||gun>5){
        m.beam([s*.041,-.052,-.558],[s*.14,-.207,-.693],.019,steel)
        m.box(s*.14,-.209,-.693,.043,.023,.056,rubber,round)
      }
    }
    tube(m,-.78,.039,.037,edge)
    tube(m,-.867,.054,.13,rubber)
    for(let i=0;i<5;i++){
      tube(m,-.823-.02*i,.056,.004,edge)
      m.box(0,.026,-.835-.02*i,.026,.005,.009,0x0b0d0e)
    }
    for(let i=0;i<8;i++){
      m.box(-.046,-.024,-.338-.024*i,.005,.025,.014,0x24251f,round)
      m.box(-.048,-.061,-.338-.024*i,.006,.02,.015,steel)
    }
    // Ramped scope bells, locking rings, saddle and cross bolts.
    const height=.104
    tube(m,-.167,.052,.34,steel,height)
    for(const z of [-.097,-.224]){
      m.box(0,.065,z,.056,.052,.034,steel,round,metal)
      tube(m,z,.072,.036,rubber,height)
      for(const s of [-1,1]){
        m.box(s*.034,.102,z,.016,.018,.036,edge,round,metal)
        for(const k of [-1,1])m.box(s*.034,.114,z+k*.01,.01,.006,.01,rubber,cyl)
      }
    }
    for(const [z,d,len,col] of [
      [-.326,.092,.102,steel],[-.377,.094,.016,rubber],[-.352,.094,.005,0xa88755],
      [-.044,.074,.078,steel],[-.044,.078,.024,edge],[-.024,.082,.017,rubber],
      [.005,.096,.05,steel],[.036,.101,.025,rubber],[.05,.098,.005,edge],[.054,.09,.006,0x111212]
    ])tube(m,z,d,len,col,height)
    for(const [z,a,b] of [[-.275,.026,.046],[-.074,.037,.026]]){
      m.part(0,height,z,a*2,.056,b*2,steel,new T.CylinderGeometry(a,b,1,48),metal)(Math.PI/2)
    }
    m.box(0,height,-.16,.076,.073,.078,steel,round,metal)
    for(const [y,d,h,color] of [[.147,.069,.021,rubber],[.163,.066,.013,edge],[.177,.074,.02,steel],[.188,.068,.004,rubber]]){
      m.box(0,y,-.16,d,h,d,color,cyl,metal)
    }
    m.part(-.046,height,-.16,.058,.046,.058,rubber,cyl,metal)(0,0,Math.PI/2)
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32,cos=Math.cos(a),sin=Math.sin(a)
      m.part(.037*cos,.177,-.16+.037*sin,.002,.018,.0018,edge,round,metal)(0,-a)
      if(i%2===0)m.box(.033*cos,.163,-.16+.033*sin,.0012,i%8?.004:.01,.0012,0xf6e8ca)
      for(const [r,z] of [[.039,-.044],[.05,.036],[.047,-.328]]){
        m.part(r*cos,height+r*sin,z,.002,.002,.023,rubber,round,metal)(0,0,a)
      }
    }



    const glass=new T.ShaderMaterial({
      uniforms:{sky:{value:sky},tilt:{value:this.motion}},
      vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 v;uniform sampler2D sky;uniform vec2 tilt;
      void main(){
        float r=dot(v,v);
        vec2 p=vec2(.584,.49)+v*vec2(.162,.32)*(1.-.21*r)+tilt*.028;
        vec3 c=texture2D(sky,p).rgb*vec3(.39,.46,.54);
        c=mix(c,vec3(.016,.03,.045),.28+.67*r);
        c+=vec3(.35,.52,.7)*smoothstep(.85,1.,r)*max(0.,-.66*v.x+.4*v.y);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
    })
    const lens=new T.Mesh(new T.CircleGeometry(.039,64),glass)
    lens.position.set(0,height,.0585);m.add(lens)
    this.bolt.box(.055,.014,0,.104,.016,.018,edge,round,metal)
    this.bolt.box(.104,.014,0,.044,.043,.045,rubber,ball,metal)
    this.bolt.position.set(0,.002,-.009)
    this.magazine.box(0,0,0,.067,.105,.112,steel,round,metal)
    for(const z of [-.03,0,.03])this.magazine.box(-.033,-.006,z,.006,.069,.012,rubber,round)
    const numbers=document.createElement('canvas')
    numbers.width=1024;numbers.height=64
    const dial=numbers.getContext('2d')!
    dial.font='bold 34px monospace';dial.textAlign='center'
    dial.fillStyle='#ddd8bc'
    for(let i=0;i<16;i++){
      dial.fillText(String(i),32+i*64,38)
      for(let j=0;j<4;j++)dial.fillRect(i*64+j*16,50,2,j===2?14:7)
    }
    const markings=new T.Mesh(new T.CylinderGeometry(.0335,.0335,.013,64,1,true),
      new T.MeshBasicMaterial({map:new T.CanvasTexture(numbers),transparent:true}))
    markings.position.set(0,.162,-.16);m.add(markings)
    const left=this.left
    hand(left,true);left.position.set(-.026,-.082,-.434)
    hand(this.right,false)
    this.flare.position.z=-.968
    this.flash.position.z=-.96
    this.flash.scale.set(.045,.044,.125)
    m.add(this.bolt.bake(false),this.magazine.bake(false),left,this.right,this.flash,this.flare)
    this.magazine.scale.y=.8+capacity*.047
    m.bake(false)
  }
  dispose(){dispose(this.scene)}
  compile(renderer:T.WebGLRenderer){renderer.compile(this.scene,this.camera)}
  inspect(renderer:T.WebGLRenderer,angle:number){
    this.left.visible=this.right.visible=this.flash.visible=false
    this.magazine.position.set(0,-.104,-.205)
    this.camera.aspect=renderer.domElement.width/renderer.domElement.height
    this.camera.updateProjectionMatrix()
    this.gun.rotation.set(.02,angle,0,'YXZ')
    this.gun.position.set(0,0,-Math.max(.91,1.53/this.camera.aspect))
    this.gun.translateZ(.31)
    renderer.render(this.scene,this.camera)
  }
  render(renderer:T.WebGLRenderer,cursor:T.Vector2,t:number,dt:number,ads:number,cycle:number,reload:number){
    if(ads>=.98)return
    const aspect=innerWidth/innerHeight
    this.camera.aspect=aspect;this.camera.updateProjectionMatrix()
    this.motion.lerp(new T.Vector2(cursor.x/innerWidth-.5,cursor.y/innerHeight-.5),1-Math.exp(-11*dt))
    const {x,y}=this.motion
    const movement=Math.sin(t*1.83),raise=1-ads
    const kick=Math.max(0,cycle-.42)*5*(1.55-this.spec.stability/112)
    const pull=Math.sin(Math.PI*reload)
    const lower=Math.max(0,y-.025)*.77+Math.max(0,x)*.13
    const offset=.276*Math.min(1,aspect/1.65)
    this.gun.position.set((offset+.025*x-.055*pull)*raise,-.104-(.194+lower-.002*movement-.093*pull)*raise,-.074-(.479-.038*kick+.045*pull)*raise)
    this.gun.rotation.set((.022+.004*movement-.09*y+.083*kick+.18*pull)*raise,(.21-.2*x+.025*pull)*raise,(-.07+.52*pull)*raise,'YXZ')
    const bolt=Math.max(0,Math.sin(Math.PI*T.MathUtils.clamp((.55-cycle)/.52,0,1)))
    this.bolt.rotation.z=-.43+1.23*Math.min(1,bolt*1.8)
    this.bolt.position.z=-.015+.108*bolt**3
    this.magazine.position.set(-.073*pull,-.104-.185*pull,-.205)
    this.right.position.set(.033+bolt*.066,-.112+.167*bolt,.05+.072*bolt)
    this.flash.visible=cycle>.556
    this.flare.intensity=this.flash.visible?.34:0
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(this.scene,this.camera)
    renderer.autoClear=true
  }
}
