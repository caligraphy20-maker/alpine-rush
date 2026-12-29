const T=THREE,vec=(...v)=>new T.Vector3(...v)
const touchMode=matchMedia('(any-pointer: coarse)').matches||navigator.maxTouchPoints>0
document.body.classList.toggle('mobile',touchMode)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.06,460)
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',canvas:document.querySelector('#world')})
renderer.autoClear=false
function resize(){
  renderer.setPixelRatio(min(devicePixelRatio,touchMode?1.4:1.6,Math.sqrt((touchMode?1050000:3000000)/(innerWidth*innerHeight))))
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
}
resize();addEventListener('resize',resize)
function canvasTex(w,h,paint){
  const cv=document.createElement('canvas');cv.width=w;cv.height=h
  paint?.(cv.getContext('2d'),w,h)
  return new T.CanvasTexture(cv)
}
function mesh(geo,mat,parent=scene){
  const o=new T.Mesh(geo,mat);parent.add(o);return o
}
const loadTex=new T.TextureLoader()
const uniforms={}
function uni(k,value){uniforms[k]={value};return value}
const panoramas=['frost','blue','rose','amber'].map(name=>loadTex.load(media[name]))
uni('currentSky',panoramas[0]);uni('nextSky',panoramas[1])
for(const name of ['rockwall','inversion'])uni(name,loadTex.load(media[name]))
uni('firs',loadTex.load(media.timber))
const powder=uni('powder',loadTex.load(media.powder))
powder.wrapS=powder.wrapT=T.RepeatWrapping
powder.anisotropy=min(8,renderer.capabilities.getMaxAnisotropy())
for(const k of ['sunlight','shade','haze','treesTint','zenith','sunDir','sunColor','weights','focus'])uni(k,vec())
for(const k of ['transition','shadowStart','shadowX','outside','clock','mist','direct'])uni(k,0)
function shader(vertexShader,fragmentShader,opts={}){
  return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,...opts})
}
// Project the forward valley, lateral ridges and rear skyline in world space.
// A drifting cloud bank masks changes of silhouette between the four photographs.
const horizonGLSL=`
uniform sampler2D currentSky,nextSky,rockwall,inversion;
uniform vec3 zenith,sunDir,sunColor;
uniform float transition,clock,mist;
vec3 horizon(vec3 d){
  float az=atan(d.x,-d.z);
  float pitch=asin(clamp(d.y,-1.,1.));
  float side=abs(az);
  float bearing=side<1.570796?az:sign(az)*(3.141593-side);
  float forward=clamp(bearing,-.992,.992);
  vec2 uv=vec2(.5+forward*.486,.673+pitch*.953);
  vec2 puff=vec2(d.x+.69*d.z+clock*.013,d.y*1.38);
  vec3 n=texture2D(grain,puff*.008).rgb-.5;
  vec2 curl=puff+.052*n.zy;
  float cloud=.5+.46*n.r+.29*(texture2D(grain,curl*.024).b-.5)
       +.17*(texture2D(grain,curl*.067).g-.5)+.08*(texture2D(grain,curl*.15).r-.5);
  float wave=clamp(.5+.31*d.x+.32*(cloud-.5)+.09*d.y,.18,.82);
  float pass=smoothstep(wave-.17,wave+.17,transition);
  float fogBank=1.-smoothstep(.035,.35,abs(transition-wave));
  fogBank*=smoothstep(0.,.17,transition)*(1.-smoothstep(.83,1.,transition));
  vec3 col=mix(texture2D(currentSky,uv).rgb,texture2D(nextSky,uv).rgb,pass);
  col=mix(col,mix(haze,sunlight,.55),fogBank*.83);
  float crossAngle=min(side,3.141593-side);
  float lateral=smoothstep(.81,1.06,crossAngle);
  float ridge=smoothstep(.83,1.39,crossAngle);
  if(lateral>.0){
    float u=.5+(side-1.570796)*.51;
    vec3 crag=texture2D(rockwall,vec2(u,.705-.197*ridge+pitch*.665)).rgb;
    vec3 wood=texture2D(inversion,vec2(u,.693-.236*ridge+pitch*.76)).rgb;
    float density=dot(mix(crag,wood,smoothstep(-.37,.33,d.x)),vec3(.23,.62,.15));
    vec3 rim=mix(shade*vec3(.24,.31,.39),sunlight,density);
    rim=mix(rim,haze,.14+.15*mist);
    col=mix(col,rim,lateral*(1.-smoothstep(.098+.21*ridge,.19+.32*ridge,pitch)));
  }
  float valley=1.-smoothstep(-.225,-.018,pitch+.038*(cloud-.5));
  col=mix(col,haze,valley*(.39+.44*mist)+.04);
  col=mix(col,haze,1.-smoothstep(-.63,-.34,pitch));
  float veil=mist*exp(-pow(abs(pitch+.058+.056*(cloud-.5))*12.,2.));
  col=mix(col,mix(haze,sunlight,.54),.52*veil);
  float high=smoothstep(.25+.1*ridge,.365+.16*ridge,pitch);
  vec3 upper=mix(zenith,zenith*.73,smoothstep(.4,1.5,pitch));
  col=mix(col,upper,high);
  float radius=length(d-sunDir);
  float halo=exp(-radius*6.5)*.61+exp(-radius*33.)*.38;
  col=mix(col,vec3(1.,.874,.65),halo*weights.x*.82);
  col+=weights.x*vec3(.61,.50,.38)*(1.-smoothstep(.007,.016,radius));
  return col;
}
`
const sky=mesh(new T.PlaneGeometry(2,2),shader(`
varying vec3 v;
void main(){
  v=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
  gl_Position=vec4(position.xy,1.,1.);
}`,`
uniform vec3 weights,haze,sunlight,shade;
uniform sampler2D grain;
varying vec3 v;
${horizonGLSL}
void main(){
  gl_FragColor=vec4(horizon(normalize(v)),1.);
}`,{depthWrite:false,depthTest:false}))
sky.frustumCulled=false;sky.renderOrder=-100
// Lit snow, sheltered snow, valley, branches, upper sky and incident light.
const weather=[
  {colors:[0xeef3fa,0x93a8c2,0xbccddd,0xe3edfa,0xa1b5ca,0xffe2b8],az:-.33,alt:.131,mist:.94,direct:.55},
  {colors:[0xf8fcff,0x7398c2,0x9fbedb,0xfafcff,0x09598f,0xfff9ea],az:-.72,alt:.88,mist:.10,direct:1},
  {colors:[0xffede1,0x8899b7,0xc5c1c9,0xffe9db,0xc2c9d3,0xffd0a8],az:.72,alt:.42,mist:.56,direct:.80},
  {colors:[0xffb887,0x515e81,0x9d8997,0xe7b7ad,0x655775,0xff9659],az:.54,alt:.13,mist:.58,direct:.69}
]
function rgb(c){return vec(c>>16,(c>>8)&255,c&255).multiplyScalar(1/255)}
function lightAt(phase){
  const i=floor(phase)%4,j=(i+1)%4,a=weather[i],b=weather[j],k=smooth(.58,1,phase%1)
  uniforms.currentSky.value=panoramas[i];uniforms.nextSky.value=panoramas[j]
  uniforms.transition.value=k;uniforms.clock.value=t
  uniforms.weights.value.set(...[0,1,3].map(n=>mix(+(i===n),+(j===n),k)))
  for(const key of ['mist','direct'])uniforms[key].value=mix(a[key],b[key],k)
  ;['sunlight','shade','haze','treesTint','zenith','sunColor'].forEach((key,n)=>uniforms[key].value.copy(rgb(a.colors[n])).lerp(rgb(b.colors[n]),k))
  const az=mix(a.az,b.az,k),alt=mix(a.alt,b.alt,k)
  const dir=uniforms.sunDir.value.set(sin(az)*cos(alt),sin(alt),-cos(az)*cos(alt))
  rimLamp.position.copy(dir).multiplyScalar(12)
  rimLamp.color.setRGB(...uniforms.sunColor.value.toArray())
  rimLamp.intensity=1.91*uniforms.direct.value
  skyLamp.color.setRGB(...uniforms.treesTint.value.toArray())
  skyLamp.groundColor.setRGB(...uniforms.shade.value.toArray())
  skyLamp.intensity=1.96-.58*uniforms.weights.value.z
  updateShadows(dir)
}
const grain=uni('grain',canvasTex(512,512,(c,w,h)=>{
  const pixels=c.createImageData(w,h),p=pixels.data
  for(let i=0;i<p.length;i+=4){
    p[i]=Math.random()*255;p[i+1]=Math.random()*255;p[i+2]=Math.random()*255;p[i+3]=255
  }
  c.putImageData(pixels,0,0)
}))
grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.anisotropy=4
const shadowTex=uni('shadows',canvasTex(768,1536))
shadowTex.anisotropy=4
// One row per 10 cm of descent, one (world X, absolute row) pair per ski.
// Absolute tags make the circular history safe across long flights and wraparound.
const widths=new Uint8Array(2048*4)
const widthMap=uni('widthMap',new T.DataTexture(widths,2048,1,T.RGBAFormat))
widthMap.needsUpdate=true
const cuts=new Float32Array(2048*4)
const cutMap=uni('cutMap',new T.DataTexture(cuts,2048,1,T.RGBAFormat,T.FloatType))
cutMap.needsUpdate=true
let cutRun=null
const lastCuts=[null,null]
function carveSnow(r,bindings,home){
  if(r!==cutRun){
    cuts.fill(0);widths.fill(0);widthMap.needsUpdate=true;cutMap.needsUpdate=true;cutRun=r;lastCuts.fill(null)
  }
  if(home||r.air||r.fail){lastCuts.fill(null);return}
  for(let i=0;i<2;i++){
    const o=bindings[i].deck
    o.updateWorldMatrix(true,false)
    const p=vec(0,.025,.05).applyMatrix4(o.matrixWorld)
    const row=-p.z*10,prev=lastCuts[i]
    if(prev&&row>prev.row&&row-prev.row<40){
      for(let k=floor(prev.row)+1;k<=floor(row);k++){
        const j=(k&2047)*4+i*2
        cuts[j]=mix(prev.x,p.x,(k-prev.row)/(row-prev.row))
        cuts[j+1]=k+4096
        const load=i===0?r.lean:-r.lean
        widths[(k&2047)*4+i]=Math.round(255*clamp(.1+r.skid*.68+.21*r.brake+.14*load-.06*r.grip+.23*r.impact))
      }
      cutMap.needsUpdate=widthMap.needsUpdate=true
    }
    lastCuts[i]={x:p.x,row}
  }
}
const cutGLSL=`
uniform sampler2D cutMap,widthMap;
float skiCut(vec2 a,vec2 b,float k,float u,float x,float grain,float wear){
  if(abs(a.y-(k+4096.))>.25||abs(b.y-(k+4097.))>.25)return 0.;
  float d=(x-mix(a.x,b.x,u)+grain*(.008+wear*.044))/(.86+wear*2.85);
  float groove=1.-smoothstep(.05,.082,abs(d));
  float ridge=1.-smoothstep(.009,.036,abs(abs(d)-.091));
  return -.155*groove+.103*ridge-.063*(1.-smoothstep(.0,.021,abs(d+.045)));
}
float skiTracks(vec3 point,float grain){
  float t=-point.z*10.,k=floor(t);
  vec4 a=texture2D(cutMap,vec2((mod(k,2048.)+.5)/2048.,.5));
  vec4 b=texture2D(cutMap,vec2((mod(k+1.,2048.)+.5)/2048.,.5));
  vec2 wear=texture2D(widthMap,vec2((mod(k,2048.)+.5)/2048.,.5)).rg;
  float scar=skiCut(a.xy,b.xy,k,fract(t),point.x,grain,wear.r)+skiCut(a.zw,b.zw,k,fract(t),point.x,grain,wear.g);
  return scar*(1.-smoothstep(23.,103.,length(point-cameraPosition)));
}
`
const snowGeo=new T.BufferGeometry(),xs=[-230,-150,-115,-92,-78,-68,-60,-54,-49,-45,-42,-40,-38,-36,-34,-32,-30,...Array.from({length:57},(_,i)=>i-28),30,32,34,36,38,40,42,45,49,54,60,68,78,92,115,150,230]
const rows=241,stride=xs.length,pos=new Float32Array(rows*stride*3),tex=new Float32Array(rows*stride*2),indices=[]
for(let j=0;j<rows-1;j++)for(let i=0;i<stride-1;i++){
  let a=j*stride+i,b=a+stride;indices.push(a,a+1,b,b,a+1,b+1)
}
snowGeo.setIndex(indices)
snowGeo.setAttribute('position',new T.BufferAttribute(pos,3))
snowGeo.setAttribute('uv',new T.BufferAttribute(tex,2))
const rimDistance=new Float32Array(rows*stride)
snowGeo.setAttribute('margin',new T.BufferAttribute(rimDistance,1))
const snow=mesh(snowGeo,shader(`
attribute float margin;
varying float rim;
varying vec3 wp,terrainNormal;
varying vec2 path;
void main(){
  rim=margin;path=uv;wp=position;terrainNormal=normal;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`,`
varying float rim;
uniform vec3 shade,sunlight,haze,weights;
uniform float shadowStart,shadowX,direct;
${cutGLSL}
uniform sampler2D shadows,grain,powder;
${horizonGLSL}
varying vec3 wp,terrainNormal;
varying vec2 path;
void main(){
  vec3 V=normalize(cameraPosition-wp);
  float dist=length(wp-cameraPosition);
  float hill=smoothstep(-5.,10.,rim);
  vec2 v=vec2(wp.x,-wp.z);
  // Low frequency wind drifts, broken powder and individual ice crystals.
  vec3 drift=texture2D(grain,v*vec2(.00031,.00018)).rgb-.5;
  vec3 wind=texture2D(grain,v*vec2(.0017,.00057)).rgb-.5;
  vec3 grainN=texture2D(grain,v*vec2(.014,.0061)).rgb-.5;
  vec2 tile=v*vec2(.147,.116)+drift.xy*.086;
  float cleft=texture2D(powder,tile).g;
  float dust=texture2D(powder,vec2(-tile.y,tile.x)*.503+wind.xy*.019).g;
  vec2 micro=vec2(texture2D(powder,tile+vec2(.0024,0.)).g-cleft,
                  cleft-texture2D(powder,tile+vec2(0.,.0024)).g);
  float nearSnow=1.-smoothstep(4.,47.,dist);
  vec3 N=normalize(terrainNormal);
  N.xz+=drift.xy*.071+wind.yz*.076+grainN.zx*.054+micro*.96*nearSnow;
  N=normalize(N);
  vec2 suv=vec2((wp.x-shadowX)/96.+.5,1.-(v.y-shadowStart)/192.);
  vec2 occ=texture2D(shadows,suv).rg;
  occ*=smoothstep(.0,.048,min(min(suv.x,suv.y),min(1.-suv.x,1.-suv.y)));
  float sunExposure=dot(N,sunDir);
  float openness=1.-occ.r*(.58+.4*direct);
  float windrows=.5*sin(path.x*1.67+.54*path.y+4.*drift.r)+wind.r;
  float amount=.55+.31*sunExposure+.095*weights.y+.08*windrows+.07*drift.b;
  amount-=.23*hill+.36*weights.z+.13*smoothstep(-7.,1.,rim);
  amount*=smoothstep(-.21,.24,sunExposure);
  vec3 color=mix(shade,sunlight,clamp(amount*openness,0.,1.));
  float relief=(cleft-.84)*.47+(dust-.84)*.32+.052*grainN.r;
  color+=relief*(.63+.37*openness)+.012*wind.g;
  float track=skiTracks(wp,grainN.y);
  color+=track*(.74+.26*openness);
  // Rough specular lobe follows the reflected sun. Powder has broad highlights
  // and a grazing sky sheen. Compressed grooves catch a tighter silver line.
  vec3 H=normalize(V+sunDir);
  float nh=clamp(dot(N,H),0.,1.);
  float grazing=pow(1.-clamp(dot(V,N),0.,1.),4.);
  float shine=pow(nh,24.)*.29+pow(nh,147.)*(.53+.72*abs(track));
  float directSun=openness*direct*smoothstep(.01,.36,sunExposure);
  vec3 spec=mix(sunColor,vec3(1.),.24)*shine*directSun;
  color=mix(color,haze*1.045,grazing*.43);
  vec3 reflected=spec*max(vec3(.20),1.47-color);
  vec3 ray=reflect(-V,N);
  float alignment=clamp(dot(normalize(ray.xz),normalize(sunDir.xz)),0.,1.);
  float scatter=pow(alignment,18.)*(.68+.32*wind.g);
  reflected+=sunColor*scatter*directSun*(.09+.085*weights.z);
  // Roll off white highlights while preserving variations in the powder.
  vec3 room=max(vec3(.04),1.0-color);
  color+=room*(1.-exp(-reflected*(1.-.49*weights.y)/room));
  color=mix(color,vec3(1.,.95,.86),clamp(.29*shine*openness*weights.x,.0,.25));
  // An ice facet flashes when its reflected ray crosses the camera.
  vec2 site=v*35.;
  vec3 cell=texture2D(grain,(floor(site)+.5)/512.,-8.).rgb;
  vec2 delta=fract(site)-(.28+.44*cell.gb);
  float px=clamp(length(fwidth(site)),.08,1.5);
  float star=1.-smoothstep(.038,.115+min(.27,px*.68),length(delta));
  float glint=pow(max(0.,dot(normalize(N+vec3(cell.g-.5,.0,cell.b-.5)),H)),13.);
  float fleck=star*smoothstep(.87,.97,cell.r)*(1.-smoothstep(.35,1.48,px));
  color+=fleck*(.49+glint*3.4)*directSun*nearSnow*sunColor;
  color*=1.-.48*occ.g;
  float cliff=1.-smoothstep(.39,.83,N.y+.27*drift.g+relief);
  float strata=.38+wind.r*.42+.42*drift.x+relief;
  vec3 rock=mix(shade*vec3(.29,.36,.44),sunlight*.57,clamp(strata,.0,1.));
  color=mix(color,rock,smoothstep(7.,21.,rim)*cliff);
  float fog=smoothstep(42.,188.,dist);
  color=mix(color,haze,fog*(.59+.26*mist));
  if(dist>104.)color=mix(color,horizon(-V),smoothstep(104.,164.,dist));
  gl_FragColor=vec4(color,1.);
}`))
snow.frustumCulled=false
// Roll the unplayable shoulders down into the valley beyond the tree line.
function scenicBank(x,s){
  const edge=abs(x)-halfWidth(s)
  return bank(x,s)*(1.-.63*smooth(8,53,edge))
}
function rebuildTerrain(start){
  let p=0,t=0
  for(let j=0;j<rows;j++){
    const s=start+j*1.5,h=grade(s),x0=center(s)
    for(const x of xs){
      rimDistance[p/3]=abs(x)-halfWidth(s)
      pos[p++]=x0+x;pos[p++]=h+scenicBank(x,s);pos[p++]=-s
      tex[t++]=x;tex[t++]=s
    }
  }
  snowGeo.computeVertexNormals()
  snowGeo.attributes.margin.needsUpdate=true
  snowGeo.attributes.position.needsUpdate=snowGeo.attributes.uv.needsUpdate=true
}
// Vertical camera-facing conifers, rooted at the same trail coordinates as the colliders.
const firGeo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,6,2))
const roots=new Float32Array(1600*4),families=new Float32Array(1600*2)
firGeo.setAttribute('root',new T.InstancedBufferAttribute(roots,4))
firGeo.setAttribute('family',new T.InstancedBufferAttribute(families,2))
const forest=mesh(firGeo,shader(`
attribute vec4 root;attribute vec2 family;
uniform vec3 focus;uniform float outside;varying float blocked;
varying vec2 st;varying float fog;varying float bright;
void main(){
  vec2 angle=normalize(cameraPosition.xz-root.xz);
  vec2 line=focus.xz-cameraPosition.xz;
  float k=dot(root.xz-cameraPosition.xz,line)/max(.01,dot(line,line));
  float gap=distance(root.xz,cameraPosition.xz+k*line);
  blocked=(outside>.5 && k<.95 && k>-.08 && gap<root.w*.19+.38)?1.:0.;
  float rnd=fract(sin(dot(root.xz,vec2(.144,.017)))*149.52);
  float spread=.43+.13*rnd;
  vec3 p=root.xyz+vec3(angle.y,0.,-angle.x)*(position.x*spread+(rnd-.5)*.09*uv.y)*root.w;
  p.y+=(position.y+.5)*root.w;
  p.xz+=angle*root.w*max(0.,.115-.36*abs(position.x))*smoothstep(0.,.45,uv.y)*(1.-uv.y)*.57;
  fog=smoothstep(22.,165.,length(root.xyz-cameraPosition));
  st=vec2((mix(.003,.997,uv.x)+family.x)/3.,uv.y);bright=family.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`,`
uniform sampler2D firs;uniform vec3 treesTint,haze,sunColor,sunDir,shade;uniform float mist,direct;
uniform vec3 focus;uniform float outside;varying float blocked;
varying vec2 st;varying float fog;varying float bright;
void main(){
  vec4 a=texture2D(firs,st);
  if(a.a<.37||fog>.999||blocked>.5)discard;
  float lit=smoothstep(-.27,.59,(fract(st.x*3.)-.5)*sunDir.x+.4*st.y);
  float snowLoad=smoothstep(.22,.77,a.g);
  vec3 cool=mix(shade,treesTint,.42);
  vec3 rim=mix(treesTint,sunColor,.58)*1.12;
  vec3 color=a.rgb*mix(cool,rim,lit)*bright*(.84+.25*st.y);
  color+=vec3(.018,.032,.047)+snowLoad*vec3(.057,.062,.073);
  float veil=mist*.27*smoothstep(.16,.84,fog)*(1.-st.y);
  gl_FragColor=vec4(mix(color,haze,clamp(.66*fog+veil+.34*pow(fog,5.),.0,1.)),1.);
}`))
forest.frustumCulled=false
// Stamp the actual tree silhouettes into a local ground atlas. Red holds
// projected sunlight occlusion, green holds short-range contact shadow.
const casters=[],firStamps=[]
let shadowDirection=null
function updateShadows(dir){
  const atlas=uniforms.firs.value.image
  if(!atlas?.width||!casters.length)return
  if(shadowDirection&&shadowDirection.distanceToSquared(dir)<.00020)return
  shadowDirection=dir.clone()
  if(!firStamps.length){
    for(let i=0;i<3;i++){
      const cv=document.createElement('canvas');cv.width=112;cv.height=224
      const c=cv.getContext('2d')
      c.drawImage(atlas,i*atlas.width/3,0,atlas.width/3,atlas.height,0,0,112,224)
      c.globalCompositeOperation='source-in';c.fillStyle='red';c.fillRect(0,0,112,224)
      firStamps.push(cv)
    }
  }
  const ctx=shadowTex.image.getContext('2d')
  ctx.setTransform(8,0,0,8,384,0);ctx.fillStyle='black';ctx.fillRect(-48,0,96,192)
  const reach=clamp(Math.hypot(dir.x,dir.z)/max(.1,dir.y-.2*dir.z),.5,3.44)
  const theta=Math.atan2(-dir.x,-dir.z)
  ctx.save();ctx.globalAlpha=.79
  for(const [x,s,h,id] of casters){
    if(id<0)continue
    ctx.save();ctx.translate(x,s);ctx.rotate(theta)
    ctx.drawImage(firStamps[id],-.27*h,-reach*h,.54*h,reach*h)
    ctx.restore()
  }
  ctx.restore()
  ctx.save();ctx.globalCompositeOperation='lighter'
  const contact=ctx.createRadialGradient(0,0,0,0,0,1)
  contact.addColorStop(0,'#00ff00');contact.addColorStop(.32,'#00ff0088');contact.addColorStop(1,'#00ff0000')
  ctx.fillStyle=contact
  for(const [x,s,h] of casters){
    ctx.save();ctx.translate(x,s);ctx.scale(.23*h,.19*h);ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  ctx.restore();shadowTex.needsUpdate=true
}
function buildForest(base,seed){
  let count=0
  const start=base-36,origin=center(base)
  uniforms.shadowStart.value=start;uniforms.shadowX.value=origin
  casters.length=0;shadowDirection=null
  function add(s,x,h,id,brightness=1){
    const wx=center(s)+x
    roots.set([wx,grade(s)+scenicBank(x,s)-.31-.025*h,-s,h],count*4)
    families.set([id,brightness],count*2);count++
    if(s>start-4&&s<start+204&&abs(wx-origin)<55)casters.push([wx-origin,s-start,h,id])
  }
  for(let n=base-174;n<base+186;n+=2){
    for(let side of [-1,1]){
      const i=n*57+side*783
      const {s:d,x,h}=edgeTree(n,side)
      add(d,x,h,floor(hash(i+2)*3),.91+hash(i+5)*.16)
      const w=halfWidth(d)
      const cluster=.58+.42*cos(d*.12+side*2)
      if(n%4===0||hash(i+6)<cluster){
        add(d,side*(w+2+hash(i+3)*11),h*(.87+.42*cluster),floor(hash(i+8)*3),.86)
        add(n,side*(w+12+hash(i+7)*24),h*(1.16+.55*cluster),floor(hash(i+16)*3),.83)
      }
      if(n%4===0)add(n,side*(w+29+hash(i+11)*19),h*1.12,1,.81)
    }
  }
  for(let n=max(0,floor((base-175)/block));n<=floor((base+185)/block);n++){
    for(const t of course(n,seed).trees){
      if(t.kind==='tree')add(t.s,t.x,t.h,floor(hash(t.s*41)*3))
      else casters.push([center(t.s)+t.x-origin,t.s-start,t.radius*6,-1])
    }
  }
  firGeo.instanceCount=count
  firGeo.attributes.root.needsUpdate=firGeo.attributes.family.needsUpdate=true
}
