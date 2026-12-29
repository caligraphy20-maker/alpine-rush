// All view modes share one skier, one jump trajectory and the same trail coordinates.
let view=1
const group=(parent,x=0,y=0,z=0)=>{
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
}
function kit(color,extra={}){
  const material=new T.MeshStandardMaterial({color,roughness:.73,...extra})
  material.onBeforeCompile=p=>{p.fragmentShader=p.fragmentShader.replace('#include <colorspace_fragment>','gl_FragColor=sRGBTransferOETF(gl_FragColor);')}
  return material
}
const jacket=kit(0xe64616),orange=kit(0xff6328),navy=kit(0x182635),black=kit(0x10171f)
const ivory=kit(0xfff8e8),reflector=kit(0xffbd29),alloy=kit(0x84999e,{metalness:.32})
const skyLamp=new T.HemisphereLight(0xecf5ff,0xc1d4ef,1.75),rimLamp=new T.DirectionalLight(0xffe1bf,2.12)
rimLamp.position.set(-6,8,-4);scene.add(skyLamp,rimLamp)
const unitBall=new T.SphereGeometry(1,20,14),unitBox=new T.BoxGeometry(1,1,1)
function solid(parent,geo,mat,x,y,z,w,h,d){
  const item=mesh(geo,mat,parent)
  item.position.set(x,y,z);item.scale.set(w,h,d);return item
}
const oval=(p,m,...v)=>solid(p,unitBall,m,...v)
const box=(p,m,...v)=>solid(p,unitBox,m,...v)
function rodBetween(parent,mat,r1,r2){
  const obj=mesh(new T.CylinderGeometry(r2,r1,1,14),mat,parent)
  return obj
}
const up=vec(0,1,0)
function join(o,a,b){
  const axis=b.clone().sub(a)
  o.position.lerpVectors(a,b,.5);o.scale.y=axis.length()
  o.quaternion.setFromUnitVectors(up,axis.normalize())
}
const rider=group(scene),pivot=group(rider)
const aurora=loadAurora(pivot),cloth=new ClothMotion()
const limbs=[]
for(const side of [-1,1]){
  const foot=group(pivot),deck=group(foot)
  const ski=mesh(new T.PlaneGeometry(.125,1.96,6,38),surface(0xffffff,skiMap),deck)
  const p=ski.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getY(i)
    p.setXYZ(i,x*(.94+.14*z*z),.025+.146*max(z,0)**10+.044*max(-z,0)**10,-z-.11+x*x*10*z**9)
  }
  skiBase(ski.geometry,deck)
  const cuff=fitSkiBoot(foot,deck,side)
  const hand=group(pivot)
  const pole=group(hand)
  mesh(new T.CylinderGeometry(.011,.007,1.16,8),alloy,pole).position.y=-.59
  mesh(new T.CylinderGeometry(.023,.02,.186,10),black,pole)
  mesh(new T.CylinderGeometry(.065,.065,.015,14),black,pole).position.y=-1.085
  mesh(new T.CylinderGeometry(.022,.022,.03,10),reflector,pole).position.y=.089
  limbs.push({side,foot,deck,cuff,hand,pole})
}
const shadeMap=canvasTex(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#152138dc');g.addColorStop(.5,'#1d345c85');g.addColorStop(1,'#23304000')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})
const riderShade=mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false,side:T.DoubleSide}))
function slopeAt(s){return Math.atan((grade(s+1)-grade(s-1))/2)}
function pose(r,dt=1/60,home=false){
  cloth.begin(r,dt)
  const age=r.crashAge,fail=r.fail,d=r.crashSide,rest=smooth(.32,1.18,r.crashAge)
  const fallen=smooth(0,.65,age),flail=sin(age*10)*exp(-age*1.8),slide=1-exp(-age*2.1)
  const spin=r.spin+r.settleSpin
  const b=aurora.bones,drive=1-fallen
  const flying=(r.air?smooth(0,.23,r.airTime)*(1-r.braced):0)*drive
  const turn=r.twist*(r.move?.dir||0)*drive,lean=r.lean*drive
  const ripple=(sin(r.s*1.51)+.6*sin(r.s*2.24))*.009*(r.air||home?0:drive)
  const pop=cloth.spring('launch',r.pop*drive,38)
  const fold=clamp(.32+.69*r.head+.115*r.turnForce+.18*r.tuck+.075*r.grip+.082*r.charge+.31*flying+.39*r.twist-.31*pop-.21*r.braced+ripple,.035,1)
  const bend=cloth.spring('squat',mix(fold,.32,fallen),32,.83)
  const sx=fail==='tree'?1.8*slide:fail==='fence'?1.16*slide:fail==='rock'?1.6*slide:.75*slide
  const slip=fail==='tree'?-1.2*slide:fail==='fence'?-.5*slide:fail==='rock'?3.4*slide:fail==='log'?4.6*slide:4*slide
  const s=r.s+slip,x=r.x+d*sx
  const j=r.part.jump,onRamp=r.jumping&&!fail
  const rampPitch=onRamp?Math.atan(2*j.h*clamp(1+(s-j.lip)/j.len)/j.len):0
  const incline=fallLine(x,s)+rampPitch+(r.air&&r.launchKind==='ramp'?(r.takeoffPitch+.16)*exp(-r.airTime*5.3)*drive:0)
  const yaw=-Math.atan((center(s+2)-center(s-2))/4)-r.heading*drive
  rider.position.set(center(s)+x,grade(s)+bank(x,s),-s)
  const crossSlope=.5*(bank(x+.5,s)-bank(x-.5,s))
  rider.rotation.set(incline,yaw,Math.atan(crossSlope),'ZXY')
  // On a fall yaw around the slope normal, including the uneven snow banks.
  if(fail){
    const ground=(u,v)=>grade(v)+bank(u-center(v),v)
    const wx=center(s)+x
    const normal=vec(ground(wx-.5,s)-ground(wx+.5,s),1,ground(wx,s+.5)-ground(wx,s-.5)).normalize()
    rider.quaternion.slerp(rotationTo(up,normal).multiply(rotation(0,yaw)),fallen)
  }
  const launchHeight=r.height*(fail?1-smooth(0,.48,age):1)
  rider.position.y+=launchHeight
  const lift=.93-.267*bend
  pivot.position.set(.146*lean,lift,.05+.113*bend+.065*r.carve*drive)
  const sideFall=fail==='tree'?d:fail==='rock'?-d:0
  const legPitch=(.099*pop-.084*r.braced)*flying
  let pitch=r.flip+legPitch,roll=-lean*(.035+.16*flying),twirl=spin
  if(fail){
    const ease=smooth(0,.73,age),tumble=smooth(0,1.07,age)
    const bounce=abs(sin(age*7.2))*exp(-age*1.95)
    if(fail==='tree'){
      pitch=pitch*(1-ease)+.42*flail;roll-=d*(PI*.5*ease+.53*flail);twirl+=d*1.24*ease
    }else if(fail==='rock'){
      pitch-=.64*sin(PI*tumble);roll-=d*(PI*1.5*tumble+.48*flail);twirl+=d*.68*ease
    }else if(fail==='log'){
      pitch-=PI*2.5*tumble;roll+=d*.21*flail;twirl+=d*.46*tumble
    }else if(fail==='fence'){
      pitch+=PI*.5*ease+.43*flail;roll+=d*.34*flail;twirl-=d*.38*ease
    }else{
      const direction=Math.sign(r.flip)||-1
      pitch=mix(r.flip,direction*(abs(r.flip)>PI*1.35?2.5:1.5)*PI,tumble)
      roll+=d*.27*flail;twirl+=d*.93*ease
    }
    pivot.position.y+=bounce*(fail==='log'?.86:.48)
  }
  pivot.rotation.set(pitch,twirl,roll,'YXZ')
  const tuck=bend+.16*r.tuck*drive,cycle=sin(4.8*r.time)*drive
  const chestTilt=(-.343-.644*tuck+.17*pop+.025*cycle)*drive-.048*fallen+.21*flail
  const spineQ=rotation(.41*chestTilt,.17*turn,-.11*lean)
  const chestQ=rotation(chestTilt,(.2+.14*r.grip)*lean+.48*turn+.22*d*flail,-(.36+.17*r.grip)*lean+.17*flail)
  const headQ=rotation(.21-.09*bend+.12*turn+.17*flail,-.31*lean+.45*turn+.36*d*fallen,.048*lean-.085*d*fallen)
  const neckQ=chestQ.clone().slerp(headQ,.44)
  b.Spine.quaternion.copy(spineQ);b.Chest.quaternion.copy(relative(spineQ,chestQ))
  b.Neck.quaternion.copy(relative(chestQ,neckQ));b.Head.quaternion.copy(relative(neckQ,headQ))
  const chest=b.Chest.position.clone().applyQuaternion(spineQ).add(b.Spine.position)
  const legs=[],identity=new T.Quaternion()
  for(const l of limbs){
    const a=l.side,s=a<0?'L':'R'
    const thigh=b['Thigh'+s],shin=b['Shin'+s],foot=b['Foot'+s]
    const toe=a*(.144+.046*r.brake+.052*flying+.16*fallen-.128*rest)-pivot.position.x
    const ankle=vec(toe, .133-lift+flying*(.091+.039*a)+.12*flail*a,
      -pivot.position.z+a*(.075+.06*r.grip)*lean+.121*flying+.18*flail*a+.16*a*rest)
    if(fail){
      ankle.x=mix(ankle.x,a*(sideFall?.094:.21),rest)
      ankle.z=mix(ankle.z,sideFall?.125*a:(pitch>0?-.14:.117),rest)
      ankle.y=mix(ankle.y,a===d?-.74:-.812,rest)
    }
    const leg=solveChain(thigh,shin,foot,identity,thigh.position,ankle,vec(.38*lean+a*(sideFall?.046:.12),0,-1))
    legs.push(leg.mid.clone().sub(thigh.position))
    const bootQ=rotation((.093+.105*a)*flying+.46*flail*a+.38*rest,
      a*(.18*r.brake+.083*flying+.42*fallen),-(.21+.27*r.grip)*lean+.31*a*fallen)
    foot.quaternion.copy(relative(leg.q2,bootQ))
    l.foot.quaternion.copy(bootQ)
    const axis=leg.mid.clone().sub(leg.tip).applyQuaternion(bootQ.clone().invert())
    l.cuff.rotation.set(clamp(Math.atan2(axis.z,axis.y),-.65,.17),0,clamp(-Math.atan2(axis.x,axis.y),-.32,.32),'ZXY')
    l.foot.position.copy(leg.tip).add(vec(0,-.133,0).applyQuaternion(bootQ))
    const arm=b['Arm'+s],fore=b['Forearm'+s],hand=b['Hand'+s]
    const shoulder=arm.position.clone().applyQuaternion(chestQ).add(chest)
    const spread=.22*flying-.17*r.twist*drive+.15*fallen-.062*r.tuck*drive
    const reach=vec(a*(.188+spread)-.054*lean,-.19+.174*flying+.135*pop*drive-.077*lean*a+.25*flail*a+.034*cycle*a,
      -.288+.049*tuck+.16*flying+.212*turn*a+.3*flail)
    if(fail){
      const reachOut=a===d?.28:-.21
      reach.lerp(sideFall?vec(-.118*a,reachOut,sideFall===a?-.289:-.377):vec(.321*a,reachOut,.008),rest)
    }
    const result=solveChain(arm,fore,hand,chestQ,shoulder,shoulder.clone().add(reach),vec(a*.49,-.73,1-rest*.9))
    const gloveQ=rotation(1.3+.24*flail-.49*fallen,a*.11,-.08*a)
    hand.quaternion.copy(relative(result.q2,gloveQ))
    const grip=1-.85*fallen
    for(const finger of ['Index','Middle','Ring','Little','Thumb']){
      for(let i=1;i<=3;i++){
        const joint=b[finger+i+'.'+s]
        joint.rotation.set(finger==='Thumb'?-.21*grip:0,0,-a*grip*(finger==='Thumb'?.27:i===1?.94:i===2?1.11:.64))
      }
    }
    l.hand.position.copy(result.tip).add(vec(-a*.025,-.088,-.016).applyQuaternion(gloveQ))
    if(l.pole.parent===l.hand)l.pole.rotation.set(-1.08+.13*a*lean-.39*flying-.27*fallen-.33*flail+.042*a*cycle,0,(.19+.23*flying)*a)
  }
  cloth.update(b,r,headQ,legs,rest)
  const blink=1-smooth(.014,.093,abs((r.time+.79)%3.54-1.77))
  for(const face of aurora.faces){
    const v=face.morphTargetInfluences
    v[0]=max(blink*drive,smooth(0,.09,age)*.99);v[1]=.21*flying
    v[2]=fallen*.69;v[3]=fallen*.65;v[4]=(.22+.41*r.turnForce)*drive
    v[5]=.41*abs(flail);v[6]=.65*smooth(.45,1.04,r.impact)*drive
  }
  if(fail){
    rider.updateMatrixWorld(true)
    let low=Infinity
    for(const bone of [b.Head,b.Chest,b.Hips,b.ShinL,b.ShinR,b.ArmL,b.ArmR,b.HandL,b.HandR,b.FootL,b.FootR]){
      const q=bone===b.Head?bone.localToWorld(vec(0,.11,0)):bone.getWorldPosition(vec())
      const radius=bone===b.Head?.14:bone===b.Chest||bone===b.Hips?.136:.045
      low=min(low,q.y-grade(-q.z)-bank(q.x-center(-q.z),-q.z)-radius)
    }
    const bounce=abs(sin(age*8.4))*exp(-2.45*age)
    rider.position.y+=smooth(0,.125,age)*(-low+.008+.46*bounce-.024*rest)
  }
  looseGear(r)
  riderShade.position.set(center(s)+x,grade(s)+bank(x,s)+.046+(onRamp?r.height:0),-s)
  riderShade.rotation.set(incline-PI/2,0,0)
  riderShade.scale.set(1.52+.21*r.height,2.86+.16*r.height,1)
  riderShade.material.opacity=.83/(1+.23*r.height)
}

// Reuse the props as the mountain streams past.
const props=[]
const stone=kit(0x5b6064,{flatShading:true}),capSnow=kit(0xeef7ff),bark=kit(0x573a2a),cut=kit(0xc0905d)
const crag=new T.DodecahedronGeometry(1,1)
const stripes=canvasTex(1024,192,(c,w,h)=>{
  c.fillStyle='#f5f2dd';c.fillRect(0,0,w,h)
  c.fillStyle='#d63e1c'
  for(let i=-220;i<w;i+=185){
    c.beginPath();c.moveTo(i,0);c.lineTo(i+91,0);c.lineTo(i+235,h);c.lineTo(i+144,h);c.fill()
  }
  c.fillStyle='#202734';c.fillRect(0,0,w,12);c.fillRect(0,h-12,w,12)
})
const warning=surface(0xffffff,stripes)
function makeProp(kind){
  const obj=group(scene)
  if(kind==='rock'){
    for(const [x,y,z,size] of [[0,.21,0,1],[-.72,.09,.23,.51],[.75,.04,-.15,.45]]){
      const b=solid(obj,crag,stone,x,y,z,size,.81*size,.81*size)
      b.rotation.set(.16,.7+x,.16)
      const cap=solid(obj,crag,capSnow,x,y+.535*size,z,.86*size,.34*size,.716*size)
      cap.rotation.set(.1,.72+x,.17)
    }
  }else if(kind==='log'){
    for(const [radius,len,y,mat] of [[.309,3.63,.288,bark],[.21,3.65,.469,capSnow],[.237,3.645,.288,cut]]){
      mesh(new T.CylinderGeometry(radius*.94,radius,len,14),mat,obj).rotation.z=PI/2
      obj.children.at(-1).position.y=y
    }
    for(const x of [-1.34,.69]){
      const branch=rodBetween(obj,bark,.095,.061)
      join(branch,vec(x,.26,0),vec(x+.25,.74,.18))
    }
  }else{
    for(let d of [-1,1]){
      box(obj,navy,1.18*d,.53,0,.125,1.21,.127)
      box(obj,black,1.18*d,.04,0,.34,.16,.61)
      oval(obj,reflector,1.18*d,1.22,0,.077,.095,.077)
    }
    box(obj,warning,0,.86,0,3.01,.47,.13)
    box(obj,jacket,0,.32,0,2.85,.104,.11)
  }
  return {kind,obj}
}
function fillProps(base,seed){
  props.forEach(o=>{o.item=null;o.obj.visible=false})
  for(let i=max(0,floor((base-120)/block));i<=floor((base+180)/block);i++){
    for(const obstacle of course(i,seed).trees){
      if(obstacle.kind==='tree'||obstacle.s>base+180||obstacle.s<base-120)continue
      let o=props.find(p=>p.kind===obstacle.kind&&!p.item)
      if(!o){o=makeProp(obstacle.kind);props.push(o)}
      const {x,s}=obstacle
      o.item=obstacle;o.obj.visible=true
      o.obj.position.set(center(s)+x,grade(s)+bank(x,s),-s)
      o.obj.rotation.set(fallLine(x,s),0,0)
    }
  }
}
function resetView(){
  follow.run=null
  restoreGear()
  rider.visible=riderShade.visible=false
}
const follow={run:null,mode:0,y:0,v:0}
const trailCam=new T.PerspectiveCamera(65,1,.07,360)
function film(r,dt,home){
  const external=view!==1||!!r.fail
  snowCloud.visible=external&&!home
  if(!r.fail&&released.length)restoreGear()
  rider.visible=riderShade.visible=external
  uniforms.outside.value=external?1:0
  props.forEach(o=>{if(o.item)o.obj.visible=true})
  for(const j of jumps)j.group.children.forEach(c=>c.visible=c!==j.paint||j.top.material===snowMat)
  // Leave tracks in every view, including when the skier is hidden behind the first-person camera.
  pose(r,dt,home)
  carveSnow(r,limbs,home)
  if(!external){follow.run=null;return}
  trailSpray(r,dt,home)
  const focus=uniforms.focus.value.copy(rider.position)
  const age=r.crashAge,x=focus.x,z=focus.z
  if(r.fail){
    const turn=smooth(0,1.9,age)
    const side=r.fail==='tree'||r.fail==='rock'
    const d=side?-r.crashSide:abs(r.x)>2?-Math.sign(r.x):r.crashSide
    const angle=(.84+(side?1.22:.83)*turn)*d
    const radius=3.47-.46*turn+.48*clamp(r.height*.35)
    const px=x+sin(angle)*radius,pz=z+cos(angle)*radius
    const ground=grade(-pz)+bank(px-center(-pz),-pz)
    camera.position.set(px,max(ground+1.22,focus.y+1.82+.47*turn),pz)
    camera.lookAt(x,focus.y+.81-.56*turn,z)
    camera.fov=48+7*exp(-age*6)
  }else{
    const front=view===2,offset=front?-1:1
    const air=r.air?clamp(r.height/8):0
    const dist=(front?3.22:3.83)+1.48*air+max(0,1-camera.aspect)*1.85
    const direction=Math.atan((center(r.s+9)-center(r.s-5))/14)+.37*r.travel-look.yaw
    const px=x-sin(direction)*dist*offset-.35*r.lean+(front?.88+.32*air:0)
    const pz=z+cos(direction)*dist*offset
    const anchor=grade(r.s)+bank(r.x,r.s)
    const h=anchor+dist*clamp(-look.pitch,-.31,.86)+r.height*.87+(front?1.97+.58*air:2.07)+offset*dist*.17
    if(follow.run!==r||follow.mode!==view||home){follow.run=r;follow.mode=view;follow.y=h;follow.v=0}
    // The camera lags vertical acceleration while the skier falls freely past it.
    const steps=max(1,Math.ceil(dt*120)),delta=dt/steps
    for(let i=0;i<steps;i++){
      follow.v+=((h-follow.y)*115-follow.v*17)*delta
      follow.y+=follow.v*delta
    }
    const floorY=grade(-pz)+bank(px-center(-pz),-pz)+1.16
    const cy=max(floorY,clamp(follow.y,h-1,h+1.75)-.29*r.head+.037*r.impact*sin(90*r.landing))
    camera.position.set(px,cy,pz)
    const lookHeight=front?.94:1.65
    const lag=clamp((cy-h)*.42,-.34,.48)
    camera.lookAt(x+.24*r.lean,focus.y+lookHeight+lag-.22*air+look.pitch*.4,z)
    camera.rotateZ(-(front?-.28:.46)*r.roll)
    camera.fov=(front?52:57)+.13*r.speed+3*air+4*r.recoil
  }
  // Prevent a recently passed obstacle from hiding the character.
  const v=camera.position.clone().sub(focus)
  for(const o of props){
    if(!o.item)continue
    const a=o.obj.position.clone().sub(focus)
    const k=clamp(a.dot(v)/v.lengthSq())
    if(k>.06&&a.distanceTo(v.clone().multiplyScalar(k))<o.item.radius+.27)o.obj.visible=false
  }
  for(const j of jumps){
    if(!j.group.visible)continue
    const lip=j.cap.position
    j.group.children.forEach(c=>c.visible=c!==j.paint||j.top.material===snowMat)
    if((camera.position.z-lip.z)*(focus.z-lip.z)<0&&abs(camera.position.x-lip.x)<j.cap.scale.x/2+1&&camera.position.y<lip.y+j.cap.scale.y*.6)
      j.group.children.forEach(c=>c.visible=false)
  }
}
function previewTrail(r){
  if(view!==2||mode!=='live')return
  const box=document.querySelector('#preview').getBoundingClientRect()
  const x=Math.round(box.left),y=Math.round(innerHeight-box.bottom),w=Math.round(box.width),h=Math.round(box.height)
  trailCam.aspect=w/h;trailCam.updateProjectionMatrix()
  trailCam.position.set(center(r.s)+r.x,grade(r.s)+bank(r.x,r.s)+2.55+r.height,-r.s)
  trailCam.rotation.set(slopeAt(r.s)-.037-r.height*.015,-Math.atan((center(r.s+16)-center(r.s))/16),0,'YXZ')
  uniforms.outside.value=0
  rider.visible=riderShade.visible=false
  props.forEach(p=>{if(p.item)p.obj.visible=true})
  renderer.setScissorTest(true);renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h)
  renderer.clear();renderer.render(scene,trailCam)
  renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight)
  rider.visible=riderShade.visible=true;uniforms.outside.value=1
}

// Release bindings and poles independently. Their last world pose supplies the
// initial orientation, then they settle on the local slope away from the body.
const released=[]
function restoreGear(){
  for(const {item,parent} of released){
    parent.add(item);item.position.set(0,0,0);item.rotation.set(0,0,0)
  }
  released.length=0
  spray.length=0
}
function looseGear(r){
  if(!r.fail||r.crashAge<.105)return
  if(!released.length){
    rider.updateMatrixWorld(true)
    for(const l of limbs)for(const isPole of [false,true]){
      const item=isPole?l.pole:l.deck,parent=item.parent
      scene.attach(item)
      const a=l.side
      const side=r.fail==='tree'||r.fail==='rock'
      const x=clamp(r.x+a*(isPole?1.96:1.54)-(side?1.57*r.crashSide:0),1-halfWidth(r.s),halfWidth(r.s)-1)
      const s=r.s+(r.fail==='tree'||r.fail==='fence'?-1.66:2.32)+a*.77+(isPole?.6:0)
      const target=vec(center(s)+x,grade(s)+bank(x,s)+(isPole?.049:.025),-s)
      const tilt=new T.Quaternion().setFromEuler(new T.Euler(slopeAt(s),0,0))
      const angle=new T.Quaternion().setFromEuler(new T.Euler(isPole?-PI/2:0,a*(isPole?1.77:.78),0,'YXZ'))
      released.push({item,parent,start:item.position.clone(),q:item.quaternion.clone(),target,tilt:tilt.multiply(angle),a,isPole})
    }
  }
  for(const g of released){
    const u=clamp((r.crashAge-.105)/(g.isPole?.94:1.18))
    g.item.position.lerpVectors(g.start,g.target,1-(1-u)**2)
    g.item.position.y+=abs(sin(PI*u*2))*(1-u)*(g.isPole?.78:.5)
    g.item.quaternion.slerpQuaternions(g.q,g.tilt,smooth(0,.72,u))
    g.item.rotateY(g.a*.35*sin(PI*u))
  }
}
const spray=[],capacity=800,sprayGeo=new T.BufferGeometry()
const sprayPoints=new Float32Array(capacity*3),flakes=new Float32Array(capacity*2)
sprayGeo.setAttribute('position',new T.BufferAttribute(sprayPoints,3))
sprayGeo.setAttribute('flake',new T.BufferAttribute(flakes,2))
const snowCloud=new T.Points(sprayGeo,shader(`
  attribute vec2 flake;
  varying float alpha;
  void main(){
    vec4 v=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*v;
    gl_PointSize=clamp(620.*flake.x/max(.3,-v.z),1.,140.);
    alpha=flake.y*smoothstep(.45,1.3,-v.z);
  }`,`
  uniform vec3 sunlight;
  varying float alpha;
  void main(){
    float d=length(2.*gl_PointCoord-1.);
    gl_FragColor=vec4(mix(vec3(.87,.92,1.),sunlight,.68),alpha*(1.-smoothstep(.05,1.,d)));
  }`,{transparent:true,depthWrite:false}))
snowCloud.frustumCulled=false;scene.add(snowCloud)
function trailSpray(r,dt,home){
  if(home)return
  const dust=r.fail?exp(-r.crashAge*4):r.air?0:.075+.39*r.turnForce+.72*r.skid+.24*r.grip+1.57*r.impact
  for(let i=spray.length-1;i>=0;i--){
    const o=spray[i];o.life-=dt
    if(o.life<=0){spray.splice(i,1);continue}
    o.v.y-=dt*(o.mist?6:11);o.p.addScaledVector(o.v,dt)
  }
  if(dust>.01){
    const roots=limbs.map(l=>l.foot.localToWorld(vec(0,.075,.48)))
    const n=dt*960*dust
    for(let j=0;j<floor(n+Math.random())&&spray.length<capacity;j++){
      const i=Math.random()<.5?0:1,sign=i*2-1
      const mist=Math.random()<.47
      const outside=clamp(-r.lean-.55*r.sideSlip,-1,1)
      const p=roots[i].clone(),age=Math.random()*dt
      p.z+=r.speed*age;p.x-=r.vx*age
      const v=vec((sign*.43+outside*1.56)*(1.1+Math.random()*2.9*dust),.52+Math.random()*(1.15+2.9*dust),-r.speed*(.08+.23*Math.random()))
      const life=.17+Math.random()*.29
      spray.push({p,life,maxLife:life,v,mist,size:mist?.17+.35*dust:.018+.038*Math.random()})
    }
  }
  spray.forEach((o,i)=>{
    o.p.toArray(sprayPoints,i*3)
    const remain=o.life/o.maxLife
    flakes[2*i]=o.size*(o.mist?1.55-remain:1)
    flakes[2*i+1]=remain*(o.mist?.245:.84)
  })
  sprayGeo.attributes.flake.needsUpdate=sprayGeo.attributes.position.needsUpdate=true
  sprayGeo.setDrawRange(0,spray.length)
}
