const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'../library')
const valid=id=>/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*$/u.test(id)
function songId(title){
  return title.split('·')[0].normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'')
}
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n')
function validateTrack(track,id){
  const {title,center,start,melody,duet}=track
  if(typeof title!=='string'||!title.trim()||!Number.isFinite(center)||
     !Number.isFinite(start)||start<0||!Array.isArray(melody)||start*25>=melody.length)
    throw Error('Invalid song metadata or start time: '+id)
  for(const line of duet?[melody,duet.main,duet.harmony]:[melody]){
    if(!Array.isArray(line)||line.length!==melody.length||
       !line.every(n=>n===null||(Number.isFinite(n)&&n>=0&&n<=127)))
      throw Error('Invalid pitch data or timeline: '+id)
  }
  if(!track.original||!track.originalBacking)throw Error('Missing song audio: '+id)
}
function rebuild(){
  fs.mkdirSync(root,{recursive:true})
  const cache=path.join(root,'.cache')
  fs.mkdirSync(cache,{recursive:true})
  const entries=[]
  const active=new Set()
  for(const id of fs.readdirSync(root)){
    const folder=path.join(root,id)
    if(!valid(id)||!fs.existsSync(path.join(folder,'metadata.json')))continue
    const read=name=>fs.readFileSync(path.join(folder,name))
    const meta=JSON.parse(read('metadata.json'))
    for(const alias of meta.previousIds||[]){
      if(!valid(alias)||fs.existsSync(path.join(root,alias))||active.has('song-'+alias+'.js'))
        throw Error('Invalid or duplicate previous song ID: '+alias)
      const file='song-'+alias+'.js'
      fs.writeFileSync(path.join(cache,file),'location.replace("?song='+encodeURIComponent(id)+'")')
      active.add(file)
    }
    const melody=JSON.parse(read('melody.json'))
    const {title,originalKey,start,center}=meta
    entries.push({id,title,originalKey})
    // file:// pages cannot fetch local JSON or audio. Generate a disposable
    // script for each track so selecting a song loads only its own assets.
    const data={title,originalKey,start,center,melody,
      original:read('original.mp3').toString('base64'),
      originalBacking:read('instrumental.mp3').toString('base64')}
    if(fs.existsSync(path.join(folder,'duet.json'))){
      data.duet=JSON.parse(read('duet.json'))
    }
    validateTrack(data,id)
    fs.writeFileSync(path.join(cache,'song-'+id+'.js'),'window.practiceTrack='+JSON.stringify(data))
    active.add('song-'+id+'.js')
  }
  write(path.join(root,'catalog.json'),entries)
  fs.writeFileSync(path.join(cache,'catalog.js'),'window.vocalineSongs='+JSON.stringify(entries))
  for(const file of fs.readdirSync(cache)){
    if(file.startsWith('song-')&&file.endsWith('.js')&&valid(file.slice(5,-3))&&!active.has(file))
      fs.unlinkSync(path.join(cache,file))
  }
  return entries
}
module.exports={root,write,rebuild,valid,songId,validateTrack}
if(require.main===module)rebuild()
