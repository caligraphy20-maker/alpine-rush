// Store control positions as fractions of the usable area, independently per orientation.
if(touchMode){
  const storageKey='alpine-rush.controls.v1'
  const editor=$('#layoutEditor'), field=$('#padField')
  const measure=document.createElement('div')
  measure.id='padMeasure'
  measure.append(document.createElement('i'))
  document.body.append(measure)
  const live=[...document.querySelectorAll('.touch button')]
  let saved={}, draft={}, orientation, size, w, h, drag
  try{saved=JSON.parse(localStorage.getItem(storageKey))||{}}catch{}
  const defaults=()=>[[0,1],[(size+8)/w,1],[1-(size+8)/w,1-(size+8)/h],[1,1-(size+8)/h],[1-(size+8)/w,1],[1,1]]
  const overlap=([x,y],[a,b])=>Math.hypot((x-a)*w,(y-b)*h)<size+2
  function positions(layout){
    const pts=layout[orientation]
    if(!Array.isArray(pts)||pts.length!==live.length||!pts.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))return defaults()
    if(pts.some((p,i)=>pts.slice(i+1).some(q=>overlap(p,q))))return defaults()
    return pts.slice()
  }
  function place(btn,[x,y]){
    btn.style.left=x*w+'px'
    btn.style.top=y*h+'px'
  }
  function paint(){
    const current=positions(saved)
    live.forEach((btn,i)=>place(btn,current[i]))
    if(!editor.open)return
    $('#padTitle').textContent=orientation==='wide'?'横屏布局':'竖屏布局'
    const pts=positions(draft)
    pads.forEach((btn,i)=>place(btn,pts[i]))
  }
  function resize(){
    drag=null
    size=measure.firstChild.getBoundingClientRect().width
    w=Math.max(1,measure.clientWidth-size)
    h=Math.max(1,measure.clientHeight-size)
    orientation=innerWidth>innerHeight?'wide':'tall'
    paint()
  }
  function point(e){
    return [clamp(drag.origin[0]+(e.clientX-drag.x)/w,0,1),clamp(drag.origin[1]+(e.clientY-drag.y)/h,0,1)]
  }
  const pads=live.map((src,i)=>{
    const btn=document.createElement('button')
    btn.textContent=src.dataset.trick?src.dataset.label+'\n'+src.dataset.trick:src.ariaLabel||src.textContent
    if(src.id==='jumpBtn')btn.className='jump'
    field.append(btn)
    btn.onpointerdown=e=>{
      if(drag||e.button!==0)return
      btn.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,origin:positions(draft)[i]}
    }
    btn.onpointermove=e=>{if(drag?.id===e.pointerId)place(btn,point(e))}
    btn.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return
      const pts=positions(draft), target=point(e)
      const hit=pts.findIndex((p,j)=>j!==i&&overlap(p,target))
      if(hit<0)pts[i]=target
      else [pts[i],pts[hit]]=[pts[hit],pts[i]]
      draft[orientation]=pts
      drag=null
      paint()
    }
    btn.onlostpointercapture=e=>{if(drag?.id===e.pointerId){drag=null;paint()}}
    return btn
  })
  $('#layoutBtn').onclick=$('#pauseLayout').onclick=()=>{
    draft={wide:saved.wide,tall:saved.tall}
    editor.showModal()
    resize()
  }
  $('#padReset').onclick=()=>{drag=null;delete draft[orientation];paint()}
  $('#padCancel').onclick=()=>editor.close()
  $('#padSave').onclick=()=>{
    saved=draft
    try{localStorage.setItem(storageKey,JSON.stringify(saved))}catch{alert('浏览器禁止存储，布局仅在当前页面生效')}
    editor.close()
    paint()
  }
  editor.onclose=()=>{drag=null;document.activeElement?.blur()}
  addEventListener('resize',resize)
  new ResizeObserver(resize).observe(measure)
  resize()
}
