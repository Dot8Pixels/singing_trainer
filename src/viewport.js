// Plan once in song time so seeks, pauses and different refresh rates agree.
// The microphone never participates in camera positioning.
function planPitchView(lines, initial, repeat=null){
  const fps=25, length=lines[0].length
  const low=new Float32Array(length).fill(Infinity)
  const high=new Float32Array(length).fill(-Infinity)
  for(const line of lines){
    if(!line)continue
    for(let i=0;i<length;i++){
      const note=line[i]
      if(note==null)continue
      // Require nearby support, rejecting isolated pitch-detector spikes.
      let support=0
      for(let j=i-2;j<=i+2;j++){
        if(line[j]!=null && Math.abs(note-line[j])<=2)support++
      }
      if(support<3)continue
      low[i]=Math.min(low[i],note)
      high[i]=Math.max(high[i],note)
    }
  }
  let center=initial, range=24, shrinkAt=0
  // Keep short drills still across the jump from B back to A.
  if(repeat && repeat[1]-repeat[0]<=8){
    const start=Math.floor(repeat[0]*fps),end=Math.ceil(repeat[1]*fps)
    const lo=Math.min(...low.slice(start,end)),hi=Math.max(...high.slice(start,end))
    if(lo<=hi){
      const fixed={center:(lo+hi)/2,range:Math.max(24,Math.ceil((hi-lo)/.7/4)*4)}
      return ()=>fixed
    }
  }
  const targets=[], path=[]
  const transition=2*fps
  for(let i=0;i<length;i++){
    let lo=Infinity,hi=-Infinity
    for(let j=Math.max(0,i-2*fps);j<=Math.min(length-1,i+4*fps);j++){
      lo=Math.min(lo,low[j])
      hi=Math.max(hi,high[j])
    }
    if(lo<=hi){
      const required=Math.max(24,Math.ceil((hi-lo)/.7/4)*4)
      if(required>range){
        range=required
        shrinkAt=i+transition
      }else if(required===range)shrinkAt=i+transition
      else if(i>=shrinkAt && (required===24 || range-required>=8)){
        range=required
        shrinkAt=i+transition
      }
      const safe=range*.35
      if(hi>center+safe || lo<center-safe){
        // Leave clearance so vibrato at the boundary cannot keep nudging the view.
        const margin=Math.min(2,Math.max(0,safe-(hi-lo)/2))
        center=Math.max(hi-safe+margin,Math.min(center,lo+safe-margin))
      }
    }
    targets.push({center,range})
    // Triangular two-second smoothing with zero velocity at either end.
    let c=0,r=0,total=0
    for(let k=0;k<transition;k++){
      const weight=Math.min(k+1,transition-k)
      const target=targets[Math.max(0,i-k)]
      c+=target.center*weight
      r+=target.range*weight
      total+=weight
    }
    path.push({center:c/total,range:r/total})
  }
  return seconds=>{
    if(!length)return {center:initial,range:24}
    const frame=Math.min(length-1,Math.max(0,seconds*fps))
    const i=Math.floor(frame),amount=frame-i
    const a=path[i],b=path[i+1]||a
    return {center:a.center+(b.center-a.center)*amount,range:a.range+(b.range-a.range)*amount}
  }
}
if(typeof module!=='undefined')module.exports=planPitchView
