const fs=require('node:fs')
const pitch=require('../src/pitch')
const [title,start='0',originalKey,output]=process.argv.slice(2)
if(!output) throw Error('Use node tools/add-song.js')
const data=fs.readFileSync('voice.f32')
const samples=new Float32Array(data.buffer,data.byteOffset,data.length/4)
const raw=[]
for(let i=0;i<samples.length;i+=320){
  const j=Math.max(0,i-220)
  const v=pitch(samples.subarray(j,j+440),8000)
  raw.push(v && v>42 && v<85 ? v:null)
}
const melody=raw.map((v,i)=>{
  if(!v)return null
  const near=raw.slice(Math.max(0,i-2),i+3).filter(n=>n && Math.abs(n-v)<2)
  return near.length>=3 ? Math.round(v*10)/10:null
})
const valid=melody.filter(Boolean).sort((a,b)=>a-b)
if(!valid.length) throw Error('No pitches detected')
const session={
  originalKey, title, melody, start:Number(start),center:Math.round(valid[valid.length>>1]),
  original:fs.readFileSync('mix.mp3','base64'),
  originalBacking:fs.readFileSync('backing.mp3','base64')
}
require('./page')(session,output)
