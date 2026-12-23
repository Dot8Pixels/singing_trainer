// Android-only session controls. AudioContext suspension keeps all graph,
// loop and recording timestamps on one continuous practice clock.
let background=false, suspended=false
const nativePractice=window.PracticeBackground
function syncSession(){
  if(!nativePractice)return
  if(!background || !source || review){
    nativePractice.end()
    return
  }
  const t=playbackTime(ctx.currentTime,origin,loop,A,B)
  nativePractice.update($('title').textContent,Math.floor(t),Math.floor(song.duration),suspended,!!stream,!!recording)
}
function resumePractice(){
  if(!suspended)return
  suspended=false
  stream?.getAudioTracks().forEach(t=>t.enabled=true)
  if(recording?.recorder.state==='paused')recording.recorder.resume()
  ctx.resume()
  $('play').textContent='Ⅱ พัก'
  repaint()
}
function endPractice(){
  stop()
  micOff()
  pos=loop?A:0
  syncSession()
}
function togglePractice(){
  if(!source)return start()
  if(!background || review)return stop()
  if(suspended)resumePractice()
  else{
    pos=playbackTime(ctx.currentTime,origin,loop,A,B)
    suspended=true
    if(recording?.recorder.state==='recording')recording.recorder.pause()
    stream?.getAudioTracks().forEach(t=>t.enabled=false)
    ctx.suspend()
    $('play').textContent='▶ เล่นต่อ'
  }
  syncSession()
}
if(nativePractice){
  const button=document.createElement('button')
  button.id='background'
  button.textContent='ซ้อมเบื้องหลัง'
  button.setAttribute('aria-pressed','false')
  const end=document.createElement('button')
  end.textContent='■ จบการซ้อม'
  end.hidden=true
  end.onclick=endPractice
  $('mic').after(button,end)
  function setMode(enabled){
    background=enabled
    end.hidden=!enabled
    pressed('background',enabled)
    button.textContent=enabled?'✓ ซ้อมเบื้องหลัง':'ซ้อมเบื้องหลัง'
    if(!enabled && suspended)endPractice()
    syncSession()
    statusText(enabled?'เมื่อเล่นเพลง สลับแอปได้ ไมค์ที่เปิดอยู่จะทำงานต่อ · กดจบการซ้อมเพื่อปิด':'ปิดการซ้อมเบื้องหลังแล้ว')
  }
  button.onclick=()=>background?setMode(false):nativePractice.enable()
  window.practiceCommand=action=>{
    if(action==='enable')return setMode(true)
    if(action==='failed'){
      setMode(false)
      if(document.hidden)pauseSession()
      statusText('เริ่มซ้อมเบื้องหลังไม่ได้ ตรวจสอบสิทธิ์แจ้งเตือนและไมค์')
      return
    }
    if(!background || review || !source)return
    if(action==='end')return endPractice()
    if(action==='toggle')return togglePractice()
    if(!recording && (action==='prev'||action==='next')){
      const t=playbackTime(ctx.currentTime,origin,loop,A,B)
      const wasPaused=suspended
      jump(Math.max(loop?A:0,Math.min((loop?B:song.duration)-.01,t+(action==='prev'?-5:5))))
      if(wasPaused)togglePractice()
    }
    syncSession()
  }
}
