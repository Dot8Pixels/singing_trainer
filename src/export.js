// All export times use the saved microphone timeline, including every loop.
function wavMix(voice,music,data,from,to,v,m){
  const rate=voice.sampleRate,first=Math.round(from*rate)
  const count=Math.min(voice.length,Math.round(to*rate))-first
  const bytes=new ArrayBuffer(44+count*2), view=new DataView(bytes)
  const tag=(at,s)=>new Uint8Array(bytes,at,s.length).set(new TextEncoder().encode(s))
  const u32=(at,x)=>view.setUint32(at,x,true)
  tag(0,'RIFF');u32(4,bytes.byteLength-8);tag(8,'WAVEfmt ');u32(16,16)
  u32(20,65537);u32(24,rate);u32(28,rate*2);u32(32,16*65536+2)
  tag(36,'data');u32(40,count*2)
  const mic=voice.getChannelData(0)
  const l=music?.getChannelData(0),r=music?.getChannelData(music.numberOfChannels-1)
  let position=music && takePosition(data.sync)
  function sample(i){
    let value=mic[first+i]*v
    const t=(first+i)/rate-(data.delay||0)
    if(music && t>=0){
      const pos=position(t)
      const j=Math.floor(pos*music.sampleRate)
      if(j>=0 && j<l.length)value+=(l[j]+r[j])*.5*m
    }
    return value
  }
  let peak=1
  if(music)for(let i=0;i<count;i++)peak=Math.max(peak,Math.abs(sample(i)))
  if(music)position=takePosition(data.sync)
  for(let i=0;i<count;i++)view.setInt16(44+2*i,Math.round(32767*sample(i)/peak),true)
  return new Blob([bytes],{type:'audio/wav'})
}

function graphPage(data,from,to,rows,page,total){
  const c=document.createElement('canvas')
  c.width=1400;c.height=145+rows*360
  const p=c.getContext('2d')
  p.fillStyle='#fff';p.fillRect(0,0,c.width,c.height)
  function textAt(s,x,y,color='#143f3c',size=22,width=1300){
    p.fillStyle=color;p.font=size+'px sans-serif';p.fillText(s,x,y,width)
  }
  textAt('Vocaline   /   '+data.title,32,41,'#143f3c',29)
  textAt(new Date(data.id).toLocaleString('th-TH')+'    '+(data.mode||'')+'    '+from.toFixed(2)+' – '+to.toFixed(2)+' วิ    ·    '+page+'/'+total,32,80)
  const colors=['#007567','#8051c0','#c15a00']
  textAt('━ ทำนอง ('+data.shift/12+' อ็อกเทฟ)',32,118,colors[0])
  if(harmony)textAt('━ แนวที่สอง',350,118,colors[1])
  textAt('━ เสียงคุณ',585,118,colors[2])
  const lines=[notes,harmony,take]
  for(let row=0;row<rows;row++){
    const a=from+row*20,b=Math.min(to,a+20)
    const start=Math.ceil(a*25),end=Math.ceil(b*25)
    const value=(k,i)=>lines[k]?.[i]==null?null:lines[k][i]+(k===2?0:Number(data.shift))
    let lo=Infinity,hi=-Infinity
    for(let i=start;i<end;i++)for(let k=0;k<3;k++){
      const n=value(k,i)
      if(n!==null){lo=Math.min(lo,n);hi=Math.max(hi,n)}
    }
    if(!Number.isFinite(lo))lo=hi=data.center+Number(data.shift)
    const mid=(lo+hi)/2,half=Math.max(7,(hi-lo)/2+2)
    const top=145+row*360
    const x=t=>80+1260*(t-a)/(b-a),y=n=>top+145+(mid-n)*145/half
    for(let n=Math.ceil(mid-half);n<=mid+half;n++){
      if(n%(half>14?4:2))continue
      p.fillStyle='#d4e3e0';p.fillRect(75,y(n),1270,1)
      textAt(name(n),8,y(n)+6,'#426766',18)
    }
    for(let t=a;t<b-.001;t+=(b-a)/10){
      p.fillStyle='#e2ece9';p.fillRect(x(t),top,1,290)
      textAt(t.toFixed(2)+'s',x(t)-20,top+320,'#426766',18)
    }
    for(let k=0;k<3;k++){
      let last=null
      p.lineWidth=4;p.lineCap='round';p.strokeStyle=colors[k]
      for(let i=start;i<end;i++){
        const n=value(k,i)
        if(n===null)continue
        if(last!==null && (k!==1||i-last<=6)){
          p.setLineDash(connectsPitch(i-last,Math.abs(n-value(k,last)))?[]:[1,9])
          p.beginPath();p.moveTo(x(last/25),y(value(k,last)));p.lineTo(x(i/25),y(n));p.stroke()
        }
        p.fillStyle=colors[k];p.beginPath();p.arc(x(i/25),y(n),2,0,Math.PI*2);p.fill()
        last=i
      }
    }
  }
  return c
}

function graphFile(data,a,b,pdf){
  const rows=Math.ceil((b-a)/20)
  if(!pdf){
    if(rows>36)throw Error('ช่วงยาวเกิน 12 นาที กรุณาเลือก PDF หรือแบ่งช่วง')
    const c=graphPage(data,a,b,rows,1,1)
    return new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(Error('สร้างภาพไม่ได้'))))
  }
  // One JPEG per PDF page preserves Thai labels without external fonts.
  const pages=Math.ceil(rows/5),chunks=[],offsets=[0]
  let size=0
  const add=v=>{chunks.push(v);size+=v.length}
  const object=(id,s)=>{offsets[id]=size;add(id+' 0 obj\n'+s+'\nendobj\n')}
  add('%PDF-1.4\n')
  object(1,'<< /Type /Catalog /Pages 2 0 R >>')
  object(2,'<< /Type /Pages /Count '+pages+' /Kids ['+Array.from({length:pages},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>')
  for(let i=0;i<pages;i++){
    const c=graphPage(data,a+i*100,Math.min(b,a+(i+1)*100),Math.min(5,rows-i*5),i+1,pages)
    const jpeg=Uint8Array.from(atob(c.toDataURL('image/jpeg',.94).split(',')[1]),v=>v.charCodeAt(0))
    const id=3+i*3,h=Math.round(c.height*595/c.width)
    const cmd='q 595 0 0 '+h+' 0 '+(842-h)+' cm /Im Do Q'
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>')
    object(id+1,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'\nendstream')
    offsets[id+2]=size
    add((id+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n')
    add(jpeg);add('\nendstream\nendobj\n')
    c.width=0
  }
  const xref=size
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  for(const off of offsets.slice(1))add(String(off).padStart(10,'0')+' 00000 n \n')
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF')
  return new Blob(chunks,{type:'application/pdf'})
}

const exportDialog=$('exports')
const exportMessage=msg=>$('exportStatus').textContent=msg
let previewUrl,mixCache
var exportBusy=false
document.addEventListener('visibilitychange',()=>{if(document.hidden)$('previewAudio').pause()})
function clearPreview(){
  if(previewUrl){
    $('previewAudio').pause()
    $('previewAudio').removeAttribute('src')
    $('previewAudio').hidden=true
    URL.revokeObjectURL(previewUrl)
    previewUrl=null
  }
}
exportDialog.onclose=()=>{clearPreview();mixCache=null}
exportDialog.oncancel=e=>{if(exportBusy)e.preventDefault()}
$('closeExport').onclick=()=>exportDialog.close()
$('scope').onchange=()=>{
  const custom=$('scope').value==='section',visible=$('scope').value==='view'
  $('from').disabled=$('to').disabled=!custom
  $('from').value=visible?+left.toFixed(3):0
  $('to').value=visible?Math.min(song.duration,left+span):song.duration
  if(custom)$('to').value=Math.floor(song.duration*100)/100
  clearPreview()
}
function updateMix(){
  $('musicGain').disabled=$('mixMode').value==='voice'
  for(const id of ['voiceGain','musicGain'])$(id).nextElementSibling.textContent=$(id).value+'%'
  clearPreview()
}
exportDialog.oninput=updateMix
$('exportTake').onclick=()=>{
  stop()
  $('exportTitle').textContent=review.data.title
  $('scope').value='all'
  $('scope').onchange()
  $('mixMode').value='voice'
  $('mixMode').disabled=!review.data.sync
  $('mixHint').textContent=review.data.sync?'':'รายการนี้ไม่มีข้อมูลซิงก์เพลง ส่งออกได้เฉพาะเสียงไมค์และกราฟ'
  updateMix()
  exportMessage('')
  exportDialog.showModal()
}
async function musicFor(data,mode){
  if(mode==='voice')return null
  if(mixCache?.mode===mode)return mixCache.audio
  const id=data.sync.id
  if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*$/u.test(id))throw Error('ไม่พบเพลง')
  let audio
  if(id===songId && window.practiceTrack?.audioFor){
    audio=await window.practiceTrack.audioFor(mode)
  }else{
    const saved=window.practiceTrack
    const script=document.createElement('script')
    try{
      window.practiceTrack=null
      script.src=songAssets+'song-'+encodeURIComponent(id)+'.js'
      await new Promise((ok,fail)=>{script.onload=ok;script.onerror=()=>fail(Error('ไม่พบเพลงต้นทาง')) ;document.head.append(script)})
      const track=window.practiceTrack
      if(!track||track.title!==data.title)throw Error('ไม่พบเพลงที่ตรงกับรายการนี้')
      audio=await decodeTrack(track[mode])
    }finally{window.practiceTrack=saved;script.remove()}
  }
  mixCache={mode,audio}
  return audio
}
async function saveExport(blob,filename){
  if(window.VocalineFiles){
    if(!VocalineFiles.begin(filename,blob.type))throw Error('ยังบันทึกไฟล์ไม่ได้')
    for(let i=0;i<blob.size;i+=196608){
      const bytes=new Uint8Array(await blob.slice(i,i+196608).arrayBuffer())
      let binary=''
      for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192))
      if(!VocalineFiles.append(btoa(binary)))throw Error('พื้นที่บันทึกไม่เพียงพอ')
    }
    VocalineFiles.finish()
    exportMessage('เลือกตำแหน่งบันทึกไฟล์')
  }else{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download=filename;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    exportMessage('ส่งไฟล์ให้เบราว์เซอร์แล้ว')
  }
}
window.exportResult=exportMessage
async function runExport(kind){
  if(exportBusy)return
  const a=$('from').valueAsNumber,b=Math.min(song.duration,$('to').valueAsNumber)
  if(!(a>=0 && b-a>=.04 && $('to').valueAsNumber<=song.duration))return exportMessage('กำหนด A ก่อน B อย่างน้อย 0.04 วินาที ภายในเวลาที่อัด')
  clearPreview()
  const {data}=review,mode=$('mixMode').value
  const controls=[...exportDialog.querySelectorAll('input,select,button')].filter(el=>!el.disabled)
  controls.forEach(el=>el.disabled=true)
  exportBusy=true
  exportMessage('กำลังเตรียมไฟล์…')
  try{
    let blob
    if(kind==='png'||kind==='pdf')blob=await graphFile(data,a,b,kind==='pdf')
    else{
      const music=await musicFor(data,mode)
      blob=wavMix(song,music,data,a,b,+$('voiceGain').value/100,+$('musicGain').value/100)
    }
    if(kind==='preview'){
      const el=$('previewAudio')
      el.src=previewUrl=URL.createObjectURL(blob)
      el.hidden=false
      exportMessage('')
      await el.play()
    }else await saveExport(blob,'Vocaline-'+data.id+'-'+a.toFixed(2)+'-'+b.toFixed(2)+(kind==='wav'?'-'+mode:'')+'.'+kind)
  }catch(e){exportMessage(e.message||'ส่งออกไม่สำเร็จ')}
  finally{exportBusy=false;controls.forEach(el=>el.disabled=false)}
}
for(const kind of ['png','pdf','wav','preview'])$(kind).onclick=()=>runExport(kind)
