export const $ = (id:string) => document.getElementById(id)!
export const cash = (n:number) => (n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US')
export const pad = (n:number) => String(n).padStart(2,'0')
export const clock = (s:number) => pad(Math.floor(s/60))+':'+pad(Math.floor(s%60))
export const career = {
  cash:0, total:0, best:0, kills:0, shots:0, missions:0, wins:0, civilians:0,
  timed:false, camera:'valuable', volume:60, muted:false, sensitivity:100, assist:true,
  gear:[] as string[]
}
const key='sniperflow.v1'
try {Object.assign(career,JSON.parse(localStorage.getItem(key) || '{}'))} catch {}
export function save(){
  try {localStorage.setItem(key,JSON.stringify(career))} catch {}
  $('level').textContent='Level '+pad(1+Math.floor(career.kills/10))
  $('xp').firstElementChild!.setAttribute('style','width:'+career.kills%10*10+'%')
  $('wallet').textContent=cash(career.cash)
}
export type Result={kills:number,shots:number,civilians:number,score:number,time:number,streak:number}
export const accuracy=(r:Pick<Result,'shots'|'kills'>)=>Math.round(r.kills/Math.max(1,r.shots)*100)+'%'

let audio:AudioContext, master:GainNode, noise:AudioBuffer
export function initSound(){
  if(!window.AudioContext)return
  if(!audio){
    audio=new AudioContext()
    master=audio.createGain()
    master.connect(audio.destination)
    noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate)
    let data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const breeze=audio.createBufferSource(), air=audio.createBiquadFilter(), level=audio.createGain()
    breeze.buffer=noise
    breeze.loop=true
    air.frequency.value=350
    level.gain.value=.12
    breeze.connect(air).connect(level).connect(master)
    breeze.start()
  }
  void audio.resume()
  master.gain.value=career.muted?0:career.volume/100
}
export function sound(kind:'click'|'shot'|'hit'|'load'|'flight'){
  if(!audio||career.muted)return
  function layer(start:number, duration:number, volume:number, hz:number, pitch=0){
    const src=pitch?audio.createOscillator():audio.createBufferSource()
    const time=audio.currentTime+start
    if('buffer' in src)src.buffer=noise
    else {
      src.frequency.value=pitch
      src.frequency.exponentialRampToValueAtTime(pitch*.45,time+duration)
    }
    const filter=audio.createBiquadFilter(), gain=audio.createGain()
    filter.frequency.value=hz
    gain.gain.setValueAtTime(volume,time)
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration)
    src.connect(filter).connect(gain).connect(master)
    src.start(time)
    src.stop(time+duration)
  }
  if(kind==='shot'){
    layer(0,.27,1.3,7200)
    layer(0,.55,.95,800,126)
    layer(.045,1.7,1.3,520)
    layer(.21,1,.46,1000)
    layer(.4,.8,.25,800)
  }else if(kind==='load'){
    layer(0,.17,.48,3500)
    layer(.22,.09,.3,5300)
    layer(.41,.19,.54,2300)
  }else if(kind==='hit'){
    layer(0,.27,.68,1400)
    layer(.06,.3,.22,2000,1100)
  }else if(kind==='flight'){
    layer(.17,1.8,.41,600)
    layer(.27,1.5,.1,550,275)
  }else layer(0,.075,.22,4900)
}
