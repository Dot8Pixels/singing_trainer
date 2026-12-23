function pitch(data, rate) {
  // Average samples down to about 8 kHz before normalized autocorrelation.
  const stride = Math.max(1, Math.round(rate / 8000))
  const n = Math.floor(data.length / stride)
  const x = new Float32Array(n)
  let mean = 0
  for (let i=0;i<n;i++) {
    for (let j=0;j<stride;j++) x[i]+=data[i*stride+j]/stride
    mean+=x[i]/n
  }
  let energy=0
  for (let i=0;i<n;i++) {
    x[i]-=mean
    energy+=x[i]*x[i]
  }
  if (energy/n<0.000015) return null
  const sr=rate/stride, max=Math.min(n>>1,Math.ceil(sr/65)+1)
  const r=new Float32Array(max+1)
  let best=0
  for(let lag=1;lag<=max;lag++){
    let cross=0
    for(let i=lag;i<n;i++) cross+=x[i]*x[i-lag]
    energy-=(x[lag-1]**2+x[n-lag]**2)/2
    r[lag]=cross/energy
    if(lag>sr/1000 && r[lag-1]>r[lag] && r[lag-1]>r[lag-2])
      best=Math.max(best,r[lag-1])
  }
  if(best<0.67) return null
  for(let i=Math.floor(sr/1000);i<max;i++){
    const a=r[i-1], b=r[i], c=r[i+1]
    if(b>=best*.93 && b>a && b>=c){
      const period=i+.5*(a-c)/(a-2*b+c)
      return 69+12*Math.log2(sr/period/440)
    }
  }
  return null
}

function analyze({data:{samples,rate}}){
  const notes=[], size=Math.round(rate*.055)
  for(let i=0;i<samples.length/rate*25;i++){
    const start=Math.max(0,Math.round(i*rate/25-size/2))
    notes.push(pitch(samples.subarray(start,start+size),rate))
    if(i%125===0) postMessage(Math.floor(start/samples.length*100))
  }
  postMessage(notes.map((v,i)=>{
    if(v===null || !i || i===notes.length-1) return v
    const a=notes[i-1], b=notes[i+1]
    return a!==null && b!==null ? [a,v,b].sort((x,y)=>x-y)[1] : v
  }))
}
// At 25 samples/s, bridge up to three missing frames for nearby pitches.
// Keep the raw measurements intact for the live readout.
function connectsPitch(frames, semitones) {
  return frames===1 ? semitones<=7 : frames<=4 && semitones<=3
}
// In the dual view, compare against the nearer detected line at the same time.
function pitchDifference(voice,lead,other,shift){
  if(!Number.isFinite(voice))return null
  let delta=null
  for(const target of [lead,other]){
    if(!Number.isFinite(target))continue
    const d=voice-target-shift
    if(delta===null || Math.abs(d)<Math.abs(delta))delta=d
  }
  return delta===null?null:Math.round(delta*100)
}
if(typeof module!=='undefined') module.exports=Object.assign(pitch,{connectsPitch,pitchDifference})
