// A short exposure along the direction of travel. Keep the centre and gear sharp.
const exposureBuffer=new T.WebGLRenderTarget(1,1,{depthBuffer:true})
exposureBuffer.samples=renderer.capabilities.isWebGL2&&!touchMode?4:0
const lensScene=new T.Scene(),lensCamera=new T.OrthographicCamera(-1,1,1,-1,0,2)
const exposure={frame:{value:exposureBuffer.texture},rush:{value:0},swipe:{value:new T.Vector2()},shock:{value:0}}
const lens=mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:exposure,depthTest:false,depthWrite:false,
  vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 st;uniform sampler2D frame;uniform float rush,shock;uniform vec2 swipe;
  void main(){
    vec2 p=st-vec2(.5,.525);
    float edge=smoothstep(.17,.64,length(p))*mix(1.,.18,smoothstep(.46,.83,st.y));
    vec2 delta=(p*rush+swipe)*edge+shock*(p*.042+vec2(.0,.009));
    vec3 original=texture2D(frame,st).rgb;
    vec3 c=original*2.;
    for(int i=1;i<7;i++)c+=texture2D(frame,st-delta*float(i)/6.).rgb;
    gl_FragColor=vec4(mix(c*.125,original,.31*(1.-min(1.,shock)))*(1.-.072*edge),1.);
  }`
}),lensScene)
lens.frustumCulled=false
function drawMountain(r,home){
  if(home){renderer.clear();renderer.render(scene,camera);return}
  const cv=renderer.domElement
  if(exposureBuffer.width!==cv.width||exposureBuffer.height!==cv.height)exposureBuffer.setSize(cv.width,cv.height)
  exposure.rush.value=(.014+r.speed**2*.000024+r.turnForce*.012+r.nearMiss*.069)
  exposure.shock.value=r.recoil
  exposure.swipe.value.set(.006*r.lean+.025*r.twist*Math.sign(r.spin),.034*r.twist*Math.sign(r.flip)+.0024*r.headSpeed)
  if(view!==1)exposure.swipe.value.multiplyScalar(.18)
  if(r.fail){exposure.rush.value=0;exposure.shock.value=0;exposure.swipe.value.set(0,0)}
  renderer.setRenderTarget(exposureBuffer);renderer.clear();renderer.render(scene,camera)
  renderer.setRenderTarget(null);renderer.clear();renderer.render(lensScene,lensCamera)
}
const hands=[]
const rubber=new T.MeshStandardMaterial({color:0x151a22,roughness:.86})
const nylon=new T.MeshStandardMaterial({color:0xe5ecf6,roughness:.67,bumpMap:grain,bumpScale:.0015})
const leather=new T.MeshStandardMaterial({color:0x29323a,roughness:.58,bumpMap:grain,bumpScale:.001})
const metal=new T.MeshStandardMaterial({color:0x858d91,metalness:.5})
const seam=new T.MeshStandardMaterial({color:0xbebca9})
const keyLight=new T.DirectionalLight(0xffe4c9,2.1)
keyLight.position.set(-3,5,-1)
gear.add(new T.HemisphereLight(0xe5f1ff,0x768797,1.75),keyLight)
function glove(d){
  const hand=new T.Group();gear.add(hand);hand.scale.x=d
  const pad=(mat,x,y,z,a,b,c,angle=0)=>{
    const o=mesh(new T.SphereGeometry(1,20,14),mat,hand)
    o.scale.set(a,b,c);o.position.set(x,y,z);o.rotation.z=angle
    return o
  }
  function tube(mat,a,b,length,x,y,z,tilt=0){
    const o=mesh(new T.CylinderGeometry(a,b,length,20),mat,hand)
    o.position.set(x,y,z);o.rotation.x=tilt
    return o
  }
  // The pole passes through the curled fingers. Cuff and shell follow the wrist.
  tube(rubber,.019,.018,.176,-.024,.012,-.023)
  tube(metal,.008,.006,1.12,-.024,-.58,.204,-.41)
  tube(seam,.023,.025,.009,-.024,.095,-.023)
  tube(rubber,.023,.023,.012,-.024,.102,-.023)
  pad(rubber,.006,0,0,.064,.079,.061)
  pad(leather,.031,.012,.014,.056,.079,.062,-.3)
  for(let i=0;i<4;i++){
    const y=.052-i*.033
    pad(leather,-.013,y,-.043,.06-i*.003,.021,.033)
    pad(rubber,-.058,y,-.018,.019,.019,.041)
  }
  pad(leather,-.045,.028,.027,.031,.064,.032,-.68)
  pad(rubber,.028,-.046,.055,.077,.077,.062)
  const wrist=new T.Group();hand.add(wrist);wrist.position.set(.026,-.043,.047)
  wrist.rotation.set(-.83,.0,.45)
  const shell=new T.CylinderGeometry(.078,.121,.43,32,45)
  const p=shell.attributes.position
  for(let i=0;i<p.count;i++){
    let y=p.getY(i),j=1+.036*sin(y*124+p.getZ(i)*22)+.026*sin(y*81+p.getX(i)*31)
    p.setXYZ(i,p.getX(i)*j,y,p.getZ(i)*j)
  }
  shell.computeVertexNormals()
  mesh(shell,nylon,wrist).position.y=-.27
  mesh(new T.CylinderGeometry(.073,.09,.093,28),rubber,wrist).position.y=-.046
  mesh(new T.CylinderGeometry(.089,.09,.006,28),seam,wrist).position.y=-.082
  for(let i=0;i<5;i++){
    const band=new T.TorusGeometry(.084+i*.001,.0017,6,26)
    const trim=mesh(band,i===1||i===3?seam:leather,wrist)
    trim.position.y=-.045-i*.006;trim.rotation.x=PI/2
  }
  for(let i=0;i<3;i++)pad(rubber,.038,.029-i*.018,.069,.038,.007,.01,-.26)
  return hand
}
hands.push(glove(-1),glove(1))
function drawSkis(r,t,home){
  eye.rotation.set(look.pitch,look.yaw,0,'YXZ')
  eye.aspect=camera.aspect;eye.updateProjectionMatrix()
  skiMat.color.setRGB(...uniforms.treesTint.value.toArray())
  keyLight.intensity=2.1-1.7*uniforms.weights.value.z
  const air=clamp(r.height*.25),fold=r.twist,contact=home||r.air?0:r.speed/27
  skis.forEach((o,i)=>{
    const d=i*2-1,w=min(1,camera.aspect*1.38)
    const flex=(sin(r.s*2.71+i)+.55*sin(r.s*4.75-i))*(.007+.007*r.turnForce)*contact
    const chatter=flex+.045*r.impact*sin(57*r.landing+i)
    o.position.set((d*(.193+.047*air+.072*r.brake)-r.lean*.138)*w,
      -.808+r.head*.19+.01*sin(t*2.4+i)+air*.072+fold*.067+chatter,-.015)
    o.rotation.set(-.012+d*.012+r.roll*d*.16+air*(.048+.033*sin(t*6+i))+.079*fold+chatter,
      -.008*d-r.heading*.32+.061*air*d+.065*r.brake*d,-r.roll*(1.52+.49*r.grip)+.18*air*d+fold*.27*d)
    const arm=hands[i]
    arm.visible=!home
    const reach=clamp(.83*max(0,-d*r.lean)+.32*air+.47*r.brake+.43*fold+.55*r.impact+.4*r.pop+.6*max(0,r.head))
    const width=.365*camera.aspect
    arm.scale.set(d*min(1,camera.aspect*1.23),1,1)
    arm.position.set(d*width*(.94-.32*reach)-.035*r.lean,
      -.437+.258*reach+.014*sin(t*4+i*PI)+.022*r.impact*sin(t*60),-.635-.05*reach)
    arm.rotation.set(-.28-.42*reach+.5*fold,.32*d+r.lean*.24,d*.41-r.lean*.37)
  })
  renderer.clearDepth();renderer.render(gear,eye)
}
