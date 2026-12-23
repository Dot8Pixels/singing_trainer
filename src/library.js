function mountLibrary(){
  const root=new URL('../',document.currentScript.src)
  const dialog=document.createElement('dialog')
  dialog.id='library'
  dialog.setAttribute('aria-labelledby','library-title')
  dialog.innerHTML='<div class="row spread"><h2 id="library-title">คลังเพลงซ้อม</h2><button aria-label="ปิดคลังเพลง">✕</button></div><input type="search" placeholder="ค้นหาเพลงหรือศิลปิน" aria-label="ค้นหาเพลงหรือศิลปิน"><div id="songs"></div>'
  const style=document.createElement('style')
  style.textContent=`
    #library{width:min(540px,94vw);max-height:85vh;padding:24px;border:0;border-radius:22px;color:#192f2c;background:#f5f5ef}
    #library::backdrop{background:#0b2728a6}
    #library h2{margin:0;font-size:23px}
    #library input{width:100%;padding:12px;border:1px solid #cad8d3;border-radius:12px;font:inherit;margin:18px 0;cursor:text}
    #songs a{display:block;text-decoration:none;color:inherit;background:white;border:1px solid #d7e1db;border-radius:14px;padding:15px;margin:9px 0;font-weight:600;overflow-wrap:anywhere}
    #songs a:hover,#songs a[aria-current]{border-color:#087461;background:#e4f6ee}
    #songs small{display:block;font-weight:400;margin-top:4px}
  `
  document.head.append(style)
  document.body.append(dialog)
  const open=document.createElement('button')
  open.id='library-open'
  open.textContent='♫ คลังเพลง'
  $('load').before(open)
  if(document.documentElement.hasAttribute('data-player')){
    $('load').hidden=true
    open.className='primary'
  }
  const search=dialog.querySelector('input')
  const list=$('songs')
  const catalog=document.createElement('script')
  catalog.src=new URL(songAssets+'catalog.js',root)
  function render(){
    const entries=window.vocalineSongs||[]
    const query=search.value.trim().toLowerCase()
    list.replaceChildren()
    for(const entry of [...entries,{title:'วอร์มเสียงในคีย์ C',file:'index.html',detail:'แบบฝึกหัดตัวอย่าง'}]){
      if(!entry.title.toLowerCase().includes(query)) continue
      const link=document.createElement('a')
      link.href=new URL(entry.id?'index.html?song='+encodeURIComponent(entry.id):entry.file,root)
      link.textContent=entry.title
      const info=document.createElement('small')
      info.textContent=entry.detail||[entry.originalKey?'คีย์ต้นฉบับ '+entry.originalKey:'เสียงต้นฉบับ','มีดนตรีล้วน'].join(' · ')
      if(link.href===location.href && $('title').textContent===entry.title){
        link.setAttribute('aria-current','page')
        info.textContent+=' · กำลังซ้อม'
        link.onclick=e=>{e.preventDefault();dialog.close()}
      }
      link.append(info)
      list.append(link)
    }
    if(!list.children.length) list.textContent='ไม่พบเพลงที่ค้นหา'
    open.textContent='♫ คลังเพลง ('+entries.length+')'
  }
  search.oninput=render
  catalog.onload=()=>{
    render()
    if(!songId && document.documentElement.hasAttribute('data-android'))dialog.showModal()
  }
  document.head.append(catalog)
  open.onclick=()=>{search.value='';render();dialog.showModal();search.focus()}
  dialog.querySelector('button').onclick=()=>dialog.close()
}
mountLibrary()
