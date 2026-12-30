import './style.css'
import {createIcons,createElement, Banknote,Volume2,VolumeX,Maximize,Minimize,Crosshair,ChevronsRight,Map,ChartNoAxesColumn,Settings,MapPin,ChevronRight,X} from 'lucide'
import {$,career as c,initSound,sound,radio,save,cash,clock,accuracy,type Result} from './profile'
import {Game} from './game'
import {loadPeople} from './actors'

createIcons({icons:{Banknote,Volume2,Maximize,Crosshair,ChevronsRight,Map,ChartNoAxesColumn,Settings,MapPin,ChevronRight}})
save()
const dust=$('dust')
for(let i=0;i<60;i++){
  const mote=document.createElement('i')
  mote.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*118+'%;animation-delay:-'+Math.random()*15+'s'
  dust.append(mote)
}
const grain=document.createElement('canvas')
grain.width=grain.height=230
const ctx=grain.getContext('2d')!
ctx.fillRect(0,0,230,230)
ctx.globalCompositeOperation='destination-out'
for(let i=0;i<5200;i++){
  ctx.globalAlpha=Math.random()*.85
  ctx.fillRect(Math.random()*230,Math.random()*230,Math.random()*2,Math.random()*1.7)
}
document.documentElement.style.setProperty('--grain','url('+grain.toDataURL()+')')

const dialog=document.querySelector('dialog')!
let game:Game|undefined, dismiss:()=>void
function panel(title:string,label:string,html:string,back=()=>dialog.close()){
  dismiss=back
  $('panel').innerHTML='<small>'+label+'</small><h2>'+title+'</h2><button class="square" id="close" aria-label="Close"></button>'+html
  $('close').append(createElement(X))
  $('close').onclick=back
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
dialog.oncancel=e=>{e.preventDefault();dismiss()}
dialog.onclick=e=>{if(e.target===dialog)dismiss()}
const action=(id:string,title:string,primary=true)=>'<button class="action '+(primary?'accent':'')+'" id="'+id+'">'+title+'</button>'
const row=(k:string,v:string|number)=>'<div class="row">'+k+'<b>'+v+'</b></div>'
function audioUI(){
  $('sound').replaceChildren(createElement(c.muted?VolumeX:Volume2))
  $('sound').title=c.muted?'Enable sound':'Mute sound'
  $('sound').setAttribute('aria-label',$('sound').title)
}
audioUI()
$('sound').onclick=()=>{c.muted=!c.muted;save();initSound();audioUI()}
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{panel('Fullscreen','Display','<p>Press F11 to use your browser’s fullscreen mode.</p>')}
}
document.onfullscreenchange=()=>{
  $('full').replaceChildren(createElement(document.fullscreenElement?Minimize:Maximize))
  $('full').title=document.fullscreenElement?'Exit fullscreen':'Fullscreen'
  $('full').setAttribute('aria-label',$('full').title)
}
function settings(back=()=>dialog.close()){
  panel('Settings','Preferences',`
    <label class="row">Slow motion<select id="camera">
    <option value="all">Every hit</option><option value="valuable">High value only</option><option value="off">Off</option></select></label>
    <p>High value triggers the bullet camera on bounties worth $1,500 or more. Press Space to skip.</p>
    <label class="row">Scope sensitivity<input type="range" min="25" max="200" value="${c.sensitivity}" id="sensitivity"></label>
    <label class="row">Sound volume<input type="range" min="0" max="100" value="${c.muted?0:c.volume}" id="volume"></label>
    <label class="row">Harbor radio<input type="checkbox" id="radio" ${c.radio?'checked':''}></label>
    <label class="row">Target markers<input type="checkbox" id="assist" ${c.assist?'checked':''}></label>
    `+action('done','Done'),back)
  const camera=$('camera') as HTMLSelectElement
  camera.value=c.camera
  camera.onchange=()=>{c.camera=camera.value;save()}
  $('radio').onchange=()=>{c.radio=($('radio') as HTMLInputElement).checked;radio(false);save()}
  $('assist').onchange=()=>{c.assist=($('assist') as HTMLInputElement).checked;save()}
  for(const key of ['volume','sensitivity'] as const){
    const range=$(key) as HTMLInputElement
    range.oninput=()=>{
      c[key]=+range.value
      if(key==='volume'){c.muted=!c.volume;initSound();audioUI()}
      save()
    }
  }
  $('done').onclick=back
}
$('settings').onclick=()=>settings()
$('stats').onclick=()=>panel('Statistics','Career record',
  row('Contracts completed',c.wins+' / '+c.missions)+row('Targets eliminated',c.kills)+row('Shots fired',c.shots)+
  row('Accuracy',accuracy(c))+row('Civilians hit',c.civilians)+row('Best payout',cash(c.best))+row('Total earned',cash(c.total))+
  '<p>Earn a level every ten confirmed targets.</p>')
function armory(){
  const gear:[string,string,string,number][]=[
    ['stock','Adjustable stock','Reduce scope sway by 50%.',1500],
    ['mag','Extended magazine','Carry 10 rounds per magazine.',3000],
    ['optic','Long-range optic','Increase maximum zoom from 12× to 18×.',4500],
    ['bolt','Lightweight bolt','Reload twice as fast.',2000]
  ]
  panel('Armory','Balance &nbsp; '+cash(c.cash),row('Equipped rifle','M24')+gear.map(([id,name,desc,price])=>
    '<button class="choice" id="'+id+'" '+(c.gear.includes(id)||price>c.cash?'disabled':'')+'><div>'+name+'<p>'+desc+'</p></div><span>'+
    (c.gear.includes(id)?'Equipped':cash(price))+'</span></button>').join('')+'<p>Select an upgrade to buy and equip it permanently.</p>')
  for(const [id,,,price] of gear)$(id).onclick=()=>{c.gear.push(id);c.cash-=price;save();armory()}
}
$('armory').onclick=armory
function missions(){
  panel('The Harbor','Missions &nbsp; / &nbsp; 01',`
    <p>Choose six of ten marks. Guard bounties start at $250. The elite pays $5,000. Avoid dockworkers in yellow helmets or lose $2,000 each.</p>
    <p>Moving marks earn 30% more, distant ones 25%. Chain hits for up to 2× and land all six without a miss for a 50% bonus.</p>
    <button class="choice" id="relaxed"><div>Free hunt<p>Take your time. No deadline.</p></div><span>${c.timed?'':'Selected'}</span></button>
    <button class="choice" id="timed"><div>Against the clock<p>Finish in three minutes for 25% extra.</p></div><span>${c.timed?'Selected':''}</span></button>
    `+action('start','Play'))
  $('relaxed').onclick=$('timed').onclick=e=>{
    c.timed=(e.currentTarget as HTMLElement).id==='timed'
    $('location').querySelector('small')!.textContent=c.timed?'Timed mission':'Current mission'
    save();missions()
  }
  $('start').onclick=start
}
if(c.timed)$('location').querySelector('small')!.textContent='Timed mission'
$('missions').onclick=$('location').onclick=missions
function home(){
  game?.stop()
  dialog.close()
  $('home').hidden=false
  $('game').hidden=true
}
function pause(){
  const resume=()=>{dialog.close();game!.resume()}
  panel('Paused','The Harbor','<p>Right-click or press Q to toggle the scope. Esc leaves the scope first. Hold the reticle over a person to identify them. Scroll to zoom, hold Shift to steady your aim and left-click to fire. Press R to reload and hold Tab to locate marks.</p>'+
    action('resume','Resume')+action('options','Settings',false)+action('exit','Abandon mission',false),resume)
  $('resume').onclick=resume
  $('options').onclick=()=>settings(pause)
  $('exit').onclick=home
}
function finish(r:Result){
  const won=r.kills===6
  c.missions++;c.wins+=Number(won);c.shots+=r.shots;c.kills+=r.kills;c.civilians+=r.civilians
  c.cash+=r.score;c.total+=r.score;c.best=Math.max(c.best,r.score)
  save()
  panel(won?'Mission complete':r.shots===30?'Out of ammo':'Time expired','The Harbor &nbsp; / &nbsp; '+clock(r.time),
    row('Targets',r.kills+' / 6')+row('Accuracy',accuracy(r))+row('Best streak',r.streak)+row('Civilians hit',r.civilians)+
    (won&&r.shots===6?row('Perfect accuracy','+50%'):'')+(won&&c.timed?row('Timed contract','+25%'):'')+row('Payout',cash(r.score))+action('again','Play again')+action('exit','Main menu',false),home)
  $('again').onclick=start
  $('exit').onclick=home
}
let starting=false
async function start(){
  if(starting)return
  starting=true
  dialog.close()
  initSound()
  try{
    if(!game){
      $('play').setAttribute('aria-busy','true')
      const people=await loadPeople()
      game=new Game(pause,finish,people)
    }
    $('home').hidden=true
    $('game').hidden=false
    game.start()
  }catch(e){
    console.error(e);home()
    panel('Unable to launch','Graphics','<p>Enable hardware acceleration and WebGL 2 in a desktop browser, then reload the game.</p>')
  }finally{starting=false;$('play').removeAttribute('aria-busy')}
}
$('play').onclick=start
document.addEventListener('click',e=>{if((e.target as Element).closest('button')){initSound();sound('click')}},true)
const nav=Array.from(document.querySelectorAll('nav button')) as HTMLButtonElement[]
window.addEventListener('keydown',e=>{
  if(starting||dialog.open||$('home').hidden||e.repeat)return
  const i=nav.indexOf(document.activeElement as HTMLButtonElement)
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    nav[(i<0?(e.key==='ArrowUp'?4:0):i+(e.key==='ArrowUp'?4:1))%5].focus()
  }else if(e.key==='Enter'&&!(document.activeElement instanceof HTMLButtonElement)){
    e.preventDefault();start()
  }
})
