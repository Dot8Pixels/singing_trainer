// Store pitch snapshots on the recording timeline, independent of future
// changes to the library or repeated passes through the same phrase.
let recording=null, review=null, busy=false, database
const temporary=new Map()
const info=text=>$('recInfo').textContent=text

async function storeTake(method,value){
  if(!database)database=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('vocaline-takes',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('takes',{keyPath:'id'})
    open.onsuccess=()=>resolve(open.result)
    open.onerror=()=>reject(open.error)
  })
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('takes',method==='get'?'readonly':'readwrite')
    const request=tx.objectStore('takes')[method](value)
    tx.oncomplete=()=>resolve(request.result)
    tx.onabort=()=>reject(tx.error)
  })
}

function lockPractice(locked){
  if($('backing'))$('backing').disabled=!!review
  if($('background'))$('background').disabled=!!review
  for(const id of ['mic','load','library-open','a','b','bounds','loop','shift','duet','delay','zero','clear']){
    if($(id))$(id).disabled=locked
  }
  $('reset').disabled=$('seek').disabled=locked && !review
}
function recordPitch(clock,note){
  if(!recording)return
  const i=Math.round((clock-recording.start)*25)
  if(i>=0)recording.data.voice[i]=note
}
function finishRecording(){
  if(!recording)return
  const current=recording
  recording=null
  clearInterval(current.timer)
  busy=true
  $('record').disabled=true
  pressed('record',false)
  $('record').textContent='● อัดเสียง'
  info('กำลังบันทึก…')
  const {recorder,data,start,track}=current
  data.duration=ctx.currentTime-start
  const position=takePosition(track)
  for(let i=0;i<Math.ceil(data.duration*25);i++){
    const t=position(i/25)
    const j=Math.round(t*25)
    data.target.push(track.notes[j]??null)
    if(track.harmony)data.second.push(track.harmony[j]??null)
  }
  if(recorder.state!=='inactive')recorder.stop()
  if(current.autoMic && stream)micOff()
}

$('record').onclick=async()=>{
  if(recording){if(background)endPractice();else stop();return}
  if(busy || review || $('play').disabled || $('backing')?.disabled || $('mic').disabled)return
  const autoMic=!stream
  busy=true
  $('record').disabled=true
  $('history').disabled=true
  try{
    if(!window.MediaRecorder)throw Error('เครื่องนี้ไม่รองรับการอัดเสียง')
    if(autoMic)await $('mic').onclick()
    if(!stream || document.hidden)throw Error('เปิดไมค์ก่อนอัดเสียง')
    await ctx.resume()
    const recorder=new MediaRecorder(stream)
    const chunks=[]
    const data={id:Date.now(),title:$('title').textContent,shift:$('shift').value,delay:Number($('delay').value)/1000,
      center,voice:[],target:[],second:[],mode:$('duet')?.selectedOptions[0].textContent}
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    recorder.onerror=()=>{if(recording?.recorder===recorder)stop()}
    recorder.onstop=async()=>{
      if(recording?.recorder===recorder)stop()
      try{
        if(!chunks.length || data.duration<.25){info('เสียงสั้นเกินไป กรุณาอัดใหม่');return}
        data.audio=new Blob(chunks,{type:recorder.mimeType})
        const {audio,voice,target,second,...summary}=data
        temporary.set(data.id,{summary,data})
        await storeTake('put',{id:data.id,summary,data})
        temporary.delete(data.id)
        info('บันทึกแล้ว · กด “เสียงที่อัดไว้” เพื่อฟังพร้อมกราฟ')
      }catch{
        info('บันทึกถาวรไม่ได้ ฟังได้ในหน้านี้ก่อนเปลี่ยนเพลง')
      }finally{
        busy=false
        lockPractice(false)
        $('record').disabled=$('history').disabled=false
      }
    }
    resumePractice()
    if(!source)start()
    if(!source)throw Error('กรุณารอให้เพลงโหลดเสร็จ')
    const startTime=ctx.currentTime
    const timing={offset:startTime-origin,loop,a:A,b:B,jumps:[]}
    if($('backing'))data.sync={id:songId,...timing}
    recorder.start(1000)
    const timer=setInterval(()=>info((suspended?'พักอัด ':'กำลังอัด ')+time(ctx.currentTime-startTime)),500)
    recording={start:startTime,recorder,data,autoMic,timer,track:{...timing,notes,harmony}}
    syncSession()
    lockPractice(true)
    pressed('record',true)
    $('record').textContent='■ หยุดอัด'
    $('record').disabled=false
    info('กำลังอัด 0:00')
  }catch(e){
    if(autoMic && stream)micOff()
    info(e.message)
    busy=false
    $('history').disabled=$('record').disabled=false
  }
}

async function playTake(id){
  const item=temporary.get(id)||await storeTake('get',id)
  const data=item.data
  const audio=await ctx.decodeAudioData(await data.audio.arrayBuffer())
  stop()
  micOff()
  if(background)$('background').click()
  review={data,song,notes,harmony,take,center,A,B,loop,pos,shift:$('shift').value,
    title:$('title').textContent,status:$('status').textContent}
  song=audio
  // Keep the entire microphone recording and delay the graph to match it.
  const pad=Array(Math.round((data.delay||0)*25)).fill(null)
  notes=pad.concat(data.target)
  harmony=data.second.length?pad.concat(data.second):null
  take=pad.concat(data.voice)
  center=data.center
  A=pos=0
  B=song.duration
  loop=false
  $('shift').value=data.shift
  $('title').textContent=data.title
  statusText('ฟังเสียงที่อัดไว้ · '+new Date(id).toLocaleString('th-TH')+(data.mode?' · '+data.mode:''))
  if($('harmony'))$('harmony').hidden=!harmony
  if(harmony && !$('harmony')){
    const label=document.createElement('span')
    label.id='reviewHarmony'
    label.textContent='━ แนวที่สอง'
    label.style.color='#bdaaff'
    $('ref').parentElement.after(label)
  }
  $('exportTake').hidden=$('return').hidden=false
  $('record').hidden=$('history').hidden=true
  lockPractice(true)
  $('takes').close()
  info('เสียงไมค์และกราฟที่บันทึกไว้')
  markers()
  start()
}
$('return').onclick=()=>{
  stop()
  const saved=review
  review=null
  $('reviewHarmony')?.remove()
  ;({song,notes,harmony,take,center,A,B,loop,pos}=saved)
  $('shift').value=saved.shift
  $('title').textContent=saved.title
  statusText(saved.status)
  if($('harmony'))$('harmony').hidden=!harmony
  $('exportTake').hidden=$('return').hidden=true
  $('record').hidden=$('history').hidden=false
  lockPractice(false)
  info('อัดเฉพาะไมค์พร้อมกราฟ · เก็บในเครื่อง')
  markers()
}
async function listTakes(){
  const items=new Map([...temporary].map(([id,row])=>[id,row.summary]))
  try{
    await storeTake('get',0)
    await new Promise((resolve,reject)=>{
      const request=database.transaction('takes').objectStore('takes').openCursor()
      request.onerror=()=>reject(request.error)
      request.onsuccess=()=>{
        const cursor=request.result
        if(!cursor)return resolve()
        items.set(cursor.key,cursor.value.summary)
        cursor.continue()
      }
    })
  }catch{info('อ่านประวัติในเครื่องไม่ได้')}
  const list=$('takeList')
  list.replaceChildren()
  if(!items.size)list.textContent='ยังไม่มีเสียงที่อัดไว้'
  for(const [id,row] of [...items].sort((a,b)=>b[0]-a[0])){
    const box=document.createElement('div')
    box.textContent=row.title
    const detail=document.createElement('small')
    detail.textContent=new Date(id).toLocaleString('th-TH')+' · '+time(row.duration)
    const play=document.createElement('button'),remove=document.createElement('button')
    play.textContent='ฟังพร้อมกราฟ'
    play.onclick=async()=>{
      play.disabled=true
      try{await ctx.resume();await playTake(id)}
      catch{detail.textContent='เปิดเสียงไม่ได้ ลองอัดใหม่';play.disabled=false}
    }
    remove.textContent='ลบ'
    remove.onclick=async()=>{
      if(remove.textContent==='ลบ'){remove.textContent='ยืนยันลบ';return}
      if(!temporary.delete(id))await storeTake('delete',id)
      await listTakes()
    }
    box.append(detail,play,remove)
    list.append(box)
  }
}
$('history').onclick=()=>{
  if(busy||$('play').disabled)return
  stop()
  $('takes').showModal()
  listTakes()
}
$('closeTakes').onclick=()=>$('takes').close()
