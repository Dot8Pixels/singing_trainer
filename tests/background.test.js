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
  })
  await page.goto(pathToFileURL('index.html').href)
  await page.click('#background')
  await page.click('#record')
  await page.waitForFunction(()=>recording && recording.data.voice.length>25)
  await page.evaluate(()=>practiceCommand('toggle'))
  await page.waitForFunction(()=>ctx.state==='suspended')
  const paused=await page.evaluate(()=>[ctx.currentTime,origin,recording.data.voice.length])
  await page.waitForTimeout(1500)
  await page.evaluate(()=>practiceCommand('next'))
  assert.deepEqual(await page.evaluate(()=>[ctx.currentTime,origin,recording.data.voice.length]),paused)
  assert.ok(await page.evaluate(()=>notice[3] && notice[4] && notice[5] && !stream.getAudioTracks()[0].enabled))
  await page.evaluate(()=>practiceCommand('toggle'))
  await page.waitForFunction(()=>recording.data.voice.length>55)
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
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
