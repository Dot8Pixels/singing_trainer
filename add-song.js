const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const [id,input,title,original,training,start='0']=process.argv.slice(2)
const keys='C C# D D# E F F# G G# A A# B'.split(' ')
if(!/^[a-z0-9][a-z0-9-]*$/.test(id||'') || !title || !keys.includes(original) ||
   !keys.includes(training) || !(Number(start)>=0 && Number.isFinite(Number(start))))
  throw Error('Usage: node add-song.js song-id input.mp4 "Title · Artist" A C 36')
const dir=path.join(__dirname,'practice')
fs.mkdirSync(dir,{recursive:true})
const output=path.join(dir,id+'.html')
if(fs.existsSync(output)||fs.existsSync(path.join(dir,id+'.song.json'))) throw Error('Choose a new song ID')
const shift=(keys.indexOf(training)-keys.indexOf(original)+18)%12-6
const work=fs.mkdtempSync(path.join(dir,'build-'))
const run=(program,...args)=>execFileSync(program,args,{cwd:work,stdio:'inherit'})
const convert=(input,...args)=>run('ffmpeg','-nostdin','-loglevel','error','-i',input,'-vn',...args)
const python=path.join(dir,'env','Scripts','python.exe')
convert(path.resolve(input),'-ar','44100','-ac','2','-acodec','pcm_f32le','mix.wav')
run(fs.existsSync(python)?python:'python',path.join(__dirname,'separate.py'),dir)
for(const [src,name] of [['mix.wav','mix'],['instrumental.wav','backing']]){
  convert(src,'-b:a','192k',name+'.mp3')
  if(shift) convert(src,'-af','rubberband=pitch='+2**(shift/12),'-b:a','192k',name+'-shift.mp3')
}
convert('vocal.wav','-ac','1','-ar','8000','-f','f32le','voice.f32')
run(process.execPath,path.join(__dirname,'prepare.js'),title,String(shift),start,original,training,output)
require('./catalog')(id,title,original,training)
console.log('Added',output)
for(const file of ['mix.wav','instrumental.wav','vocal.wav','voice.f32','mix.mp3','backing.mp3','mix-shift.mp3','backing-shift.mp3']){
  const item=path.join(work,file)
  if(fs.existsSync(item))fs.unlinkSync(item)
}
fs.rmdirSync(work)
