const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'), g=canvas.getContext('2d')
const ctx=new AudioContext(), gain=ctx.createGain()
gain.connect(ctx.destination)
$('volume').oninput=()=>gain.gain.value=+$('volume').value
$('volume').oninput()
let song=ctx.createBuffer(1,ctx.sampleRate*16,ctx.sampleRate)
let notes=[],take=[],source,origin,pos=0,A=0,B=16,loop=false,center=56
let stream,analyser,frame,last=-1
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
  $('a').textContent='A '+A.toFixed(1)+'s'
  $('b').textContent='B '+B.toFixed(1)+'s'
  $('seek').max=song.duration
  pressed('loop',loop)
}
function stop(){
  if(source){ source.stop();source.disconnect();source=null }
  $('play').textContent='▶ Play'
}
function start(){
  ctx.resume()
  stop()
  if(loop && (pos<A || pos>=B)) pos=A
  if(pos>=song.duration) pos=0
  source=ctx.createBufferSource()
  source.buffer=song
  source.connect(gain)
  source.loop=loop
  source.loopStart=A
  source.loopEnd=B
  origin=ctx.currentTime-pos
  source.start(0,pos)
  $('play').textContent='Ⅱ Pause'
}
function jump(t){
  pos=Math.max(0,Math.min(song.duration,t))
  if(source) start()
}
$('play').onclick=()=>source?stop():start()
$('reset').onclick=()=>jump(loop?A:0)
$('seek').oninput=()=>jump(+$('seek').value)
$('clear').onclick=()=>take=[]
for(const key of ['a','b','loop']) $(key).onclick=()=>{
  if(key==='loop') loop=!loop
  else if(key==='a' && pos<B-.2) A=pos
  else if(key==='b' && pos>A+.2) B=pos
  else return statusText('Set A at least 0.2 seconds before B.')
  markers()
  if(source) start()
}
function micOff(){
  stream?.getTracks().forEach(t=>t.stop())
  stream=analyser=null
  pressed('mic',false)
  $('mic').textContent='Turn on mic'
}
$('mic').onclick=async()=>{
  if(stream) return micOff()
  $('mic').disabled=true
  try{
    await ctx.resume()
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
    analyser=ctx.createAnalyser()
    analyser.fftSize=2048
    frame=new Float32Array(analyser.fftSize)
    ctx.createMediaStreamSource(stream).connect(analyser)
    stream.getAudioTracks()[0].onended=micOff
    pressed('mic',true)
    $('mic').textContent='● Turn off mic'
  }catch{
    micOff()
    statusText('Check your microphone and browser permissions, then try again.')
  }finally{$('mic').disabled=false}
}
addEventListener('pagehide',micOff)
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
      if(typeof data==='number') statusText('Analyzing melody '+data+'%')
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
  statusText('Reading file…')
  try{
    const audio=await ctx.decodeAudioData(await file.arrayBuffer())
    const result=await extract(audio)
    const valid=result.filter(x=>x!=null).sort((a,b)=>a-b)
    if(!valid.length) return statusText('No pitch detected. Try a file with clearer vocals.')
    notes=result
    center=Math.round(valid[valid.length>>1])
    viewCenter=center
    $('backing')?.remove()
    song=audio
    $('title').textContent=file.name
    A=0; B=song.duration; loop=false; $('shift').value='0'
    pos=0; take=[]; markers()
    statusText('Melody estimated from the full mix. Instruments may affect the graph.')
  }catch(e){
    console.error(e)
    statusText('Unable to open this file. Try WAV or MP3.')
  }finally{$('load').disabled=$('play').disabled=false}
}
let left=0,span=12,viewCenter=center
canvas.onclick=e=>jump(left+span*(e.offsetX-40)/(canvas.clientWidth-50))
function draw(){
  requestAnimationFrame(draw)
  if(source){
    pos=ctx.currentTime-origin
    if(loop && pos>=B) pos=A+(pos-A)%(B-A)
    if(pos>=song.duration){pos=song.duration;stop()}
  }
  const idx=Math.round(pos*25), shift=+$('shift').value
  if(source && analyser && idx!==last){
    analyser.getFloatTimeDomainData(frame)
    take[idx]=pitch(frame,ctx.sampleRate)
  }
  last=idx
  $('clock').textContent=time(pos)+' / '+time(song.duration)
  $('seek').value=pos
  $('voice').textContent=name(take[idx])
  $('ref').textContent=name(notes[idx]==null?null:notes[idx]+shift)
  const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  }
  g.setTransform(d,0,0,d,0,0)
  g.clearRect(0,0,w,h)
  span=Math.min(song.duration,w<550?6:12)
  left=Math.max(0,Math.min(song.duration-span,pos-span*.35))
  const x=t=>40+(t-left)*(w-50)/span
  // Follow sustained changes of register without chasing individual outliers.
  const target=notes[idx]
  if(target!=null && Math.abs(target-viewCenter)>10 &&
     Math.abs(notes[idx-1]-target)<2 && Math.abs(notes[idx+1]-target)<2)
    viewCenter+=Math.sign(target-viewCenter)
  const mid=viewCenter+shift
  const y=n=>12+(mid+14-n)*(h-44)/28
  g.font='12px Consolas'
  g.fillStyle='#a3bfb9'
  for(let n=mid-14;n<=mid+14;n++){
    const major=[0,4,7].includes(n%12)
    g.fillStyle=major?'#395554':'#203d3e'
    g.fillRect(40,y(n),w-40,1)
    if(major){g.fillStyle='#a3bfb9';g.fillText(name(n),1,y(n)+4)}
  }
  g.fillStyle='#a3bfb9'
  for(let i=Math.ceil(left);i<=left+span;i++)
    if(x(i)<w-18) g.fillText(time(i),x(i)-12,h-4)
  g.save()
  g.beginPath();g.rect(40,0,w-40,h-22);g.clip()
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
        gaps.moveTo(px,py);gaps.lineTo(u,v)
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
  trace(take,0,'#ffce84',3)
  g.fillStyle='white';g.fillRect(x(pos),0,1.5,h)
  g.restore()
}
async function openPractice(track){
  const button=document.createElement('button')
  button.id='backing'
  button.textContent='Use backing track'
  const decode=base64=>ctx.decodeAudioData(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer)
  $('load').disabled=$('play').disabled=true
  statusText('Loading practice track…')
  try{
    const mix=await decode(track.original)
    const backing=await decode(track.originalBacking)
    song=mix
    B=Math.min(mix.duration,backing.duration)
    pos=Math.min(track.start,B)
    notes=track.melody
    viewCenter=center=track.center
    $('title').textContent=track.title
    $('shift').value='-12'
    $('shift').parentElement.after(button)
    button.onclick=()=>{
      song=song===mix?backing:mix
      button.textContent=song===mix?'Use backing track':'Restore vocals'
      pressed('backing',song===backing)
      if(source) start()
    }
    statusText('The melody comes from AI-isolated vocals. Some speech or instruments may still appear.')
    markers()
  }catch(e){
    console.error(e)
    demo()
    statusText('Unable to load the practice track. Try importing the song again.')
  }finally{
    $('load').disabled=$('play').disabled=false
  }
}
const songId=new URLSearchParams(location.search).get('song')
if(songId && /^[a-z0-9][a-z0-9-]*$/.test(songId)){
  $('load').disabled=$('play').disabled=true
  statusText('Loading practice track…')
  const script=document.createElement('script')
  script.src='library/.cache/song-'+songId+'.js'
  script.onload=()=>{if(window.practiceTrack)openPractice(window.practiceTrack)}
  script.onerror=()=>{
    demo()
    $('load').disabled=$('play').disabled=false
    statusText('Song unavailable. Choose another song or rebuild the library.')
  }
  document.head.append(script)
}
else demo()
markers()
draw()
