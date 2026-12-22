const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'), g=canvas.getContext('2d')
const ctx=new AudioContext(), gain=ctx.createGain()
gain.connect(ctx.destination)
$('volume').oninput=()=>gain.gain.value=+$('volume').value
$('volume').oninput()
let song=ctx.createBuffer(1,ctx.sampleRate*16,ctx.sampleRate)
let notes=[],take=[],source,origin,pos=0,A=0,B=16,loop=false,center=56
let stream,analyser,frame,last=-1,guide=false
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
for(const id of ['load','guide']) $(id).onclick=()=>{
  guide=id==='guide'
  $('file').click()
}
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file) return
  $('file').value=''
  stop()
  $('load').disabled=$('guide').disabled=$('play').disabled=true
  statusText('Reading file…')
  try{
    const audio=await ctx.decodeAudioData(await file.arrayBuffer())
    if(guide && Math.abs(audio.duration-song.duration)>1)
      return statusText('Choose a vocal guide with the same start time and duration as the song.')
    const result=await extract(audio)
    const valid=result.filter(x=>x!=null).sort((a,b)=>a-b)
    if(!valid.length) return statusText('No pitch detected. Try a file with clearer vocals.')
    notes=result
    center=Math.round(valid[valid.length>>1])
    viewCenter=center
    if(!guide){
      $('backing')?.remove()
      $('key')?.remove()
      song=audio
      $('title').textContent=file.name
      A=0; B=song.duration; loop=false; $('shift').value='0'
    }
    pos=0; take=[]; markers()
    statusText(guide?'Melody from '+file.name:'The graph may follow instruments. For better results, load a vocal guide synced to the song.')
  }catch(e){
    console.error(e)
    statusText('Unable to open this file. Try WAV or MP3.')
  }finally{$('load').disabled=$('guide').disabled=$('play').disabled=false}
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
  $('load').disabled=$('guide').disabled=$('play').disabled=true
  statusText('Loading practice track…')
  try{
    const original=track.originalKey||'A',training=track.trainingKey||'C'
    const versions={[original]:[await decode(track.original),await decode(track.originalBacking)]}
    if(training!==original) versions[training]=[await decode(track.mix),await decode(track.backing)]
    const key=document.createElement('select')
    key.id='key'
    key.setAttribute('aria-label','Song key')
    key.add(new Option('Key '+original+' · Original',original))
    if(training!==original) key.add(new Option('Key '+training+' · Practice',training))
    let [mix,backing]=versions[original]
    song=mix
    B=Math.min(...Object.values(versions).flat().map(audio=>audio.duration))
    pos=Math.min(track.start,B)
    key.onchange=()=>{
      const instrumental=song===backing
      const offset=key.value===original?track.semitones:0
      notes=track.melody.map(n=>n==null?null:n-offset)
      viewCenter=center=track.center-offset
      take=[]
      mix=versions[key.value][0]
      backing=versions[key.value][1]
      song=instrumental?backing:mix
      if(source) start()
    }
    key.onchange()
    $('title').textContent=track.title
    $('shift').value='-12'
    $('guide').before(key,button)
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
    $('load').disabled=$('guide').disabled=$('play').disabled=false
  }
}
if(window.practiceTrack) openPractice(window.practiceTrack)
else demo()
markers()
draw()
function mountLibrary(){
  const root=new URL('.',document.currentScript.src)
  const dialog=document.createElement('dialog')
  dialog.id='library'
  dialog.setAttribute('aria-labelledby','library-title')
  dialog.innerHTML='<div class="row spread"><h2 id="library-title">Song library</h2><button aria-label="Close library">✕</button></div><input type="search" placeholder="Search by song or artist" aria-label="Search by song or artist"><div id="songs"></div>'
  const style=document.createElement('style')
  style.textContent=`
    #library{width:min(540px,94vw);max-height:85vh;padding:24px;border:0;border-radius:22px;color:#192f2c;background:#f5f5ef}
    #library::backdrop{background:#0b2728a6}
    #library h2{margin:0;font-size:23px}
    #library input{width:100%;padding:12px;border:1px solid #cad8d3;border-radius:12px;font:inherit;margin:18px 0;cursor:text}
    #songs a{display:block;text-decoration:none;color:inherit;background:white;border:1px solid #d7e1db;border-radius:14px;padding:15px;margin:9px 0;font-weight:600;overflow-wrap:anywhere}
    #songs a:hover,#songs a[aria-current]{border-color:#087461;background:#e4f6ee}
    #songs small{display:block;font-weight:400;margin-top:4px}
  `
  document.head.append(style)
  document.body.append(dialog)
  const open=document.createElement('button')
  open.id='library-open'
  open.textContent='♫ Library'
  $('load').before(open)
  const search=dialog.querySelector('input')
  const list=$('songs')
  const catalog=document.createElement('script')
  catalog.src=new URL('practice/catalog.js',root)
  function render(){
    const entries=window.vocalineSongs||[]
    const query=search.value.trim().toLowerCase()
    list.replaceChildren()
    for(const entry of [...entries,{title:'Warm-up in C',file:'index.html',detail:'Sample exercise'}]){
      if(!entry.title.toLowerCase().includes(query)) continue
      const link=document.createElement('a')
      link.href=new URL(entry.file,root)
      link.textContent=entry.title
      const info=document.createElement('small')
      info.textContent=entry.detail
      if(link.href===location.href && $('title').textContent===entry.title){
        link.setAttribute('aria-current','page')
        info.textContent+=' · Currently practicing'
        link.onclick=e=>{e.preventDefault();dialog.close()}
      }
      link.append(info)
      list.append(link)
    }
    if(!list.children.length) list.textContent='No songs found'
    open.textContent='♫ Library ('+entries.length+')'
  }
  search.oninput=render
  catalog.onload=render
  document.head.append(catalog)
  open.onclick=()=>{search.value='';render();dialog.showModal();search.focus()}
  dialog.querySelector('button').onclick=()=>dialog.close()
}
mountLibrary()
