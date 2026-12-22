const fs=require('node:fs')
const path=require('node:path')

module.exports=function writePage(track,output){
  const data=JSON.stringify(track).replaceAll('<','\\u003c')
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')
    .replaceAll('"src/','"../src/')
    .replace('<script src="../src/studio.js">',tag=>'<script>window.practiceTrack='+data+'</script>'+tag)
  fs.writeFileSync(output,html,{flag:'wx'})
}
