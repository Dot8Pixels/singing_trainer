// Android-only session controls. AudioContext suspension keeps all graph,
// loop and recording timestamps on one continuous practice clock.
let background=false, suspended=false
const nativePractice=window.PracticeBackground
function syncSession(){
  if(!nativePractice)return
  if($('floating')){
    $('floating').disabled=!source || !!review
    $('floatState').textContent=suspended?'Ⅱ พัก':recording?'● REC':stream?'● MIC':'▶'
    if(accompaniment)$('floatState').textContent+=karaoke?' · ดนตรี':' · ต้นฉบับ'
    $('floatState').textContent+=' ±'+jumpSeconds+'s'
    $('floatState').classList.toggle('capturing',!!recording && !suspended)
  }
  if(!background || !source || review){
    nativePractice.end()
    return
  }
  const t=playbackTime(ctx.currentTime,origin,loop,A,B)
  nativePractice.update($('title').textContent,Math.floor(t),Math.floor(song.duration),suspended,!!stream,!!recording,jumpSeconds,accompaniment?Number(karaoke):-1)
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
  let pendingFloat=false
  if(nativePractice.supportsFloating?.()){
    const floating=document.createElement('button')
    floating.id='floating'
    floating.textContent='หน้าต่างลอย'
    floating.disabled=true
    button.after(floating)
    const state=document.createElement('b')
    state.id='floatState'
    $('clock').before(state)
    floating.onclick=()=>{
      if(background)nativePractice.enterFloating()
      else{
        pendingFloat=true
        nativePractice.enable()
      }
    }
  }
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
    if(action==='compact'||action==='full'){
      document.body.classList.toggle('floating',action==='compact')
      repaint()
      return
    }
    if(action==='floatingFailed')return statusText('เปิดหน้าต่างลอยไม่ได้ ตรวจสอบสิทธิ์ภาพซ้อนภาพในการตั้งค่า Android')
    if(action==='enable'){
      setMode(true)
      if(pendingFloat && source && !review)nativePractice.enterFloating()
      pendingFloat=false
      return
    }
    if(action==='failed'){
      pendingFloat=false
      setMode(false)
      if(document.hidden)pauseSession()
      statusText('เริ่มซ้อมเบื้องหลังไม่ได้ ตรวจสอบสิทธิ์แจ้งเตือนและไมค์')
      return
    }
    if(!background || review || !source)return
    if(action==='end')return endPractice()
    if(action==='toggle')return togglePractice()
    if(action==='backing')return $('backing')?.click()
    if(action==='prev'||action==='next')return skipBy(action==='prev'?-1:1)
    syncSession()
  }
}
