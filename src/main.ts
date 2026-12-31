import {WebGLRenderer,Texture} from 'three'
import {Rifle} from './rifle'
import {type Contract,type Kit,campaign,maps,skies,gates,weather,defaults,difficulties,modes,identities,classes,aliases,files,bounties,upgrades,equipment,rifles,stopping,canyon,objective,named,guide,forecast,scripted,quick,daily,stars} from './content'
import {pad,level,settle,awards,decode,restore,storageIssue,exportSave} from './profile'
import './style.css'
import {createIcons,createElement, Scan,Layers,Trophy,Banknote,Volume2,VolumeX,Maximize,Minimize,Crosshair,ChevronsRight,Map,ChartNoAxesColumn,Settings,MapPin,ChevronRight,X} from 'lucide'
import {initSound,sound,radio} from './audio'
import {$,career as c,save,cash,clock,accuracy,type Result} from './profile'
import {Game} from './game'
import {loadPeople} from './actors'

createIcons({icons:{Scan,Layers,Trophy,Banknote,Volume2,Maximize,Crosshair,ChevronsRight,Map,ChartNoAxesColumn,Settings,MapPin,ChevronRight}})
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
  }catch{panel('Fullscreen','Display','<p>Press F11 to use your browser&#39;s fullscreen mode.</p>')}
}
document.onfullscreenchange=()=>{
  $('full').replaceChildren(createElement(document.fullscreenElement?Minimize:Maximize))
  $('full').title=document.fullscreenElement?'Exit fullscreen':'Fullscreen'
  $('full').setAttribute('aria-label',$('full').title)
}

const options=(id:string,title:string,list:readonly (string|number)[],n:number,limit=list.length-1)=>
  '<label class="row">'+title+'<select id="'+id+'">'+list.map((name,i)=>'<option value="'+i+'" '+(n===i?'selected ':'')+(i>limit?'disabled':'')+'>'+name+'</option>').join('')+'</select></label>'
const value=(id:string)=>+($(id) as HTMLSelectElement).value
const rating=(n:number)=>'★'.repeat(n)+'☆'.repeat(3-n)
const group=(html:string)=>'<div class="flex">'+html+'</div>'
const each=(key:string,fn:(i:number)=>void)=>$('panel').querySelectorAll<HTMLButtonElement>('[data-'+key+']').forEach(el=>el.onclick=()=>fn(+el.dataset[key]!))
function refresh(){
  save()
  const image=$('photo') as HTMLImageElement
  if(image.dataset.region!==String(c.map)){
    image.dataset.region=String(c.map)
    if(c.map)image.src=skies[c.map]
    else if(image.dataset.original)image.src=image.dataset.original
  }
  $('location').querySelector('small')!.textContent=equipment(c).name+'  /  '+weather[c.climate]+'  /  '+difficulties[c.difficulty]
  $('location').querySelector('strong')!.textContent=maps[c.map]
}
$('photo').dataset.original=($('photo') as HTMLImageElement).src
refresh()
function settings(back=()=>dialog.close(),inGame=false){
  panel('Settings','Preferences',`
    <label class="row">Slow motion<select id="camera">
    <option value="all">Every hit</option><option value="valuable">Highlights</option><option value="off">Off</option></select></label>
    <p>Highlights follow headshots and bounties worth $1,500 or more. Press Space to skip.</p>
    <div class="wide split"><div>
    ${options('duration','Duration',['Short','Normal','Extended'],c.duration)}
    ${options('angle','Camera angle',['Auto','Tracking','Side','Overhead','Impact'],c.angle)}
    ${options('shake','Camera shake',['Off','Low','High'],c.shake)}
    ${options('gore','Kill effects',['No blood','Blood','Blood and X-ray'],c.gore)}
    ${options('quality','Graphics',['Low','Medium','High','Ultra'],c.quality)}
    </div><div>
    <label class="row">Scope sensitivity<input type="range" min="25" max="200" value="${c.sensitivity}" id="sensitivity"></label>
    <label class="row">Sound volume<input type="range" min="0" max="100" value="${c.muted?0:c.volume}" id="volume"></label>
    <label class="row">Radio chatter<input type="checkbox" id="radio" ${c.radio?'checked':''}></label>
    <label class="row">Target markers<input type="checkbox" id="assist" ${c.assist?'checked':''}></label>
    </div></div>
    ${inGame?'<p>Shadow quality changes next round.</p>':group(action('export','Export save',false)+action('import','Import save',false))+'<input type="file" id="file" accept=".json" hidden><p id="transfer"></p>'}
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
  for(const key of ['duration','angle','shake','quality','gore'] as const)$(key).onchange=()=>{c[key]=value(key);save()}
  $('done').onclick=back
  if(inGame)return
  $('transfer').textContent=storageIssue||'Saves stay in this browser. Export before moving to another browser or website.'
  $('export').onclick=()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([exportSave()],{type:'application/json'}))
    link.download='SniperFlow-v3.json';link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }
  const file=$('file') as HTMLInputElement
  $('import').onclick=()=>file.click()
  file.onchange=async()=>{
    const f=file.files?.[0]
    if(!f)return
    file.value=''
    try{
      if(f.size>100000)throw Error()
      const p=decode(JSON.parse(await f.text()))
      if(!confirm('Replace this profile with '+cash(p.cash)+' and '+p.kills+' marks?'))return
      restore(p);refresh();audioUI();initSound();settings()
      $('transfer').textContent='Save restored.'
    }catch{$('transfer').textContent='Import failed. Check the save file and browser storage. Your profile is unchanged.'}
  }
}
$('settings').onclick=()=>settings()

$('stats').onclick=()=>panel('Statistics','Career  /  '+c.xp.toLocaleString()+' XP',
  '<div class="wide split"><div>'+row('Contracts completed',c.wins+' / '+c.missions)+row('Targets eliminated',c.kills)+row('Shots fired',c.shots)+
  row('Accuracy',accuracy(c))+row('Civilians hit',c.civilians)+row('Best payout',cash(c.best))+row('Total earned',cash(c.total))+
  row('Best streak',c.streak)+row('Headshots',c.headshots)+row('Best Endless wave',c.waves||'—')+row('Range record',c.rangeBest?c.rangeBest+' shots':'—')+'</div><div><small>Location records</small>'+
  maps.map((name,i)=>row(name,cash(c.mapBest[i]))).join('')+row('Daily wins',c.dailies)+row('Perfect missions',c.perfect)+'</div></div>')
$('awards').onclick=()=>{
  const list=awards()
  panel('Achievements',list.filter(x=>x[1]).length+' of '+list.length+' earned','<div class="wide tiles">'+list.map(([name,ok,desc])=>
    '<div class="record '+(ok?'complete':'')+'"><small>'+(ok?'★ Earned':'☆ Locked')+'</small><b>'+name+'</b><p>'+desc+'</p></div>').join('')+'</div>')
}
const face=(i:number)=>'<i class="face" style="background-position:'+i%5*25+'% '+(i<5?0:100)+'%"></i>'
function dossier(i:number){
  return '<div class="dossier">'+face(i)+'<div><small>'+classes[i]+' / '+cash(bounties[i])+'</small><br>'+identities[i]+' “'+aliases[i]+'”<p>'+files[i]+'</p></div></div>'
}
function filesPanel(back:()=>void){
  panel('Dossiers','Black Tide  /  10 persons of interest','<div class="wide split">'+identities.map((_,i)=>dossier(i)).join('')+'</div>'+action('back','Back'),back)
  $('back').onclick=back
}
let loadedTiles=false
function mapTiles(map:number,count=maps.length){
  if(!loadedTiles){
    loadedTiles=true
    // The portable file embeds megabytes per panorama, more than a style variable
    // may hold. Tiles only need a small copy.
    skies.forEach((url,i)=>{
      const image=new Image()
      image.onload=()=>{
        const small=document.createElement('canvas'),width=small.width=640,height=small.height=Math.round(width*image.height/image.width)
        small.getContext('2d')!.drawImage(image,0,0,width,height)
        dialog.style.setProperty('--map'+i,'url('+small.toDataURL('image/jpeg',.82)+')')
      }
      image.src=url
    })
  }
  return '<div class="tiles">'+maps.slice(0,count).map((name,i)=>'<button data-map="'+i+'" class="tile '+(map===i?'selected':'')+'" style="background-image:linear-gradient(0deg,#000d,#1115),var(--map'+i+')"><b>'+name+'</b><small>'+
    (gates[i]>level()?'Level '+gates[i]:i===canyon?'300–600 m':c.ratings.slice(i*5,i*5+5).reduce((a,b)=>a+b,0)+' / 15 ★')+'</small></button>').join('')+'</div>'
}
function campaignPanel(map=Math.floor(Math.max(0,c.ratings.findIndex(x=>!x))/5)){
  const open=gates[map]<=level()
  panel('Campaign','Black Tide  /  '+c.ratings.filter(Boolean).length+' of 30 complete',
    '<div class="wide">'+mapTiles(map,6)+'<small>'+maps[map]+'  /  '+difficulties[campaign[map*5].difficulty]+'</small>'+
    (open?'':'<p>Unlock at level '+gates[map]+'. Free Hunt and daily contracts also earn XP.</p>')+
    campaign.slice(map*5,map*5+5).map((m,j)=>{
      const i=m.index!,earned=c.ratings[i]
      return '<button class="choice" data-mission="'+i+'" '+(!open||j&&!c.ratings[i-1]?'disabled':'')+'><div>'+pad(i+1)+'　'+m.name+
        '<p>'+weather[m.weather]+' • '+objective(m)+'</p></div><span>'+rating(earned)+'　'+(earned?'Best '+cash(c.records[i]):'+'+cash(m.fee))+'</span></button>'
    }).join('')+'<p>Earn stars for completion, protecting civilians and perfect accuracy. Each contract pays its bonus once.</p></div>'+action('files','View dossiers',false))
  each('map',campaignPanel)
  each('mission',i=>brief(campaign[i],()=>campaignPanel(map)))
  $('files').onclick=()=>filesPanel(()=>campaignPanel(map))
}
const rules=[
  'Stationary marks and minimal sway. Scared marks take cover, then return.',
  'Walking patrols, full marker assistance. Marks who panic twice escape.',
  'Faster patrols. Only half the marks have automatic markers.',
  'Fast patrols. Use Tab or scope identification.',
  'Fastest patrols. Scope identification only. Ten rounds maximum.'
]
// Scripted contracts explain themselves. The rest depend on the difficulty.
const conduct=(m:Contract)=>guide[m.mode]??rules[m.difficulty]
function brief(m:Contract,back:()=>void){
  panel(m.name,maps[m.map]+' / '+weather[m.weather],(m.wanted!==undefined?dossier(m.wanted):'')+
    row(modes[m.mode],difficulties[m.difficulty])+'<p>'+objective(m)+'.</p><p>'+conduct(m)+'</p><p>'+forecast[m.weather]+'.</p>'+
    row('First completion',m.daily===c.daily||m.index!==undefined&&c.ratings[m.index]?'Paid':cash(m.fee))+
    action('start','Deploy  /  '+equipment(c).name)+action('back','Back',false),back)
  $('back').onclick=back;$('start').onclick=()=>start(m)
}
let wanted=9
function contracts(map=c.map){
  const m=quick(map,c.mode,c.climate,c.difficulty,wanted),day=daily(),available=gates[map]<=level()
  panel('Contracts','Custom operation  /  Level '+level(),'<div class="wide">'+mapTiles(map)+'<div class="split"><div>'+
    options('mode','Operation',modes,c.mode)+options('climate','Weather',weather,c.climate)+options('difficulty','Difficulty',difficulties,c.difficulty)+
    (named(c.mode)?options('wanted','Mark',identities,wanted):'')+
    '<p>'+objective(m)+'.</p><p>'+conduct(m)+'</p><p>'+forecast[c.climate]+'.</p>'+
    (available?action('start','Deploy  /  '+(100+c.difficulty*20)+'% cash & XP'):row('Locked','Level '+gates[map]))+
    '</div><div class="record"><small>Daily contract  /  '+(day.daily===c.daily?'Paid':cash(day.fee))+'</small><h3>'+maps[day.map]+'  /  '+modes[day.mode]+'</h3><p>'+objective(day)+'. New assignment at midnight UTC.</p>'+
    action('daily','Review daily',false)+action('files','View dossiers',false)+'</div></div></div>')
  each('map',i=>{
    if(gates[i]<=level()){c.map=i;c.climate=defaults[i];refresh()}
    contracts(i)
  })
  for(const key of ['mode','climate','difficulty'] as const)$(key).onchange=()=>{
    c[key]=value(key);c.timed=c.mode===3;refresh();contracts(map)
  }
  if(named(c.mode))$('wanted').onchange=()=>{wanted=value('wanted');contracts(map)}
  $('daily').onclick=()=>brief(day,()=>contracts(map))
  $('files').onclick=()=>filesPanel(()=>contracts(map))
  if(available)$('start').onclick=()=>start(m)
}
$('missions').onclick=()=>campaignPanel()
$('location').onclick=$('contracts').onclick=()=>contracts()

let preview:WebGLRenderer|undefined,model:Rifle|undefined,rotation=1.27
const reflection=new Texture()
function armory(gun=c.gun){
  const k={gun,tiers:c.tiers},spec=equipment(k),price=rifles[gun][1],owned=c.owned.includes(gun)
  const meter=(title:string,n:number)=>'<div>'+title+' '+n+'<progress max="115" value="'+n+'"></progress></div>'
  const scroll=dialog.open?dialog.scrollTop:0
  panel('Armory',cash(c.cash)+' available  /  '+c.owned.length+' of 8 owned',
    '<div class="wide split"><div><div id="display"><small>Drag to rotate</small></div><div id="rack">'+
    rifles.map(([name,price],i)=>'<button data-gun="'+i+'" class="chip '+(i===gun?'selected':'')+'">'+name+'<small>'+
      (i===c.gun?'Equipped':c.owned.includes(i)?'Owned':cash(price))+'</small></button>').join('')+'</div>'+
    group(action('equip',owned?(c.gun===gun?'Equipped':'Equip'):'Buy '+cash(price))+action('range','Test at range',false))+action('distance','Long range practice  /  300–600 m',false)+
    '<p>'+spec.role+'.</p><div class="skills">'+meter('Precision',spec.accuracy)+meter('Speed',spec.rate)+meter('Stability',spec.stability)+'</div>'+
    row(spec.name+'  /  '+c.mastery[gun]+' marks',spec.capacity+' rounds • '+spec.reload.toFixed(2)+'s reload')+
    row('One-shot kill',stopping[spec.power])+row('Muzzle speed',spec.speed+' m/s')+row('Group at 300 m',Math.round(spec.spread*60)+' cm')+
    row('Pierces',spec.pierce<1?'Thin sheet':spec.pierce<3?'Crates and barriers':'Containers and vehicles')+row('Report',spec.noise<.6?'Suppressed':spec.noise>1.5?'Deafening':'Loud')+
    '</div><div><small>Shared upgrades  /  '+c.purchased.reduce((a,b)=>a+b,0)+' of '+upgrades.reduce((sum,u)=>sum+u[2].length-1,0)+'</small>'+
    upgrades.map(([name,desc,values,base,suffix],i)=>{
      const n=c.purchased[i],next=values[n+1],cost=base*(n+1)
      return '<button class="choice" data-up="'+i+'" '+(next===undefined||cost>c.cash?'disabled':'')+'><div>'+name+'　'+n+' / '+(values.length-1)+
        '<p>'+desc+'　'+values[n]+suffix+(next===undefined?'':' → '+next+suffix)+'</p></div><span>'+(next===undefined?'Max':cash(cost))+'</span></button>'
    }).join('')+action('kits','Configure loadouts',false)+'</div></div>')
  dialog.scrollTop=scroll
  const buy=$('equip') as HTMLButtonElement
  buy.disabled=gun===c.gun||!owned&&price>c.cash
  buy.onclick=()=>{
    if(!owned){c.cash-=price;c.owned.push(gun)}
    c.gun=gun;refresh();armory(gun)
  }
  $('kits').onclick=loadouts
  $('range').onclick=()=>start({...quick(2,0,0,0),range:true,goal:10,name:'Practice range'},k)
  $('distance').onclick=()=>start({...quick(canyon,0,0,0),range:true,goal:10,name:'Long range practice'},k)
  each('gun',armory)
  each('up',i=>{
    c.cash-=upgrades[i][3]*(c.purchased[i]+1)
    c.tiers[i]=++c.purchased[i];refresh();armory(gun)
  })
  const box=$('display')
  try{
    preview??=new WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
    const canvas=preview.domElement
    box.prepend(canvas)
    preview.setPixelRatio(Math.min(2,devicePixelRatio))
    preview.setSize(box.clientWidth,180,false)
    model?.dispose();model=new Rifle(reflection,spec)
    const draw=()=>model!.inspect(preview!,rotation)
    canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){rotation+=e.movementX*.015;draw()}}
    draw()
  }catch{box.textContent='3D preview unavailable'}
}
$('armory').onclick=()=>armory()
function loadouts(){
  panel('Loadouts',equipment(c).name+' / Active configuration','<div class="wide split"><div>'+
    upgrades.map(([name,,values,,suffix],i)=>options('tier'+i,name,values.map(v=>v+suffix),c.tiers[i],c.purchased[i])).join('')+'</div><div>'+
    c.slots.map((slot,i)=>'<div class="record"><small>Preset 0'+(i+1)+'</small><b>'+(slot?equipment(slot).name+' • '+equipment(slot).zoom+'× • '+equipment(slot).capacity+' rounds':'Empty')+'</b>'+
      group('<button data-save="'+i+'" class="action">'+(slot?'Replace':'Save')+'</button>'+(slot?'<button data-use="'+i+'" class="action accent">Equip</button>':''))+'</div>').join('')+
    '<p>Changes apply immediately. Each preset stores the rifle and all ten settings.</p>'+action('shop','Armory',false)+'</div></div>')
  upgrades.forEach((_,i)=>$('tier'+i).onchange=()=>{c.tiers[i]=value('tier'+i);refresh()})
  each('save',i=>{c.slots[i]={gun:c.gun,tiers:[...c.tiers]};save();loadouts()})
  each('use',i=>{const slot=c.slots[i]!;c.gun=slot.gun;c.tiers=[...slot.tiers];refresh();loadouts()})
  $('shop').onclick=()=>armory()
}
$('loadouts').onclick=loadouts
let mission:Contract,kit:Kit
function home(){
  game?.stop()
  dialog.close()
  $('home').hidden=false
  $('game').hidden=true
  refresh()
}
function pause(){
  const resume=()=>{dialog.close();game!.resume()}
  panel('Paused',maps[mission.map]+' / '+mission.name,'<p>'+objective(mission)+'. '+(mission.range?rules[mission.difficulty]:conduct(mission)+' '+forecast[mission.weather]+'.')+'</p>'+
    (game!.clues.length?'<ul>'+game!.clues.map(c=>'<li>'+c+'</li>').join('')+'</ul>':'')+
    '<p>Right-click or press Q to toggle the scope. Esc leaves the scope first. Hold over a person to identify them. Scroll to zoom, hold Shift to steady, F to tag, left-click to fire, R to reload and V to replay. On Recruit, orange helmets indicate civilians. At other levels they dress for the place, so scan before you fire.</p>'+
    '<p>Loud shots, near misses and bodies scare people. Head, neck and vital hits kill. Other hits leave a wounded mark who limps away and may bleed out for half the bounty.</p>'+
    (mission.map===canyon?'<p>At this range rounds drop and drift. Scan a mark for the dial setting, turn the scope with the arrow keys, and aim ahead of anyone moving. Press 0 to return to zero.</p>':'')+
    action('resume','Resume')+(mission.mode===6?action('bank','Bank hunt',false):'')+action('options','Settings',false)+action('exit','Abandon mission',false),resume)
  $('resume').onclick=resume
  if(mission.mode===6)$('bank').onclick=()=>game!.bank()
  $('options').onclick=()=>settings(pause,true)
  $('exit').onclick=home
}
function finish(r:Result){
  const before=level(),{payout,xp,bonus}=settle(c,mission,r)
  save()
  const next=mission.index===undefined?undefined:campaign[mission.index+1]
  function report(){
    const advance=r.won&&next&&gates[next.map]<=level()
    panel(r.reason,mission.name+' / '+clock(r.time)+' / '+rating(stars(r)),
      row(mission.range?'Plates':'Marks',r.kills)+row('Accuracy',accuracy(r))+
      (mission.range?row('Practice',r.shots+' shots'):row('Best streak',r.streak)+row('Headshots',r.headshots)+row('Civilians hit',r.civilians)+
        (mission.mode>=scripted&&r.wrong?row('Wrong people shot',r.wrong):'')+(r.escaped.length?row('Escaped',r.escaped.length):'')+(mission.mode===6?row('Waves',r.wave)+(r.won?'':'<p>The hunt ended before you banked it. Half the payout was lost.</p>'):'')+
        (bonus?row('First clear bonus',cash(bonus)):'')+row('Payout',cash(payout)+'  /  +'+xp+' XP')+
        (before!==level()?row('Level up',level()):''))+
      (advance?action('next','Next  /  '+next!.name):'')+group(action('again','Play again',!advance)+(game!.canReplay?action('replay','Replay shot',false):''))+
      action('exit',mission.range?'Back to armory':'Main menu',false),home)
    if(advance)$('next').onclick=()=>brief(next!,report)
    $('again').onclick=()=>start(mission,kit)
    if(game!.canReplay)$('replay').onclick=()=>{dialog.close();game!.replay(report)}
    $('exit').onclick=()=>{home();if(mission.range)armory(kit.gun)}
  }
  report()
}
let starting=false
async function start(m=quick(c.map,0,c.climate,c.difficulty),loadout:Kit={gun:c.gun,tiers:[...c.tiers]}){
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
    mission=m;kit=loadout
    game.start(m,kit)
  }catch(e){
    console.error(e);home()
    panel('Unable to launch','Graphics','<p>Enable hardware acceleration and WebGL 2 in a desktop browser, then reload the game.</p>')
  }finally{starting=false;$('play').removeAttribute('aria-busy')}
}
$('play').onclick=()=>start()
document.addEventListener('click',e=>{if((e.target as Element).closest('button')){initSound();sound('click')}},true)
const nav=Array.from(document.querySelectorAll('nav button')) as HTMLButtonElement[]
window.addEventListener('keydown',e=>{
  if(starting||dialog.open||$('home').hidden||e.repeat)return
  const i=nav.indexOf(document.activeElement as HTMLButtonElement)
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    nav[(i<0?(e.key==='ArrowUp'?nav.length-1:0):i+(e.key==='ArrowUp'?nav.length-1:1))%nav.length].focus()
  }else if(e.key==='Enter'&&!(document.activeElement instanceof HTMLButtonElement)){
    e.preventDefault();start()
  }
})
