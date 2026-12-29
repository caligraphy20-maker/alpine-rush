function surface(color,map){
  if(map)map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({color,map,side:T.DoubleSide})
  // The exposure pass reads display values from the intermediate scene.
  mat.onBeforeCompile=program=>{
    program.fragmentShader=program.fragmentShader.replace('#include <colorspace_fragment>','gl_FragColor=sRGBTransferOETF(gl_FragColor);')
  }
  return mat
}
function summit(c,x,y,w){
  c.save();c.translate(x,y);c.scale(w/100,w/100)
  c.fillStyle='#fff'
  c.fill(new Path2D('M0 62 L37 3 L59 39 L48 39 L37 23 L13 62 Z M26 62 L64 3 L100 62 L85 62 L64 26 L41 62 Z M54 62 L65 45 L76 62Z'))
  c.restore()
}
const flagMap=canvasTex(256,512,(c,w,h)=>{
  c.fillStyle='#ad2720';c.fillRect(0,0,w,h);c.fillStyle='#c73e30'
  c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(0,285);c.fill()
  summit(c,36,182,184)
  for(let i of [0,1]){c.fillStyle='white';c.fillRect(0,20+i*448,w,13)}
  c.fillStyle='#fff';c.font='italic 900 32px Arial';c.textAlign='center';c.fillText('ALPINE',128,354)
})
const flagMat=surface(0xffffff,flagMap),red=surface(0xb1352a),white=surface(0xfaf5e5)
const poles=[],gates=[],nets=[],jumps=[]
const rod=new T.CylinderGeometry(.038,.048,2.7,7)
for(let i=0;i<48;i++){
  const p=new T.Group();scene.add(p)
  mesh(rod,red,p).position.y=1.18
  for(const y of [2.4,2.18,.5])mesh(new T.CylinderGeometry(.045,.05,.14,6),white,p).position.y=y
  poles.push(p)
}
for(let i=0;i<10;i++)gates.push(mesh(new T.PlaneGeometry(1.08,1.94,10),flagMat))
const grid=canvasTex(128,128,(c,w,h)=>{
  c.strokeStyle='#ef5030';c.lineWidth=12;c.beginPath()
  c.moveTo(0,0);c.lineTo(w,h);c.moveTo(0,h);c.lineTo(w,0);c.stroke()
})
grid.wrapS=grid.wrapT=T.RepeatWrapping;grid.repeat.set(22,5)
const netMat=surface(0xffffff,grid);netMat.alphaTest=.42
for(let i=0;i<32;i++)nets.push(mesh(new T.PlaneGeometry(1,1),netMat))
const jumpMap=canvasTex(512,1024,(c,w,h)=>{
  c.fillStyle='#335c70';c.fillRect(0,0,w,h)
  for(let x=0;x<w;x+=7){c.fillStyle='#274756';c.fillRect(x,0,2,h)}
  c.fillStyle='#d65832';c.fillRect(0,0,42,h);c.fillRect(w-42,0,42,h)
  c.fillStyle='#fffbeb';c.fillRect(35,0,9,h);c.fillRect(w-44,0,9,h);c.fillRect(0,0,w,20)
  for(let y=60;y<h-100;y+=258){
    c.beginPath()
    for(const [x,b] of [[78,131],[256,0],[434,131],[434,226],[256,107],[78,226]])c.lineTo(x,b+y)
    c.fill()
  }
})
const jumpMat=surface(0xffffff,jumpMap),snowMat=surface(0xd8e6ff),sideMat=surface(0x526476)
// The raised slope hides the ground underneath it. Sample the same two cuts on its surface.
for(const material of [jumpMat,snowMat]){
  const prepare=material.onBeforeCompile
  material.onBeforeCompile=program=>{
    prepare(program)
    program.uniforms.cutMap=uniforms.cutMap;program.uniforms.widthMap=uniforms.widthMap
    program.vertexShader='varying vec3 skiWorld;\n'+program.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nskiWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    program.fragmentShader='varying vec3 skiWorld;\n'+cutGLSL+program.fragmentShader.replace(
      '#include <dithering_fragment>','gl_FragColor.rgb+=skiTracks(skiWorld,0.);\n#include <dithering_fragment>')
  }
}
for(let i=0;i<3;i++){
  const group=new T.Group();scene.add(group)
  const top=mesh(new T.PlaneGeometry(1,1,1,20),jumpMat,group)
  const edges=[-1,1].map(()=>mesh(new T.PlaneGeometry(1,1,1,20),sideMat,group))
  const cap=mesh(new T.PlaneGeometry(1,1),sideMat,group)
  const paint=mesh(new T.PlaneGeometry(1,1,1,20),jumpMat,group)
  jumps.push({group,top,edges,cap,paint})
}
function setJump(j,o){
  const {group,top,edges,paint,cap}=o
  group.visible=true;top.material=j.wide?snowMat:jumpMat;paint.visible=j.wide
  for(const m of [top,...edges,paint]){
    const a=m.geometry.attributes.position
    for(let i=0;i<=20;i++){
      const s=j.lip-i*j.len/20,base=grade(s)+.035,h=rampAt(j,s)
      for(let k=0;k<2;k++){
        const edge=edges.indexOf(m)
        const x=j.x+center(s)+(edge>=0?edge-.5:k-.5)*(m===paint?5.8:j.w)
        a.setXYZ(i*2+k,x,base+(edge>=0?k*h-.05:h)+(m===paint?.014:0),-s)
      }
    }
    a.needsUpdate=true;m.frustumCulled=false
  }
  cap.position.set(center(j.lip)+j.x,grade(j.lip)+j.h/2,-j.lip)
  cap.scale.set(j.w,j.h,1)
}
function decorate(base,seed){
  let pi=0,gi=0,ni=0,ji=0
  for(const arr of [poles,gates,nets])for(const obj of arr)obj.visible=false
  for(const j of jumps)j.group.visible=false
  for(let n=floor((base-94)/60);n<=(base+125)/60;n++){
    const s=20+n*60
    for(const side of [-1,1]){
      const lateral=side*(halfWidth(s)-1.35)
      const x=center(s)+lateral,y=grade(s)+bank(lateral,s)
      const p=poles[pi++];p.visible=true;p.scale.y=1.25;p.position.set(x,y,-s)
      const f=gates[gi++];f.visible=true;f.position.set(x+side*.54,y+1.96,-s);f.rotation.y=-side*.19
      if((n%2===0&&side===1)||(n%2!==0&&side===-1)){
        let prev
        for(let k=0;k<7;k++){
          const d=s+3+k*4,u=side*(halfWidth(d)-.63),a=vec(center(d)+u,grade(d)+bank(u,d)+.57,-d)
          const pole=poles[pi++];pole.visible=true;pole.position.copy(a);pole.position.y-=.52;pole.scale.y=.55
          if(prev){
            const m=nets[ni++],dir=a.clone().sub(prev)
            m.visible=true;m.position.copy(prev).lerp(a,.5);m.scale.set(dir.length(),.95,1)
            m.rotation.order='YZX';m.rotation.y=Math.atan2(-dir.z,dir.x);m.rotation.z=Math.asin(dir.y/dir.length())
          }
          prev=a
        }
      }
    }
  }
  for(let n=max(0,floor((base-140)/block));n<=(base+200)/block;n++)setJump(course(n,seed).jump,jumps[ji++])
}
function waveFlags(t){
  for(const g of gates)if(g.visible){
    const attr=g.geometry.attributes.position
    for(let i=0;i<attr.count;i++)attr.setZ(i,.055*sin(attr.getX(i)*8+t*4+g.position.z)+.022*sin(attr.getX(i)*14-t*3))
    attr.needsUpdate=true
  }
}
// A separate near camera keeps both ski tips visible in a tuck and while rotating.
const gear=new T.Scene(),eye=new T.PerspectiveCamera(60,1,.03,8)
const skiMap=canvasTex(256,1536,(c,w,h)=>{
  c.fillStyle='#9f251c';c.fillRect(0,0,w,h)
  c.fillStyle='#cf4129';c.fill(new Path2D('M0 0H256L0 580Z'))
  c.fillStyle='#102343';c.fill(new Path2D('M0 590 L256 380 V1350 L0 1510Z'))
  c.fillStyle='#fff1d9';c.fill(new Path2D('M0 470 L256 260 V302 L0 512Z M0 542 L256 332 V350 L0 560Z'))
  summit(c,64,112,128)
  for(let i=0;i<2800;i++){
    const x=Math.random()**3*128,y=Math.random()*1300
    c.fillStyle='rgba(245,251,255,'+Math.random()*.48+')'
    c.fillRect(Math.random()>.5?x:w-x,y,Math.random()*3,1+Math.random()*8)
  }
  c.save();c.translate(161,1140);c.rotate(-PI/2);c.font='italic 1000 96px Arial';c.fillText('ALPINE',0,0);c.restore()
  for(const x of [1,239]){c.fillStyle='#162238';c.fillRect(x,0,16,h);c.fillStyle='#ccddec';c.fillRect(x+5,0,5,h)}
  const gl=c.createLinearGradient(0,0,w,0);gl.addColorStop(0,'#09153d50');gl.addColorStop(.28,'#ffffff32');gl.addColorStop(.8,'#00000000');gl.addColorStop(1,'#0c24485a');c.fillStyle=gl;c.fillRect(0,0,w,h)
})
const skis=[],skiMat=surface(0xffffff,skiMap)
for(let side of [-1,1]){
  const shape=new T.PlaneGeometry(1,1,10,42),a=shape.attributes.position
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i)+.5
    a.setXYZ(i,x*.151*(1-.095*sin(y*PI)),.12*y**9,-.18-1.59*y+.18*x*x*y**12)
  }
  const o=mesh(shape,skiMat,gear)
  skis.push(o)
}
