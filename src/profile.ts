import {type Result,type Kit,type Contract,upgrades,rankFor,stars} from './content'
export type {Result} from './content'
export const $=(id:string)=>document.getElementById(id)!
export const cash=(n:number)=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US')
export const pad=(n:number)=>String(n).padStart(2,'0')
export const clock=(s:number)=>pad(Math.floor(s/60))+':'+pad(Math.floor(s%60))
export const accuracy=(r:Pick<Result,'shots'|'kills'>)=>Math.round(r.kills/Math.max(1,r.shots)*100)+'%'
const zeros=(n:number)=>Array<number>(n).fill(0)
function fresh(){
  return {
    cash:0,total:0,best:0,kills:0,shots:0,missions:0,wins:0,civilians:0,
    timed:false,camera:'valuable',volume:60,muted:false,sensitivity:100,assist:true,radio:true,
    version:3,xp:0,gun:0,owned:[0],tiers:zeros(10),purchased:zeros(10),slots:[null,null,null] as (Kit|null)[],
    daily:'',ratings:zeros(30),records:zeros(30),mapBest:zeros(7),modes:zeros(11),mastery:zeros(8),
    perfect:0,moving:0,far:0,streak:0,broken:0,dailies:0,rangeBest:0,expert:0,headshots:0,waves:0,
    map:0,difficulty:1,climate:1,mode:0,angle:0,duration:1,shake:1,quality:2,gore:2
  }
}
type Profile=ReturnType<typeof fresh>
const bounded=(x:unknown,max=Number.MAX_SAFE_INTEGER)=>typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<=max
const fail=()=>{throw Error('Invalid save data')}
export function decode(input:unknown):Profile{
  if(!input||typeof input!=='object')return fail()
  const src=input as Record<string,unknown>,p=fresh()
  if(src.version!==3&&(!Array.isArray(src.gear)||src.version!==undefined))return fail()
  for(const key of ['cash','total','kills','shots','missions','wins','civilians','best'])if(!bounded(src[key]))return fail()
  const limits:Record<string,number>={volume:100,sensitivity:200,gun:7,map:6,difficulty:4,climate:5,mode:10,angle:4,duration:2,shake:2,quality:3,gore:2}
  for(const key of Object.keys(p) as (keyof Profile)[]){
    const base=p[key]
    let value=src[key]
    // Older saves hold fewer locations and contract types.
    if(Array.isArray(value)&&(key==='mapBest'&&value.length===6||key==='modes'&&value.length===7))
      value=[...value,...zeros((base as number[]).length-value.length)]
    if(value===undefined||key==='slots')continue
    if(typeof base==='number'&&!bounded(value,limits[key]))return fail()
    if(typeof base==='boolean'&&typeof value!=='boolean')return fail()
    if(key==='camera'&&!['all','valuable','off'].includes(value as string))return fail()
    if(key==='daily'&&value!==''&&!/^\d{4}-\d{2}-\d{2}$/.test(String(value)))return fail()
    if(Array.isArray(base)&&(!Array.isArray(value)||key!=='owned'&&value.length!==base.length||
      !value.every((n,i)=>bounded(n,key==='owned'?7:key==='ratings'?3:key==='purchased'||key==='tiers'?upgrades[i][2].length-1:undefined))))return fail()
    if(typeof value!==typeof base)return fail()
    Object.assign(p,{[key]:value})
  }
  if(src.version!==3){
    p.xp=p.kills*50;p.mode=p.timed?3:0
    for(const [i,key] of ['optic','stock','mag','bolt'].entries())
      if((src.gear as string[]).includes(key))p.tiers[i]=p.purchased[i]=1
  }
  const validKit=(k:Kit)=>k&&p.owned.includes(k.gun)&&Array.isArray(k.tiers)&&k.tiers.length===10&&k.tiers.every((v,i)=>bounded(v,p.purchased[i]))
  if(!validKit(p)||!p.owned.includes(0)||new Set(p.owned).size!==p.owned.length)return fail()
  if(src.slots!==undefined){
    if(!Array.isArray(src.slots)||src.slots.length!==3||!src.slots.every(k=>k===null||validKit(k)))return fail()
    p.slots=src.slots.map(k=>k?{gun:k.gun,tiers:k.tiers}:null)
  }
  return p
}
const key='sniperflow.v3'
export const career=fresh()
export let storageIssue=''
try{
  const raw=localStorage.getItem(key)??localStorage.getItem('sniperflow.v1')
  if(raw)Object.assign(career,decode(JSON.parse(raw)))
}catch{storageIssue='Could not read the previous save. Autosave is paused. Export a backup before importing.'}
export const level=()=>Math.min(50,1+Math.floor(career.xp/500))
export function exportSave(){
  if(storageIssue){
    try{
      const raw=localStorage.getItem(key)??localStorage.getItem('sniperflow.v1')
      if(raw&&storageIssue.startsWith('Could not read'))return raw
    }catch{}
  }
  return JSON.stringify(career,null,2)
}
export function save(){
  if(!storageIssue)try{localStorage.setItem(key,JSON.stringify(career))}catch{storageIssue='Browser storage unavailable. Export your progress in Settings.'}
  $('level').textContent=rankFor(level())+'  /  '+pad(level())
  $('xp').firstElementChild!.setAttribute('style','width:'+(level()===50?100:career.xp%500/5)+'%')
  $('wallet').textContent=cash(career.cash)
  $('storage').textContent=storageIssue
}
export function restore(p:Profile){
  const previous=localStorage.getItem(key)
  if(previous)localStorage.setItem(key+'.backup',previous)
  localStorage.setItem(key,JSON.stringify(p))
  storageIssue=''
  Object.assign(career,p);save()
}
export function awards(){
  const c=career,wins=c.ratings.filter(Boolean).length,stars=c.ratings.reduce((a,b)=>a+b,0)
  return [
    ...[1,10,50,100,250,500].map(n=>['Mark '+n,c.kills>=n,'Confirm '+n+' marks']),
    ...[1,5,10,15,20,25,30].map(n=>['Chapter '+n,wins>=n,'Clear '+n+' campaign contracts']),
    ...[5,10,20,35,50].map(n=>[rankFor(n),level()>=n,'Reach level '+n]),
    ['Clean sheet',c.perfect>0,'Complete a round without missing'],['In motion',c.moving>=10,'Hit 10 moving marks'],
    ['Long view',c.far>=10,'Hit 10 distant marks'],['Hot streak',c.streak>=6,'Land six hits in a row'],
    ['Collector',c.owned.length===8,'Own all rifles'],['Test pilot',c.rangeBest===10,'Clear the range in ten shots'],
    ['Headhunter',c.headshots>=25,'Land 25 headshots'],['Holdout',c.waves>=5,'Reach wave 5 in Endless'],
    ['Detective',c.modes[7]>=3,'Identify three unknown marks'],['Bad luck',c.modes[10]>=3,'Stage three accidents'],
    ['Demolition',c.broken>=15,'Break 15 props'],['On call',c.dailies>=1,'Finish a daily contract'],
    ['All terrain',c.mapBest.slice(0,6).every(Boolean),'Earn a payout on all six campaign maps'],['Expert',c.expert>0,'Win on Expert or Elite'],
    ['Star player',stars>=45,'Earn 45 stars'],['Completionist',stars===90,'Earn all 90 stars']
  ] as [string,boolean,string][]
}
export function settle(c:Profile,m:Contract,r:Result){
  if(m.range){
    if(r.won&&m.map!==6&&(!c.rangeBest||r.shots<c.rangeBest))c.rangeBest=r.shots
    return {bonus:0,xp:0,payout:0}
  }
  const first=m.index!==undefined&&!c.ratings[m.index]
  const daily=m.daily&&m.daily!==c.daily
  const bonus=r.won&&(first||daily)?m.fee:0
  const factor=1+m.difficulty*.2
  const payout=Math.max(0,Math.round(r.score*factor*(m.seconds&&r.won?1.25:1)*(r.won&&r.shots===r.kills?1.5:1)*(m.mode===6&&!r.won?.5:1)))+bonus
  const xp=Math.round((50*r.kills+(r.won?150:0)+(r.won?stars(r)*40:0)+(first&&r.won?200:0))*factor)
  c.missions++;c.wins+=Number(r.won);c.shots+=r.shots;c.kills+=r.kills;c.civilians+=r.civilians
  c.cash+=payout;c.total+=payout;c.best=Math.max(c.best,payout);c.xp+=xp
  c.moving+=r.moving;c.far+=r.far;c.streak=Math.max(c.streak,r.streak);c.broken+=r.broken
  c.headshots+=r.headshots;if(m.mode===6)c.waves=Math.max(c.waves,r.wave)
  c.mastery[c.gun]+=r.kills;c.mapBest[m.map]=Math.max(c.mapBest[m.map],payout)
  if(r.won){
    c.modes[m.mode]++;if(m.difficulty>=3)c.expert++
    if(r.shots===r.kills)c.perfect++
    if(m.daily&&daily){c.daily=m.daily;c.dailies++}
    if(m.index!==undefined){
      c.ratings[m.index]=Math.max(c.ratings[m.index],stars(r))
      c.records[m.index]=Math.max(c.records[m.index],payout)
    }
  }
  return {bonus,xp,payout}
}
