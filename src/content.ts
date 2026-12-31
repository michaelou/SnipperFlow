export const maps=['The Harbor','Downtown','Desert Outpost','Alpine Base','Neon District','Private Island','Copper Canyon']
export const skies=['./horizon.png','./city.png','./desert.png','./alpine.png','./neon.png','./island.png']
// The canyon shares the desert panorama, so the portable file embeds it once.
skies.push(skies[2])
export const canyon=6
export const gates=[1,3,6,10,15,20,5]
export const weather=['Clear','Sunset','Heavy rain','Fog','Snow','Night']
// What the weather does to the people below, told to the player before each contract.
export const forecast=[
  'Clear air. Sound and sight carry normally',
  'Calm evening air. Sound and sight carry normally',
  'Rain muffles shots. Fire during thunder and nobody hears you',
  'Fog hides bodies. People only notice what is close to them',
  'Snow softens shots and shortens sight a little',
  'Bodies in the dark go unnoticed. Shoot out lamps to spread it'
]
// Seconds between lightning strikes. The thunder follows a second later.
export const storm=17
export const thunder=(climate:number,time:number)=>climate===2&&time>storm&&time%storm>1&&time%storm<4.6
// How much of a shot people still hear.
export const muffle=(climate:number,time:number)=>climate===2?(thunder(climate,time)?0:.5):climate===4?.75:1
// How much of their normal range people can see across.
export const sight=(climate:number,lit:boolean)=>climate===3?.4:climate===4?.75:climate===5&&!lit?.28:1
export const defaults=[1,0,0,4,2,0,0]
export const difficulties=['Recruit','Regular','Professional','Expert','Elite']
export const modes=['Free Hunt','Bounty Hunter','Most Wanted','Against the Clock','Silent Contract','Perfect Shot','Endless','Unknown Mark','The Meeting','Arrival','Staged Accident','Hostage Rescue']
// Contracts from here on follow a script instead of a free choice of marks.
export const scripted=7
export const rescue=11
// At 300 m and more a stray round decides who dies, so nobody is held in the canyon.
export const offered=(map:number,mode:number)=>mode!==rescue||map!==canyon
export const identities=['Dax Mercer','Oren Bell','Tomas Reed','Anton Lenz','Leo Novak','Dario Beck','Viktor Kovac','Bruno Voss','Elias Maren','Silas Kane']
export const classes=['Guard','Lookout','Enforcer','Patrol leader','Courier','Broker','Arms dealer','Fixer','High value','Elite']
export const bounties=[250,300,400,500,700,1100,1500,2000,3000,5000]
export const files=[
  'A former night watchman who sells access to restricted warehouses.',
  'A spotter who keeps a watch list for the syndicate.',
  'A debt collector linked to the missing payroll.',
  'Organizes the patrols guarding stolen cargo.',
  'Moves counterfeit passports between safe houses.',
  'Brokers deals through a network of shell companies.',
  'A black-market supplier operating across the coast.',
  'Erases the paper trail after each shipment.',
  'Oversees the syndicate’s private accounts.',
  'The elusive founder of the Black Tide network.'
]
export const aliases=['Latch','Lynx','Rook','Atlas','Relay','Mint','Copper','Ghost','Ledger','Crown']
export const ranks=['Recruit','Marksman','Sharpshooter','Specialist','Veteran','Elite','Master','Legend']
export const rankFor=(level:number)=>ranks[[1,5,10,15,20,30,40,50].filter(x=>level>=x).length-1]
// Name, price, precision, speed, stability, magazine, color and stopping power.
export const rifles=[
  ['M24',0,70,45,65,5,0x676649,1],
  ['Scout',8000,68,75,72,6,0x556875,1],
  ['SVD',18000,77,85,67,10,0x874329,1],
  ['M40',30000,82,55,78,6,0xa48b66,1],
  ['AWM',50000,90,50,85,5,0x536242,2],
  ['SR-25',75000,86,88,75,12,0x43494b,1],
  ['M82',120000,92,60,65,10,0x988774,3],
  ['Intervention',200000,98,65,95,7,0x635653,2]
] as const
// What leaves each barrel: speed in m/s, drag, how far the report carries,
// metres of cover a round can pierce, and the job the rifle is best at.
export const loads=[
  {speed:790,drag:.00075,noise:1,pierce:.3,role:'All-rounder with an honest trajectory'},
  {speed:730,drag:.0009,noise:.3,pierce:.2,role:'Suppressed. Marks barely hear it, but rounds drop early'},
  {speed:830,drag:.00085,noise:1,pierce:.5,role:'Quick follow-up shots from a ten-round magazine'},
  {speed:800,drag:.0007,noise:1,pierce:.3,role:'Tight groups for patient shooters'},
  {speed:910,drag:.0005,noise:1.15,pierce:1.8,role:'Flat-shooting magnum. Pierces crates and barriers'},
  {speed:785,drag:.00075,noise:.9,pierce:.4,role:'Fastest fire and the largest magazine'},
  {speed:850,drag:.00045,noise:1.7,pierce:3.6,role:'Shoots through containers and vehicles. Everyone hears it'},
  {speed:1000,drag:.0004,noise:1.25,pierce:1.8,role:'The flattest, steadiest long-range rifle'}
]
export const stopping=['','Head, neck or vital organ','Head, neck or any torso hit','Any hit']
export const finishes=['Factory','Carbon','Sand','Arctic','Jungle','Ember']
export const paints=[0,0x292c31,0xc0a270,0xc2c9ca,0x456349,0xa63729]
export const visions=['Standard','Night vision','Thermal']
export const upgrades=[
  ['Optic','Maximum zoom', [12,18,24,30,36],4500,'×'],
  ['Stock','Sway reduction', [0,50,57,65,72,80],1500,'%'],
  ['Magazine','Extra rounds', [0,5,7,10],3000,''],
  ['Bolt','Reload reduction', [0,50,60,70],2000,'%'],
  ['Barrel','Precision bonus', [0,5,10,15],1800,''],
  ['Bipod','Rested sway reduction', [0,15,30,45],2300,'%'],
  ['Electronics','Identification time', [420,300,200,100],1500,' ms'],
  ['Breathing','Steady aim', [6,9,12,18],1000,' s'],
  ['Vision','Sight modes',visions,8500,''],
  ['Finish','Chassis paint',finishes,1200,'']
] as const
export type Kit={gun:number,tiers:number[]}
export function equipment(kit:Kit){
  const [name,,accuracy,rate,stability,mag,color,power]=rifles[kit.gun]
  const n=(i:number)=>Number(upgrades[i][2][kit.tiers[i]])
  return {name,power,...loads[kit.gun],spread:Math.max(.03,(112-accuracy-n(4))*.005),accuracy:accuracy+n(4),rate,stability,capacity:mag+n(2),reload:1.3*(1-n(3)/100)*(1.12-rate/375),
    sway:(1-n(1)/100)*(1-n(5)/100)*(135-stability)/70,cycle:.62*(45/rate),
    zoom:n(0),dwell:n(6)/1000,breath:n(7),color:paints[kit.tiers[9]]||color,
    vision:kit.tiers[8],bipod:kit.tiers[5],gun:kit.gun}
}
export type Contract={
  name:string,map:number,mode:number,goal:number,seconds:number,weather:number,difficulty:number,
  fee:number,index?:number,wanted?:number,daily?:string,range?:boolean,security?:boolean
}
// Title, mode, objective (or dossier index), weather and first-clear award.
const chapters:[string,number,number,number,number][]=[
 ['First Light',0,3,1,2500],['Special Delivery',9,1,0,5000],['Dirty Money',1,8000,1,7500],['Changing Shifts',3,6,3,10000],['The Kingpin',2,9,5,15000],
 ['Concrete Jungle',0,3,0,18000],['Paper Trail',7,1,1,19000],['Closed Circuit',4,4,2,20000],['Rush Hour',3,5,0,22000],['Glass Ceiling',5,4,5,24000],
 ['Dust Patrol',0,5,0,25000],['Dead Drop',8,2,3,26500],['Red Horizon',1,11000,1,28000],['Quiet Crossing',4,5,0,30000],['Noon Express',9,1,0,32000],
 ['Cold Front',1,12000,4,34000],['Whiteout',2,7,3,36000],['Thin Ice',11,1,4,38000],['Last Lift',10,7,1,40000],['Silent Summit',4,6,5,42000],
 ['After Dark',0,7,5,44000],['Black Ledger',7,1,2,46000],['Rain Check',3,7,2,48000],['Cross Talk',8,2,3,50000],['One Take',5,6,5,54000],
 ['Landfall',9,1,0,58000],['Sunken Assets',10,6,1,62000],['Private Affairs',4,6,2,66000],['Last Witness',11,1,0,70000],['Black Tide',2,9,5,85000]
]
// Contracts that name the mark in advance, by dossier number.
export const named=(mode:number)=>mode===2||mode===10
export const campaign:Contract[]=chapters.map(([name,mode,n,climate,fee],index)=>{
  const map=Math.floor(index/5)
  return {name,index,map,mode,fee,seconds:mode===3?180-18*map:0,difficulty:Math.min(4,map),weather:climate,
    wanted:named(mode)?n:undefined,goal:named(mode)?1:n,security:index===0}
})
export function quick(map:number,mode:number,climate:number,difficulty:number,wanted=9):Contract{
  return {name:modes[mode],map,mode,difficulty,weather:climate,seconds:mode===3?180:0,
    goal:[6,9000,1,6,5,5,0,1,2,1,1,1][mode],wanted:named(mode)?wanted:undefined,fee:0}
}
export function daily():Contract{
  const time=new Date(),day=Math.floor(time.getTime()/86400000)
  const map=day%6,mode=[1,7,2,11,9,3,8,4,10,5][(day+Math.floor(day/30))%10]
  return {...quick(map,mode,defaults[map],1,(day*7)%10),name:'Daily contract',daily:time.toISOString().slice(0,10),fee:12500}
}
export function objective(c:Contract){
  if(c.range)return 'Break 10 plates • Unlimited ammo'
  if(c.security)return 'Find the guard, lookout and enforcer'
  if(c.mode===1)return 'Collect $'+c.goal.toLocaleString('en-US')+' in bounties'
  if(c.mode===2)return 'Find '+identities[c.wanted!]+' • '+classes[c.wanted!]
  if(c.mode===4)return 'Clear '+c.goal+' marks before anyone raises the alarm'
  if(c.mode===5)return 'Clear '+c.goal+' marks with '+c.goal+' rounds'
  if(c.mode===6)return 'Survive the waves • '+limit+' escapes end the hunt • Bank from pause'
  if(c.mode===7)return 'Work out who the mark is • Shoot nobody else'
  if(c.mode===8)return 'Find the two people who meet at the van • Take both'
  if(c.mode===9)return 'Take the passenger before the car leaves again'
  if(c.mode===10)return 'Make it look like an accident • '+identities[c.wanted!]+' • '+classes[c.wanted!]
  if(c.mode===rescue)return 'Shoot the gunman • Keep the hostage alive'
  return 'Choose '+c.goal+' marks'+(c.seconds?' in '+c.seconds+' seconds':'')
}
export type Result={kills:number,shots:number,civilians:number,score:number,time:number,streak:number,
  ids:number[],moving:number,far:number,broken:number,reason:string,won:boolean,
  escaped:number[],headshots:number,wave:number,alarm:boolean,
  // Scripted contracts: right and wrong people, a mark who got away, a bullet
  // where there should be an accident, nothing left to cause one, and a dead hostage.
  targets?:number,wrong?:number,lost?:boolean,exposed?:boolean,spent?:boolean,taken?:boolean}
// What each scripted target pays.
export const rewards=[0,0,0,0,0,0,0,6000,4000,8000,7500,9000]
export function progress(c:Contract,r:Result){
  if(c.mode===1)return r.score
  if(c.security)return r.ids.filter(id=>id<3).length
  if(c.mode===2)return Number(r.ids.includes(c.wanted!))
  if(c.mode>=scripted)return r.targets??0
  return r.kills
}
// Endless ends once this many marks get away.
export const limit=3
export function evaluate(c:Contract,r:Result,remaining:number){
  if(c.mode===4&&r.alarm)return 'Alarm raised'
  if(c.mode===4&&r.civilians)return 'Civilian hit'
  if(c.mode===rescue&&r.taken)return 'Hostage killed'
  if(c.mode>=scripted&&r.wrong)return 'Wrong person'
  if(c.mode===10&&r.exposed)return 'Not an accident'
  if(c.seconds&&r.time>=c.seconds&&progress(c,r)<c.goal)return 'Time expired'
  if(c.mode!==6&&progress(c,r)>=c.goal)return 'Mission complete'
  if(c.range)return ''
  if(c.mode>=scripted)return r.lost?'Target escaped':r.spent?'Nothing left to cause an accident':remaining<=0?'Out of ammo':''
  if(c.mode===6)return r.escaped.length>=limit?'Too many escaped':remaining<=0?'Out of ammo':''
  if(c.mode===2&&r.escaped.includes(c.wanted!)||c.security&&r.escaped.some(id=>id<3))return 'Mark escaped'
  const left=bounties.length-r.kills-r.escaped.length
  if(c.mode!==1&&!c.security&&c.mode!==2&&r.kills+left<c.goal)return 'Too many escaped'
  if(remaining<=0)return 'Out of ammo'
  return left<=0?'Objective missed':''
}
export const stars=(r:Result)=>Number(r.won)*(1+Number(!r.civilians)+Number(r.shots===r.kills))

// What a hit does. The path through the body decides, then the rifle's power.
export type Region='head'|'neck'|'torso'|'arm'|'leg'
export type Injury={region:Region,lethal:boolean,title:string,bonus:number,bleed:number,pace:number}
const vital=['Brain','Heart','Artery','Windpipe','Lung','Liver','Kidney','Spleen','Spine']
export function injury(region:Region,hits:string[],power:number,wounded=false):Injury{
  const deep=region==='head'||region==='neck'||region==='torso'&&(power>1||hits.some(h=>vital.includes(h)))
  const lethal=deep||power>2||wounded
  const heart=region==='torso'&&hits.includes('Heart')
  const title=region==='head'?'Headshot':region==='neck'?'Neck shot':heart?'Heart shot':region==='torso'?'Body shot':region==='arm'?'Arm hit':'Leg hit'
  return {region,lethal,title,bonus:region==='head'?.5:heart?.3:0,
    // Seconds until an untreated wound is fatal, and how fast the mark can still move.
    bleed:region==='torso'?14:region==='leg'?32:0,pace:region==='torso'?.75:region==='leg'?.6:2.5}
}

// How strongly people react, from Recruit to Elite. Fear above 1 is panic, above .25 is suspicion.
const nerves=[.75,.85,1,1.1,1.25]
export type Scare='shot'|'near'|'body'|'shout'
export function scare(kind:Scare,distance:number,difficulty:number,noise=1){
  const force=kind==='shot'?.3*noise*Math.min(1,Math.max(.35,1.2-distance/600)):kind==='near'?1.5*Math.max(0,1-distance/7):
    kind==='body'?(distance<22?.8:0):distance<14?.45:0
  return force*nerves[difficulty]
}
// Recruit marks always come back. Harder marks leave the area once they have been scared badly.
export const leaves=(difficulty:number,panics:number,value:number)=>difficulty>0&&(difficulty>2||panics>1||value>=3000)

// Clues for an unknown mark: a phrase, who fits it, and who could be mistaken for a fit.
export const looks:[string,number[],number[]][]=[
  ['Carries a rifle',[0,2,3,9],[]],['Carries a case',[4,6],[]],['Holds a phone',[5,7,8],[]],
  ['No weapon in sight',[1,4,5,6,7,8],[]],['Wears green fatigues',[0,9],[2]],['Dressed in blue',[3,8],[]],
  ['Dressed in dark grey or black',[1,4,7],[2]],['Wears no hat',[2,4,5,6,7,8],[]],['Wears a cap',[0,3],[]]
]
// People who stand out enough to be named in a clue.
const landmarks:[number,string][]=[[5,'the red jacket'],[6,'the white suit'],[9,'the red beret'],[1,'the binoculars']]
export type Casefile={target:number,partner:number,look:number,
  // What each person does: 0 meets the partner, 1 visits the van, 2 talks to a worker, -1 stays put.
  errands:number[],clues:string[]}
export function casefile(random=Math.random):Casefile{
  const pick=<X>(list:X[])=>list[Math.floor(random()*list.length)]
  const target=Math.floor(random()*10),[partner,who]=pick(landmarks.filter(([id])=>id!==target))
  const fits=looks.map((_,i)=>i).filter(i=>looks[i][1].includes(target)),look=pick(fits)
  const errand=Math.floor(random()*3),alike=[...looks[look][1],...looks[look][2]]
  // Nobody who looks the part may also act it, and someone else has to act it.
  const rest=[...Array(10).keys()].filter(id=>id!==target&&id!==partner),decoy=pick(rest.filter(id=>!alike.includes(id)))
  const errands=Array.from({length:10},(_,id)=>id===partner?-1:id===target||id===decoy?errand:
    alike.includes(id)?(errand+1+Math.floor(random()*2))%3:Math.floor(random()*3))
  const act=['Meets the person with '+who,'Stops beside the white van','Talks to a worker in a hard hat'][errand]
  const other=fits.filter(i=>looks[i][1].join()!==looks[look][1].join())
  return {target,partner,look,errands,clues:[looks[look][0],act.replace('with the red jacket','in the red jacket').replace('with the white suit','in the white suit').replace('with the red beret','in the red beret'),
    ...(other.length?[looks[pick(other)][0]]:[])]}
}
// Everyone who matches the first two clues. Exactly one person should.
export const suspects=({look,errands,target}:Casefile)=>errands.map((_,id)=>id)
  .filter(id=>[...looks[look][1],...looks[look][2]].includes(id)&&errands[id]===errands[target])

// How a scripted contract works, for the briefing and the pause menu.
export const guide:Record<number,string>={
  7:'Nobody is named or marked. Read the clues, watch what people carry, wear and do, and press F to tag suspects. One person fits every clue. Shooting anyone else ends the contract, and the mark leaves when the time runs out.',
  8:'Two people meet at the white van, talk, then split up. Nobody is named or marked. Press F to tag suspects. If one falls, the other makes a run for it.',
  9:'A car brings the passenger in, waits, and drives them out again. A scare sends them running back to the car early.',
  10:'Use the scene instead of a bullet. Shoot a hanging load while the mark is underneath, or the fuel drums while they stand close. You have two loads and one fuel store. Hitting anyone with a bullet ends the contract.',
  11:'A gunman hides behind a hostage and leans out for a look now and then. Fire while the head is clear, and make it count: a gunman who is only wounded shoots the hostage. Near misses and loud shots use up what patience is left.'
}
