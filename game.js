const $=s=>document.querySelector(s), fx=$('#fx'),ctx=fx.getContext('2d')
const snd=new SnowAudio(),names=['清晨','正午','午后','傍晚'],moves={front:'前空翻',back:'后空翻',left:'左转体',right:'右转体'}
let mode='home',selected=0,keys={},message='',expires=0,seed=0,run=new Run(0,eventForRun),lastBase=null
let best=0,t=0,day=0
try{best=Number(localStorage.getItem('alpineRushBestV1'))||0}catch{}
$('#best').textContent=best+' m'
const viewNames=['第一人称','第二人称','第三人称']
function selectView(value){
  if(mode==='crashing'||mode==='results')return
  resetLook()
  view=value
  $('#viewBtn span').textContent=viewNames[value-1]
  $('#viewBtn').title='切换视角 V 或 1、2、3'
  document.body.dataset.view=String(view)
  $('#preview').hidden=view!==2
  resetView()
  if(mode==='live')flash(['雪镜视角','前方回望','后方跟拍'][view-1],.65)
}
$('#viewBtn').onclick=()=>selectView(view%3+1)
function setMode(next){
  mode=document.body.dataset.mode=next
  $('#modal').hidden=!['help','paused','results'].includes(mode)
  keys={};resetLook()
  document.activeElement?.blur()
  if(mode!=='live')snd.stopMusic(mode==='crashing'?1.6:.24)
  if(mode!=='live')snd.update(false)
}
function home(){
  day=selected
  resetView();run=new Run(0,eventForRun);lastBase=null;particles.length=0
  $('#best').textContent=best+' m'
  setMode('home')
}
function start(){
  snd.start()
  snd.resetMusic()
  resetView();run=new Run(++seed*733,eventForRun);lastBase=null;particles.length=0;day=selected
  message='';expires=0;setMode('live')
}
function dialog(type,tag,title,body,action){
  $('#modalTitle').textContent=title;$('#kicker').textContent=tag;$('#content').innerHTML=body
  $('#action').textContent=action;$('#return').hidden=type==='help'
  setMode(type)
}
const instructions=()=>touchMode?`<p>左手按住方向键转向，右手控制速度和跳跃。绕开松树，跳过岩石、倒木和路障。</p>
  <div class="row">压刃急转 <b>按住方向和压刃</b></div>
  <div class="row">跳跃 <b>轻点或长按蓄力后松开</b></div>
  <div class="row">腾空特技 <b>点转体或前后翻</b></div>
  <div class="row">环顾雪道 <b>拖动画面</b></div>
  <p>跳台自动起飞。空翻要在落地前完成。</p>`:`<p>绕开松树，跳过岩石、倒木和路障。滑上箭头坡会自动起飞，空翻要在落地前完成。第二人称回望滑雪者，右上角显示前方雪道。</p>
  <div class="row">左右转向 <b>A / D　或　← / →</b></div>
  <div class="row">按住加速 <b>Shift${alpine?'':' 或 W / ↑'}</b></div>
  <div class="row">搓雪减速 <b>${alpine?'W / ↑':'S / ↓'}</b></div>
  <div class="row">压刃急转 <b>转弯 + ${alpine?'S / ↓':'X'}</b></div>
  <div class="row">环顾雪山 <b>右键拖动 或 I J K L</b></div>
  <div class="row">跳跃 <b>空格 · 按住蓄力，松开起跳</b></div>
  <div class="row">切换视角 <b>V　或　1 / 2 / 3</b></div>
  <div class="row">空中前翻 / 后翻 <b>W / S</b></div>
  <div class="row">空中左转 / 右转 <b>Q / E</b></div>
  <div class="row">暂停 / 继续 <b>Esc</b></div>`
function pause(){
  if(mode==='live')dialog('paused','PAUSED','稍作休息',instructions(),'继续滑行')
  else if(mode==='paused'){snd.start();setMode('live')}
}
function showResults(){
  const r=run,d=floor(r.s),record=d>best
  best=max(best,d)
  try{localStorage.setItem('alpineRushBestV1',best)}catch{}
  const [reason,tip]={
    tree:['撞上松树','提前转向，给雪板留出横滑的距离。'],
    rock:['撞上岩石','靠近岩石前按空格起跳，或从旁边绕过。'],
    log:['被倒木绊倒','倒木横向较宽，试着在到达前半秒起跳。'],
    fence:['撞上路障','看准红白斜纹路障的边缘，提前绕行或跳过。'],
    flip:['空翻未完成','起跳后尽早开始空翻，每圈约需 1 秒。']
  }[r.fail]
  dialog('results',record?'NEW RECORD　·　新纪录':'RUN OVER　·　滑行结束',reason,
  `<p>${tip}</p>
  <div class="stats">${[['滑行距离',d+' m'],['总得分',r.points],['最高时速',Math.round(r.fast*3.6)+' km/h'],['最大腾空高度',r.peak.toFixed(1)+' m'],['成功落地动作',r.tricks+' 次'],['最远纪录',best+' m']].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('')}</div>`,'再来一次')
}
function primary(){
  if(mode==='paused')pause()
  else if(mode==='help')home()
  else if(mode==='results'||mode==='home')start()
}
$('#action').onclick=primary;$('#return').onclick=home;$('#begin').onclick=start
$('#helpBtn').onclick=()=>dialog('help','HOW TO PLAY','操作指南',instructions(),'知道了')
$('#pauseBtn').onclick=pause
const mixer=$('#mixer'),audioKey='alpineMixV1'
const channels=['musicVolume','effectsVolume']
try{
  const saved=JSON.parse(localStorage.getItem(audioKey))
  for(const key of channels)if(Number.isFinite(saved?.[key]))snd[key]=clamp(saved[key],0,100)
  if(typeof saved?.musicEnabled==='boolean')snd.musicEnabled=saved.musicEnabled
}catch{}
function showLevels(){
  for(const key of channels){
    const slider=$('#'+key)
    slider.value=snd[key]
    slider.nextElementSibling.textContent=snd[key]+'%'
  }
  $('#musicEnabled').setAttribute('aria-checked',String(snd.musicEnabled))
  $('#musicEnabled').textContent=snd.musicEnabled?'已开启':'已关闭'
  $('#masterMute').textContent=(snd.muted?'取消静音':'全部静音')+(touchMode?'':' · M')
  const silent=snd.muted||(!snd.effectsVolume&&(!media['for-you-loop']||!snd.musicEnabled||!snd.musicVolume))
  $('#audioBtn use').setAttribute('href',silent?'#mute':'#sound')
}
function saveLevels(){
  showLevels()
  const {musicVolume,effectsVolume,musicEnabled}=snd
  try{localStorage.setItem(audioKey,JSON.stringify({musicVolume,effectsVolume,musicEnabled}))}catch{}
}
for(const key of channels)$('#'+key).oninput=e=>{
  snd[key]=e.target.valueAsNumber
  snd.applyLevels()
  saveLevels()
}
$('#musicEnabled').onclick=()=>{
  snd.musicEnabled=!snd.musicEnabled
  if(!snd.musicEnabled)snd.stopMusic(.65)
  saveLevels()
}
$('#masterMute').onclick=()=>{snd.toggle();showLevels()}
$('#audioBtn').onclick=$('#pauseAudio').onclick=()=>{
  keys={};resetLook();mixer.showModal()
}
$('#mixClose').onclick=$('#mixDone').onclick=()=>mixer.close()
mixer.onclose=()=>document.activeElement?.blur()
showLevels()
$('#fullBtn').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
document.querySelectorAll('.seasons button').forEach((btn,i)=>btn.onclick=()=>{
  day=selected=i
  document.querySelectorAll('.seasons button').forEach(el=>el.setAttribute('aria-pressed',el===btn))
})
let alpine=false
try{alpine=localStorage.getItem('alpineControls')==='edge'}catch{}
function updateControls(){
  $('#scheme').textContent=alpine?'压刃模式':'经典模式'
  $('#scheme').setAttribute('aria-pressed',String(alpine))
  $('#mapping').textContent=alpine?'S 压刃  ·  W 搓雪  ·  Shift 加速':'X 压刃  ·  S 减速  ·  W 加速'
}
$('#scheme').onclick=()=>{
  alpine=!alpine;updateControls()
  try{localStorage.setItem('alpineControls',alpine?'edge':'classic')}catch{}
}
updateControls()
const look={yaw:0,pitch:0,x:0,y:0,pointer:null}
function resetLook(){
  look.pointer=null
  look.x=look.y=look.yaw=look.pitch=0
}
const worldCanvas=renderer.domElement
worldCanvas.addEventListener('contextmenu',e=>e.preventDefault())
worldCanvas.addEventListener('pointerdown',e=>{
  if((e.button!==2&&e.pointerType!=='touch')||mode!=='live'||look.pointer!==null)return
  look.prevX=e.clientX;look.prevY=e.clientY
  look.pointer=e.pointerId;worldCanvas.setPointerCapture(e.pointerId)
})
worldCanvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==look.pointer)return
  look.x=clamp(look.x-(e.clientX-look.prevX)*.005,-PI,PI)
  look.y=clamp(look.y-(e.clientY-look.prevY)*.004,-.87,.82)
  look.prevX=e.clientX;look.prevY=e.clientY
})
worldCanvas.addEventListener('lostpointercapture',()=>{look.pointer=null})
function scan(dt){
  const h=+!!keys.KeyJ-+!!keys.KeyL,v=+!!keys.KeyI-+!!keys.KeyK
  if(h||v){
    look.x=clamp(look.x+dt*2.3*h,-PI,PI)
    look.y=clamp(look.y+dt*1.6*v,-.87,.82)
  }else if(look.pointer===null){look.x*=exp(-dt*7);look.y*=exp(-dt*7)}
  const k=1-exp(-dt*15)
  look.yaw=mix(look.yaw,look.x,k);look.pitch=mix(look.pitch,look.y,k)
}
const held=['ShiftLeft','ShiftRight','KeyW','ArrowUp','KeyS','ArrowDown','KeyX','Brake','KeyI','KeyJ','KeyK','KeyL','KeyA','ArrowLeft','KeyD','ArrowRight']
function press(code,down){
  if(held.includes(code)){
    const trickKey=['KeyW','KeyS','ArrowUp','ArrowDown'].includes(code)
    keys[code]=down&&mode==='live'&&!(run.air&&trickKey)
    const w=keys.KeyW||keys.ArrowUp,s=keys.KeyS||keys.ArrowDown
    keys.left=keys.KeyA||keys.ArrowLeft;keys.right=keys.KeyD||keys.ArrowRight
    keys.fast=keys.ShiftLeft||keys.ShiftRight||(!alpine&&w)
    keys.brake=keys.Brake||(alpine?w:s);keys.carve=keys.KeyX||(alpine&&s)
    if(!trickKey)return
  }
  if(!down){
    if(code==='Space'&&keys.charging){
      keys.charging=false
      if(mode==='live'&&!run.air)keys.jump=true
    }
    return
  }
  if(code==='KeyV'||code==='KeyC')return selectView(view%3+1)
  if(/^Digit[123]$/.test(code))return selectView(+code.slice(-1))
  if(code==='KeyM')return $('#masterMute').click()
  if(code==='KeyF')return $('#fullBtn').click()
  if(code==='Escape'||code==='KeyP')return mode==='help'?home():pause()
  if(mode!=='live'){if(['Enter','Space'].includes(code))primary();return}
  if(run.air){
    const action={KeyW:'front',ArrowUp:'front',KeyS:'back',ArrowDown:'back',KeyQ:'left',KeyE:'right'}[code]
    if(action)run.trick(action)
  }else if(code==='Space')keys.charging=true
}
selectView(1)
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if($('#layoutEditor').open)return
  if(mixer.open){
    if(e.code==='KeyM'&&!e.repeat)$('#masterMute').click()
    return
  }
  if(e.code==='Tab')return
  if(e.code==='Enter'&&document.activeElement?.matches('button:focus-visible'))return
  e.preventDefault();if(!e.repeat)press(e.code,true)
})
addEventListener('keyup',e=>{if(!mixer.open&&!$('#layoutEditor').open)press(e.code,false)})
addEventListener('blur',()=>{if(mode==='live')pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='live')pause()})
const moveButtons=document.querySelectorAll('[data-air]')
document.querySelectorAll('[data-key]').forEach(btn=>{
  let active,pointer
  btn.onpointerdown=e=>{
    if(pointer!=null||mode!=='live')return
    e.preventDefault()
    pointer=e.pointerId
    btn.setPointerCapture(e.pointerId)
    btn.classList.add('held')
    active=run.air&&btn.dataset.air?btn.dataset.air:btn.dataset.key
    press(active,true)
  }
  btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=e=>{
    if(pointer!==e.pointerId)return
    if(active==='Space'&&e.type!=='pointerup')keys.charging=false
    press(active,false);pointer=null
    btn.classList.remove('held')
  }
  btn.oncontextmenu=e=>e.preventDefault()
})
function flash(str,lifetime=1){
  message=str;expires=run.time+lifetime
}
function eventForRun(event,data){
  switch(event){
    case 'birds':snd.birds(data);break
    case 'pass':snd.swoop(1,data);break
    case 'launch':keys.charging=false;snd.swoop(data/19);snd.sample(snd.snow,2.19,.35,2.1,1.22);if(data>10||run.launchKind==='snow')flash(run.launchKind==='snow'?'雪丘起跳':'腾空',.55);break
    case 'trick':snd.swoop(.9,data==='left'?-1:data==='right'?1:0);flash(moves[data]+' 360°',.8);break
    case 'land':
      snd.hit(run.shock);if(view===1)burst(run.shock)
      if(run.shock>.64)navigator.vibrate?.([38,30,16])
      if(data)flash((run.chain?run.chain+' 个动作 · ':'')+(run.shock>1?'重落地':'平稳落地')+'  +'+data,1.1)
      break
    case 'crash':
      snd.hit(1.18,data);burst(.84,data==='tree'||data==='log');setMode('crashing');break
  }
}
function hud(){
  const r=run
  $('#speed').textContent=Math.round(r.speed*3.6)
  $('#bar').style.width=(r.speed*3)+'%'
  $('#distance').textContent=floor(r.s)+' m'
  $('#score').textContent=r.points+' 分'
  $('#lightName').textContent=names[floor(day+.21)%4]
  $('#callout').textContent=r.time<expires?message:''
  if(touchMode)for(const btn of moveButtons){
    const label=r.air?btn.dataset.trick:btn.dataset.label
    if(btn.textContent!==label)btn.textContent=label
  }
  const phase=r.s%block
  const hill=groveSide(r.n)>0?'右':'左'
  $('#hint').textContent=r.air?'W / S  空翻　 Q / E  转体':r.s<57?'A / D 转向　Shift 加速　空格蓄力　V 视角':
    phase>88&&phase<159?hill+'侧雪丘起跳　·　另一侧缓坡绕行':r.s<235?'转向 + '+(alpine?'S':'X')+' 压刃　'+(alpine?'W':'S')+' 搓雪　右键环顾':''
  $('#actionName').textContent=r.air?'腾空':keys.charging?'蓄力 '+Math.round(100*r.charge)+'%':r.brake>.22?'搓雪制动':r.grip>.2?'压刃转弯':r.carve>.36?'重心后移':r.tuck>.38?'俯身加速':abs(r.lean)>.26?'切雪转弯':'自由滑行'
  $('#power').hidden=!keys.charging
  $('#power').style.setProperty('--power',(r.charge*360)+'deg')
  $('#flight').hidden=!r.air
  if(r.air){
    const left=(r.vy+sqrt(r.vy**2+28*r.height))/14,m=r.move
    $('#flight b').textContent=(m?floor(m.degrees||0)+'°  ·  ':'')+left.toFixed(1)+' 秒后落地'
    $('#flight i').style.width=100*(m?m.t/m.length:left/(left+r.airTime))+'%'
    $('#flight i').style.background=m?.flip&&left<m.length-m.t?'#ff4b36':'#ffdc58'
  }
}
const particles=[]
function burst(strength,wood=false){
  for(let i=0;i<370*strength;i++){
    const side=Math.random()<.5?-1:1
    particles.push({x:wood?.5:.5+side*Math.random()*.5,y:wood?.44:.96,
      vx:(Math.random()-.5)*1.8,vy:-(.26+Math.random()*1.31)*strength,
      age:0,life:.25+Math.random()*.64,size:(1+Math.random()**5*6)*strength,wood:wood&&i%4===0})
  }
}
const birds=[]
const feather=surface(0x252540)
for(let i=0;i<4;i++){
  const bird=new T.Group();scene.add(bird)
  const body=mesh(new T.SphereGeometry(.083,8,6),feather,bird)
  body.scale.set(1.88,.63,.72)
  const tail=new T.BufferGeometry()
  tail.setAttribute('position',new T.Float32BufferAttribute([-.07,0,0,-.31,.04,.09,-.31,.04,-.09],3))
  mesh(tail,feather,bird)
  mesh(new T.SphereGeometry(.051,8,5),feather,bird).position.set(.135,.039,0)
  const wings=[-1,1].map(d=>{
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute([-.11,0,0,.09,0,0,.105,0,d*.29,-.055,-.02,d*.36,-.21,-.08,d*.59],3))
    geo.setIndex([0,1,2,0,2,3,3,2,4])
    return mesh(geo,feather,bird)
  })
  birds.push({bird,wings})
}
function fly(time,dir){
  for(let i=0;i<birds.length;i++){
    const {bird,wings}=birds[i],a=(time-i*.29)/3.3
    bird.visible=a>=0&&a<=1
    if(!bird.visible)continue
    const z=11+i*3+19*(a-.53)**2
    bird.position.copy(camera.position).add(vec(dir*z*3.8*(a-.5),z*(.161+.05*i+.038*sin(9*a+i)), -z))
    bird.rotation.set(0,(dir<0?PI:0)+.55,.14*sin(11*a))
    wings.forEach((wing,n)=>wing.rotation.x=(n*2-1)*(.35+.8*sin(time*24+i)))
  }
}
function effects(dt){
  const w=innerWidth,h=innerHeight,r=run,live=mode==='live'
  if(fx.width!==w||fx.height!==h){fx.width=w;fx.height=h}
  ctx.clearRect(0,0,w,h)
  ctx.globalAlpha=1
  ctx.fillStyle='white'
  const accel=live?r.speed/29:.03
  for(let i=0;i<65;i++){
    const z=(hash(i+71)+t*(.033+.42*accel))%1
    const a=hash(i*5)*TAU,radius=(.13+z*z*.95)*(.4+hash(i-100))
    const x=w*(.5+cos(a)*radius),y=h*(.48+sin(a)*radius)
    ctx.globalAlpha=(.25+hash(i)*.6)*sin(z*PI)
    if(accel>.4&&radius>.39){
      ctx.strokeStyle='#ffffff50';ctx.lineWidth=.4+z
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(x-w/2)*.059*z*accel,y+(y-h*.48)*.059*z*accel);ctx.stroke()
    }else{
      ctx.beginPath();ctx.arc(x,y,.5+1.4*z,0,TAU);ctx.fill()
    }
  }
  if(view===1&&live&&!r.air&&r.turnForce>.1){
    for(let j=0;j<dt*240*r.turnForce;j++){
      const side=r.brake>.35?(Math.random()<.5?-1:1):Math.sign(r.lean)
      particles.push({x:.5-.22*side,y:1,vx:-side*(.25+Math.random()),vy:-Math.random()*(.61+r.turnForce),age:0,life:.28+Math.random()*.27,size:1+Math.random()**3*6})
    }
  }
  if(view===1&&!r.fail&&r.impact+r.turnForce>.04){
    for(const side of [-1,1]){
      const power=r.impact+.46*r.turnForce*(side*r.lean<0||r.brake>.2?1:.16)
      const x=w*(.5+side*.34),y=h*1.05,rad=.61*h
      const mist=ctx.createRadialGradient(x,y,0,x,y,rad)
      mist.addColorStop(0,'#f1f9ff');mist.addColorStop(.48,'#eaf4ffa8');mist.addColorStop(1,'#d9ecff00')
      ctx.globalAlpha=clamp(power*1.5);ctx.fillStyle=mist;ctx.fillRect(x-rad,y-rad,2*rad,rad)
    }
  }
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];p.age+=dt
    if(p.age>p.life){particles.splice(i,1);continue}
    p.x+=dt*p.vx;p.y+=dt*p.vy;p.vy+=dt*2.36
    ctx.globalAlpha=.94*(1-p.age/p.life)
    ctx.fillStyle=p.wood?'#453024':'white';ctx.beginPath();ctx.ellipse(w*p.x,h*p.y,p.size*.7,p.size*(1+abs(p.vy)*.65),-p.vx,0,TAU);ctx.fill()
  }
  ctx.globalAlpha=max(0,1-r.landing*6)*r.shock*.25
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h)
  if(r.fail){
    ctx.globalAlpha=clamp(1-r.crashAge*5)*.26
    ctx.fillStyle=r.fail==='tree'?'#ff5e38':'#ffffff';ctx.fillRect(0,0,w,h)
  }
  ctx.globalAlpha=1
}
function render(dt){
  const r=run,s=r.s,base=floor(s/12)*12
  if(base!==lastBase){
    lastBase=base;rebuildTerrain(base-144);buildForest(base,r.seed);decorate(base,r.seed);fillProps(base,r.seed)
  }
  const atHome=mode==='home'||mode==='help'
  const speed=atHome?0:r.speed,shake=r.impact
  const drop=r.head
  const flutter=(sin(s*1.73)+.53*sin(s*3.19)+.32*sin(s*6.21))*(r.air?0:speed/27)*(.005+r.turnForce*.011)
  scan(dt)
  const slope=Math.atan((grade(s+7)+bank(r.x,s+7)-grade(s)-bank(r.x,s))/7)

  let yaw=-Math.atan((center(s+16)-center(s))/16)-r.travel*.45-r.sideSlip*.24-.056*r.lean+r.spin+r.settleSpin
  let pitch=slope+.04-r.height*.014+r.flip+(r.jumping?min(.16,r.height*.09):r.air&&r.launchKind==='ramp'?.16*exp(-r.airTime*5):0)
  pitch+=.055*r.tuck-.08*r.braced+.032*r.pop-.032*r.brake
  let roll=-r.roll*.72+r.twist*(r.move?.dir||0)*.23-.007*r.leanVelocity
  if(atHome){pitch=-.116+.005*sin(t*.45);yaw=.018*sin(t*.17)}
  const bob=sin(t*13)*.012+sin(t*27)*.006
  camera.position.set(center(s)+r.x+.31*r.lean+.052*shake*sin(t*63),grade(s)+bank(r.x,s)+1.39+r.height-drop+.55*bob+flutter,-s-.13*drop)
  camera.rotation.set(pitch-.19*(drop-r.load*.6)+.031*shake*sin(t*91)+flutter*.37,yaw,roll+shake*.06*sin(t*73),'YXZ')
  camera.fov=atHome?64:61+speed*.47+clamp(r.height/3)*3.8+r.tuck*4+r.pop*4+13*r.recoil-7*drop
  if(view===1&&!r.fail){camera.rotateY(look.yaw);camera.rotateX(look.pitch)}
  lightAt(day)
  film(r,dt,atHome)
  camera.fov+=max(0,1.2-camera.aspect)*14;camera.updateProjectionMatrix()
  waveFlags(t);fly(atHome?(t+1)%13:r.flock<0?-1:r.time-r.flock,atHome?1:r.dir)
  drawMountain(r,atHome)
  if(!r.fail&&view===1)drawSkis(r,t,atHome)
  effects(dt)
  previewTrail(r)
}
let last=performance.now()
function tick(now){
  const dt=clamp((now-last)/1000,0,.075);last=now
  requestAnimationFrame(tick)
  if(mixer.open&&mode==='live'){
    // Hold position while keeping the current mix audible for adjustment.
    snd.update(true,run)
    return
  }
  if(['paused','results','help'].includes(mode)&&fx.width===innerWidth&&fx.height===innerHeight)return
  t+=dt
  if(mode==='live'||mode==='crashing'){
    const steps=Math.ceil(dt*120)
    for(let i=0;i<steps;i++)run.step(dt/steps,keys)
    day=(selected+run.time/24)%4
    if(mode==='live'){
      snd.update(true,run);hud()
    }
    if(run.crashAge>2.65)showResults()
  }else day=selected
  render(dt)
}
requestAnimationFrame(tick)
