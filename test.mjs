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
  // Watch a mark for a moment and fire where they will be when the round lands.
  const lead=index=>page.evaluate(async index=>{
    const [x,y]=window.marks[index],start=performance.now()
    while(performance.now()-start<250)await new Promise(requestAnimationFrame)
    const seconds=(performance.now()-start)/1000
    const next=[...window.marks].sort((a,b)=>Math.hypot(a[0]-x,a[1]-y)-Math.hypot(b[0]-x,b[1]-y))[0]??[x,y]
    const ahead=.13/seconds,step=[next[0]-x,next[1]-y],steady=Math.hypot(...step)<30?ahead:0
    document.getElementById('world').dispatchEvent(new MouseEvent('mousedown',{button:0,clientX:next[0]+step[0]*steady,clientY:next[1]+step[1]*steady}))
  },index)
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
  // Rounds take time to arrive, so scope in on marks until one stands still.
  // A passing vehicle can block the shot. That costs ammo and pays nothing.
  await page.keyboard.up('Shift')
  for(let i=0,shots=0;i<30&&shots<4;i++){
    await aim(i%10,2)
    await page.waitForSelector('#intel strong')
    if(!/STATIONARY/i.test(await page.innerText('#intel'))){
      await page.keyboard.press('q');await wide();continue
    }
    await page.keyboard.down('Shift')
    await page.waitForTimeout(250)
    await page.mouse.down()
    await page.mouse.up()
    shots++
    await page.waitForFunction(()=>!document.querySelector('#skip').hidden||/^(Shot blocked|Miss)/.test(document.querySelector('#toast').textContent))
    await page.keyboard.up('Shift')
    if(await page.isVisible('#skip'))break
    await page.waitForFunction(n=>Number(document.querySelector('#ammo strong').textContent)===n,5-shots)
    assert.equal(await page.textContent('#payout'),'$0')
    await page.keyboard.press('q')
    await wide()
    await page.waitForTimeout(700)
  }
  assert.equal(await page.isVisible('#skip'),true)
  await page.keyboard.press('Space')
  await page.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('01'))
  console.log('Scoped hit and cinematic skip passed.')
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
    await lead(turn%state.marks)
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
