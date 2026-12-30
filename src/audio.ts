import {career} from './profile'
import * as foley from './foley'

export type Sound='click'|'shot'|'hit'|'load'|'lock'|'bolt'|'debris'|'scope'|'crack'|'splat'|'heart'|'drop'|'thunder'|'blast'
type Voice={source:AudioBufferSourceNode,tone:BiquadFilterNode,gain:GainNode,time:number}
let audio:AudioContext,master:GainNode,noise:AudioBuffer
// Effects share a saturating output. The location sits on its own bus so it can sink away.
let output:GainNode,effects:GainNode,echo:ConvolverNode,world:GainNode,muffle:BiquadFilterNode
let loudness=1.5
let calls:AudioBuffer|undefined,transmission:AudioBufferSourceNode|undefined
let call=0
let mix:GainNode,air:BiquadFilterNode,wind:GainNode

const heft=[.42,.3,.5,.44,.7,.38,1,.86]
const samples=new Map<string,AudioBuffer>()
let shots:AudioBuffer[]=[],undertow:AudioBuffer|undefined,room='',shot:Voice|undefined
// The slow-motion scene, while one is running.
let scene:{out:GainNode,tone:BiquadFilterNode,voices:Voice[],bed?:Voice}|undefined

function buffer(...channels:foley.Wave[]){
  const b=audio.createBuffer(channels.length,channels[0].length,audio.sampleRate)
  channels.forEach((c,i)=>b.copyToChannel(c,i))
  return b
}
function sample(name:string,build:(sr:number)=>foley.Wave){
  let b=samples.get(name)
  if(!b)samples.set(name,b=buffer(build(audio.sampleRate)))
  return b
}
const library={
  hit:()=>sample('hit',foley.impact),splat:()=>sample('splat',foley.burst),bolt:()=>sample('bolt',foley.action),
  heart:()=>sample('heart',foley.heart),drop:()=>sample('drop',foley.drop),
  crack:()=>sample('crack'+Math.floor(Math.random()*3),foley.snap)
}
export function ambience(map:number,weather:number,gun=career.gun){
  if(!mix)return
  mix.gain.value=map===0?1.6:map===5?.78:0
  air.frequency.value=[350,640,280,490,810,420,300][map]+(weather===2?2100:0)
  wind.gain.value=weather===2?.18:map===2||map===3||map===6?.24:.12
  const place=map+':'+gun
  if(room===place)return
  room=place
  const sr=audio.sampleRate,impulse=buffer(...foley.space(sr,map))
  echo.buffer=impulse
  shots=[]
  for(const make of Object.values(library))make()
  // Record the rifle in this location once, so slowing a shot also slows its echoes.
  for(let i=0;i<2;i++){
    const dry=buffer(foley.muzzle(sr,heft[gun])),studio=new OfflineAudioContext(2,Math.ceil(sr*4.6),sr)
    const source=studio.createBufferSource(),reverb=studio.createConvolver(),wet=studio.createGain()
    source.buffer=dry;reverb.buffer=impulse;wet.gain.value=1.1
    source.connect(studio.destination)
    source.connect(reverb).connect(wet).connect(studio.destination)
    source.start()
    void studio.startRendering().then(take=>{
      if(room!==place)return
      shots.push(take)
      if(shots.length>1)return
      const head=Math.floor(sr*1.8)
      undertow=buffer(...[0,1].map(c=>foley.reverse(take.getChannelData(c).slice(0,head))))
    })
  }
}
export function radio(on:boolean){
  transmission?.stop();transmission=undefined
  if(!on||!audio||career.muted||!career.radio||!calls)return
  const source=audio.createBufferSource(),gain=audio.createGain()
  source.buffer=calls;gain.gain.value=.29
  source.connect(gain).connect(world)
  source.start(0,(call++%6)*4,4)
  transmission=source
}
export function initSound(){
  if(!window.AudioContext)return
  if(!audio){
    audio=new AudioContext()
    void fetch('./dispatch.wav').then(r=>r.arrayBuffer()).then(b=>audio.decodeAudioData(b))
      .then(data=>{calls=data}).catch(()=>{})
    master=audio.createGain();output=audio.createGain();effects=audio.createGain()
    world=audio.createGain();echo=audio.createConvolver();muffle=audio.createBiquadFilter()
    // Quiet sounds pass untouched. Loud ones round off as they would on tape.
    const press=audio.createWaveShaper(),reach=4
    press.curve=Float32Array.from({length:4097},(_,i)=>{
      const x=(i/2048-1)*reach,a=Math.abs(x)
      return Math.sign(x)*(a<.55?a:.55+.43*Math.tanh((a-.55)/.43))
    })
    press.oversample='2x'
    const trim=audio.createGain(),send=audio.createGain(),floor=audio.createBiquadFilter()
    floor.type='highpass';floor.frequency.value=33
    trim.gain.value=1/reach;send.gain.value=.35;muffle.frequency.value=20000
    output.connect(floor).connect(trim).connect(press).connect(master).connect(audio.destination)
    effects.connect(output);effects.connect(send).connect(echo).connect(output)
    world.connect(muffle).connect(output)
    noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const breeze=audio.createBufferSource()
    air=audio.createBiquadFilter();wind=audio.createGain()
    breeze.buffer=noise
    breeze.loop=true
    air.frequency.value=350
    wind.gain.value=.12
    breeze.connect(air).connect(wind).connect(world)
    breeze.start()
    const harbor=new Audio('./harbor.wav')
    harbor.loop=true
    const bed=audio.createMediaElementSource(harbor)
    mix=audio.createGain()
    mix.gain.value=1.6
    bed.connect(mix).connect(world)
    void harbor.play().catch(()=>{})
  }
  void audio.resume()
  master.gain.value=career.muted?0:career.volume/100
}
function play(b:AudioBuffer,volume:number,rate=1,delay=0,cutoff=20000,to:AudioNode=scene?.tone??effects):Voice{
  const source=audio.createBufferSource(),tone=audio.createBiquadFilter(),gain=audio.createGain(),time=audio.currentTime+delay
  source.buffer=b;source.playbackRate.value=rate
  tone.frequency.value=cutoff;gain.gain.value=volume
  source.connect(tone).connect(gain).connect(to)
  source.start(time)
  const voice={source,tone,gain,time}
  scene?.voices.push(voice)
  return voice
}
function sink(level:number,cutoff:number,pace:number,at=audio.currentTime){
  world.gain.cancelScheduledValues(at);muffle.frequency.cancelScheduledValues(at)
  world.gain.setTargetAtTime(level,at,pace);muffle.frequency.setTargetAtTime(cutoff,at,pace)
}
export function sound(kind:Sound,rate=1,delay=0,volume=1){
  if(!audio||career.muted)return
  if(kind==='shot'){
    if(!shots.length)return
    // The takes already carry their echoes.
    shot=play(shots[Math.floor(Math.random()*shots.length)],loudness=1.5*volume,.975+Math.random()*.05,0,volume<1?1400+volume*3000:20000,output)
    // Ears close for a moment after the blast.
    sink(volume<1?.7:.3,volume<1?6000:900,.004);sink(1,20000,.4,audio.currentTime+.28)
    return
  }
  if(kind in library){
    const level={hit:.8,splat:.62,bolt:.5,crack:.75,heart:.95,drop:.6}[kind as keyof typeof library]
    play(library[kind as keyof typeof library](),level*volume,rate*(.96+Math.random()*.08),delay,20000,kind==='bolt'?output:undefined)
    return
  }
  function layer(start:number,duration:number,volume:number,hz:number,pitch=0){
    const src=pitch?audio.createOscillator():audio.createBufferSource()
    const time=audio.currentTime+start+delay
    if('buffer' in src)src.buffer=noise
    else {
      src.frequency.value=pitch
      src.frequency.exponentialRampToValueAtTime(pitch*.45,time+duration)
    }
    const filter=audio.createBiquadFilter(),gain=audio.createGain()
    filter.frequency.value=hz
    gain.gain.setValueAtTime(volume,time)
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration)
    src.connect(filter).connect(gain).connect(output)
    src.start(time)
    src.stop(time+duration)
  }
  if(kind==='thunder'){
    layer(0,.5,.3,900)
    for(let i=0;i<7;i++)layer(.15+i*.38+Math.random()*.2,1.4,.42*(1-i*.1),150+Math.random()*110)
    return
  }
  if(kind==='blast'){
    layer(0,.09,.8*volume,7000);layer(0,.7,1.1*volume,700);layer(0,1.1,.9*volume,90,95);layer(.1,2.4,.5*volume,260)
    return
  }
  if(kind==='scope'){
    layer(0,.15,.23,1600);layer(.09,.17,.1,3500)
  }else if(kind==='lock'){
    layer(0,.08,.19,2800);layer(.015,.09,.07,1900,1280);layer(.104,.07,.07,2300,1640)
    layer(.18,.16,.12,2600)
  }else if(kind==='debris'){
    for(let i=0;i<8;i++)layer(Math.random()*.25,.19,.09,1400+Math.random()*4900)
  }else if(kind==='load'){
    layer(0,.17,.48,3500)
    layer(.22,.09,.3,5300)
    layer(.41,.19,.54,2300)
  }else layer(0,.075,.22,4900)
}

// Slow motion works like slowed tape: the same recordings, dragged down and released.
const rushing=(seconds:number,turns:number)=>sample('rush'+seconds.toFixed(2),sr=>foley.rush(sr,seconds,turns))
const within=()=>sample('inside',sr=>foley.inside(sr,7))
export const cinema={
  prepare(seconds:number,turns:number){
    if(audio){rushing(seconds,turns);within()}
  },
  // The shot stretches as time slows, then the round rushes toward its mark.
  begin(seconds:number,turns:number,replay=false){
    if(!audio||career.muted||!shots.length)return
    this.end()
    if(replay||!shot)sound('shot')
    const now=audio.currentTime,out=audio.createGain(),tone=audio.createBiquadFilter()
    tone.frequency.value=20000
    tone.connect(out).connect(effects)
    const {source,tone:veil,gain}=shot!,sag=Math.min(1.1,seconds*.55)
    gain.disconnect();gain.connect(out)
    source.playbackRate.setValueAtTime(source.playbackRate.value,now+.08)
    source.playbackRate.exponentialRampToValueAtTime(.2,now+sag)
    veil.frequency.setValueAtTime(18000,now+.08);veil.frequency.exponentialRampToValueAtTime(520,now+sag)
    gain.gain.setValueAtTime(loudness,now+sag*.6);gain.gain.linearRampToValueAtTime(0,now+seconds*.92)
    scene={out,tone,voices:[shot!]}
    sink(.3,240,.12)
    play(rushing(seconds,turns),.62)
    if(undertow){
      // The report heard backwards pulls into the hit, then leaves a beat of silence.
      const span=Math.min(undertow.duration,seconds*.8),start=now+seconds-.05-span
      const pull=audio.createBufferSource(),dark=audio.createBiquadFilter(),level=audio.createGain()
      pull.buffer=undertow;dark.frequency.value=700
      level.gain.setValueAtTime(0,start);level.gain.linearRampToValueAtTime(.5,start+span*.9)
      level.gain.linearRampToValueAtTime(0,start+span)
      pull.connect(dark).connect(level).connect(tone)
      pull.start(start,undertow.duration-span,span)
      scene.voices.push({source:pull,tone:dark,gain:level,time:start})
    }
  },
  // Everything is now heard from inside the body.
  enter(seconds:number){
    if(!scene)return
    const now=audio.currentTime
    sink(.07,180,.06)
    scene.tone.frequency.setTargetAtTime(3000,now,.05)
    scene.bed=play(within(),0)
    scene.bed.gain.gain.setTargetAtTime(.26,now,.18)
    scene.bed.source.stop(now+Math.min(7,seconds+.5))
  },
  // Time snaps back. Slowed sounds catch up and the distant report finally arrives.
  release(delay:number){
    if(!scene)return
    const now=audio.currentTime
    for(const {source} of scene.voices)if(source!==shot?.source&&source.playbackRate.value<1)source.playbackRate.setTargetAtTime(1,now,.06)
    scene.bed?.gain.gain.setTargetAtTime(0,now,.05)
    scene.tone.frequency.cancelScheduledValues(now);scene.tone.frequency.setTargetAtTime(20000,now,.03)
    sink(1,20000,.14)
    if(shots.length)play(shots[0],.5,.94,delay,620)
  },
  end(){
    if(!scene)return
    const {out,voices}=scene,now=audio.currentTime
    scene=undefined
    out.gain.setTargetAtTime(0,now,.07)
    for(const v of voices)try{v.source.stop(now+.5)}catch{}
    sink(1,20000,.1)
  }
}
