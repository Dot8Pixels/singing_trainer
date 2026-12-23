const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
async function test(){
 const browser=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
 try{
  const page=await browser.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror',console.error)
  await page.addInitScript(()=>{
    window.PracticeBackground={enable(){practiceCommand('enable')},end(){window.notice=null},update(...args){window.notice=args}}
    PracticeBackground.supportsFloating=()=>true
    PracticeBackground.enterFloating=()=>practiceCommand('compact')
  })
  await page.goto(pathToFileURL('index.html').href)
  assert.ok(await page.isDisabled('#floating'))
  await page.click('#record')
  await page.waitForFunction(()=>recording && recording.data.voice.length>25)
  await page.click('#floating')
  await page.setViewportSize({width:240,height:135})
  await page.waitForFunction(()=>span===5 && canvas.clientHeight>100)
  assert.ok(await page.isHidden('#play'))
  assert.match(await page.innerText('#floatState'),/REC/)
  await page.evaluate(()=>practiceCommand('toggle'))
  await page.waitForFunction(()=>ctx.state==='suspended')
  assert.match(await page.innerText('#floatState'),/พัก/)
  const paused=await page.evaluate(()=>[ctx.currentTime,origin,recording.data.voice.length])
  await page.waitForTimeout(1500)
  await page.evaluate(()=>{
    $('jumpSeconds').value=3
    $('jumpSeconds').onchange()
    practiceCommand('next')
  })
  assert.ok(await page.evaluate(()=>notice[6]===3 && recording.data.sync===undefined))
  assert.ok(Math.abs(await page.evaluate(()=>origin)-paused[1]+3)<.001)
  await page.evaluate(()=>practiceCommand('prev'))
  assert.deepEqual(await page.evaluate(()=>[ctx.currentTime,recording.data.voice.length]),[paused[0],paused[2]])
  assert.ok(await page.evaluate(()=>notice[3] && notice[4] && notice[5] && !stream.getAudioTracks()[0].enabled))
  await page.evaluate(()=>practiceCommand('toggle'))
  await page.waitForFunction(()=>recording.data.voice.length>55)
  await page.evaluate(()=>practiceCommand('full'))
  assert.ok(await page.isVisible('#play'))
  await page.evaluate(()=>practiceCommand('end'))
  await page.waitForFunction(()=>!busy && !stream && !source && !notice)
  const duration=await page.evaluate(async()=>{
    const row=await new Promise(resolve=>{
      const req=database.transaction('takes').objectStore('takes').openCursor()
      req.onsuccess=()=>resolve(req.result.value.data)
    })
    return [row.duration,(await ctx.decodeAudioData(await row.audio.arrayBuffer())).duration,row.target.length/25]
  })
  console.log(duration)
  assert.ok(Math.abs(duration[0]-duration[1])<.25)
  assert.ok(Math.abs(duration[0]-duration[2])<.05)
  if(process.argv.includes('--library')){
    await page.goto(pathToFileURL('practice/index.html').href)
    await page.waitForSelector('#backing')
    await page.click('#record')
    await page.waitForFunction(()=>recording && recording.data.voice.length>12)
    await page.click('#floating')
    await page.evaluate(()=>{
      window.rec=recording
      practiceCommand('backing')
      practiceCommand('next')
    })
    await page.waitForTimeout(500)
    assert.ok(await page.evaluate(()=>rec===recording && notice[6]===3 && notice[7]===1 && karaoke))
    await page.evaluate(()=>{practiceCommand('prev');practiceCommand('backing')})
    await page.waitForTimeout(500)
    await page.evaluate(()=>practiceCommand('end'))
    await page.waitForFunction(()=>!busy && !stream)
    assert.ok(await page.evaluate(()=>{
      const {sync,target}=rec.data
      return !karaoke && sync.jumps.length===2 && target.every((note,i)=>{
        const t=i/25, last=sync.jumps.filter(j=>j.at<=t).pop()
        const position=last?last.offset+t-last.at:sync.offset+t
        return note===(notes[Math.round(position*25)]??null)
      })
    }))
    console.log('Floating vocals, saved jump interval and recorded timeline passed')
  }
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
