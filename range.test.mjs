import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {rifles,equipment,scare,maps,skies,gates,canyon} from './src/content.ts'
import {fly,reach,solve,tilt,zero,breeze,gust,still} from './src/ballistics.ts'
import {Sway} from './src/sway.ts'

const kit=gun=>equipment({gun,tiers:Array(10).fill(0)}),rack=rifles.map((_,gun)=>kit(gun))
const at=(x,z)=>({x,y:1.2,z}),eye={x:0,y:60,z:0}
const aim=to=>{const x=to.x-eye.x,y=to.y-eye.y,z=to.z-eye.z,n=Math.hypot(x,y,z);return {x:x/n,y:y/n,z:z/n}}
for(const gun of rack){
  // The correction shown to the player has to put the round on the mark.
  for(const [to,wind] of [[at(0,-300),still],[at(40,-520),{x:-5,y:0,z:1}],[at(-70,-590),{x:7,y:0,z:-2}]]){
    const s=solve(gun,eye,to,wind),d=tilt(aim(to),zero(gun)+s.up,s.right)
    const p=reach(fly(gun,eye,d,wind),eye,Math.hypot(to.x,to.z))
    assert.ok(Math.hypot(p.x-to.x,p.y-to.y)<.03,gun.name+' misses with the right dial')
  }
  // Farther means later and lower. Wind from the left needs a correction to the left.
  const near=solve(gun,eye,at(0,-300)),far=solve(gun,eye,at(0,-600)),blown=solve(gun,eye,at(0,-600),{x:5,y:0,z:0})
  assert.ok(far.time>near.time*2&&far.up>near.up&&near.up>.5)
  assert.ok(blown.right<-.3&&Math.abs(far.right)<1e-6)
  // The rooftop maps stay point and shoot: under 4 cm off at 120 m.
  assert.ok(Math.abs(solve(gun,{x:0,y:20,z:0},at(0,-120)).up)*.12<.04)
}
const [m24,scout,,,awm,sr25,m82,intervention]=rack
assert.ok(scout.noise<.5&&rack.every(r=>r===scout||r.noise>scout.noise))
assert.ok(rack.every(r=>r===m82||r.pierce<m82.pierce)&&awm.pierce>m24.pierce)
assert.ok(rack.every(r=>r===intervention||r.speed<intervention.speed&&r.spread>intervention.spread))
assert.ok(rack.every(r=>r===sr25||r.capacity<sr25.capacity))
assert.ok(scare('shot',300,2,scout.noise)<scare('shot',300,2,m24.noise)&&scare('shot',300,2,m24.noise)<scare('shot',300,2,m82.noise))
for(let w=0;w<6;w++){
  const air=breeze(w)
  for(let t=0;t<60;t+=5)assert.ok(Math.hypot(gust(air,t).x,gust(air,t).z)<12)
}
// Aim: holding settles it, holding too long costs more than never holding.
const drift=(sway,seconds,hold)=>{let sum=0,n=0;for(let t=0;t<seconds;t+=1/60){sway.update(1/60,hold);sum+=Math.hypot(sway.up,sway.across);n++}return sum/n}
const free=drift(new Sway(6),30,false),held=new Sway(6)
drift(held,1,true)
assert.ok(drift(held,3,true)<free*.4)
drift(held,3,true)
assert.equal(held.winded,true)
assert.ok(drift(held,1.5,true)>free*1.2)
drift(held,6,false)
assert.equal(held.winded,false)
// The pattern must not repeat, or it can be memorized.
const sway=new Sway(6),trace=[]
for(let i=0;i<3600;i++){sway.update(1/60,false);trace.push(sway.across)}
for(let lag=120;lag<1800;lag+=6){
  let gap=0
  for(let i=0;i<1800;i++)gap=Math.max(gap,Math.abs(trace[i]-trace[i+lag]))
  assert.ok(gap>.25,'Sway repeats after '+lag/60+' s')
}
assert.ok(maps.length===7&&skies.length===7&&gates.length===7)
console.log('Bullet flight, dial corrections, rifle roles, wind and sway passed.')

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:.5}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  // Read the coaching label that appears over each distant plate.
  await page.addInitScript(()=>{
    const fill=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(text,...rest){
      if(/ M  •  DIAL/.test(text))window.coach=text
      if(/^DIAL/.test(text))window.turret=text
      return fill.call(this,text,...rest)
    }
  })
  const profile=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sniperflow.v3')))
  await page.goto(pathToFileURL('SniperFlow.html').href)
  // A save from before Copper Canyon has six map records. Nothing may be lost.
  const old=await page.evaluate(()=>{
    const p=JSON.parse(localStorage.getItem('sniperflow.v3'));p.mapBest=[100,200,300,400,500,600];p.cash=4321;p.xp=12000
    localStorage.setItem('sniperflow.v3',JSON.stringify(p));return p
  })
  await page.reload()
  assert.deepEqual((await profile()).mapBest,[...old.mapBest,0])
  assert.equal((await profile()).cash,4321)
  await page.click('#armory')
  await page.click('#distance')
  await page.waitForSelector('#world')
  await page.waitForTimeout(600)
  // Scope in on the last plate, 596 metres out, and dial what the coach says.
  const f=360/Math.tan(Math.PI/10),a=.166,h=58.5,d=596,z=d*Math.cos(a)+h*Math.sin(a)
  await page.mouse.click(640-20*f/z,360+(h*Math.cos(a)-d*Math.sin(a))*f/z,{button:'right'})
  await page.waitForFunction(()=>window.coach)
  await page.keyboard.down('Shift')
  await page.waitForTimeout(500)
  // Undialled, the round falls short of the plate.
  await page.mouse.down();await page.mouse.up()
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.startsWith('Miss'))
  await page.keyboard.up('Shift')
  await page.waitForTimeout(2200)
  const advice=await page.evaluate(()=>window.coach)
  assert.match(advice,/^599 M/)
  const mils=arrow=>+(advice.match(new RegExp(arrow+'([\\d.]+)'))?.[1]??0)
  for(const [arrow,key] of [['↑','ArrowUp'],['↓','ArrowDown'],['→','ArrowRight'],['←','ArrowLeft']])
    for(let i=0;i<Math.round(mils(arrow)*10);i++)await page.keyboard.press(key)
  await page.waitForFunction(up=>window.turret?.includes('↑'+up),mils('↑').toFixed(1))
  await page.keyboard.down('Shift')
  await page.waitForTimeout(400)
  await page.mouse.down();await page.mouse.up()
  await page.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('01'),null,{timeout:5000})
  await page.keyboard.up('Shift')
  await page.keyboard.press('0')
  await page.waitForFunction(()=>window.turret?.startsWith('DIAL 0.0 0.0'))
  await page.keyboard.press('q')
  await page.keyboard.press('p')
  await page.click('#exit')
  await page.click('#close').catch(()=>{})
  // The canyon itself is a normal contract location.
  await page.click('#contracts')
  await page.click('[data-map="'+canyon+'"]')
  await page.click('#start')
  await page.waitForSelector('#world')
  await page.waitForTimeout(700)
  await page.keyboard.press('p')
  await page.click('#exit')
  assert.deepEqual(errors,[])
  console.log('Old saves, long range practice with real dials, and the canyon passed.')
}finally{await browser.close()}
