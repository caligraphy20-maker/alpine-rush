// Boot lasts in millimetres, -Z points toward the tips. Lower shell, cuff and
// detachable binding each get their own transform and one draw per finish.
function fitSkiBoot(foot,deck,side){
  const lower=group(foot),cuff=group(foot,0,.133,0),binding=group(deck)
  lower.name='Boot shell';cuff.name='Hinged cuff';binding.name='Step-in binding'
  const enamel=kit(0xf2f5fc,{roughness:.32}), lacquer=kit(0xe6401f,{roughness:.38})
  const steel=kit(0xc8d6df,{roughness:.33,metalness:.48})
  const pow=(x,k)=>Math.sign(x)*Math.abs(x)**k
  // Each cross section is [height, half width, front, back, roundness].
  function loft(parent,mat,rows){
    const points=[],indices=[],n=24
    rows.forEach(([y,w,f,b,k=.78],i)=>{
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n
        points.push(w*pow(Math.cos(a),k),y,(b+f+(b-f)*pow(Math.sin(a),k))*.5)
        const l=i*n+j,r=i*n+(j+1)%n
        if(i)indices.push(l-n,l,r,r,r-n,l-n)
      }
    })
    const top=(rows.length-1)*n
    for(let j=1;j<n-1;j++)indices.push(0,j,j+1,top,top+j+1,top+j)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setIndex(indices);g.computeVertexNormals();mesh(g,mat,parent)
  }
  function bar(p,m,x,y,z,w,h,d,tilt=0){
    box(p,m,x,y,z,w,h,d).rotation.x=tilt
  }
  function stud(p,x,y,z,r){
    const pin=mesh(new T.CylinderGeometry(r,r,4,14),steel,p)
    pin.rotation.z=Math.PI/2;pin.position.set(x,y,z)
  }
  loft(lower,black,[[55,53,-221,90,.48],[58,60,-225,93,.48],[70,60,-225,93,.48],[78,58,-219,88,.56]])
  loft(lower,lacquer,[[73,59,-219,87,.48],[76,61,-221,89,.48],[83,61,-219,87,.54],[87,57,-214,85]])
  loft(lower,enamel,[[79,60,-215,86,.6],[94,64,-210,83,.63],[113,65,-199,79,.68],
    [124,63,-180,75],[134,62,-138,71],[150,59,-101,68],[169,58,-78,65],[191,56,-63,60]])
  loft(lower,navy,[[118,39,-183,-88],[132,40,-153,-64],[159,43,-90,-20],[184,39,-74,-15]])
  for(const [y,z] of [[136,-136],[156,-85]]){
    bar(lower,navy,0,y,z,114,10,24,-.47)
    bar(lower,steel,0,y+5,z-3,100,6,11,-.47)
    bar(lower,lacquer,side*54,y-7,z,21,18,33,-.47)
  }
  // Flexion about the ankle keeps the inner padding against the shin.
  loft(cuff,navy,[[-22,48,-48,53],[4,67,-55,72],[57,65,-72,70],[138,69,-79,74],[147,65,-77,71]])
  loft(cuff,enamel,[[-13,54,-42,63],[7,69,-55,74],[46,69,-72,74],[93,72,-77,76],[116,70,-78,76]])
  loft(cuff,black,[[117,67,-78,74],[141,70,-80,75],[152,67,-77,73],[158,59,-69,66],[156,46,-55,53]])
  for(const h of [51,106]){
    const w=h===51?72:75
    loft(cuff,lacquer,[[h-13,w-3,-80,75],[h-10,w,-84,79],[h+10,w,-84,79],[h+13,w-3,-80,75]])
    bar(cuff,navy,side*w,h,-21,11,29,53)
    bar(cuff,steel,side*(w+6),h,-18,8,18,44)
    bar(cuff,black,side*(w+11),h,-18,3,8,25)
    bar(cuff,steel,side*17,h,-84,44,9,5)
  }
  for(const s of [-1,1]){
    bar(cuff,navy,s*68,23,13,9,63,27,.23)
    stud(cuff,s*74,6,9,13)
    bar(lower,navy,s*58,100,40,9,21,62,-.28)
    bar(binding,navy,s*42,73,-221,25,33,41,.18)
    bar(binding,steel,s*41,89,-214,23,8,34,.18)
    bar(binding,steel,s*53,48,108,7,9,109,.13)
  }
  bar(cuff,navy,0,75,77,33,136,12)
  bar(cuff,steel,0,73,84,20,9,4)
  bar(cuff,lacquer,0,153,76,24,47,8,.12)
  // Toe jaws and heel lever must leave with the ski in a crash.
  bar(binding,black,0,35,-62,102,19,468)
  bar(binding,steel,0,49,-61,100,12,405)
  loft(binding,black,[[42,52,-300,-220,.5],[68,51,-294,-222,.56],[89,42,-272,-224],[99,33,-257,-228]])
  bar(binding,lacquer,0,94,-266,55,10,34,-.48)
  bar(binding,navy,0,70,124,92,56,72)
  bar(binding,black,0,97,114,80,35,72,-.22)
  bar(binding,lacquer,0,116,146,74,19,69,-.48)
  bar(binding,steel,0,131,171,73,9,17,-.48)
  for(const part of [lower,cuff,binding]){
    const batches=new Map()
    for(const o of part.children){
      if(!batches.has(o.material))batches.set(o.material,{position:[],normal:[]})
      const batch=batches.get(o.material)
      o.updateMatrix()
      const geo=o.geometry.toNonIndexed().applyMatrix4(o.matrix)
      for(const key of ['position','normal'])batch[key].push(...geo.attributes[key].array)
      geo.dispose()
    }
    part.clear();part.scale.setScalar(.001)
    for(const [mat,batch] of batches){
      const geo=new T.BufferGeometry()
      for(const key of ['position','normal'])geo.setAttribute(key,new T.Float32BufferAttribute(batch[key],3))
      mesh(geo,mat,part)
    }
  }
  return cuff
}

// Follow the same curved outline as the top sheet, including upturned tips.
function skiBase(sheet,deck){
  const pos=sheet.attributes.position,points=[],index=[]
  const stride=sheet.parameters.widthSegments+1
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    points.push(x,y-.018,z,x,y,z)
    const a=2*i,b=a-2,c=a-2*stride,d=c-2
    if(i>=stride&&i%stride)index.push(a,c,b,b,c,d)
    if(i>=stride){
      if(i%stride===0)index.push(a,c,a+1,c,c+1,a+1)
      if(i%stride===stride-1)index.push(c,a,a+1,c,a+1,c+1)
    }
    if(i%stride&&i<stride)index.push(b,a,a+1,b,a+1,b+1)
    if(i%stride&&i>=pos.count-stride)index.push(a,b,b+1,a,b+1,a+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(index.reverse());g.computeVertexNormals()
  mesh(g,kit(0x202835),deck)
}
