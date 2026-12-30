import * as T from 'three'

const cell=.5
// Scenery up to 14 m is stored as 32 height bands per cell.
const ceiling=14,band=ceiling/32
export type Spot={x:number,z:number}
type Accept=(x:number,z:number,index:number)=>boolean

// A walkable map of the location, read from the scenery itself. People use it
// to run around obstacles, to see each other, and to get out of the shooter's view.
export class Ground{
  private solid:Uint8Array
  private sight:Uint8Array
  private bands:Int32Array
  private shade:Int8Array
  private from:Int32Array
  private queue:Int32Array
  private left:number
  private back:number
  private columns:number
  private rows:number
  constructor(yard:T.Object3D,private eye:T.Vector3,private long=false){
    this.left=long?-130:-70;this.back=long?-645:-134
    const columns=this.columns=long?520:280,rows=this.rows=long?720:180,size=columns*rows
    this.solid=new Uint8Array(size);this.sight=new Uint8Array(size);this.bands=new Int32Array(size)
    this.shade=new Int8Array(size);this.from=new Int32Array(size);this.queue=new Int32Array(size)
    const right=this.left+columns*cell,front=this.back+rows*cell
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),rough=new Uint8Array(size)
    yard.updateMatrixWorld(true)
    yard.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const p=o.geometry.attributes.position,index=o.geometry.index,n=index?index.count:p.count
      const read=(v:T.Vector3,i:number)=>v.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld)
      for(let i=0;i<n;i+=3){
        read(a,i);read(b,i+1);read(c,i+2)
        const low=Math.min(a.y,b.y,c.y),high=Math.max(a.y,b.y,c.y)
        if(high<.3||low>ceiling||Math.max(a.x,b.x,c.x)<this.left||Math.min(a.x,b.x,c.x)>right||Math.max(a.z,b.z,c.z)<this.back||Math.min(a.z,b.z,c.z)>front)continue
        // Sample each triangle finely enough that no cell is skipped.
        const steps=Math.max(1,Math.ceil(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))/.4))
        for(let u=0;u<=steps;u++)for(let v=0;v<=steps-u;v++){
          const s=u/steps,t=v/steps,r=1-s-t,y=a.y*r+b.y*s+c.y*t
          if(y<.3||y>=ceiling)continue
          const k=this.at(a.x*r+b.x*s+c.x*t,a.z*r+b.z*s+c.z*t)
          if(k<0)continue
          if(y<1.9)rough[k]=1
          if(y>1.2&&y<1.7)this.sight[k]=1
          this.bands[k]|=1<<Math.floor(y/band)
        }
      }
    })
    // Keep a shoulder's width from every wall.
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      if(!rough[j*columns+i])continue
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)
        if(i+x>=0&&i+x<columns&&j+y>=0&&j+y<rows)this.solid[(j+y)*columns+i+x]=1
    }
  }
  private at(x:number,z:number){
    const i=Math.floor((x-this.left)/cell),j=Math.floor((z-this.back)/cell)
    return i<0||j<0||i>=this.columns||j>=this.rows?-1:j*this.columns+i
  }
  private x(k:number){return this.left+(k%this.columns+.5)*cell}
  private z(k:number){return this.back+(Math.floor(k/this.columns)+.5)*cell}
  open(x:number,z:number){const k=this.at(x,z);return k>=0&&!this.solid[k]}
  // Number every separate piece of open floor. Zero means blocked.
  areas(){
    const {solid,columns,rows}=this,label=new Uint16Array(solid.length),stack:number[]=[]
    let count=0
    for(let k=0;k<solid.length;k++){
      if(solid[k]||label[k])continue
      label[k]=++count;stack.push(k)
      while(stack.length){
        const c=stack.pop()!,i=c%columns
        for(const n of [i?c-1:-1,i<columns-1?c+1:-1,c-columns,c+columns])
          if(n>=0&&n<columns*rows&&!solid[n]&&!label[n]){label[n]=count;stack.push(n)}
      }
    }
    return (x:number,z:number)=>{const k=this.at(x,z);return k<0?0:label[k]}
  }
  // Room for something this wide and deep.
  free(x:number,z:number,w:number,d:number){
    for(let i=-w/2;i<=w/2;i+=cell)for(let j=-d/2;j<=d/2;j+=cell)if(!this.open(x+i,z+j))return false
    return true
  }
  // Something new stands here. People walk around it and can hide behind it.
  block(x:number,z:number,w:number,d:number,h:number){
    const pad=.4
    for(let i=-w/2-pad;i<=w/2+pad;i+=cell/2)for(let j=-d/2-pad;j<=d/2+pad;j+=cell/2){
      const k=this.at(x+i,z+j)
      if(k<0)continue
      this.solid[k]=1
      if(Math.abs(i)>w/2||Math.abs(j)>d/2)continue
      for(let b=0;b*band<h;b++)this.bands[k]|=1<<b
      if(h>1.5)this.sight[k]=1
    }
    this.shade.fill(0)
  }
  // March along the floor. Used for both eyesight and straight walking lines.
  private clear(ax:number,az:number,bx:number,bz:number,map:Uint8Array){
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/.2)
    for(let i=1;i<n;i++){
      const k=this.at(ax+(bx-ax)*i/n,az+(bz-az)*i/n)
      if(k<0||map[k])return false
    }
    return true
  }
  sees(a:Spot,b:Spot){return this.clear(a.x,a.z,b.x,b.z,this.sight)}
  // Hidden from the shooter, with cover wide enough to matter.
  covered(x:number,z:number){return [0,-2,2].every(i=>this.shaded(this.at(x+i*cell,z)))}
  private shaded(k:number){
    if(k<0)return false
    if(!this.shade[k]){
      const {x:ex,y:ey,z:ez}=this.eye,x=this.x(k),z=this.z(k),far=Math.hypot(ex-x,ez-z)
      this.shade[k]=-1
      for(let d=.5;d<far;d+=.2){
        // Aim above the head, since a band only says roughly how tall something is.
        const y=2.2+(ey-2.2)*d/far
        if(y>=ceiling)break
        const n=this.at(x+(ex-x)*d/far,z+(ez-z)*d/far)
        if(n<0)break
        // Lamp posts, wires and signs are too thin to hide behind.
        const b=Math.floor(y/band)-2
        if((this.bands[n]>>>b&7)===7){this.shade[k]=1;break}
      }
    }
    return this.shade[k]>0
  }
  readonly exit:Accept=(x,z)=>this.long?Math.abs(x)>108||z<-634:Math.abs(x)>50||z<-128
  // The shortest walk to the first cell that qualifies.
  route(start:Spot,accept:Accept):T.Vector3[]|undefined{
    const {from,queue,solid,columns,rows}=this
    from.fill(-1)
    const first=this.at(start.x,start.z)
    if(first<0)return
    let head=0,tail=0,goal=-1
    queue[tail++]=first;from[first]=first
    while(head<tail){
      const k=queue[head++]
      if(k!==first&&!solid[k]&&accept(this.x(k),this.z(k),k)){goal=k;break}
      const i=k%columns,j=Math.floor(k/columns)
      for(const [x,y] of around){
        if(i+x<0||i+x>=columns||j+y<0||j+y>=rows)continue
        const n=k+x+y*columns
        // Someone brushing against scenery may step out of it, never into it.
        if(from[n]>=0||solid[n]&&!solid[k])continue
        if(x&&y&&(solid[k+x]||solid[k+y*columns])&&!solid[k])continue
        from[n]=k;queue[tail++]=n
      }
    }
    if(goal<0)return
    const cells=[goal]
    while(from[cells[cells.length-1]]!==cells[cells.length-1])cells.push(from[cells[cells.length-1]])
    cells.reverse()
    // Pull the path tight so nobody runs in stair steps.
    const path:T.Vector3[]=[]
    let at={x:start.x,z:start.z}
    for(let i=1;i<cells.length;i++){
      const next=cells[i+1]
      if(next!==undefined&&this.clear(at.x,at.z,this.x(next),this.z(next),solid))continue
      at={x:this.x(cells[i]),z:this.z(cells[i])}
      path.push(new T.Vector3(at.x,0,at.z))
    }
    return path
  }
}
const around=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
