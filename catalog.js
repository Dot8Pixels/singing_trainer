const fs=require('node:fs')
const path=require('node:path')
const dir=path.join(__dirname,'practice')
function register(id,title,original,training){
  const entry={title,file:'practice/'+id+'.html',detail:'Original '+original+' · Practice '+training+' · Backing track included'}
  fs.writeFileSync(path.join(dir,id+'.song.json'),JSON.stringify(entry),{flag:'wx'})
  const songs=fs.readdirSync(dir).filter(name=>name.endsWith('.song.json'))
    .map(name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8')))
  fs.writeFileSync(path.join(dir,'catalog.js'),'window.vocalineSongs='+JSON.stringify(songs))
}
module.exports=register
