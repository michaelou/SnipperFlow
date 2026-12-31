import * as T from 'three'
import {noiseGLSL,noiseMap} from './figure'
import type {Anatomy} from './anatomy'

const V=T.Vector3,up=new V(0,1,0)
const rand=(a:number,b:number)=>a+Math.random()*(b-a)
export type Wound={entry:T.Vector3,exit:T.Vector3}

function canvas(size:number,paint:(c:CanvasRenderingContext2D)=>void){
  const c=document.createElement('canvas');c.width=c.height=size
  paint(c.getContext('2d')!)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
  return t
}
// A central impact, satellite drops and tapered cast-off, all from one origin.
const splat=()=>canvas(256,c=>{
  c.fillStyle='#fff';c.translate(128,128)
  const dot=(x:number,y:number,r:number)=>{c.beginPath();c.ellipse(x,y,r,r*rand(.7,1),Math.random()*3,0,7);c.fill()}
  for(let i=0;i<26;i++){const a=Math.random()*6.3,r=Math.random()**.6*34;dot(Math.cos(a)*r,Math.sin(a)*r,rand(9,22))}
  for(let i=0;i<30;i++){
    const a=Math.random()*6.3,far=rand(46,112),w=rand(1.4,4.4)
    c.save();c.rotate(a);c.beginPath();c.moveTo(26,-w*1.3);c.quadraticCurveTo(far*.6,-w*.2,far,-w*.5)
    c.arc(far,0,w,-1.5,1.5);c.quadraticCurveTo(far*.6,w*.2,26,w*1.3);c.fill();c.restore()
  }
  for(let i=0;i<80;i++){const a=Math.random()*6.3,r=rand(40,122);dot(Math.cos(a)*r,Math.sin(a)*r,Math.random()**3*6+.7)}
})

export class Gore{
  group=new T.Group()
  private drops:{p:T.Vector3,v:T.Vector3,size:number,live:boolean}[]
  private chips:{p:T.Vector3,v:T.Vector3,q:T.Quaternion,spin:T.Vector3,size:number,live:boolean}[]
  private beads:T.InstancedMesh
  private shards:T.InstancedMesh
  private stains:T.InstancedMesh[]
  private mist:{sprite:T.Sprite,v:T.Vector3,age:number,life:number,size:number}[]
  private pools:{mesh:T.Mesh,grow:T.IUniform<number>,size:number}[]=[]
  private bleeding:{wounds:T.Vector4[],age:number,body:T.Object3D,pool:boolean}[]=[]
  // How high the floor is under a point.
  floor=(_x:number,_y:number,_z:number)=>0
  private next=0
  private chip=0
  private stain=0
  private fog=0
  private m=new T.Matrix4()
  private q=new T.Quaternion()
  private s=new V()
  level=2
  constructor(env:T.Texture){
    const fluid=new T.MeshStandardMaterial({color:0x5a0305,roughness:.14,envMap:env,envMapIntensity:.45})
    this.beads=new T.InstancedMesh(new T.IcosahedronGeometry(1,2),fluid,900)
    this.drops=Array.from({length:900},()=>({p:new V(),v:new V(),size:0,live:false}))
    const jag=new T.IcosahedronGeometry(1,0),p=jag.attributes.position
    for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*(1+.5*Math.sin(p.getY(i)*9)),p.getY(i)*.42,p.getZ(i)*(1+.4*Math.sin(p.getX(i)*7)))
    jag.computeVertexNormals()
    this.shards=new T.InstancedMesh(jag,new T.MeshStandardMaterial({color:0xe0cdaa,roughness:.55,flatShading:true}),90)
    this.chips=Array.from({length:90},()=>({p:new V(),v:new V(),q:new T.Quaternion(),spin:new V(),size:0,live:false}))
    const flat=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
    this.stains=[0,1,2,3].map(()=>new T.InstancedMesh(flat,new T.MeshStandardMaterial({color:0x360203,map:splat(),transparent:true,depthWrite:false,roughness:.5,polygonOffset:true,polygonOffsetFactor:-2,envMap:env,envMapIntensity:.08}),110))
    const puff=canvas(128,c=>{
      for(let i=0;i<46;i++){
        const a=Math.random()*6.3,r=Math.random()*34,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r,s=rand(10,28)
        const g=c.createRadialGradient(x,y,0,x,y,s)
        g.addColorStop(0,'#ffffff2c');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128)
      }
    })
    this.mist=Array.from({length:44},()=>({sprite:new T.Sprite(new T.SpriteMaterial({map:puff,color:0x7c0b0b,transparent:true,depthWrite:false})),v:new V(),age:9,life:1,size:1}))
    for(const mesh of [this.beads,this.shards,...this.stains]){mesh.frustumCulled=false;this.group.add(mesh)}
    this.stains.forEach(s=>s.renderOrder=1)
    for(const {sprite} of this.mist)this.group.add(sprite)
    const base=new T.MeshStandardMaterial({color:0x300203,roughness:.16,transparent:true,depthWrite:false,envMap:env,envMapIntensity:.3,polygonOffset:true,polygonOffsetFactor:-3})
    for(let i=0;i<14;i++){
      const grow={value:0},mat=base.clone(),seed={value:Math.random()*40}
      mat.customProgramCacheKey=()=>'pool'
      mat.onBeforeCompile=s=>{
        s.uniforms.uGrow=grow;s.uniforms.uSeed=seed;s.uniforms.uNoise=noiseMap
        s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vPool;').replace('#include <begin_vertex>','#include <begin_vertex>\nvPool=position.xz*2.;')
        s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vPool;uniform float uGrow,uSeed;'+noiseGLSL)
          .replace('#include <map_fragment>',`
            float edge=length(vPool)+(fbm(vec3(vPool*2.1,uSeed))-.5)*.75+(vnoise(vec3(vPool*11.,uSeed))-.5)*.05;
            float cover=1.-smoothstep(uGrow-.035,uGrow,edge);
            if(cover<.01)discard;
            diffuseColor.a=cover*.96;
            diffuseColor.rgb*=mix(1.7,.75,smoothstep(0.,.16,uGrow-edge));`)
      }
      const mesh=new T.Mesh(flat,mat)
      mesh.visible=false;mesh.renderOrder=2;this.group.add(mesh)
      this.pools.push({mesh,grow,size:1})
    }
    this.clear()
  }
  clear(){
    this.m.makeScale(0,0,0)
    for(const mesh of [this.beads,this.shards,...this.stains]){
      for(let i=0;i<mesh.count;i++)mesh.setMatrixAt(i,this.m)
      mesh.instanceMatrix.needsUpdate=true
    }
    this.drops.forEach(d=>d.live=false);this.chips.forEach(c=>c.live=false)
    this.mist.forEach(p=>{p.age=9;p.sprite.visible=false})
    this.pools.forEach(p=>{p.mesh.visible=false;p.grow.value=0})
    this.bleeding=[]
  }
  spray(point:T.Vector3,dir:T.Vector3,power:number,count:number,spread=.42){
    if(!this.level)return
    const side=new V()
    for(let i=0;i<count;i++){
      const d=this.drops[this.next++%this.drops.length]
      side.set(rand(-1,1),rand(-1,1),rand(-1,1)).multiplyScalar(spread*Math.random()**.6)
      d.p.copy(point).addScaledVector(side,.03)
      d.v.copy(dir).add(side).multiplyScalar(power*rand(.18,1)**1.2)
      d.v.y+=power*.1
      d.size=.0011+Math.random()**5*.0074
      d.live=true
    }
    for(let i=0;i<count/26;i++){
      const p=this.mist[this.fog++%this.mist.length]
      p.sprite.position.copy(point);p.age=0;p.life=rand(.45,1.05);p.size=rand(.1,.34)*Math.min(1.3,.4+power*.16)
      p.v.copy(dir).multiplyScalar(power*rand(.12,.5));p.v.x+=rand(-.2,.2);p.v.y+=rand(-.05,.25)
      p.sprite.material.rotation=Math.random()*6
    }
  }
  splinter(point:T.Vector3,dir:T.Vector3,power:number,count:number){
    if(!this.level)return
    for(let i=0;i<count;i++){
      const c=this.chips[this.chip++%this.chips.length]
      c.p.copy(point).add(new V(rand(-1,1),rand(-1,1),rand(-1,1)).multiplyScalar(.012))
      c.v.copy(dir).multiplyScalar(rand(.3,1)).add(new V(rand(-1,1),rand(-.6,1),rand(-1,1)).multiplyScalar(.55)).multiplyScalar(power)
      c.spin.set(rand(-14,14),rand(-14,14),rand(-14,14));c.q.random()
      c.size=rand(.0014,.0058);c.live=true
    }
  }
  // Soak the clothing around both wounds, then let a pool spread under the body.
  bleed(uniforms:Record<string,T.IUniform>,wound:Wound,body:T.Object3D,pool:boolean){
    if(!this.level)return
    const wounds=uniforms.uWound.value as T.Vector4[]
    wounds[0].set(wound.entry.x,wound.entry.y,wound.entry.z,.012)
    wounds[1].set(wound.exit.x,wound.exit.y,wound.exit.z,.02)
    this.bleeding.push({wounds,age:0,body,pool})
  }
  // Someone who bled out leaves a pool without reopening the wound.
  settle(body:T.Object3D){
    if(this.level)this.bleeding.push({wounds:[new T.Vector4(0,1.2),new T.Vector4(0,1.2)],age:0,body,pool:true})
  }
  private land(p:T.Vector3,v:T.Vector3,size:number,base:number){
    const mesh=this.stains[this.stain%4],i=(this.stain++>>2)%110,speed=Math.hypot(v.x,v.z)
    const w=size*rand(16,34)+.014
    this.q.setFromAxisAngle(up,Math.atan2(v.x,v.z))
    this.m.compose(this.s.set(p.x,base+.05+(this.stain%60)*.00008,p.z),this.q,new V(w,1,w*Math.min(2.6,1+speed*.28)))
    mesh.setMatrixAt(i,this.m);mesh.instanceMatrix.needsUpdate=true
  }
  update(dt:number){
    if(!this.level||dt<=0)return
    const scale=new V()
    this.drops.forEach((d,i)=>{
      if(!d.live)return
      d.v.y-=9.81*dt;d.v.multiplyScalar(1-Math.min(.5,dt*.9))
      d.p.addScaledVector(d.v,dt)
      const base=this.floor(d.p.x,d.p.y,d.p.z)
      if(d.p.y<base+.05){
        d.live=false;this.m.makeScale(0,0,0)
      }else{
        const speed=d.v.length(),long=Math.min(5,1+speed*.55)
        this.q.setFromUnitVectors(up,this.s.copy(d.v).divideScalar(speed||1))
        this.m.compose(d.p,this.q,scale.set(d.size/Math.sqrt(long),d.size*long,d.size/Math.sqrt(long)))
      }
      this.beads.setMatrixAt(i,this.m)
      if(!d.live&&d.size>.0026)this.land(d.p,d.v,d.size,base)
    })
    this.beads.instanceMatrix.needsUpdate=true
    const turn=new T.Quaternion(),axis=new V()
    this.chips.forEach((c,i)=>{
      if(!c.live)return
      c.v.y-=9.81*dt;c.p.addScaledVector(c.v,dt)
      const base=this.floor(c.p.x,c.p.y,c.p.z)
      if(c.p.y<base+.055){
        c.p.y=base+.055;c.v.set(c.v.x*.4,-c.v.y*.25,c.v.z*.4);c.spin.multiplyScalar(.4)
        if(Math.abs(c.v.y)<.12)c.live=false
      }
      const rate=c.spin.length()
      c.q.premultiply(turn.setFromAxisAngle(axis.copy(c.spin).divideScalar(rate||1),rate*dt))
      this.m.compose(c.p,c.q,scale.setScalar(c.size));this.shards.setMatrixAt(i,this.m)
    })
    this.shards.instanceMatrix.needsUpdate=true
    for(const p of this.mist){
      p.age+=dt;const k=p.age/p.life
      p.sprite.visible=k<1
      if(k>=1)continue
      p.v.multiplyScalar(1-Math.min(.9,dt*3.4));p.v.y-=dt*.3
      p.sprite.position.addScaledVector(p.v,dt)
      p.sprite.scale.setScalar(p.size*(.25+Math.sqrt(k)*1.1))
      p.sprite.material.opacity=(1-k)**1.6*.55
    }
    for(const b of this.bleeding){
      const before=b.age;b.age+=dt
      if(before>6)continue
      const flow=1-Math.exp(-b.age*1.5)
      b.wounds[0].w=.014+.09*flow;b.wounds[1].w=.024+.15*flow
      if(b.pool&&b.age>=.85){
        const at=(b.body.getObjectByName(b.wounds[1].y>1.5?'head':'chest')??b.body).getWorldPosition(new V()),base=this.floor(at.x,at.y,at.z)
        // Still in the air. The pool waits for the landing.
        if(at.y>base+1.5)continue
        b.pool=false
        const pool=this.pools.reduce((a,p)=>!p.mesh.visible&&a.mesh.visible?p:a)
        pool.size=rand(.95,1.45)*(b.body.userData.narrow&&base?.5:1);pool.grow.value=.001
        pool.mesh.position.set(at.x,base+.0505,at.z);pool.mesh.rotation.y=Math.random()*6
        pool.mesh.scale.set(pool.size*rand(.85,1.2),1,pool.size);pool.mesh.visible=true
      }
    }
    for(const p of this.pools)if(p.mesh.visible&&p.grow.value<.68)p.grow.value+=dt*(.7-p.grow.value)*(p.grow.value<.3?.62:.16)
  }
}

// List what a straight path through the rest pose touches, in order.
export type Autopsy={title:string,detail:string,fractures:number[],bones:string[],organs:string[]}
export function autopsy(a:Anatomy,{entry,exit}:Wound):Autopsy{
  const dir=exit.clone().sub(entry),length=dir.length()||.001
  dir.divideScalar(length)
  const p=new V()
  const probe=(layer:'bone'|'organ',radius:number)=>{
    const rest=layer==='bone'?a.bone.attributes.rest:a.organ.attributes.rest,hits:{name:string,along:number}[]=[]
    for(const part of a.parts[layer]){
      const found:number[]=[]
      for(let i=part.start;i<part.start+part.count;i++){
        p.fromBufferAttribute(rest,i).sub(entry)
        const t=p.dot(dir)
        if(t<-.01||t>length+.01||p.addScaledVector(dir,-t).lengthSq()>radius*radius)continue
        if(!found.some(x=>Math.abs(x-t)<.028))found.push(t)
      }
      for(const along of found)hits.push({name:part.name,along})
    }
    return hits.sort((x,y)=>x.along-y.along)
  }
  const bones=probe('bone',.0085),organs=probe('organ',.0085)
  const names=(list:{name:string}[])=>[...new Set(list.map(h=>h.name))]
  const b=names(bones),o=names(organs),head=entry.y>1.54||o.includes('Brain')
  const vital=['Brain','Heart','Artery','Windpipe','Lung','Liver','Kidney','Spleen','Stomach','Intestines'].find(n=>o.includes(n))
  const title=head?'Headshot':entry.y>1.45&&Math.abs(entry.x)<.1?'Neck shot':vital==='Heart'?'Heart shot':vital==='Lung'?'Lung shot':vital?vital==='Artery'?'Artery hit':vital+' hit':b[0]?b[0]+' hit':'Clean hit'
  const detail=[b.length?b.slice(0,2).join(' + ')+(b.length===1&&!b[0].endsWith('s')?' fractured':' fractured'):'',o.slice(0,3).join(' + ')+(o.length?' pierced':'')].filter(Boolean).join('  •  ')
  return {title,detail,fractures:bones.map(h=>h.along).slice(0,6),bones:b,organs:o}
}

// Skeleton and organs that slot into any actor's rig for the X-ray shot.
export class Interior{
  uniforms={uEntry:{value:new V()},uDir:{value:new V(0,0,1)},uFront:{value:-1},uBreaks:{value:Array(6).fill(-9) as number[]},uBeat:{value:0},uSide:{value:new V()},uCut:{value:new T.Vector4(0,-9,0,0)},uNoise:noiseMap}
  private bone:T.SkinnedMesh
  private organ:T.SkinnedMesh
  constructor(a:Anatomy,env:T.Texture){
    const make=(g:T.BufferGeometry,hard:boolean)=>{
      const m=new T.MeshStandardMaterial({vertexColors:true,roughness:hard?.55:.24,side:T.DoubleSide,envMap:env,envMapIntensity:hard?.35:.6})
      m.customProgramCacheKey=()=>hard?'bone':'organ'
      m.onBeforeCompile=s=>{
        Object.assign(s.uniforms,this.uniforms)
        const common=`#include <common>
          uniform vec3 uEntry,uDir,uSide;uniform vec4 uCut;uniform float uFront,uBeat;uniform float uBreaks[6];varying vec3 vRest;`+noiseGLSL
        s.vertexShader=s.vertexShader.replace('#include <common>',common+'attribute vec3 rest;')
          .replace('#include <begin_vertex>',`#include <begin_vertex>
            vRest=rest;
            vec3 off=rest-uEntry;float along=dot(off,uDir);vec3 perp=off-uDir*along;float far=length(perp)+1e-4;
            ${hard?`
            for(int i=0;i<6;i++){
              float burst=step(-1.,uBreaks[i])*clamp((uFront-uBreaks[i])*9.,0.,1.);
              transformed+=(perp/far*.7+uDir*.6)*burst*.009*exp(-dot(perp,perp)/.0007)*exp(-pow((along-uBreaks[i])/.022,2.))*(.3+1.4*vnoise(rest*140.));
            }`:`
            // The temporary cavity trails just behind the bullet.
            float wave=uFront-along;
            float cavity=wave>-.012?exp(-pow((wave-.035)/.05,2.)):0.;
            transformed+=perp/far*(.021*cavity+.0035*step(0.,wave)+.0028*sin(wave*150.)*exp(-wave*9.)*step(0.,wave))*exp(-far/.045);
            transformed+=normal*uBeat*.004*smoothstep(.075,.03,length(rest-vec3(.015,1.285,.03)));`}`)
        s.fragmentShader=s.fragmentShader.replace('#include <common>',common+'float raw=0.;')
          .replace('#include <color_fragment>',`#include <color_fragment>
            vec3 off=vRest-uEntry;float along=dot(off,uDir),far=length(off-uDir*along);
            float grit=vnoise(vRest*260.)*.6+vnoise(vRest*90.)*.7;
            ${hard?`
            float gone=0.,crack=1.-smoothstep(.012,.04,abs(vnoise(vRest*62.+grit*.35)-.5));
            for(int i=0;i<6;i++){
              float slab=step(-1.,uBreaks[i])*step(uBreaks[i],uFront)*(1.-smoothstep(.02,.034,abs(along-uBreaks[i])));
              gone=max(gone,step(far,slab*(.0055+.0135*grit*grit)));
              float reach=slab*(1.-smoothstep(.02,.058,far));
              diffuseColor.rgb*=1.-.88*crack*reach;
              raw=max(raw,slab*(1.-smoothstep(.01,.034,far+grit*.008)));
            }
            // Open a jagged window over the brain on the camera's side.
            float window=length(vRest-uCut.xyz)+(vnoise(vRest*38.)-.5)*.018+(vnoise(vRest*120.)-.5)*.005;
            if(gone>.5||window<uCut.w)discard;
            float lip=(1.-smoothstep(uCut.w,uCut.w+.006,window))*step(.001,uCut.w);
            diffuseColor.rgb*=.92;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.06,.045),lip*.75);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.015,.012),raw*.82);`:`
            float cut=step(along,uFront);
            // Leave the channel open towards the camera so the round stays in view.
            vec3 across=off-uDir*along;float near=max(0.,dot(across,uSide));
            float trench=length(across-uSide*near);
            if(trench<cut*(.0045+.006*grit*grit))discard;
            raw=cut*(1.-smoothstep(.006,.026,trench+grit*.005));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.004,.006),raw*.9);`}`)
          .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.12,raw);')
          .replace('#include <opaque_fragment>',`
            float rim=1.-abs(dot(normal,normalize(vViewPosition)));
            outgoingLight+=${hard?'vec3(.32,.42,.5)*pow(rim,3.)*.5':'diffuseColor.rgb*vec3(1.,.42,.36)*pow(rim,2.)*.55'};
            #include <opaque_fragment>`)
      }
      const mesh=new T.SkinnedMesh(g,m)
      mesh.frustumCulled=false
      return mesh
    }
    this.bone=make(a.bone,true);this.organ=make(a.organ,false)
  }
  attach(host:T.SkinnedMesh,wound:Wound,report:Autopsy){
    const u=this.uniforms
    u.uEntry.value.copy(wound.entry);u.uDir.value.copy(wound.exit).sub(wound.entry).normalize()
    u.uBreaks.value=Array.from({length:6},(_,i)=>report.fractures[i]??-9);u.uFront.value=-1;u.uCut.value.set(0,-9,0,0)
    for(const mesh of [this.bone,this.organ]){
      host.parent!.add(mesh);mesh.bind(host.skeleton,host.bindMatrix)
    }
  }
  detach(){this.bone.removeFromParent();this.organ.removeFromParent()}
}
