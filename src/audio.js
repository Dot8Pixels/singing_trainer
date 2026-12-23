// Convert an audio-clock timestamp to song time, including repeated sections.
function playbackTime(clock,origin,loop,a,b){
  const t=clock-origin
  return loop && t>=b ? a+(t-a)%(b-a) : t
}

// Cursor for sequential graph frames and WAV samples, including partial exports.
function takePosition({offset,loop,a,b,jumps=[]}){
  let index=0,origin=-offset
  return t=>{
    while(index<jumps.length && jumps[index].at<=t){
      const jump=jumps[index++]
      origin=jump.at-jump.offset
    }
    return playbackTime(t,origin,loop,a,b)
  }
}

// Each block ends on a 40 ms boundary. Stamp the centre of the analysis
// window so that UI scheduling jitter never changes the stored note time.
function registerMic(){
  class MicPitch extends AudioWorkletProcessor{
    constructor(){
      super()
      this.step=Math.round(sampleRate/25)
      this.samples=new Float32Array(Math.round(sampleRate*.055))
      this.at=0
      this.active=true
      this.port.onmessage=()=>{this.active=false}
    }
    process(inputs){
      if(!this.active)return false
      const input=inputs[0][0]
      if(!input)return true
      for(let i=0;i<input.length;i++){
        this.samples[this.at++]=input[i]
        if(this.at===this.samples.length){
          const stamp=currentTime+(i+1-this.at/2)/sampleRate
          this.port.postMessage([stamp,pitch(this.samples,sampleRate)])
          this.samples.copyWithin(0,this.step)
          this.at-=this.step
        }
      }
      return true
    }
  }
  registerProcessor('mic-pitch',MicPitch)
}

let micModule
async function createMic(ctx,stream,receive){
  if(!ctx.audioWorklet)throw Error('AudioWorklet unavailable')
  const code=pitch.toString()+'\n('+registerMic.toString()+')()'
  micModule??=ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,'+encodeURIComponent(code))
  try{await micModule} catch(error){
    micModule=null
    throw error
  }
  const input=ctx.createMediaStreamSource(stream)
  const node=new AudioWorkletNode(ctx,'mic-pitch',{channelCount:1,channelCountMode:'explicit'})
  node.port.onmessage=event=>receive(...event.data)
  input.connect(node)
  node.connect(ctx.destination) // Output stays silent. Never monitor the mic.
  return ()=>{
    input.disconnect()
    node.port.onmessage=null
    node.port.postMessage('stop')
    node.disconnect()
    node.port.close()
  }
}
if(typeof module!=='undefined')module.exports={playbackTime}
