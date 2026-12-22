const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const pitch=require('./pitch')
const {pathToFileURL}=require('node:url')
const rate=48000
for(const f of [82,110,220,440,880]){
  const data=Float32Array.from({length:2048},(_,i)=>.3*Math.sin(i*2*Math.PI*f/rate))
  assert.ok(Math.abs(pitch(data,rate)-(69+12*Math.log2(f/440)))<.1)
}
assert.equal(pitch(new Float32Array(2048),rate),null)
function wav(f){
  const n=rate*3, buffer=Buffer.alloc(44+n*2)
  buffer.write('RIFF'); buffer.writeUInt32LE(buffer.length-8,4)
  buffer.write('WAVEfmt ',8); buffer.writeUInt32LE(16,16)
  buffer.writeUInt16LE(1,20); buffer.writeUInt16LE(1,22)
  buffer.writeUInt32LE(rate,24); buffer.writeUInt32LE(rate*2,28)
  buffer.writeUInt16LE(2,32); buffer.writeUInt16LE(16,34)
  buffer.write('data',36); buffer.writeUInt32LE(n*2,40)
  for(let i=0;i<n;i++)buffer.writeInt16LE(Math.round(16000*Math.sin(i*2*Math.PI*f/rate)),44+i*2)
  return {name:f+'.wav',mimeType:'audio/wav',buffer}
}
async function test(){
  const browser=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
  try{
    const page=await browser.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror',console.error)
    page.on('console',m=>console.log(m.text()))
    await page.goto(pathToFileURL('index.html').href)
    await page.setInputFiles('#file',wav(220))
    await page.waitForFunction(()=>document.querySelector('#ref').textContent==='A3')
    await page.click('#guide')
    await page.setInputFiles('#file',wav(440))
    await page.waitForFunction(()=>document.querySelector('#ref').textContent==='A4')
    await page.selectOption('#shift','-12')
    await page.click('#mic')
    await page.waitForSelector('#mic[aria-pressed=true]')
    await page.click('#play')
    await page.waitForFunction(()=>pos>.65)
    await page.click('#b')
    await page.click('#loop')
    await page.waitForFunction(()=>ctx.currentTime-origin>B+.2 && pos<B)
    assert.ok(await page.evaluate(()=>take.some(Number.isFinite)))
    await page.click('#play')
    await page.click('#mic')
    await page.setViewportSize({width:375,height:800})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=375))
    console.log('Passed pitch, import, guide, mic, loop and mobile checks')
    if(process.argv.includes('--practice')){
      page.setDefaultTimeout(30000)
      await page.goto(pathToFileURL('practice/index.html').href)
      await page.waitForSelector('#backing')
      assert.equal(await page.inputValue('#shift'),'-12')
      console.log(await page.evaluate(()=>[song.duration,notes.filter(Boolean).length,pos]))
      await page.click('#play')
      await page.waitForFunction(()=>pos>window.practiceTrack.start+.3)
      await page.click('#backing')
      await page.waitForFunction(()=>source && pos>window.practiceTrack.start+.8)
      assert.equal(await page.getAttribute('#backing','aria-pressed'),'true')
      console.log('Passed prepared track playback and backing switch')
    }
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
