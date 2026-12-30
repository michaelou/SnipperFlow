export const maps=['The Harbor','Downtown','Desert Outpost','Alpine Base','Neon District','Private Island']
export const skies=['./horizon.png','./city.png','./desert.png','./alpine.png','./neon.png','./island.png']
export const gates=[1,3,6,10,15,20]
export const weather=['Clear','Sunset','Heavy rain','Fog','Snow','Night']
export const defaults=[1,0,0,4,2,0]
export const difficulties=['Recruit','Regular','Professional','Expert','Elite']
export const modes=['Free Hunt','Bounty Hunter','Most Wanted','Against the Clock','Silent Contract','Perfect Shot','Endless']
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
export const rifles=[
  ['M24',0,70,45,65,5,0x676649],
  ['Scout',8000,68,75,72,6,0x556875],
  ['SVD',18000,75,85,60,10,0x874329],
  ['M40',30000,82,55,78,6,0xa48b66],
  ['AWM',50000,90,50,85,5,0x536242],
  ['SR-25',75000,86,88,75,12,0x43494b],
  ['M82',120000,92,60,65,10,0x988774],
  ['Intervention',200000,98,65,95,7,0x635653]
] as const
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
  const [name,,accuracy,rate,stability,mag,color]=rifles[kit.gun]
  const n=(i:number)=>Number(upgrades[i][2][kit.tiers[i]])
  return {name,accuracy:accuracy+n(4),rate,stability,capacity:mag+n(2),reload:1.3*(1-n(3)/100)*(1.12-rate/375),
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
 ['First Light',0,3,1,2500],['Special Delivery',2,6,0,5000],['Dirty Money',1,8000,1,7500],['Changing Shifts',3,6,3,10000],['The Kingpin',2,9,5,15000],
 ['Concrete Jungle',0,3,0,18000],['Paper Trail',2,5,1,19000],['Closed Circuit',4,4,2,20000],['Rush Hour',3,5,0,22000],['Glass Ceiling',5,4,5,24000],
 ['Dust Patrol',0,5,0,25000],['Dead Drop',2,4,3,26500],['Red Horizon',1,11000,1,28000],['Quiet Crossing',4,5,0,30000],['Noon Express',3,7,0,32000],
 ['Cold Front',1,12000,4,34000],['Whiteout',2,7,3,36000],['Thin Ice',5,4,4,38000],['Last Lift',3,7,1,40000],['Silent Summit',4,6,5,42000],
 ['After Dark',0,7,5,44000],['Black Ledger',2,8,2,46000],['Rain Check',3,7,2,48000],['Cross Talk',1,15000,3,50000],['One Take',5,6,5,54000],
 ['Landfall',3,7,0,58000],['Sunken Assets',1,16000,1,62000],['Private Affairs',4,6,2,66000],['Last Witness',5,7,0,70000],['Black Tide',2,9,5,85000]
]
export const campaign:Contract[]=chapters.map(([name,mode,n,climate,fee],index)=>{
  const map=Math.floor(index/5)
  return {name,index,map,mode,fee,seconds:mode===3?180-18*map:0,difficulty:Math.min(4,map),weather:climate,
    wanted:mode===2?n:undefined,goal:mode===2?1:n,security:index===0}
})
export function quick(map:number,mode:number,climate:number,difficulty:number,wanted=9):Contract{
  return {name:modes[mode],map,mode,difficulty,weather:climate,seconds:mode===3?180:0,
    goal:[6,9000,1,6,5,5,0][mode],wanted:mode===2?wanted:undefined,fee:0}
}
export function daily():Contract{
  const time=new Date(),day=Math.floor(time.getTime()/86400000)
  const map=day%6,mode=1+day%5
  return {...quick(map,mode,defaults[map],1,(day*7)%10),name:'Daily contract',daily:time.toISOString().slice(0,10),fee:12500}
}
export function objective(c:Contract){
  if(c.range)return 'Break 10 plates • Unlimited ammo'
  if(c.security)return 'Find the guard, lookout and enforcer'
  if(c.mode===1)return 'Collect $'+c.goal.toLocaleString('en-US')+' in bounties'
  if(c.mode===2)return 'Find '+identities[c.wanted!]+' • '+classes[c.wanted!]
  if(c.mode===4)return 'Clear '+c.goal+' marks • No misses or civilian hits'
  if(c.mode===5)return 'Clear '+c.goal+' marks with '+c.goal+' rounds'
  if(c.mode===6)return 'New waves every 10 marks • Bank from pause'
  return 'Choose '+c.goal+' marks'+(c.seconds?' in '+c.seconds+' seconds':'')
}
export type Result={kills:number,shots:number,civilians:number,score:number,time:number,streak:number,
  ids:number[],moving:number,far:number,broken:number,reason:string,won:boolean}
export function progress(c:Contract,r:Result){
  if(c.mode===1)return r.score
  if(c.security)return r.ids.filter(id=>id<3).length
  if(c.mode===2)return Number(r.ids.includes(c.wanted!))
  return r.kills
}
export function evaluate(c:Contract,r:Result,remaining:number){
  if(c.mode===4&&r.shots>r.kills)return 'Alert raised'
  if(c.seconds&&r.time>=c.seconds&&progress(c,r)<c.goal)return 'Time expired'
  if(c.mode!==6&&progress(c,r)>=c.goal)return 'Mission complete'
  if(remaining<=0&&!c.range&&c.mode!==6)return 'Out of ammo'
  if(c.mode!==6&&r.kills===10&&!c.range)return 'Objective missed'
  return ''
}
export const stars=(r:Result)=>Number(r.won)*(1+Number(!r.civilians)+Number(r.shots===r.kills))
