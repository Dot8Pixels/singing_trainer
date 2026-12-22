const fs=require('node:fs')
const pitch=require('./pitch')
const [title, semitones='0', start='0']=process.argv.slice(2)
if(!title) throw Error('Usage: node prepare.js "Title" semitones startSeconds')
const data=fs.readFileSync('practice/voice.f32')
const samples=new Float32Array(data.buffer,data.byteOffset,data.length/4)
const raw=[]
for(let i=0;i<samples.length;i+=320){
  const j=Math.max(0,i-220)
  const v=pitch(samples.subarray(j,j+440),8000)
  raw.push(v && v>42 && v<85 ? v+Number(semitones):null)
}
const melody=raw.map((v,i)=>{
  if(!v)return null
  const near=raw.slice(Math.max(0,i-2),i+3).filter(n=>n && Math.abs(n-v)<2)
  return near.length>=3 ? Math.round(v*10)/10:null
})
const valid=melody.filter(Boolean).sort((a,b)=>a-b)
if(!valid.length) throw Error('No pitches detected')
for(let i=0;i<melody.length;i+=250){
  const segment=melody.slice(i,i+250).filter(Boolean).sort((a,b)=>a-b)
  console.log(i/25,segment.length,segment[segment.length>>1])
}
const session={
  original:fs.readFileSync('practice/A.mp3','base64'),
  originalBacking:fs.readFileSync('practice/A-backing.mp3','base64'),
  semitones:Number(semitones),
  title, melody, start:Number(start),center:Math.round(valid[valid.length>>1]),
  mix:fs.readFileSync('practice/C.mp3','base64'),
  backing:fs.readFileSync('practice/backing.mp3','base64')
}
const html=fs.readFileSync('index.html','utf8')
  .replace('src="pitch.js"','src="../pitch.js"')
  .replace('<script src="studio.js">',()=>'<script>window.practiceTrack='+JSON.stringify(session).replaceAll('<','\\u003c')+'</script><script src="../studio.js">')
fs.writeFileSync('practice/index.html',html)
