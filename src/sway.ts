// How the reticle moves in the shooter's hands: slow drift, breathing, a pulse
// and, once out of breath, a tremor. Values are multiples of the rifle's sway.
export class Sway{
  up=0
  across=0
  breath=6
  winded=false
  // Set for the frame in which the heart beats.
  beat=false
  private time=0
  private pulse=0
  private strain=0
  private calm=0
  private seed:number[]
  private lungs:number
  constructor(lungs:number,random=Math.random){
    this.breath=this.lungs=lungs
    this.seed=Array.from({length:8},()=>random()*50)
  }
  get rate(){return 1.1+this.strain*1.1}
  get holding(){return this.calm>.5}
  startle(){this.strain=Math.min(1,this.strain+.12)}
  update(dt:number,hold:boolean){
    const steady=hold&&!this.winded&&this.breath>0
    this.time+=dt
    this.breath=Math.min(this.lungs,Math.max(0,this.breath+(steady?-dt:dt*(this.winded?.9:1.6))))
    if(steady&&this.breath<=0)this.winded=true
    // Lungs must half refill before the next hold.
    if(this.winded&&this.breath>=this.lungs*.5)this.winded=false
    const empty=1-this.breath/this.lungs
    this.strain+=((this.winded?1:steady?.25+.65*empty:.1)-this.strain)*Math.min(1,dt*(this.winded?3:.6))
    this.calm+=((steady?1:0)-this.calm)*Math.min(1,dt*7)
    const before=this.pulse
    this.pulse=(this.pulse+this.rate*dt)%1
    this.beat=dt>0&&this.pulse<before
    const s=this.seed,t=this.time,wave=(f:number,i:number)=>Math.sin(t*f+s[i])
    // Unrelated rhythms never line up into a pattern that can be memorized.
    const x=wave(.71,0)*.55+wave(1.37,1)*.3+wave(2.93,2)*.15
    const y=wave(.59,3)*.5+wave(1.61,4)*.3+wave(3.31,5)*.12
    const breathing=Math.sin(t*(1.5+this.strain*1.6)+s[6])*(.45+this.strain*.5)
    // A quick kick and a slower settle, like a double heartbeat.
    const p=this.pulse,kick=Math.exp(-p*11)*Math.sin(p*26)+.45*Math.exp(-Math.max(0,p-.28)*12)*Math.sin(Math.max(0,p-.28)*26)
    const tremor=Math.max(0,this.winded?1:steady?(empty-.7)/.3:0)
    const loose=1-.8*this.calm,wild=this.winded?1.7:1
    this.across=x*loose*wild+kick*.05+wave(23,1)*tremor*.12
    this.up=(y*.6*loose+breathing*(1-.96*this.calm))*wild+kick*(.1+this.strain*.12)+wave(27,2)*tremor*.12
  }
}
