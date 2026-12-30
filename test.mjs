import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:.5})
  const errors=[]
  page.on('pageerror',e=>console.error(e.message.slice(0,200)))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  // Read the same orange marker coordinates a player sees. Use a fixed-width
  // viewport to infer the distance from each marker to the character's center.
  await page.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype
    const clear=proto.clearRect,move=proto.translate
    proto.clearRect=function(...args){
      if(this.canvas.id==='overlay')window.marks=[]
      return clear.apply(this,args)
    }
    proto.translate=function(x,y){
      if(this.canvas.id==='overlay'&&x!==683)window.marks.push([x,y+(y>480?26:y>400?21:18)])
      return move.call(this,x,y)
    }
  })
  await page.goto(pathToFileURL('SniperFlow.html').href)
  await page.click('#settings')
  assert.equal(await page.inputValue('#camera'),'valuable')
  await page.selectOption('#camera','all')
  await page.click('#done')
  await page.click('#contracts')
  await page.selectOption('#difficulty','0')
  await page.click('#start')
  await page.waitForFunction(()=>window.marks?.length===10)
  const aim=(index,button)=>page.evaluate(([index,button])=>{
    const [x,y]=window.marks[index]
    document.getElementById('world').dispatchEvent(new MouseEvent('mousedown',{button,clientX:x,clientY:y}))
  },[index,button])
  await page.keyboard.down('Shift')
  const wide=async()=>page.waitForFunction(()=>window.marks.length===10&&document.querySelector('#guide').textContent.includes('RMB Scope'))
  await aim(0,2)
  await page.waitForSelector('#intel strong')
  assert.match(await page.innerText('#intel'),/TARGET IDENTIFIED/)
  await page.mouse.wheel(0,-100)
  await page.keyboard.press('Escape')
  await wide()
  assert.equal(await page.isVisible('dialog'),false)
  assert.equal(await page.isVisible('#intel'),false)
  await aim(0,2)
  await page.waitForSelector('#intel strong')
  await page.mouse.click(683,384,{button:'right'})
  await wide()
  console.log('Identification and scope exits passed.')
  // A truck or forklift can cross a sightline after the round starts.
  // Verify a blocked shot costs ammo, then use a different stationary mark.
  for(let i=0;i<3;i++){
    await aim(i,2)
    await page.waitForSelector('#intel strong')
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForFunction(()=>!document.querySelector('#skip').hidden||document.querySelector('#toast').textContent==='Shot blocked')
    if(await page.isVisible('#skip'))break
    await page.waitForFunction(n=>Number(document.querySelector('#ammo strong').textContent)===n,4-i)
    assert.equal(await page.textContent('#payout'),'$0')
    await page.keyboard.press('q')
    await wide()
    await page.waitForTimeout(700)
  }
  assert.equal(await page.isVisible('#skip'),true)
  await page.keyboard.press('Space')
  await page.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('01'))
  console.log('Scoped hit and cinematic skip passed.')
  await page.keyboard.up('Shift')
  await page.keyboard.press('q')
  await page.waitForFunction(()=>window.marks.length===9)
  await page.keyboard.press('p')
  await page.click('#options')
  await page.selectOption('#camera','off')
  await page.uncheck('#radio')
  await page.click('#done')
  await page.click('#resume')
  // Play a full round via mouse events. Try other marks if cargo blocks a shot.
  // Scared marks duck behind cover and return, so allow for blocked shots.
  for(let turn=0;turn<32;turn++){
    if(await page.isVisible('#again'))break
    await page.waitForTimeout(900)
    await page.waitForFunction(()=>window.marks.length||document.querySelector('#again'))
    const state=await page.evaluate(()=>({
      count:parseInt(document.querySelector('#count').textContent),
      ammo:parseInt(document.querySelector('#ammo strong').textContent),
      marks:window.marks.length
    }))
    if(state.count>=6)break
    if(!state.ammo){
      await page.keyboard.press('r')
      await page.waitForFunction(()=>document.querySelector('#ammo strong').textContent==='05')
    }
    await aim(turn%state.marks,0)
    await page.waitForFunction(n=>parseInt(document.querySelector('#ammo strong').textContent)!==n,state.ammo||5,{timeout:10000})
    assert.equal(await page.isVisible('#skip'),false)
  }
  await page.waitForSelector('#again',{timeout:15000})
  const debrief=await page.innerText('#panel')
  console.log(debrief)
  assert.match(debrief,/MISSION COMPLETE/)
  const before=await page.textContent('#wallet')
  await page.click('#replay')
  await page.waitForSelector('#again',{timeout:25000})
  assert.equal(await page.textContent('#wallet'),before)
  await page.click('#again')
  await page.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('00')&&window.marks?.length===10)
  await page.keyboard.press('p')
  await page.click('#exit')
  const payout=await page.textContent('#wallet')
  assert.notEqual(payout,'$0')
  await page.reload()
  assert.equal(await page.textContent('#wallet'),payout)
  await page.click('#settings')
  assert.equal(await page.inputValue('#camera'),'off')
  assert.equal(await page.isChecked('#radio'),false)
  await page.click('#done')
  await page.click('#armory')
  await page.click('[data-up="1"]')
  assert.match(await page.innerText('[data-up="1"]'),/1 \/ 5/)
  await page.click('#close')
  await page.click('#contracts')
  await page.selectOption('#mode','3')
  await page.click('#start')
  await page.waitForFunction(()=>/^0[23]:/.test(document.querySelector('#timer').textContent))
  assert.deepEqual(errors,[])
  console.log('Reload, replay, payout, storage, armory and timed mission passed.')
}finally{await browser.close()}
