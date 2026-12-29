// Offline GLB reader for the Aurora rig. Bake its rest axes into the vertices
// so the IK solver can work in metres with the trail along -Z.
function loadAurora(parent){
  const raw=atob(media.aurora),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  const length=new DataView(bytes.buffer).getUint32(12,true),bin=length+28
  const gltf=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+length)))
  const skin=gltf.skins[0],bones={},nodes=gltf.nodes
  const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}
  function block(v,type,count){
    const view=gltf.bufferViews[v.bufferView]
    if(view.byteStride)throw Error('汐光模型需要非交错顶点数据')
    return new types[type](bytes.buffer,bin+(view.byteOffset||0)+(v.byteOffset||0),count)
  }
  function read(id){
    const a=gltf.accessors[id],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type]
    let values=a.bufferView==null?new types[a.componentType](a.count*n):block(a,a.componentType,a.count*n)
    const s=a.sparse
    if(s){
      const ids=block(s.indices,s.indices.componentType,s.count),data=block(s.values,a.componentType,s.count*n)
      for(let i=0;i<s.count;i++)values.set(data.subarray(i*n,(i+1)*n),ids[i]*n)
    }
    return values
  }
  const root=new T.Group(),inverse=read(skin.inverseBindMatrices)
  root.name='汐光 · Aurora'
  const joints=skin.joints.map((id,i)=>{
    const b=new T.Bone()
    b.name=nodes[id].name;bones[b.name]=b
    b.position.setFromMatrixPosition(new T.Matrix4().fromArray(inverse,i*16).invert())
    b.position.x*=-1;b.position.z*=-1
    return b
  })
  const rest=joints.map(b=>b.position.clone())
  skin.joints.forEach((id,i)=>{
    for(const child of nodes[id].children||[]){
      const j=skin.joints.indexOf(child)
      if(j!==-1){joints[j].position.sub(rest[i]);joints[i].add(joints[j])}
    }
  })
  root.add(bones.Root);root.updateMatrixWorld(true)
  const skeleton=new T.Skeleton(joints)
  const maps=gltf.images.map(im=>{
    const v=gltf.bufferViews[im.bufferView],offset=bin+(v.byteOffset||0)
    const url=URL.createObjectURL(new Blob([bytes.subarray(offset,offset+v.byteLength)],{type:im.mimeType}))
    const release=()=>URL.revokeObjectURL(url)
    const tex=loadTex.load(url,release,undefined,release)
    tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
    return tex
  })
  // Batch all the Blender material slots sharing an atlas. Keep just the
  // expression channels used in play, leaving all 34 in the source model.
  const batches=[[],[],[]],expressions=['Blink','Smile','Frown','Concern','Focus','O','笑眼']
  gltf.meshes.forEach((m,mi)=>{
    for(const p of m.primitives){
      const material=gltf.materials[p.material],tex=material.pbrMetallicRoughness.baseColorTexture.index
      if(mi===4&&/rubber|leather trim|cordovan/.test(material.name))continue // ski boots
      batches[gltf.textures[tex].source].push({m,mi,p,material})
    }
  })
  const faces=[]
  batches.forEach((batch,atlas)=>{
    const count=batch.reduce((n,o)=>n+gltf.accessors[o.p.attributes.POSITION].count,0)
    const geo=new T.BufferGeometry(),indices=[]
    const pos=new Float32Array(3*count),norm=new Float32Array(3*count),uv=new Float32Array(2*count)
    const col=new Float32Array(3*count).fill(1),joint=new Uint8Array(4*count),weight=new Float32Array(4*count)
    const targets=atlas===2?[]:expressions.map(()=>new Float32Array(3*count))
    let offset=0
    for(const {p,m,mi,material} of batch){
      const a=p.attributes,n=gltf.accessors[a.POSITION].count,start=offset*3
      for(const k of read(p.indices))indices.push(offset+k)
      pos.set(read(a.POSITION),start);norm.set(read(a.NORMAL),start)
      uv.set(read(a.TEXCOORD_0),offset*2);joint.set(read(a.JOINTS_0),offset*4);weight.set(read(a.WEIGHTS_0),offset*4)
      const tint=a.COLOR_1==null?null:read(a.COLOR_1)
      for(let j=0;j<n;j++){
        const i=start+j*3
        pos[i]*=-1;pos[i+2]*=-1;norm[i]*=-1;norm[i+2]*=-1
        if(tint)for(let k=0;k<3;k++)col[i+k]=tint[4*j+k]/65535
        if(mi===3){
          // Add clearance over the bent legs, including the skirt's lining.
          const room=smooth(1.008,.817,pos[i+1])
          pos[i]*=1+.132*room;pos[i+2]*=1+.14*room
        }
        if(mi===4&&/porcelain/.test(material.name)){
          const fit=smooth(.731,.832,pos[i+1])
          pos[i]=mix(pos[i],Math.sign(pos[i])*.078,.22*fit)
          pos[i+2]*=1-.16*fit
        }
        if(mi===1&&pos[i+1]>1.46)pos[i+2]+=.013
        if(mi===0&&p.material===2){
          col[i+1]=mix(col[i+1],.88,.49)
          col[i+2]=mix(col[i+2],.83,.4)
          // Tuck the reference mesh's neck extension inside the rigged collar.
          if(pos[i+1]<1.433){
            const f=smooth(1.433,1.408,pos[i+1])
            pos[i]*=1-.52*f;pos[i+2]=mix(pos[i+2],.006,.77*f)
          }
        }
        // Thermal tights and gloves. Preserve the original skinning of the fingers.
        if(mi===4&&/porcelain|Nails|flush/.test(material.name)){
          col[i]=.035;col[i+1]=.055;col[i+2]=.108
        }
      }
      targets.forEach((dst,k)=>{
        const id=p.targets[m.extras.targetNames.indexOf(expressions[k])]?.POSITION
        if(id==null)return
        const delta=read(id)
        for(let i=0;i<delta.length;i++)dst[start+i]=delta[i]*(i%3===1?1:-1)
      })
      offset+=n
    }
    for(const [key,array,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',col,3],['skinIndex',joint,4],['skinWeight',weight,4]])
      geo.setAttribute(key,new T.BufferAttribute(array,size))
    geo.setIndex(indices)
    if(targets.length){
      geo.morphTargetsRelative=true
      geo.morphAttributes.position=targets.map((v,i)=>{const a=new T.BufferAttribute(v,3);a.name=expressions[i];return a})
    }
    const mat=kit(0xffffff,{map:maps[atlas],vertexColors:true,roughness:.78,side:T.DoubleSide,
      emissive:0xffffff,emissiveMap:maps[atlas],emissiveIntensity:[.32,.12,.055][atlas]})
    const part=new T.SkinnedMesh(geo,mat)
    part.name=['虹膜','面部表情','汐光 · 双马尾与水手服'][atlas]
    part.frustumCulled=false;root.add(part)
    part.bind(skeleton,new T.Matrix4())
    if(targets.length)faces.push(part)
  })
  bones.Hips.position.set(0,0,0)
  parent.add(root)
  return {root,bones,faces,skeleton}
}
const rotation=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const relative=(parent,q)=>parent.clone().invert().multiply(q)
const rotationTo=(a,b)=>new T.Quaternion().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())

// Solve shoulder/elbow or hip/knee with a stable bend plane, keeping both
// segments at their measured bind lengths even at full extension.
function solveChain(first,second,end,parentQ,start,target,pole){
  const u=second.position.length(),v=end.position.length(),axis=target.clone().sub(start)
  const d=clamp(axis.length(),abs(u-v)+.0001,u+v-.0001)
  axis.normalize()
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const x=(u*u-v*v+d*d)/(2*d)
  const a=axis.clone().multiplyScalar(x).addScaledVector(pole,sqrt(max(0,u*u-x*x)))
  const b=axis.clone().multiplyScalar(d).sub(a)
  const q1=rotationTo(second.position,a),q2=rotationTo(end.position,b)
  first.quaternion.copy(relative(parentQ,q1));second.quaternion.copy(relative(q1,q2))
  return {mid:start.clone().add(a),tip:start.clone().addScaledVector(axis,d),q1,q2}
}




// Secondary motion in the skier's moving frame. Springs are stepped at
// 180 Hz or finer so one missed frame cannot destabilise a ponytail.
class ClothMotion{
  constructor(){this.state=new Map()}
  begin(r,dt){
    if(this.run!==r){this.run=r;this.state.clear()}
    this.dt=clamp(dt,0,.08)
  }
  spring(key,goal,w,damping=.74){
    let s=this.state.get(key)
    if(!s){s={p:goal,v:0};this.state.set(key,s)}
    const steps=max(1,Math.ceil(this.dt*180)),dt=this.dt/steps
    for(let i=0;i<steps;i++){
      s.v+=dt*(w*w*(goal-s.p)-2*damping*w*s.v)
      s.p+=dt*s.v
    }
    return s.p
  }
  update(b,r,headQ,legs,rest){
    const moving=r.fail?exp(-r.crashAge*3):1
    const wind=clamp(r.speed/26)*moving,t=r.time+r.crashAge
    const inv=rider.quaternion.clone().multiply(pivot.quaternion).invert()
    const gravity=vec(0,-1,0).applyQuaternion(inv)
    const flow=vec(0,0,1).applyQuaternion(pivot.quaternion.clone().invert())
    const spin=r.twist*(r.move?.dir||0)*moving
    const fall=(r.air?clamp(-r.vy/15,-1,1):0)*moving
    const load=clamp(r.headSpeed/9,-1,1)*moving
    for(const [s,d] of [['L',-1],['R',1]]){
      let parent=headQ,angle=0,sweep=0
      for(let i=0;i<5;i++){
        const id=s+i,phase=t*7-i*.83+d
        const flutter=wind*(.061*sin(phase)+.033*cos(phase*1.71))
        const pull=-.13-wind*(.53+.085*i)*(.73+.27*flow.z)-.38*gravity.z
          +.26*load-.31*fall+flutter-.18*r.pop*moving
        const cross=d*(.19-.016*i)+.48*gravity.x-.23*r.lean*moving+.4*spin+.36*wind*flow.x+flutter
        angle=this.spring(id,clamp(i?.47*pull+.53*angle:pull,-1.53,.19),21-2.35*i,.61)
        sweep=this.spring(id+'z',clamp(i?.51*cross+.49*sweep:cross,-.93,.93),19-1.8*i,.64)
        // Keep the roots outside the face. Free ends can swing across the back.
        const sideLimit=(.105-i*.14)*d
        if(i<3&&sweep*d<sideLimit*d)sweep=sideLimit
        const q=rotation(mix(min(angle,-.12*wind),-.15,rest),-spin*.24,mix(sweep,d*.065,rest))
        b['Tail'+id].quaternion.copy(relative(parent,q));parent=q
      }
      const loose=this.spring('fringe'+s,-wind*.16+.09*load-.12*fall+.042*sin(8*t+d)*wind,17,.61)
      b['Fringe0.'+s].rotation.set(loose*.32,0,d*.035)
      b['Fringe1.'+s].rotation.set(loose*.48,0,d*abs(loose)*.63)
      b['Tie.'+s].rotation.set(.11*wind+.28*abs(loose),spin*.15,.06*d*wind+.15*loose)
    }
    for(let i=0;i<12;i++){
      const a=i*TAU/12,x=sin(a),front=cos(a)
      const leg=legs[x>0?1:0],flex=clamp(Math.atan2(-leg.z,-leg.y),0,1.43)
      const flutter=wind*(.052*sin(13*t+3*a)+.029*cos(19*t+4*a))
      const inertia=clamp(-.15*load+.13*fall+.11*r.twist*moving+.10*(gravity.y+1),-.1,.26)
      const force=.038+wind*(.13-.17*front)+flutter+inertia+.07*x*r.lean*moving
      const flare=this.spring('hem'+i,clamp(force,-.066,.47),24,.63)
      // Follow the thigh immediately at the front. The back hangs freely.
      const lift=flex*(.36+.30*front)*(1-.38*rest)
      b['Hem'+i].rotation.set(lift+flare*front,this.spring('curl'+i,.17*spin+.04*wind*sin(9*t+a),18),
        x*(.09+flare*.47+.08*flex)+.078*r.lean*moving)
    }
  }
}
