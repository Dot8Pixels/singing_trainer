const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'), g=canvas.getContext('2d')
const ctx=new AudioContext(), gain=ctx.createGain()
gain.connect(ctx.destination)
$('volume').oninput=()=>gain.gain.value=+$('volume').value
$('volume').oninput()
let song=ctx.createBuffer(1,ctx.sampleRate*16,ctx.sampleRate)
let notes=[],take=[],source,origin,pos=0,A=0,B=16,loop=false,center=56
let harmony=null
let stream,disconnectMic,startedAt=0,firstFrame=0,micSession=0
let pendingPaint=0
let liveNote=null,liveIndex=-1
function repaint(){
  if(!pendingPaint)pendingPaint=requestAnimationFrame(draw)
}
new ResizeObserver(repaint).observe(canvas)
document.addEventListener('change',repaint)
$('delay').oninput=()=>{
  $('delayValue').textContent=$('delay').value+' มิลลิวินาที'
}
$('zero').onclick=()=>{$('delay').value=0;$('delay').oninput()}
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const name=n=>n==null?'–':'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')[Math.round(n)%12]+(Math.floor(Math.round(n)/12)-1)
const statusText=s=>$('status').textContent=s
const pressed=(id,on)=>$(id).setAttribute('aria-pressed',String(on))
function demo(){
  const data=song.getChannelData(0)
  const seq=[48,52,55,57,55,52,50,48,52,55,57,60,59,55,52,48]
  let phase=0
  for(let i=0;i<data.length;i++){
    const t=i/ctx.sampleRate, f=t%1, j=Math.floor(t)
    const n=seq[j]+((seq[j-1]??seq[j])-seq[j])*Math.max(0,1-f*7)**2+.1*Math.sin(t*31)
    phase+=2*Math.PI*440*2**((n-69)/12)/ctx.sampleRate
    data[i]=.22*Math.min(1,f*20,(1-f)*9)*(Math.sin(phase)+.22*Math.sin(2*phase))
    if(i%Math.round(ctx.sampleRate/25)===0) notes.push(n)
  }
}
function markers(){
  plannedNotes=null
  repaint()
  $('a').textContent='A '+A.toFixed(1)+' วิ'
  $('b').textContent='B '+B.toFixed(1)+' วิ'
  $('seek').max=song.duration
  pressed('loop',loop)
}
let accompaniment, karaoke=false, layers=[]
function releaseSources(){
  for(const {node,volume} of layers){
    node.stop()
    node.disconnect()
    volume.disconnect()
  }
  layers=[]
  source=null
}
function stop(){
  finishRecording()
  liveNote=null
  liveIndex=-1
  releaseSources()
  repaint()
  $('play').textContent='▶ เล่น'
  resumePractice()
  queueMicrotask(syncSession)
}
function start(){
  if((document.hidden && !background) || $('play').disabled)return
  ctx.resume()
  stop()
  if(loop && (pos<A || pos>=B)) pos=A
  if(pos>=song.duration) pos=0
  playFromPosition()
}
// Replace playback nodes without closing the mic, recorder or paused session.
function playFromPosition(){
  releaseSources()
  const buffers=accompaniment && !review?[song,accompaniment]:[song]
  layers=buffers.map((buffer,i)=>{
    const node=ctx.createBufferSource(),volume=ctx.createGain()
    node.buffer=buffer
    node.loop=loop
    node.loopStart=A
    node.loopEnd=B
    volume.gain.value=Number(i===(buffers.length===2 && karaoke?1:0))
    node.connect(volume).connect(gain)
    return {node,volume}
  })
  source=layers[0].node
  startedAt=ctx.currentTime
  origin=startedAt-pos
  const active=source
  source.onended=()=>{
    if(active!==source)return
    pos=song.duration
    stop()
    if(background)micOff()
  }
  for(const {node} of layers)node.start(startedAt,pos)
  repaint()
  $('play').textContent=suspended?'▶ เล่นต่อ':'Ⅱ พัก'
}
function jump(t){
  repaint()
  pos=Math.max(0,Math.min(song.duration,t))
  if(loop && (pos<A || pos>=B)){loop=false;markers()}
  if(source) start()
}
const stepInput=$('jumpSeconds')
let jumpSeconds=5
try{stepInput.value=localStorage.getItem('jumpSeconds')||5}catch{}
function updateJump(){
  jumpSeconds=Math.min(120,Math.max(1,Math.round(stepInput.valueAsNumber||5)))
  stepInput.value=jumpSeconds
  $('prev').textContent='−'+jumpSeconds+' วิ'
  $('next').textContent='+'+jumpSeconds+' วิ'
}
updateJump()
stepInput.onchange=()=>{
  updateJump()
  try{localStorage.setItem('jumpSeconds',jumpSeconds)}catch{}
  syncSession()
}
function skipBy(direction){
  const t=source?playbackTime(ctx.currentTime,origin,loop,A,B):pos
  pos=Math.max(loop?A:0,Math.min((loop?B:song.duration)-.01,t+direction*jumpSeconds))
  if(source){
    liveNote=null
    liveIndex=-1
    playFromPosition()
    if(recording)recording.track.jumps.push({at:startedAt-recording.start,offset:pos})
    syncSession()
  }
  repaint()
}
$('prev').onclick=()=>skipBy(-1)
$('next').onclick=()=>skipBy(1)
$('play').onclick=()=>togglePractice()
$('reset').onclick=()=>jump(loop?A:0)
$('seek').oninput=()=>jump(+$('seek').value)
$('clear').onclick=()=>{take=[];firstFrame=ctx.currentTime;repaint()}
$('bounds').onclick=()=>{
  A=0;B=song.duration;loop=false
  markers()
  if(source)start()
}
for(const key of ['a','b','loop']) $(key).onclick=()=>{
  if(key==='loop') loop=!loop
  else if(key==='a' && pos<=B-.2) A=pos
  else if(key==='b' && pos>=A+.2) B=pos
  else return statusText('ตั้งจุด A ก่อนจุด B อย่างน้อย 0.2 วินาที')
  markers()
  if(source) start()
}
function micOff(){
  finishRecording()
  liveNote=null
  micSession++
  disconnectMic?.()
  disconnectMic=null
  stream?.getTracks().forEach(t=>t.stop())
  stream=null
  pressed('mic',false)
  queueMicrotask(syncSession)
  $('mic').textContent='เปิดไมค์'
}
$('mic').onclick=async()=>{
  if(stream) return micOff()
  $('mic').disabled=true
  const session=++micSession
  try{
    await ctx.resume()
    const media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
    if(session!==micSession){media.getTracks().forEach(t=>t.stop());return}
    stream=media
    stream.getAudioTracks()[0].onended=micOff
    const release=await createMic(ctx,media,(stamp,note)=>{
      if(!source || session!==micSession)return
      const clock=stamp-Number($('delay').value)/1000
      // Delayed mic frames from just before a jump still belong in the take.
      recordPitch(clock,note)
      if(clock<Math.max(startedAt,firstFrame))return
      const t=playbackTime(clock,origin,loop,A,B)
      if(t>=0 && t<song.duration){
        liveNote=note
        liveIndex=Math.round(t*25)
        take[liveIndex]=note
      }
    })
    if(session!==micSession){release();return}
    disconnectMic=release
    pressed('mic',true)
    syncSession()
    $('mic').textContent='● ปิดไมค์'
  }catch{
    micOff()
    statusText('ตรวจสอบไมค์และสิทธิ์การใช้งานในเบราว์เซอร์ แล้วลองอีกครั้ง')
  }finally{$('mic').disabled=false}
}
function pauseSession(){
  stop()
  micOff()
}
addEventListener('pagehide',pauseSession)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && !(background && source && !review))pauseSession()
  else repaint()
})
function extract(buffer){
  const code=pitch.toString()+'\nonmessage='+analyze.toString()
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  const worker=new Worker(url)
  URL.revokeObjectURL(url)
  const samples=buffer.getChannelData(0).slice()
  if(buffer.numberOfChannels>1){
    const right=buffer.getChannelData(1)
    for(let i=0;i<samples.length;i++) samples[i]=(samples[i]+right[i])/2
  }
  return new Promise((resolve,reject)=>{
    worker.onerror=reject
    worker.onmessage=({data})=>{
      if(typeof data==='number') statusText('กำลังวิเคราะห์ทำนอง '+data+'%')
      else resolve(data)
    }
    worker.postMessage({samples,rate:buffer.sampleRate},[samples.buffer])
  }).finally(()=>worker.terminate())
}
$('load').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file) return
  $('file').value=''
  stop()
  $('load').disabled=$('play').disabled=true
  statusText('กำลังอ่านไฟล์…')
  try{
    const audio=await ctx.decodeAudioData(await file.arrayBuffer())
    const result=await extract(audio)
    const valid=result.filter(x=>x!=null).sort((a,b)=>a-b)
    if(!valid.length) return statusText('ตรวจไม่พบระดับเสียง ลองใช้ไฟล์ที่มีเสียงร้องชัดขึ้น')
    notes=result
    center=Math.round(valid[valid.length>>1])
    $('backing')?.remove()
    accompaniment=null
    karaoke=false
    $('duet')?.remove()
    $('harmony')?.remove()
    harmony=null
    song=audio
    $('title').textContent=file.name
    A=0; B=song.duration; loop=false; $('shift').value='0'
    pos=0; take=[]; markers()
    statusText('กราฟคำนวณจากเพลงเต็ม จึงอาจติดเสียงเครื่องดนตรี')
  }catch(e){
    console.error(e)
    statusText('เปิดไฟล์ไม่ได้ ลองใช้ไฟล์ WAV หรือ MP3')
  }finally{$('load').disabled=$('play').disabled=false}
}
let left=0,span=12,plannedNotes,plannedHarmony,viewAt
canvas.onclick=e=>!recording && jump(left+span*(e.offsetX-40)/(canvas.clientWidth-50))
function draw(){
  pendingPaint=0
  if(source){
    pos=playbackTime(ctx.currentTime,origin,loop,A,B)
    if(pos>=song.duration){pos=song.duration;stop();if(background)micOff()}
    else if(!suspended)repaint()
  }
  const idx=Math.round(pos*25), shift=+$('shift').value
  $('clock').textContent=time(pos)+' / '+time(song.duration)
  $('seek').value=pos
  // A captured frame arrives after its midpoint; show the latest measured note.
  const measured=source && stream?liveNote:take[idx]
  const at=source && stream?liveIndex:idx
  $('voice').textContent=name(measured)
  const cents=pitchDifference(measured,notes[at],harmony?.[at],shift)
  $('difference').textContent=cents==null?'':(cents>0?'+':'')+cents+' เซนต์'
  $('ref').textContent=name(notes[idx]==null?null:notes[idx]+shift)
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio)
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  }
  g.setTransform(d,0,0,d,0,0)
  g.clearRect(0,0,w,h)
  const compact=document.body.classList.contains('floating')
  span=Math.min(song.duration,compact?5:w<550?8:12)
  left=Math.max(0,Math.min(song.duration-span,pos-span*.3))
  const x=t=>40+(t-left)*(w-50)/span
  if(plannedNotes!==notes || plannedHarmony!==harmony){
    viewAt=planPitchView([notes,harmony],center,loop?[A,B]:null)
    plannedNotes=notes
    plannedHarmony=harmony
  }
  const view=viewAt(pos)
  const mid=view.center+shift,half=view.range/2
  const y=n=>compact?6+(mid+half-n)*(h-12)/view.range:12+(mid+half-n)*(h-44)/view.range
  g.font=compact?'10px sans-serif':'12px Consolas'
  g.fillStyle='#a3bfb9'
  for(let n=Math.ceil(mid-half);n<=mid+half;n++){
    const major=[0,4,7].includes(n%12)
    g.fillStyle=major?'#395554':'#203d3e'
    g.fillRect(40,y(n),w-40,1)
    if(major && (!compact || n%12===0)){g.fillStyle='#a3bfb9';g.fillText(name(n),1,y(n)+4)}
  }
  g.fillStyle='#a3bfb9'
  for(let i=Math.ceil(left);!compact && i<=left+span;i++)
    if(x(i)<w-18 && ((w-50)/span>=40 || i%2===0)) g.fillText(time(i),x(i)-12,h-4)
  g.save()
  g.beginPath();g.rect(40,0,w-40,compact?h:h-22);g.clip()
  if(loop){
    g.fillStyle='#ffce8410';g.fillRect(x(A),0,x(B)-x(A),h)
    g.fillStyle='#ffce84'
    for(const t of [A,B]) g.fillRect(x(t),0,2,h)
  }
  function trace(values,offset,color,width,glow=false){
    const solid=new Path2D(), gaps=new Path2D(), dots=new Path2D()
    const dot=(u,v)=>{dots.moveTo(u+3,v);dots.arc(u,v,3,0,2*Math.PI)}
    g.save()
    g.lineCap='round';g.lineJoin='round'
    g.strokeStyle=g.fillStyle=color
    // Include both ends even when the entire viewport falls inside a gap.
    let first=Math.min(values.length-1,Math.floor(left*25)),previous,px,py
    while(first>0 && values[first]==null) first--
    const end=(left+span)*25
    for(let i=Math.max(0,first);i<values.length;i++){
      if(values[i]==null)continue
      const u=x(i/25),v=y(values[i]+offset)
      if(previous===undefined){
        solid.moveTo(u,v)
        if(i===first && first===0 || i>first) dot(u,v)
      }else if(connectsPitch(i-previous,Math.abs(values[i]-values[previous]))){
        solid.lineTo(u,v)
      }else{
        if(values!==harmony || i-previous<=6){
          gaps.moveTo(px,py);gaps.lineTo(u,v)
        }
        dot(px,py);dot(u,v)
        solid.moveTo(u,v)
      }
      previous=i;px=u;py=v
      if(i>end) break
    }
    if(previous<=end) dot(px,py)
    if(glow){g.globalAlpha=.2;g.lineWidth=13;g.stroke(solid)}
    g.globalAlpha=1;g.lineWidth=width;g.stroke(solid);g.fill(dots)
    g.globalAlpha=.7;g.lineWidth=2;g.setLineDash([.5,6]);g.stroke(gaps)
    g.restore()
  }
  trace(notes,shift,'#80eace',4,true)
  if(harmony) trace(harmony,shift,'#bdaaff',3)
  trace(take,0,'#ffce84',3)
  g.fillStyle='white';g.fillRect(x(pos),0,1.5,h)
  g.restore()
  if(measured!=null && Math.abs(measured-mid)>half){
    const above=measured>mid
    const u=Math.max(42,Math.min(w-84,x(pos)-40))
    const v=above?0:h-46
    g.fillStyle='#ffce84'
    g.fillRect(u,v,80,23)
    g.fillStyle='#132e30'
    g.font='bold 15px sans-serif'
    g.fillText((above?'↑ ':'↓ ')+name(measured),u+9,v+17)
  }
}
function setupDuet(track){
  const {main,harmony:second}=track.duet
  const selector=document.createElement('select')
  selector.id='duet'
  selector.setAttribute('aria-label','เลือกแนวร้อง')
  for(const [id,label] of Object.entries({both:'แสดงสองแนว',high:'ซ้อมแนวสูง',low:'ซ้อมแนวต่ำ',old:'เทียบกราฟเดิม'}))
    selector.add(new Option(label,id))
  const legend=document.createElement('span')
  legend.id='harmony'
  legend.style.color='#bdaaff'
  legend.textContent='━ แนวที่สอง'
  $('ref').parentElement.after(legend)
  $('shift').parentElement.before(selector)
  selector.onchange=()=>{
    repaint()
    const mode=selector.value
    harmony=mode==='both'?second:null
    legend.hidden=!harmony
    if(mode==='old') notes=track.melody
    else if(mode==='both') notes=main
    else {
      const choose=mode==='high'?Math.max:Math.min
      notes=main.map((n,i)=>second[i]==null?n:choose(n,second[i]))
    }
    statusText(mode==='old'?'กราฟเดิมจากการจับเสียงเด่นทีละเสียง':
      harmony?'สีม่วงคือแนวที่สองเมื่อพบเสียงซ้อน ลองฟังช่วง 1:20–1:40':'ช่วงที่พบเสียงเดียว ทั้งสองแนวใช้ทำนองเดียวกัน')
  }
  selector.onchange()
}
async function decodeTrack(encoded){
  if(Uint8Array.fromBase64)return ctx.decodeAudioData(Uint8Array.fromBase64(encoded).buffer)
  const binary=atob(encoded)
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
  return ctx.decodeAudioData(bytes.buffer)
}
async function openPractice(track){
  const button=document.createElement('button')
  button.id='backing'
  button.textContent='ใช้ดนตรีล้วน'
  $('load').disabled=$('play').disabled=true
  statusText('กำลังโหลดเพลงซ้อม…')
  try{
    const mix=await decodeTrack(track.original)
    delete track.original
    const backing=await decodeTrack(track.originalBacking)
    delete track.originalBacking
    accompaniment=backing
    karaoke=false
    track.audioFor=async mode=>mode==='original'?mix:backing
    song=mix
    A=0
    loop=false
    take=[]
    B=mix.duration
    pos=Math.min(track.start,B)
    notes=track.melody
    center=track.center
    $('title').textContent=track.title
    $('shift').value='-12'
    $('shift').parentElement.after(button)
    button.setAttribute('aria-pressed','false')
    button.onclick=()=>{
      karaoke=!karaoke
      const now=ctx.currentTime
      layers.forEach(({volume},i)=>{
        const param=volume.gain, target=Number(i===Number(karaoke))
        const value=param.value
        param.cancelScheduledValues(now)
        param.setValueAtTime(value,now)
        param.linearRampToValueAtTime(target,now+.1)
      })
      button.textContent=karaoke?'เปิดเสียงร้องต้นฉบับ':'ใช้ดนตรีล้วน'
      pressed('backing',karaoke)
      syncSession()
    }
    statusText('กราฟทำนองมาจากเสียงร้องที่ AI แยกไว้ บางช่วงอาจมีเสียงพูดหรือดนตรีปน')
    if(track.duet)setupDuet(track)
    markers()
  }catch(e){
    console.error(e)
    demo()
    statusText('โหลดเพลงซ้อมไม่ได้ ลองนำเข้าเพลงอีกครั้ง')
  }finally{
    $('load').disabled=$('play').disabled=false
  }
}
const songId=new URLSearchParams(location.search).get('song')
const songAssets=document.documentElement.hasAttribute('data-android')?'songs/':'library/.cache/'
if(songId && /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*$/u.test(songId)){
  $('load').disabled=$('play').disabled=true
  statusText('กำลังโหลดเพลงซ้อม…')
  const script=document.createElement('script')
  script.src=songAssets+'song-'+encodeURIComponent(songId)+'.js'
  script.onload=()=>{if(window.practiceTrack)openPractice(window.practiceTrack)}
  script.onerror=()=>{
    demo()
    $('load').disabled=$('play').disabled=false
    statusText('ไม่พบเพลงนี้ ลองเลือกเพลงอื่นหรือสร้างคลังเพลงใหม่')
  }
  document.head.append(script)
}
else demo()
markers()
