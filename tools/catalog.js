const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'../library')
const valid=id=>/^[a-z0-9][a-z0-9-]*$/.test(id)
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n')
function rebuild(){
  fs.mkdirSync(root,{recursive:true})
  const cache=path.join(root,'.cache')
  fs.mkdirSync(cache,{recursive:true})
  const entries=[]
  for(const id of fs.readdirSync(root)){
    const folder=path.join(root,id)
    if(!valid(id)||!fs.existsSync(path.join(folder,'metadata.json')))continue
    const read=name=>fs.readFileSync(path.join(folder,name))
    const meta=JSON.parse(read('metadata.json'))
    const melody=JSON.parse(read('melody.json'))
    const {title,originalKey,start,center}=meta
    entries.push({id,title,originalKey})
    // file:// pages cannot fetch local JSON or audio. Generate a disposable
    // script for each track so selecting a song loads only its own assets.
    const data={title,originalKey,start,center,melody,
      original:read('original.mp3').toString('base64'),
      originalBacking:read('instrumental.mp3').toString('base64')}
    fs.writeFileSync(path.join(cache,'song-'+id+'.js'),'window.practiceTrack='+JSON.stringify(data))
  }
  write(path.join(root,'catalog.json'),entries)
  fs.writeFileSync(path.join(cache,'catalog.js'),'window.vocalineSongs='+JSON.stringify(entries))
  const active=new Set(entries.map(({id})=>'song-'+id+'.js'))
  for(const file of fs.readdirSync(cache)){
    if(/^song-[a-z0-9-]+\.js$/.test(file)&&!active.has(file))
      fs.unlinkSync(path.join(cache,file))
  }
}
module.exports={root,write,rebuild,valid}
if(require.main===module)rebuild()
