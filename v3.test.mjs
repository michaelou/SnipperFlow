import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {campaign,evaluate,progress,stars,bounties,upgrades,equipment,quick,rifles,scripted,injury,scare,leaves,limit} from './src/content.ts'

assert.equal(campaign.length,30)
assert.equal(upgrades.reduce((sum,u)=>sum+u[2].length-1,0),34)
for(const m of campaign){
  const r={kills:0,shots:0,score:0,civilians:0,time:0,ids:[],won:false,escaped:[],headshots:0,wave:0,alarm:false}
  assert.equal(evaluate(m,r,10),'')
  if(m.seconds)assert.equal(evaluate(m,{...r,time:m.seconds},5),'Time expired')
  if(m.mode===4){
    assert.equal(evaluate(m,{...r,shots:1},5),'')
    assert.equal(evaluate(m,{...r,alarm:true},5),'Alarm raised')
    assert.equal(evaluate(m,{...r,civilians:1},5),'Civilian hit')
  }
  // Lose the contract as soon as escapes put the goal out of reach.
  if(m.mode===2)assert.equal(evaluate(m,{...r,escaped:[m.wanted]},5),'Mark escaped')
  else if(m.mode>=scripted){
    // A script decides the marks, so a crowd of bystanders proves nothing.
    assert.equal(progress(m,{...r,ids:[0,1,2],kills:3}),0)
    assert.equal(evaluate(m,{...r,lost:true},5),'Target escaped')
    r.targets=m.goal
  }else if(m.mode!==1&&!m.security){
    const spare=[...Array(10-m.goal).keys()]
    assert.equal(evaluate(m,{...r,escaped:spare},5),'')
    assert.equal(evaluate(m,{...r,escaped:[...spare,9]},5),'Too many escaped')
  }
  if(m.mode===5)assert.equal(evaluate(m,r,0),'Out of ammo')
  if(m.mode===2)assert.equal(progress(m,{...r,ids:[(m.wanted+1)%10]}),0)
  for(let id=0;id<10&&progress(m,r)<m.goal;id++){
    r.ids.push(id);r.score+=bounties[id]*(id>=4?2:id>=2?1.5:1);r.kills++;r.shots++
  }
  if(m.mode>=scripted)r.kills=r.shots=m.goal
  assert.equal(evaluate(m,r,0),'Mission complete')
  assert.equal(stars({...r,won:true}),3)
}
const endless=quick(0,6,0,1),wave={kills:24,score:0,escaped:[1,4]}
assert.equal(evaluate(endless,wave,5),'')
assert.equal(evaluate(endless,wave,0),'Out of ammo')
assert.equal(evaluate(endless,{...wave,escaped:[1,4,4]},5),'Too many escaped')
assert.equal(limit,3)
// Where a round lands decides what it does.
assert.equal(injury('head',['Skull','Brain'],1).lethal,true)
assert.equal(injury('torso',['Ribs','Heart'],1).title,'Heart shot')
assert.equal(injury('torso',['Intestines'],1).lethal,false)
assert.equal(injury('torso',['Intestines'],2).lethal,true)
assert.equal(injury('leg',['Thigh bone'],2).lethal,false)
assert.equal(injury('leg',['Thigh bone'],3).lethal,true)
assert.equal(injury('arm',[],1,true).lethal,true)
assert.ok(injury('head',[],1).bonus>injury('torso',['Heart'],1).bonus)
// Nerves fray with difficulty, distance calms, and subsonic rounds go unheard.
for(let d=1;d<5;d++)assert.ok(scare('near',1,d)>scare('near',1,d-1))
assert.ok(scare('near',1,1)>1&&scare('near',6,1)<.25)
assert.equal(scare('shot',0,2,0),0)
assert.equal(leaves(0,5,5000),false)
assert.equal(leaves(1,1,300),false)
assert.equal(leaves(1,2,300),true)
// Every rifle must beat each cheaper one at something that affects play.
const traits=rifles.map((_,gun)=>{
  const {sway,accuracy,cycle,reload,capacity,power}=equipment({gun,tiers:Array(10).fill(0)})
  return [-sway/accuracy,-cycle,-reload,capacity,power]
})
traits.forEach((t,i)=>traits.slice(0,i).forEach((cheap,j)=>
  assert.ok(t.some((v,k)=>v>cheap[k]+1e-6),rifles[i][0]+' is no better than '+rifles[j][0])))
// Each step up in price has to steady the aim, or make up for it in stopping power.
assert.ok(traits[2][0]>traits[0][0])
console.log('Campaign goals, failure conditions, wounds, nerves, rifle balance and endless waves passed.')

const legacy={cash:185000,total:300000,best:57000,kills:255,shots:300,missions:50,wins:41,civilians:4,
  gear:['mag','optic','stock','bolt'],timed:true,assist:true,camera:'off',muted:true,volume:22,sensitivity:87,radio:false}
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:.5})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const profile=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sniperflow.v3')))
  const click=selector=>page.click(selector)
  await page.goto(pathToFileURL('SniperFlow.html').href)
  await page.evaluate(v=>{localStorage.removeItem('sniperflow.v3');localStorage.setItem('sniperflow.v1',JSON.stringify(v))},legacy)
  await page.reload()
  const migrated=await profile()
  for(const [key,val] of Object.entries(legacy))if(key!=='gear')assert.equal(migrated[key],val)
  assert.equal(migrated.xp,12750)
  assert.equal(migrated.mode,3)
  assert.deepEqual(migrated.tiers.slice(0,4),[1,1,1,1])
  assert.equal(equipment(migrated).capacity,10)
  assert.equal(equipment(migrated).zoom,18)
  await click('#settings')
  const download=page.waitForEvent('download')
  await click('#export')
  const backup=readFileSync(await (await download).path())
  assert.deepEqual(JSON.parse(backup),migrated)
  await click('#done')
  await click('#armory')
  for(let i=0;i<8;i++){
    await click('[data-gun="'+i+'"]')
    assert.ok(await page.isVisible('#display canvas'))
  }
  await click('#range')
  await page.waitForSelector('#world')
  assert.match(await page.innerText('#ammo'),/INTERVENTION/)
  assert.equal((await profile()).gun,0)
  // Project the known plate positions through the 36 degree vertical field of view.
  const f=360/Math.tan(Math.PI/10),a=.166
  for(let i=0;i<10;i++){
    const d=i<5?50:81,x=(i%5-2)*(i<5?9:13),z=d*Math.cos(a)+18*Math.sin(a)
    if(i)await page.waitForTimeout(650)
    await page.mouse.click(640+x*f/z,360+(18*Math.cos(a)-d*Math.sin(a))*f/z)
    await page.waitForFunction(n=>parseInt(document.querySelector('#count').textContent)===n,i+1,{timeout:5000})
  }
  await page.waitForSelector('#again')
  assert.equal((await profile()).rangeBest,10)
  assert.equal((await profile()).cash,legacy.cash)
  await click('#exit')
  await click('[data-gun="1"]')
  await click('#equip')
  await click('#kits')
  await click('[data-save="0"]')
  await page.selectOption('#tier0','0')
  await click('[data-use="0"]')
  await page.reload()
  assert.equal((await profile()).gun,1)
  assert.equal((await profile()).tiers[0],1)
  assert.equal((await profile()).cash,legacy.cash-8000)
  console.log('Legacy migration, all previews, range and loadouts passed.')
  for(let i=0;i<6;i++){
    await click('#contracts')
    await click('[data-map="'+i+'"]')
    await page.selectOption('#climate',String(i))
    await page.selectOption('#mode',String(i===5?6:i))
    await click('#start')
    await page.waitForSelector('#world')
    await page.waitForTimeout(400)
    await page.keyboard.press('p')
    await click(i===5?'#bank':'#exit')
    if(i===5)await click('#exit')
  }
  await click('#settings')
  const upload=buffer=>page.setInputFiles('#file',{name:'backup.json',mimeType:'application/json',buffer})
  await upload(Buffer.from('{"version":3,"cash":-1}'))
  await page.getByText(/Import failed/).waitFor()
  assert.equal((await profile()).gun,1)
  page.once('dialog',d=>d.accept())
  await upload(backup)
  await page.getByText('Save restored.').waitFor()
  assert.deepEqual(await profile(),migrated)
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('sniperflow.v1'))),legacy)
  assert.deepEqual(errors,[])
  console.log('Six environments, save export, validation, import and intact V2 save passed.')
}finally{await browser.close()}
