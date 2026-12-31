import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {casefile,suspects,looks,quick,evaluate,progress,campaign,rewards,muffle,thunder,sight,storm,modes,guide,forecast,weather,scripted,rescue,offered,maps} from './src/content.ts'
import {support,rails} from './src/perch.ts'
import {Box3,Vector3} from 'three'

// Whatever the dice say, the first two clues have to single out one person.
const acts=new Set()
for(let i=0;i<20000;i++){
  const file=casefile(),look=looks.find(l=>l[0]===file.clues[0])
  assert.deepEqual(suspects(file),[file.target])
  assert.ok(look[1].includes(file.target)&&file.partner!==file.target)
  // Someone else has to act the same way, or one glance would solve it.
  assert.ok(file.errands.filter(e=>e===file.errands[file.target]).length>1)
  if(file.clues[2])assert.ok(looks.find(l=>l[0]===file.clues[2])[1].includes(file.target))
  acts.add(file.clues[1])
}
assert.equal(acts.size,6)
const blank={kills:0,shots:0,score:0,civilians:0,time:0,ids:[],escaped:[],headshots:0,wave:0,alarm:false,targets:0}
for(let mode=scripted;mode<modes.length;mode++){
  const m=quick(0,mode,0,1,6),done={...blank,targets:m.goal}
  assert.ok(guide[mode]&&rewards[mode]>0&&campaign.some(c=>c.mode===mode))
  assert.equal(evaluate(m,{...blank,civilians:1},5),'')
  assert.equal(progress(m,done),m.goal)
  assert.equal(evaluate(m,done,0),'Mission complete')
  assert.equal(evaluate(m,{...blank,wrong:1},5),'Wrong person')
  assert.equal(evaluate(m,blank,0),'Out of ammo')
}
// A bullet in the mark is a kill, but no accident.
assert.equal(evaluate(quick(0,10,0,1),{...blank,targets:1,exposed:true},5),'Not an accident')
assert.equal(evaluate(quick(0,10,0,1),{...blank,spent:true},5),'Nothing left to cause an accident')
// A hostage who dies ends the contract, even when the gunman falls to the same round.
const held=quick(1,rescue,0,1)
assert.equal(evaluate(held,{...blank,targets:1,taken:true},5),'Hostage killed')
assert.equal(evaluate(held,{...blank,civilians:1,taken:true},5),'Hostage killed')
assert.equal(evaluate(quick(1,0,0,1),{...blank,taken:true},5),'')
assert.deepEqual(maps.map((_,map)=>offered(map,rescue)),maps.map((_,map)=>map!==6))
assert.ok(campaign.every(c=>offered(c.map,c.mode)))

// A balcony at 3.6 m carries what stands on it, and nothing below or beside it.
const box=(...n)=>new Box3(new Vector3(...n.slice(0,3)),new Vector3(...n.slice(3)))
const balcony={kind:'balcony',y:3.6,slab:[-3,3,-10,-8.8],walk:[-2,2,-9.4],door:{x:0,z:-9.9},rail:box(-3,3.6,-8.9,3,4.6,-8.8)}
assert.equal(support(undefined,0,5,-9),0)
assert.equal(support([balcony],0,4.5,-9),3.6)
assert.equal(support([balcony],0,1.7,-9),0)
assert.equal(support([balcony],0,4.5,-8),0)
assert.equal(support([balcony,{...balcony,y:7.2}],0,8,-9),7.2)
assert.ok(rails(balcony).length===3&&rails(balcony).every(r=>r.max.y===4.6))

assert.equal(forecast.length,weather.length)
assert.ok(muffle(2,5)<muffle(0,5)&&muffle(2,storm+2)===0&&muffle(0,storm+2)===1)
assert.ok(!thunder(2,storm+.5)&&thunder(2,storm+2)&&!thunder(2,storm+8)&&!thunder(3,storm+2)&&!thunder(2,2))
assert.ok(sight(3,true)<sight(0,true)&&sight(5,false)<sight(5,true)&&sight(5,true)===1)
console.log('Clues, scripted objectives, hostages, balconies and weather rules passed.')

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:.5}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  // Record everything the scope overlay writes.
  await page.addInitScript(()=>{
    window.words=[]
    const write=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(text,...at){window.words.push(String(text));return write.call(this,text,...at)}
  })
  await page.goto(pathToFileURL('SniperFlow.html').href)
  // A save from before this update knows seven contract types and six locations.
  await page.evaluate(()=>{
    const save=JSON.parse(localStorage.getItem('sniperflow.v3'))
    save.modes=[4,3,2,1,0,1,2];save.mapBest=save.mapBest.slice(0,6);save.cash=4321
    localStorage.setItem('sniperflow.v3',JSON.stringify(save))
  })
  await page.reload()
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sniperflow.v3')))
  assert.deepEqual((await saved()).modes,[4,3,2,1,0,1,2,0,0,0,0,0])
  assert.equal((await saved()).cash,4321)
  const click=q=>page.click(q)
  const notes=[/Mark leaves in \d/,/Meeting in \d/,/Car arrives in \d/,/leaves in \d/,/Gunman shoots in \d/]
  for(let i=0;i<5;i++){
    const mode=scripted+i
    await click('#contracts')
    await page.selectOption('#mode',String(mode))
    assert.equal(await page.locator('#wanted').count(),Number(mode===10))
    assert.match(await page.innerText('#panel'),new RegExp(guide[mode].slice(0,30)))
    await click('#start')
    await page.waitForFunction(()=>document.querySelector('#note')?.textContent&&!document.querySelector('#game').hidden)
    assert.match(await page.textContent('#note'),notes[i])
    assert.equal(await page.locator('#clues li').count(),2)
    if(mode===7||mode===8){
      // Sweep across the crowd with Tab held. No bounty may show, only strangers.
      await page.evaluate(()=>{window.words=[]})
      await page.keyboard.down('Tab')
      for(let y=300;y<470;y+=14)for(let x=330;x<950;x+=40)await page.mouse.move(x,y)
      await page.waitForTimeout(300)
      await page.keyboard.up('Tab')
      const words=await page.evaluate(()=>window.words)
      assert.ok(!words.some(w=>/\$/.test(w)&&!/CIVILIAN/i.test(w)),'A bounty gives the mark away')
    }
    await page.keyboard.press('p')
    await page.waitForSelector('#resume')
    assert.equal(await page.locator('#panel li').count(),2)
    await click('#exit')
  }
  assert.deepEqual(errors,[])
  console.log('Older save, five scripted contracts and hidden identities passed.')
}finally{await browser.close()}
