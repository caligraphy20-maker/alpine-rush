const {sin,cos,PI,abs,min,max,sqrt,exp,floor}=Math,TAU=PI*2
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,t){t=clamp((t-a)/(b-a));return t*t*(3-2*t)}
function hash(n){let i=Math.imul(n|0,1597334677);i=Math.imul(i^(i>>>16),2246822519);return ((i^(i>>>13))>>>0)/4294967296}
function center(s){return smooth(30,125,s)*(13*sin(s*.022)+8*sin(s*.032+2)+16*sin(s*.011))}
function grade(s){return -s*.205+1.55*sin(s*.035)+.44*sin(s*.076)}
// One surface for the snow mesh, boots, scenery and obstacle contacts.
const block=240
function halfWidth(s){
  return 13+7.6*(1+cos((s-14)*.021))*.5+6.5*(1+cos((s-15)*.0087))*.5
    +4.5*sin(PI*s/block)**4
}
function groveSide(n){return n%2?-1:1}
function knoll(x,s){
  const n=floor(s/block),u=s-n*block-180
  if(u< -14||u>10)return 0
  const profile=smooth(-14,0,u)*(1-smooth(0,10,u))
  return 2.25*profile*(1-smooth(2.3,6.2,abs(x-11.3*groveSide(n))))
}
function bank(x,s){
  const w=halfWidth(s),d=abs(x)-w
  const flats=smooth(5,12,abs(x))
  const ripples=flats*(.18*sin(.091*s+.23*x)+.22*sin(.14*x-.039*s)+.12*cos(.43*x+.051*s))
  const shoulder=smooth(-6,6,d)*(1.4+.51*sin(s*.1+x*.29))+
    smooth(1,30,d)*(6.4+3.2*sin(s*.048+x*.05)+1.4*cos(x*.31+s*.085))+
    smooth(14,83,d)*(19+9*cos(.044*s-x*.039)+6*sin(x*.21+s*.104))
  const ledges=smooth(13,36,d)*(2.6*sin(.43*x+.18*s)+1.51*sin(.81*x-.39*s)+.82*cos(.96*x+.75*s))
  return shoulder+ledges+ripples+knoll(x,s)
}
function fallLine(x,s){
  return Math.atan((grade(s+1)+bank(x,s+1)-grade(s-1)-bank(x,s-1))*.5)
}
function edgeTree(n,side){
  const i=n*57+side*783
  const s=n+hash(i)*.69
  const h=4+hash(i+1)*6.7
  return {s,x:side*(halfWidth(s)+hash(i+4)*.72),h}
}
// The portion after each lip is kept free for the longest possible jump.
const hazards={
  tree:{radius:1.26,depth:1},rock:{radius:1.4,depth:1.08,h:1.05},
  log:{radius:2.12,depth:.57,h:.65},fence:{radius:1.83,depth:.48,h:1.18}
}
function course(n,seed){
  const rand=i=>hash(seed+n*97+i)
  const wide=n%4===1||(n>2&&rand(0)<.24)
  const lip=n*block+57
  const jump={lip,wide,x:n===0||wide?0:(rand(1)-.5)*10,w:wide?20:5.6,len:wide?18:10,h:wide?3.25:2.2}
  const trees=[]
  const tree=(s,x,h,kind='tree')=>{
    const spec=hazards[kind]
    trees.push({s:n*block+s,x,h:spec.h||h,kind,radius:spec.radius,depth:spec.depth})
  }
  if(n===0){
    tree(28,5.6,1,'rock');tree(40,-5.8,1,'log')
    tree(80,-6,5.5);tree(96,6.6,1,'fence');tree(137,0,6);tree(178,4.6,1,'rock');tree(209,-3,1,'log')
  }else{
    for(let i of [10,171,198,225]){
      let x=rand(i)*16-8
      const kind=['tree','rock','log','fence'][(n+[10,171,198,225].indexOf(i))%4]
      tree(i,x,4.7+rand(i+1)*2.4,kind)
      if(n>2&&rand(i+2)>.48)tree(i,x>0?x-8:x+8,5+rand(i+3)*2,kind==='tree'?'rock':'tree')
    }
  }
  // Forest islands split the bowl. Keep both outside lanes clear until they rejoin.
  const side=groveSide(n)
  for(const [u,x] of [[138,.43],[142,-.41],[145,.33],[150,.42],[151,-.49],[155,-.16]])
    tree(u,x*side,4.9+rand(u)*4)
  for(const a of [-1,1]){
    tree(148,a*7.25,4.4+rand(a+39)*2.8)
    tree(151,a*7.36,5.2+rand(a+80)*2)
  }
  return {jump,trees}
}
function rampAt(j,s){return j.h*clamp(1+(s-j.lip)/j.len)**2}
class Run {
  constructor(seed,emit){
    Object.assign(this,{seed,emit,s:0,x:0,vx:0,speed:14,edge:0,time:0,air:false,height:0,vy:0,airTime:0,
      tricks:0,bonus:0,peak:0,fast:0,landing:10,shock:0,roll:0,spin:0,flip:0,move:null,fail:null,
      queued:null,settleSpin:0,crashSide:1,crashAge:0,takeoffPitch:0,launchSpeed:0,brake:0,tuck:0,load:0,pop:0,lean:0,leanVelocity:0,
      impact:0,recoil:0,head:0,headSpeed:0,braced:0,charge:0,carve:0,skid:0,heading:0,travel:0,sideSlip:0,grip:0,launchKind:'',turnForce:0,twist:0,nearMiss:0,nextBird:1,flock:-1,dir:1,jumping:false,chain:0})
  }
  get points(){return floor(this.s)+this.bonus}
  get part(){
    const n=floor(this.s/block)
    if(n!==this.n){this.n=n;this.segment=course(n,this.seed)}
    return this.segment
  }
  trick(key){
    if(!this.air||this.fail)return
    if(this.move){if(this.move.length-this.move.t<.26)this.queued=key;return}
    const flip=key==='front'||key==='back'
    this.move={key,flip,dir:key==='back'||key==='left' ? 1:-1,t:0,length:flip?1.03:.78}
    this.emit('trick',key)
  }
  launch(v,kind=this.jumping?'ramp':'jump'){
    this.launchKind=kind
    const j=this.part.jump
    this.takeoffPitch=this.jumping?Math.atan(2*j.h*clamp(1+(this.s-j.lip)/j.len)/j.len)-.16:kind==='snow'?.08:0
    this.jumping=false;this.settleSpin=0;this.air=true;this.vy=v;this.airTime=0;this.launchSpeed=v;this.charge=0;this.chain=0
    this.pop=clamp(v/15,.35,1.2);this.headSpeed-=2.35*this.pop
    this.emit('launch',v)
  }
  crash(cause,obstacle){
    this.contact=obstacle
    this.crashSide=Math.sign(this.x-(obstacle?.x??this.x))||Math.sign(this.vx)||1
    this.fail=cause;this.emit('crash',cause)
  }
  // Separate damped springs for lateral weight transfer and leg compression.
  body(dt,keys){
    const speed=this.speed/27,contact=this.air?0:1
    this.brake=mix(this.brake,keys.brake?contact:0,1-exp(-dt*8))
    this.carve=mix(this.carve,keys.carve&&!keys.brake?contact:0,1-exp(-dt*10))
    this.tuck=mix(this.tuck,keys.fast&&!keys.brake?contact:0,1-exp(-dt*5))
    const target=clamp(this.edge*(.6+.28*this.carve)+this.vx/42,-1,1)*(this.air?.55:1)
    this.leanVelocity+=dt*(195*(target-this.lean)-21*this.leanVelocity)
    this.lean+=dt*this.leanVelocity
    const resistance=abs(this.sideSlip)
    this.grip=this.carve*abs(this.edge)
    this.turnForce=clamp((.71*abs(this.lean)+.43*resistance+.73*this.brake+.32*this.grip)*contact*speed,0,1.45)
    const j=this.part.jump
    const pre=this.jumping?clamp(1+(this.s-j.lip)/j.len):0
    const squat=sin(pre*PI)*.28+.10*pre
    const beforeLanding=this.air&&this.vy<0?1-smooth(0,4,this.height):0
    this.braced=mix(this.braced,beforeLanding,1-exp(-dt*14))
    this.load=.18*this.turnForce+.21*this.tuck+squat+.06*this.braced+.155*this.carve+.265*this.charge
    this.headSpeed+=dt*(222*(this.load-this.head)-13.6*this.headSpeed)
    this.head+=this.headSpeed*dt
    if(this.head>.85){this.head=.85;this.headSpeed=min(this.headSpeed,0)}
    this.pop*=exp(-dt*5.7)
    this.impact*=exp(-dt*6.5)
    this.recoil*=exp(-dt*11)
    this.twist=this.move?sin(PI*clamp(this.move.t/this.move.length))**2:0
    this.nearMiss=max(0,this.nearMiss-dt)
  }
  step(dt,keys){
    if(this.fail){this.crashAge+=dt;return}
    this.time+=dt;this.landing+=dt
    this.settleSpin*=exp(-dt*11)
    if(this.time>=this.nextBird){this.flock=this.time;this.dir=hash(this.nextBird*23)>.5?1:-1;this.nextBird+=9+hash(this.s)*9;this.emit('birds',this.dir)}
    const steer=+!!keys.right-+!!keys.left
    this.edge=mix(this.edge,steer,1-exp(-dt*8))
    // A ski can point across its path. Edge hold closes the gap, while
    // skidding sheds velocity and throws a thicker plume on the outside.
    if(!this.air)this.charge=keys.charging?clamp(this.charge+dt/.62):keys.jump?this.charge:0
    const pitch=-fallLine(this.x,this.s)
    const terminal=min(29,21+this.s*.005)+(keys.fast?4.5:0)+clamp(10*(pitch-.201),-2.1,2.1)
    const target=keys.brake?max(7,12-4*abs(this.edge)):terminal-1.8*abs(this.edge)-this.skid*2.4
    this.speed=mix(this.speed,target,1-exp(-dt*(keys.brake?1.85:.65)))
    this.fast=max(this.fast,this.speed)
    const old=this.s,oldX=this.x,delta=dt*this.speed
    this.s+=delta
    const curvature=(center(this.s+4)+center(this.s-4)-2*center(this.s))/16
    const edgeHold=this.carve*abs(this.edge)
    const bite=this.air?3:7+edgeHold*4-this.brake*2.4
    const aim=steer*(8.8+this.speed*.126+edgeHold*5.1)*(1-.42*this.brake)
    this.vx=mix(this.vx,aim-curvature*this.speed**2*.27,1-exp(-dt*bite))
    this.travel=Math.atan2(this.vx,this.speed)
    const ang=Math.atan2(aim,this.speed)+this.brake*(.49*this.edge+.12*Math.tanh(6*this.edge))
    this.heading=mix(this.heading,ang,1-exp(-dt*(this.air?3:11+edgeHold*6)))
    this.sideSlip=this.heading-this.travel
    this.skid=mix(this.skid,clamp(abs(this.sideSlip)*1.68+.39*this.brake)*(1-.59*edgeHold),1-exp(-dt*12))
    const limit=halfWidth(this.s)
    this.x=clamp(this.x+this.vx*dt,-limit,limit)
    this.body(dt,keys)
    this.roll=mix(this.roll,clamp(.211*this.lean+.082*this.carve*this.lean-curvature*4,-.315,.315),1-exp(-dt*11))
    const {trees,jump:j}=this.part
    if(!this.air){
      if(this.s>j.lip-j.len&&old<j.lip&&(this.jumping||abs(this.x-j.x)<j.w*.5)){
        this.jumping=true
        if(!j.wide)this.x=clamp(this.x,j.x-j.w*.5,j.x+j.w*.5)
        this.height=rampAt(j,this.s)
        if(keys.jump||this.s>=j.lip)this.launch((j.wide?16:13)+this.speed*.07+(keys.jump?1.15:0)+this.charge*2.1)
      }else if(keys.jump){
        this.launch(8.55+this.charge*3.55)
      }else if(old<this.n*block+178&&this.s>=this.n*block+178&&knoll(this.x,this.s)>1.18&&this.speed>14){
        this.launch(5.2+this.speed*.115,'snow')
      }
      keys.jump=false
    }else{
      this.airTime+=dt
      // A rise below airborne skis must not carry the skier up with it.
      this.height+=bank(oldX,old)-bank(this.x,this.s)
      this.height+=this.vy*dt-7*dt*dt;this.vy-=14*dt
      this.peak=max(this.height,this.peak)
      const m=this.move
      if(m){
        m.t+=dt
        // Integrate a cosine ramp at both ends, keeping angular velocity steady in the tuck.
        const f=clamp(m.t/m.length),b=.21
        const ease=q=>(q-b*sin(PI*q/b)/PI)*.5
        const fraction=(f<b?ease(f):f>1-b?1-b-ease(1-f):f-b*.5)/(1-b)
        const angle=TAU*m.dir*fraction
        m.degrees=360*fraction
        if(m.flip)this.flip=angle;else this.spin=angle
        if(f>=1){
          this.move=null;this.flip=this.spin=0;this.chain++
          if(this.queued){const next=this.queued;this.queued=null;this.trick(next)}
        }
      }
      const onRamp=this.s>j.lip-j.len&&this.s<j.lip&&abs(this.x-j.x)<j.w*.5
      const ground=onRamp?rampAt(j,this.s):0
      if(this.height<=ground){
        this.height=ground
        if(onRamp)this.jumping=true
        if(this.move?.flip){this.crash('flip');return}
        this.settleSpin=Math.atan2(sin(this.spin),cos(this.spin))
        this.move=null;this.queued=null;this.spin=0;this.air=false;this.landing=0
        this.shock=clamp((max(0,-this.vy)/17)**2.8,.16,1.32)
        this.headSpeed+=15.8*this.shock
        this.impact=this.shock;this.recoil=this.shock
        this.tricks+=this.chain
        const pts=this.chain*250+max(0,this.chain-1)*150+(this.airTime>1?100:0)
        this.bonus+=pts;this.emit('land',pts)
      }
    }
    if(abs(this.x)>limit-2.3){
      const side=Math.sign(this.x)
      if(abs(this.x)>=limit&&this.height<4)this.crash('tree')
      for(let n=floor(this.s/2)*2-2;n<this.s+2;n+=2){
        const e=edgeTree(n,side)
        if(!this.fail&&abs(e.s-this.s)<1.25&&abs(e.x-this.x)<1.48&&this.height<e.h)this.crash('tree',e)
      }
    }
    for(const t of trees){
      if(old<t.s&&this.s>=t.s&&abs(t.x-this.x)>t.radius+.09&&abs(t.x-this.x)<t.radius+1.34&&this.height<1){
        this.nearMiss=.34;this.emit('pass',Math.sign(t.x-this.x))
      }
      const radius=t.radius-(t.kind==='tree'?.55*this.height/t.h:0)
      if(!this.fail&&abs(t.s-this.s)<t.depth&&abs(t.x-this.x)<radius&&this.height<t.h)this.crash(t.kind,t)
    }
  }
}
