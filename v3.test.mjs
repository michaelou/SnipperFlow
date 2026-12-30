import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {campaign,evaluate,progress,stars,bounties,upgrades,equipment,quick} from './src/content.ts'

assert.equal(campaign.length,30)
assert.equal(upgrades.reduce((sum,u)=>sum+u[2].length-1,0),34)
for(const m of campaign){
  const r={kills:0,shots:0,score:0,civilians:0,time:0,ids:[],won:false}
  assert.equal(evaluate(m,r,10),'')
  if(m.seconds)assert.equal(evaluate(m,{...r,time:m.seconds},5),'Time expired')
  if(m.mode===4)assert.equal(evaluate(m,{...r,shots:1},5),'Alert raised')
  if(m.mode===5)assert.equal(evaluate(m,r,0),'Out of ammo')
  if(m.mode===2)assert.equal(progress(m,{...r,ids:[(m.wanted+1)%10]}),0)
  for(let id=0;id<10&&progress(m,r)<m.goal;id++){
    r.ids.push(id);r.score+=bounties[id]*(id>=4?2:id>=2?1.5:1);r.kills++;r.shots++
  }
  assert.equal(evaluate(m,r,0),'Mission complete')
  assert.equal(stars({...r,won:true}),3)
}
assert.equal(evaluate(quick(0,6,0,1),{kills:10},0),'')
console.log('Campaign goals, failure conditions and endless waves passed.')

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
