import {WebGLRenderer,Texture} from 'three'
import {Rifle} from './rifle'
import {type Contract,type Kit,campaign,maps,skies,gates,weather,defaults,difficulties,modes,identities,classes,aliases,files,bounties,upgrades,equipment,rifles,stopping,canyon,objective,named,guide,forecast,scripted,quick,daily,rescue,offered} from './content'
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
const sections:[string,string,()=>void][]=[
  ['missions','Campaign',()=>campaignPanel()],['contracts','Contracts',()=>contracts()],['armory','Armory',()=>armory()],['loadouts','Loadouts',()=>loadouts()],
  ['awards','Achievements',()=>achievements()],['stats','Statistics',()=>statistics()],['settings','Settings',()=>settings()]
]
// A panel is a small window, or a full screen with a location behind it. A screen
// that belongs to a menu section also shows the tabs that lead to the others.
function panel(title:string,label:string,html:string,back=()=>dialog.close(),screen?:{tab?:string,map:number}){
  dismiss=back
  const root=$('panel'),before=document.activeElement as HTMLElement|null,same=dialog.open&&root.dataset.title===title
  const [key,held]=before&&root.contains(before)?Object.entries(before.dataset)[0]??[]:[]
  const focus=same&&before&&root.contains(before)?before.id?'#'+before.id:key?'[data-'+key+'="'+held+'"]':'':''
  const scrolled=same?[...root.querySelectorAll('.scroll')].map(el=>el.scrollTop):[]
  dialog.classList.toggle('screen',!!screen)
  if(screen){
    const scene=$('scene') as HTMLImageElement
    if(scene.dataset.region!==String(screen.map)){scene.dataset.region=String(screen.map);scene.src=skies[screen.map]}
  }
  root.dataset.title=title
  const close='<button class="square" id="close" aria-label="Close" title="Close (Esc)"></button>'
  const heading='<div class="heading"><h2 '+(screen?.tab?'':'tabindex="-1" autofocus')+'>'+title+'</h2><p>'+label+'</p></div>'
  root.innerHTML=screen?'<div class="bar">'+(screen.tab?'<div class="tabs">'+sections.map(([id,name])=>
      '<button data-tab="'+id+'" '+(id===screen.tab?'aria-current="page" autofocus':'')+'>'+name+'</button>').join('')+'</div>':'<span></span>')+
    '<b class="funds">'+cash(c.cash)+'</b>'+close+'</div>'+heading+html:heading+close+html
  $('close').append(createElement(X))
  $('close').onclick=back
  root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(el=>el.onclick=sections.find(s=>s[0]===el.dataset.tab)![2])
  if(!dialog.open)dialog.showModal()
  if(focus)root.querySelector<HTMLElement>(focus)?.focus({preventScroll:true})
  else if(!same)root.querySelector<HTMLElement>('[autofocus]')?.focus({preventScroll:true})
  if(!same)dialog.scrollTop=0
  root.querySelectorAll('.scroll').forEach((el,i)=>el.scrollTop=scrolled[i]??0)
}
dialog.onkeydown=e=>{
  const at=sections.findIndex(s=>s[0]===(document.activeElement as HTMLElement)?.dataset.tab),step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0
  if(at<0||!step)return
  e.preventDefault();sections[(at+step+sections.length)%sections.length][2]()
}
dialog.oncancel=e=>{e.preventDefault();dismiss()}
dialog.onclick=e=>{if(e.target===dialog&&!dialog.classList.contains('screen'))dismiss()}
const action=(id:string,title:string,primary=true)=>'<button class="action '+(primary?'accent':'')+'" id="'+id+'">'+title+'</button>'
const row=(k:string,v:string|number)=>'<div class="row">'+k+'<b>'+v+'</b></div>'
// A scale marked like the reticle, filled up to a percentage.
const mil=(percent:number,kind='')=>'<span class="mil '+kind+'" style="--v:'+Math.max(0,Math.min(100,percent)).toFixed(1)+'%"></span>'
const pips=(n:number,total:number)=>'<span class="pips">'+Array.from({length:total},(_,i)=>'<i '+(i<n?'class="on"':'')+'></i>').join('')+'</span>'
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
  }catch{panel('Fullscreen','Your browser did not allow it from here.','<p>Press F11 to use your browser&#39;s fullscreen mode.</p>')}
}
document.onfullscreenchange=()=>{
  $('full').replaceChildren(createElement(document.fullscreenElement?Minimize:Maximize))
  $('full').title=document.fullscreenElement?'Exit fullscreen':'Fullscreen'
  $('full').setAttribute('aria-label',$('full').title)
}

const options=(id:string,title:string,list:readonly (string|number)[],n:number,limit=list.length-1)=>
  '<label class="row">'+title+'<select id="'+id+'">'+list.map((name,i)=>'<option value="'+i+'" '+(n===i?'selected ':'')+(i>limit?'disabled':'')+'>'+name+'</option>').join('')+'</select></label>'
const value=(id:string)=>+($(id) as HTMLSelectElement).value
const rating=(n:number)=>'<span class="stars" role="img" aria-label="'+n+' of 3 stars">'+'★'.repeat(n)+'<i>'+'★'.repeat(3-n)+'</i></span>'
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
  const note=(id:string,text:string)=>$(id).querySelector('em')!.textContent=text
  note('missions',c.ratings.filter(Boolean).length+' / 30')
  note('contracts',daily().daily===c.daily?'':'Daily ready')
  note('armory',upgrades.some((u,i)=>c.purchased[i]<u[2].length-1&&u[3]*(c.purchased[i]+1)<=c.cash)?'Upgrade available':'')
}
$('photo').dataset.original=($('photo') as HTMLImageElement).src
refresh()
function settings(back=()=>dialog.close(),inGame=false){
  const toggle=(id:string,title:string,on:boolean,desc:string)=>'<label class="row"><span>'+title+'<small>'+desc+'</small></span><input type="checkbox" class="switch" id="'+id+'" '+(on?'checked':'')+'></label>'
  const slide=(id:string,title:string,min:number,max:number,n:number)=>'<label class="row"><span>'+title+'</span><output id="'+id+'-value">'+n+'%</output><input type="range" min="'+min+'" max="'+max+'" value="'+n+'" id="'+id+'"></label>'
  panel('Settings',inGame?'Changes apply when you resume.':'Changes save as you make them.','<div class="wide cols settings scroll"><section><h3>Aiming and sound</h3>'+
    slide('sensitivity','Scope sensitivity',25,200,c.sensitivity)+slide('volume','Sound volume',0,100,c.muted?0:c.volume)+
    toggle('radio','Radio chatter',c.radio,'Dispatch calls during a contract')+toggle('assist','Target markers',c.assist,'Diamonds above marks, up to Professional')+
    '</section><section><h3>Kill camera</h3>'+
    '<label class="row"><span>Slow motion<small>Highlights are headshots and bounties of $1,500 or more</small></span><select id="camera"><option value="all">Every hit</option><option value="valuable">Highlights</option><option value="off">Off</option></select></label>'+
    options('duration','Duration',['Short','Normal','Extended'],c.duration)+options('angle','Camera angle',['Auto','Tracking','Side','Overhead','Impact'],c.angle)+
    options('shake','Camera shake',['Off','Low','High'],c.shake)+'</section><section><h3>Picture</h3>'+
    options('quality','Graphics',['Low','Medium','High','Ultra'],c.quality)+options('gore','Kill effects',['No blood','Blood','Blood and X-ray'],c.gore)+
    (inGame?'<p>Shadow quality changes next round.</p>':'<h3>Your save</h3>'+group(action('export','Export save',false)+action('import','Import save',false))+'<input type="file" id="file" accept=".json" hidden><p id="transfer"></p>')+
    '</section></div><div class="foot">'+action('done','Done')+'</div>',back,inGame?undefined:{tab:'settings',map:c.map})
  const camera=$('camera') as HTMLSelectElement
  camera.value=c.camera
  camera.onchange=()=>{c.camera=camera.value;save()}
  $('radio').onchange=()=>{c.radio=($('radio') as HTMLInputElement).checked;radio(false);save()}
  $('assist').onchange=()=>{c.assist=($('assist') as HTMLInputElement).checked;save()}
  for(const key of ['volume','sensitivity'] as const){
    const range=$(key) as HTMLInputElement
    range.oninput=()=>{
      c[key]=+range.value
      $(key+'-value').textContent=range.value+'%'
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
function statistics(){
  const best=Math.max(1,...c.mapBest),most=Math.max(1,...c.mastery)
  const figure=(n:string|number,what:string)=>'<div><b>'+n+'</b>'+what+'</div>'
  const scale=(name:string,percent:number,text:string|number)=>'<div class="scale"><span>'+name+'</span>'+mil(percent)+'<b>'+text+'</b></div>'
  panel('Statistics',level()===50?'Top level reached':(500-c.xp%500)+' XP to level '+(level()+1),
    '<div class="figures">'+figure(c.kills,'marks')+figure(accuracy(c),'accuracy')+figure(c.wins+' / '+c.missions,'contracts won')+figure(cash(c.total),'earned')+'</div>'+
    '<div class="wide cols thirds scroll"><section><h3>Shooting</h3>'+row('Shots fired',c.shots)+row('Headshots',c.headshots)+row('Best streak',c.streak)+row('Civilians hit',c.civilians)+
    row('Perfect missions',c.perfect)+row('Range record',c.rangeBest?c.rangeBest+' shots':'None yet')+row('Best payout',cash(c.best))+row('Best Endless wave',c.waves||'None yet')+row('Daily contracts',c.dailies)+
    '</section><section><h3>Best payout by location</h3>'+maps.map((name,i)=>scale(name,c.mapBest[i]/best*100,cash(c.mapBest[i]))).join('')+
    '</section><section><h3>Marks by rifle</h3>'+rifles.map(([name],i)=>scale(name,c.mastery[i]/most*100,c.mastery[i])).join('')+'</section></div>',undefined,{tab:'stats',map:c.map})
}
function achievements(){
  const list=awards(),ladders:[string,number,number][]=[['Marks confirmed',0,6],['Campaign contracts cleared',6,13],['Level reached',13,18]]
  const now=[c.kills,c.ratings.filter(Boolean).length,level()]
  panel('Achievements',list.filter(x=>x.done).length+' of '+list.length+' earned','<div class="wide scroll">'+
    ladders.map(([title,from,to],k)=>'<section class="ladder"><h3>'+title+' <b>'+now[k]+'</b></h3><div>'+list.slice(from,to).map((x,i,all)=>{
      const start=i?all[i-1].goal:0
      return '<div class="step '+(x.done?'done':'')+'" title="'+x.desc+'">'+mil((now[k]-start)/(x.goal-start)*100,'gold')+'<b>'+x.goal+'</b>'+(k===2?' '+x.name:'')+'</div>'
    }).join('')+'</div></section>').join('')+
    '<div class="medals">'+list.slice(18).map(x=>'<div class="'+(x.done?'done':'')+'"><b>'+x.name+'</b><p>'+x.desc+'</p><span>'+(x.done?'★ Earned':x.goal>1?x.value+' / '+x.goal:'Not yet')+'</span></div>').join('')+'</div></div>',undefined,{tab:'awards',map:c.map})
}
$('settings').onclick=()=>settings()
$('stats').onclick=statistics
$('awards').onclick=achievements
const face=(i:number)=>'<i class="face" style="background-position:'+i%5*25+'% '+(i<5?0:100)+'%"></i>'
function dossier(i:number){
  return '<div class="dossier">'+face(i)+'<div><b>'+identities[i]+' “'+aliases[i]+'”</b><span>'+classes[i]+', '+cash(bounties[i])+'</span><p>'+files[i]+'</p></div></div>'
}
function filesPanel(back:()=>void){
  panel('Dossiers','The ten people behind the Black Tide network','<div class="wide files scroll">'+identities.map((_,i)=>dossier(i)).join('')+'</div><div class="foot">'+action('back','Back',false)+'</div>',back,{map:c.map})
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
  return '<div class="places scroll">'+maps.slice(0,count).map((name,i)=>{
    const locked=gates[i]>level()
    return '<button data-map="'+i+'" class="place '+(map===i?'selected ':'')+(locked?'locked':'')+'"><i style="background-image:var(--map'+i+')"></i><span><b>'+name+'</b>'+
      (locked?'Opens at level '+gates[i]:i===canyon?'300–600 m range':c.ratings.slice(i*5,i*5+5).reduce((a,b)=>a+b,0)+' / 15 ★')+'</span></button>'
  }).join('')+'</div>'
}
// What the player needs to know before deploying.
function briefing(m:Contract){
  const paid=m.daily?m.daily===c.daily:m.index!==undefined&&!!c.ratings[m.index]
  return (m.wanted!==undefined?dossier(m.wanted):'')+'<p class="lead">'+objective(m)+'.</p><p>'+conduct(m)+'</p><p>'+forecast[m.weather]+'.</p>'+
    (m.name===modes[m.mode]?'':row('Operation',modes[m.mode]))+row('Difficulty',difficulties[m.difficulty])+row('Weather',weather[m.weather])+(m.fee?row('First completion',paid?'Paid':cash(m.fee)):'')+row('Cash and XP',100+m.difficulty*20+'%')
}
function campaignPanel(map=Math.floor(Math.max(0,c.ratings.findIndex(x=>!x))/5),pick?:number){
  const list=campaign.slice(map*5,map*5+5),open=gates[map]<=level(),ready=(i:number)=>open&&(i%5===0||!!c.ratings[i-1])
  const chosen=campaign[pick??list.find(m=>!c.ratings[m.index!])?.index??map*5],able=ready(chosen.index!)
  panel('Campaign',c.ratings.filter(Boolean).length+' of 30 contracts complete',
    '<div class="wide cols missions">'+mapTiles(map,6)+'<section class="scroll"><h3>'+maps[map]+'</h3>'+
    list.map(m=>{
      const i=m.index!,earned=c.ratings[i]
      return '<button class="choice '+(i===chosen.index?'selected ':'')+(ready(i)?'':'locked')+'" data-mission="'+i+'"><b class="number">'+(i+1)+'</b><div><b>'+m.name+'</b><p>'+objective(m)+'</p></div><span>'+
        rating(earned)+'<b>'+(earned?'Best '+cash(c.records[i]):cash(m.fee))+'</b></span></button>'
    }).join('')+'<p>Stars are for finishing, sparing civilians and never missing. '+(open?'':'Free Hunt and daily contracts also earn XP.')+'</p></section>'+
    '<section class="brief"><div class="scroll"><h3>'+chosen.name+'</h3>'+briefing(chosen)+'</div>'+
    (able?action('start','Deploy with '+equipment(c).name):'<p class="notice">'+(open?'Complete '+campaign[chosen.index!-1].name+' first.':maps[map]+' opens at level '+gates[map]+'.')+'</p>')+action('files','View dossiers',false)+'</section></div>',undefined,{tab:'missions',map})
  each('map',i=>campaignPanel(i))
  each('mission',i=>campaignPanel(map,i))
  $('files').onclick=()=>filesPanel(()=>campaignPanel(map,chosen.index))
  if(able)$('start').onclick=()=>start(chosen)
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
  panel(m.name,maps[m.map],'<section class="brief alone"><div class="scroll">'+briefing(m)+'</div>'+action('start','Deploy with '+equipment(c).name)+action('back','Back',false)+'</section>',back,{map:m.map})
  $('back').onclick=back;$('start').onclick=()=>start(m)
}
let wanted=9
function contracts(map=c.map){
  const m=quick(map,c.mode,c.climate,c.difficulty,wanted),day=daily(),available=gates[map]<=level()&&offered(map,c.mode)
  panel('Contracts','Set up your own, or take the daily.','<div class="wide cols missions">'+mapTiles(map)+'<section class="scroll"><h3>'+maps[map]+'</h3>'+
    options('mode','Operation',modes,c.mode)+(named(c.mode)?options('wanted','Mark',identities,wanted):'')+
    options('climate','Weather',weather,c.climate)+options('difficulty','Difficulty',difficulties,c.difficulty)+
    '<div class="daily"><h3>Daily contract <b>'+(day.daily===c.daily?'Paid':cash(day.fee))+'</b></h3><p>'+modes[day.mode]+' at '+maps[day.map]+'. '+objective(day)+'. A new one arrives at midnight UTC.</p>'+action('daily','Review daily',false)+'</div></section>'+
    '<section class="brief"><div class="scroll"><h3>'+modes[c.mode]+'</h3>'+briefing(m)+'</div>'+
    (available?action('start','Deploy with '+equipment(c).name):'<p class="notice">'+(gates[map]<=level()?modes[c.mode]+' is not offered at '+maps[map]+'. Choose another location.':maps[map]+' opens at level '+gates[map]+'.')+'</p>')+action('files','View dossiers',false)+'</section></div>',undefined,{tab:'contracts',map})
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
  const k={gun,tiers:c.tiers},spec=equipment(k),held=equipment({gun:c.gun,tiers:c.tiers}),price=rifles[gun][1],owned=c.owned.includes(gun)
  const meter=(title:string,n:number,now:number)=>'<div class="scale"><span>'+title+'</span>'+mil(n/115*100)+'<b>'+n+(n===now?'':'<i class="'+(n>now?'up':'down')+'">'+(n>now?'+':'−')+Math.abs(n-now)+'</i>')+'</b></div>'
  panel('Armory',c.owned.length+' of 8 rifles owned','<div class="wide cols armory"><div id="rack" class="scroll">'+
    rifles.map(([name,price],i)=>'<button data-gun="'+i+'" class="chip '+(i===gun?'selected ':'')+(c.owned.includes(i)?'':'locked')+'"><b>'+name+'</b><span>'+
      (i===c.gun?'Equipped':c.owned.includes(i)?'Owned':cash(price))+'</span></button>').join('')+'</div>'+
    '<section class="bench"><div id="display"><small>Drag to rotate</small></div><div class="scroll"><h3>'+spec.name+'</h3><p>'+spec.role+'.</p>'+
    meter('Precision',spec.accuracy,held.accuracy)+meter('Speed',spec.rate,held.rate)+meter('Stability',spec.stability,held.stability)+
    '<div class="specs">'+row('One-shot kill',stopping[spec.power])+row('Magazine',spec.capacity+' rounds')+row('Reload',spec.reload.toFixed(2)+' s')+row('Muzzle speed',spec.speed+' m/s')+
    row('Group at 300 m',Math.round(spec.spread*60)+' cm')+row('Pierces',spec.pierce<1?'Thin sheet':spec.pierce<3?'Crates and barriers':'Containers and vehicles')+
    row('Report',spec.noise<.6?'Suppressed':spec.noise>1.5?'Deafening':'Loud')+row('Marks so far',c.mastery[gun])+'</div></div>'+
    group(action('equip',owned?(c.gun===gun?'Equipped':'Equip'):'Buy for '+cash(price))+action('range','Test at range',false)+action('distance','Long range test',false))+
    '</section><section class="upgrades"><h3>Upgrades for every rifle <b>'+c.purchased.reduce((a,b)=>a+b,0)+' / '+upgrades.reduce((sum,u)=>sum+u[2].length-1,0)+'</b></h3><div class="scroll">'+
    upgrades.map(([name,desc,values,base,suffix],i)=>{
      const n=c.purchased[i],next=values[n+1],cost=base*(n+1),full=next===undefined
      return '<button class="choice" data-up="'+i+'" '+(full||cost>c.cash?'disabled':'')+'><div><b>'+name+'</b> '+pips(n,values.length-1)+'<small>'+n+' / '+(values.length-1)+'</small>'+
        '<p>'+desc+' '+values[n]+suffix+(full?'':' → '+next+suffix)+'</p></div><span><b>'+(full?'Complete':cash(cost))+'</b></span></button>'
    }).join('')+'</div>'+action('kits','Set up loadouts',false)+'</section></div>',undefined,{tab:'armory',map:c.map})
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
    preview.setSize(box.clientWidth,box.clientHeight,false)
    model?.dispose();model=new Rifle(reflection,spec)
    const draw=()=>model!.inspect(preview!,rotation)
    canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){rotation+=e.movementX*.015;draw()}}
    draw()
  }catch{box.textContent='3D preview unavailable'}
}
$('armory').onclick=()=>armory()
function loadouts(){
  const about=(k:Kit)=>{const e=equipment(k);return e.zoom+'× zoom, '+e.capacity+' rounds, '+e.reload.toFixed(2)+' s reload'}
  panel('Loadouts','Save up to three setups and switch between them.','<div class="wide cols kits"><section class="scroll"><h3>'+equipment(c).name+', equipped now</h3><div class="split">'+
    upgrades.map(([name,,values,,suffix],i)=>options('tier'+i,name,values.map(v=>v+suffix),c.tiers[i],c.purchased[i])).join('')+'</div><p>Changes apply straight away. Buy more settings in the armory.</p>'+action('shop','Go to armory',false)+
    '</section><section class="scroll">'+c.slots.map((slot,i)=>'<div class="slot"><h3>Preset '+(i+1)+'</h3><b>'+(slot?equipment(slot).name:'Empty')+'</b><p>'+(slot?about(slot):'Save the rifle and settings you have equipped now.')+'</p>'+
      group((slot?'<button data-use="'+i+'" class="action accent">Equip</button>':'')+'<button data-save="'+i+'" class="action">'+(slot?'Replace':'Save here')+'</button>')+'</div>').join('')+'</section></div>',undefined,{tab:'loadouts',map:c.map})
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
  const keys=(list:[string,string][])=>'<dl>'+list.map(([k,what])=>'<dt>'+k.split(' ').map(x=>'<kbd>'+x+'</kbd>').join(' ')+'</dt><dd>'+what+'</dd>').join('')+'</dl>'
  panel('Paused',mission.name+' at '+maps[mission.map],'<div class="wide cols paused"><section><p class="lead">'+objective(mission)+'.</p>'+
    (game!.clues.length?'<ul>'+game!.clues.map(c=>'<li>'+c+'</li>').join('')+'</ul>':'')+
    '<p>'+(mission.range?rules[mission.difficulty]:conduct(mission)+' '+forecast[mission.weather]+'.')+'</p>'+
    action('resume','Resume')+(mission.mode===6?action('bank','Bank hunt',false):'')+action('options','Settings',false)+action('exit','Abandon mission',false)+
    '</section><section><h3>Controls</h3>'+keys([['Right-click Q','Scope in and out'],['Left-click','Fire'],['Shift','Hold to steady'],['Wheel','Zoom'],['R','Reload'],['F','Tag a person'],
      ...(mission.difficulty<4?[['Tab','Hold to show bounties'] as [string,string]]:[]),['V','Replay the last shot'],['Esc','Leave the scope, then pause'],
      ...(mission.map===canyon?[['↑ ↓ ← →','Dial the scope'],['0','Dial back to zero']] as [string,string][]:[])])+
    '<h3>Worth knowing</h3><p>Rest the scope on a person to identify them. '+(mission.difficulty?'Civilians dress for the place, so check before you fire.':'Civilians wear orange helmets on Recruit.')+'</p>'+
    '<p>Head, neck and vital hits kill. A wounded mark limps away and may bleed out for half the bounty. Loud shots, near misses and bodies scare people.</p>'+
    (mission.map===canyon?'<p>Rounds drop and drift at this range. Scan a mark for the dial setting, and aim ahead of anyone moving.</p>':'')+'</section></div>',resume)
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
    const star=(ok:boolean,what:string)=>'<div class="'+(ok?'won':'')+'"><i>★</i>'+what+'</div>'
    const xpNow=level()===50?100:c.xp%500/5
    panel(r.reason,mission.name+' at '+maps[mission.map]+', '+clock(r.time),'<div class="wide cols debrief"><section>'+
      (mission.range?'':'<div class="verdict">'+star(r.won,'Finished')+star(r.won&&!r.civilians,'No civilians hit')+star(r.won&&r.shots===r.kills,'Never missed')+'</div>')+
      row(mission.range?'Plates':'Marks',r.kills)+row('Accuracy',accuracy(r))+(mission.range?row('Practice',r.shots+' shots'):row('Best streak',r.streak)+row('Headshots',r.headshots)+row('Civilians hit',r.civilians)+
        (mission.mode>=scripted&&r.wrong?row('Wrong people shot',r.wrong):'')+(r.escaped.length?row('Escaped',r.escaped.length):'')+(mission.mode===6?row('Waves',r.wave)+(r.won?'':'<p>The hunt ended before you banked it. Half the payout was lost.</p>'):''))+
      '</section><section>'+(mission.range?'<p class="lead">Practice pays nothing and costs nothing.</p>':'<h3>Payout</h3><strong class="sum">'+cash(payout)+'</strong>'+(bonus?row('Includes first clear bonus',cash(bonus)):'')+
        '<div class="rank"><h3>Level '+level()+(before!==level()?' <b>Level up</b>':'')+'</h3>'+mil(xpNow,'gold')+'<p>+'+xp+' XP'+(level()<50?', '+(500-c.xp%500)+' to the next level':'')+'</p></div>')+
      (advance?action('next','Next: '+next!.name):'')+group(action('again','Play again',!advance)+(game!.canReplay?action('replay','Replay shot',false):''))+
      action('exit',mission.range?'Back to armory':'Main menu',false)+'</section></div>',home)
    if(advance)$('next').onclick=()=>brief(next!,report)
    $('again').onclick=()=>start(mission,kit)
    if(game!.canReplay)$('replay').onclick=()=>{dialog.close();game!.replay(report)}
    $('exit').onclick=()=>{home();if(mission.range)armory(kit.gun)}
  }
  report()
}
const tips=(m:Contract)=>[
  'Rest the scope on a person to identify them before you fire.',
  'Head, neck and vital hits kill. Anything else leaves a wounded mark who limps away.',
  'Hold Shift to steady the scope. Your breath runs out, so let it go between shots.',
  'Loud shots, near misses and bodies scare people. Pick marks who stand alone.',
  'Press V to watch your last shot again.',
  ...(m.difficulty<4&&m.mode<scripted?['Hold Tab to see who is worth the most.']:[]),
  ...(m.weather===5?['Fire during thunder and nobody hears you.']:[]),
  ...(m.map===canyon?['Rounds drop and drift at this range. Scan a mark for the dial setting.']:[]),
  ...(m.mode===rescue?['A gunman who is only wounded shoots the hostage. Wait for the head.']:[]),
  ...(m.mode>=scripted?['Press F to tag someone, so you can follow them through the crowd.']:[])
]
// Shows the mission while it loads. Returns a function that moves the scale along
// and waits until the browser has drawn it.
function loading(m:Contract,first:boolean){
  const root=$('loading'),set=(id:string,text:string)=>{$(id).textContent=text},list=tips(m)
  ;(root.querySelector('img') as HTMLImageElement).src=skies[m.map]
  set('where',maps[m.map]+', '+weather[m.weather].toLowerCase())
  root.querySelector('h2')!.textContent=m.name
  set('goal',objective(m)+'.')
  set('tip',first?'The first mission takes longest to load.':list[Math.floor(Math.random()*list.length)])
  root.className='';root.style.setProperty('--at','0%');root.hidden=false
  return (done:number,doing='',seconds=.5)=>{
    const at=Math.round(done*100)
    root.style.setProperty('--at',at+'%');root.style.setProperty('--pace',seconds+'s')
    $('load').ariaValueNow=String(at)
    if(doing)set('doing',doing)
    // A hidden tab draws nothing, so do not wait for it for long.
    return new Promise<void>(next=>{const late=setTimeout(next,100);requestAnimationFrame(()=>setTimeout(()=>{clearTimeout(late);next()}))})
  }
}
let starting=false
async function start(m=quick(c.map,0,c.climate,c.difficulty),loadout:Kit={gun:c.gun,tiers:[...c.tiers]}){
  if(starting)return
  starting=true
  dialog.close()
  initSound()
  const first=!game,step=loading(m,first)
  $('home').hidden=$('game').hidden=true
  try{
    if(!game){
      await step(.07,'Bringing in the people')
      const people=await loadPeople()
      await step(.2,undefined,1)
      game=new Game(pause,finish,people)
    }
    mission=m;kit=loadout
    await game.start(m,kit,(done,doing,seconds)=>step(first?.2+done*.8:done,doing,seconds))
    $('game').hidden=false
    $('loading').className='done'
  }catch(e){
    console.error(e);home()
    $('loading').hidden=true
    panel('Unable to launch','The graphics could not start.','<p>Enable hardware acceleration and WebGL 2 in a desktop browser, then reload the game.</p>')
  }finally{starting=false}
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
