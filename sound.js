// Each contact layer follows the simulated ski, independently of frame rate.
class SnowAudio {
  muted=false
  musicEnabled=true
  musicVolume=30
  effectsVolume=100
  applyLevels(){
    if(!this.ctx)return
    const now=this.ctx.currentTime
    this.effectsBus.gain.setTargetAtTime(this.effectsVolume/100,now,.014)
    this.musicBus.gain.setTargetAtTime(this.musicVolume/100,now,.014)
  }
  async start(context){
    if(this.ctx){this.ctx.resume();return}
    const c=this.ctx=context||new AudioContext()
    this.out=c.createGain()
    this.out.gain.value=this.muted?0:.76
    const limiter=c.createDynamicsCompressor()
    limiter.threshold.value=-12
    limiter.ratio.value=5
    this.out.connect(limiter).connect(c.destination)
    this.effectsBus=c.createGain()
    this.musicBus=c.createGain()
    this.effectsBus.gain.value=this.effectsVolume/100
    this.musicBus.gain.value=this.musicVolume/100
    this.effectsBus.connect(this.out)
    this.musicBus.connect(this.out)
    // Unlock Web Audio on the start gesture. A delayed media.play() can be
    // blocked on phones, so use the same running context as the ski sounds.
    if(c.resume && !c.startRendering)c.resume()
    if(media['for-you-loop']){
      this.musicGain=c.createGain()
      this.musicGain.gain.value=.22
      this.musicGain.connect(this.musicBus)
      fetch(media['for-you-loop']).then(r=>r.arrayBuffer()).then(b=>c.decodeAudioData(b))
        .then(buffer=>{
          // Bake the loop boundary fades once, including the first entrance.
          const n=Math.min(Math.floor(buffer.length/2),Math.floor(buffer.sampleRate*2.5))
          for(let ch=0;ch<buffer.numberOfChannels;ch++){
            const data=buffer.getChannelData(ch)
            for(let i=0;i<n;i++){
              const k=i/n,level=k*k*(3-2*k)
              data[i]*=level;data[data.length-i-1]*=level
            }
          }
          this.song=buffer
        }).catch(error=>console.warn('Music unavailable',error))
    }
    this.noise=c.createBuffer(2,2*c.sampleRate,c.sampleRate)
    for(let i=0;i<2;i++){
      const ch=this.noise.getChannelData(i)
      for(let n=0;n<ch.length;n++)ch[n]=Math.random()*2-1
    }
    // Separate air pressure, turbulent flow and higher, narrow edge whistle.
    this.wind=this.loop(this.noise,220)
    this.stream=this.loop(this.noise,710,.57,'bandpass',.91)
    this.whistle=this.loop(this.noise,1700,1.31,'bandpass',3.1)
    this.hiss=this.loop(this.noise,2600,1.12,'bandpass',.84)
    this.rumble=this.loop(this.noise,90,.28)
    const decode=key=>c.decodeAudioData(Uint8Array.from(atob(media[key].split(',')[1]),s=>s.charCodeAt(0)).buffer)
    const [snow,bird]=await Promise.all([decode('glide'),decode('chirp')])
    this.snow=snow;this.bird=bird
    // Crossfade the loop back into its lead-in to avoid a tick at the seam.
    const len=Math.round(snow.sampleRate*1.78), fade=Math.round(snow.sampleRate*.21)
    const buf=c.createBuffer(snow.numberOfChannels,len,snow.sampleRate)
    for(let j=0;j<buf.numberOfChannels;j++){
      const data=buf.getChannelData(j),src=snow.getChannelData(j)
      data.set(src.subarray(fade,len+fade))
      for(let k=0;k<fade;k++)data[len-fade+k]=data[len-fade+k]*(1-k/fade)+src[k]*k/fade
    }
    this.slide=this.loop(buf,10000)
    this.carve=this.loop(buf,6000,.8)
    this.scrub=this.loop(buf,840,1.27,'bandpass',.72)
  }
  loop(buf,hz,offset=0,type='lowpass',q=.68){
    const c=this.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),p=c.createStereoPanner()
    f.type=type;f.Q.value=q
    s.buffer=buf;s.loop=true;f.frequency.value=hz;g.gain.value=0
    s.connect(f).connect(p).connect(g).connect(this.effectsBus);s.start(0,offset)
    return {gain:g.gain,pan:p.pan,rate:s.playbackRate,freq:f.frequency}
  }
  musicOffset=0
  resetMusic(){
    this.stopMusic(.03)
    this.musicOffset=0
  }
  stopMusic(fade=.36){
    if(!this.music)return
    const {source,gate,started}=this.music,now=this.ctx.currentTime
    this.musicOffset=(this.musicOffset+now-started)%this.song.duration
    const level=gate.gain.value
    gate.gain.cancelScheduledValues(now)
    gate.gain.setValueAtTime(level,now)
    gate.gain.linearRampToValueAtTime(0,now+fade)
    source.stop(now+fade)
    this.music=null
  }
  playMusic(time){
    if(time<5||!this.musicEnabled||!this.song||this.music)return
    const c=this.ctx,source=c.createBufferSource(),gate=c.createGain(),started=c.currentTime
    source.buffer=this.song;source.loop=true
    source.connect(gate).connect(this.musicGain)
    gate.gain.setValueAtTime(0,started)
    gate.gain.linearRampToValueAtTime(1,started+.65)
    source.start(started,this.musicOffset)
    this.music={source,gate,started}
  }
  toggle(){
    this.muted=!this.muted
    if(this.ctx)this.out.gain.setTargetAtTime(this.muted?0:.76,this.ctx.currentTime,.02)
  }
  // All continuous sources stay phase-continuous. The same slip and load
  // drive the spray and the sound, even when the camera switches mid-turn.
  update(live,r,at){
    if(!this.ctx)return
    const t=at??this.eventTime??this.ctx.currentTime
    const set=(node,value,tau=.044)=>node.setTargetAtTime(value,t,tau)
    const layers=['wind','stream','whistle','hiss','rumble','slide','carve','scrub']
    if(!live){
      for(const key of layers)if(this[key])set(this[key].gain,0,.016)
      this.edge=false
      return
    }
    const motion=this.mix(r)
    this.playMusic(r.time)
    if(this.musicGain){
      // The supplied song averages -14 dBFS. Leave room for quiet snow
      // and duck further when the edges catch, during tricks and on impact.
      const action=clamp(Math.max(r.grip,r.skid,r.brake,r.twist,r.impact*1.6))
      const gain=this.musicGain.gain
      const target=.22*(1-.56*action)
      set(gain,target,target<gain.value?.036:.32)
    }
    for(const key of layers){
      const loop=this[key]
      if(!loop)continue
      const [gain,hz,rate,pan]=motion[key]
      set(loop.gain,gain,gain===0?.009:key==='wind'?.092:.036)
      set(loop.freq,hz);set(loop.rate,rate,.055);set(loop.pan,pan,.057)
    }
    // A short rasp as the edges catch, with hysteresis to prevent chatter.
    const force=r.grip+.67*r.skid+.37*r.turnForce
    if(!r.air&&force>.82&&!this.edge&&this.snow){
      this.sample(this.snow,3.24,.23,1.72,.94+.31*r.grip+.18*r.speed/30,.59*r.lean)
      this.edge=true
    }
    if(r.air||force<.38)this.edge=false
  }
  mix(r){
    const v=clamp(r.speed/29,0,1.22),air=+r.air,ground=(1-air)*v
    const fall=air*clamp(-r.vy/16),rise=air*clamp(r.vy/16)
    const roll=r.twist*(r.move?.dir||0),rush=clamp(Math.hypot(r.speed,r.vy*air)/31,0,1.35)
    const buffet=sin(r.time*4.9)+.47*cos(r.time*11.37)+.27*sin(r.time*24.8)
    const flow=clamp(rush+.18*fall+.13*r.tuck+.14*r.twist+.026*buffet,0,1.6)
    const leeward=clamp(-r.lean*.51+roll*.78+.04*buffet,-.93,.93)
    const load=clamp(r.turnForce*.61+r.grip*.46+.17*r.charge+.34*r.impact)
    const rough=.5+.29*sin(r.s*2.52)+.21*cos(r.s*5.49)
    const slip=clamp(.81*r.skid+.58*r.brake)
    const bite=clamp(load+.22*abs(r.edge))*(1-.64*slip)
    const side=clamp(-r.lean*.64-r.sideSlip*.26,-.9,.9)
    // [linear gain, filter centre/cutoff Hz, playback pitch ratio, stereo pan]
    return {
      wind:[rush*(.194+.051*air+.035*buffet),138+274*flow+171*fall,.64+flow*.37,leeward*.29],
      stream:[rush*(.071+.068*air+.061*fall+.061*r.twist),315+587*flow+642*fall+391*r.twist,.65+flow*.31,leeward],
      whistle:[flow*(.018+.014*rise+.06*r.twist+.028*fall),810+980*flow+773*fall+395*roll,.84+flow*.12,-leeward*.76],
      slide:[ground*(3.48+rough+.88*load),3400+4100*v+810*rough,.52+.57*v+.084*rough-.16*slip,side*.45],
      rumble:[ground*(.19+.16*rough+.34*slip+.31*r.impact),62+64*v+31*load,.58+v*.52,side*.4],
      hiss:[ground*(.029+.038*bite+.043*slip),1170+1310*v+2020*bite-690*slip,.6+v*.54,side],
      carve:[ground*bite*6.4,3200+2800*bite,.88+.41*v+.42*bite,side],
      scrub:[ground*slip*9.1,548+725*v+510*rough,.58+.28*v-.19*slip+.067*rough,-side*.87]
    }
  }
  sample(buf,at,len,level,rate,pan=0,sweep=false){
    if(!buf)return
    const c=this.ctx,t=this.eventTime??c.currentTime,s=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner()
    s.buffer=buf;s.playbackRate.value=rate
    p.pan.value=pan
    if(sweep){p.pan.setValueAtTime(pan,t);p.pan.linearRampToValueAtTime(-pan,t+len/rate)}
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.016)
    g.gain.setValueAtTime(level,t+len/rate*.65);g.gain.linearRampToValueAtTime(0,t+len/rate)
    s.connect(p).connect(g).connect(this.effectsBus);s.start(t,at,len)
  }
  birds(dir){
    this.sample(this.bird,.24,1.98,1.3,.91+Math.random()*.21,-dir*.83,true)
  }
  swoop(power,pan=0){
    if(!this.ctx)return
    const c=this.ctx,t=this.eventTime??c.currentTime,s=c.createBufferSource(),g=c.createGain(),filter=c.createBiquadFilter(),p=c.createStereoPanner()
    s.buffer=this.noise
    filter.type='bandpass';filter.Q.value=.7
    filter.frequency.setValueAtTime(150,t);filter.frequency.exponentialRampToValueAtTime(1280,t+.115);filter.frequency.exponentialRampToValueAtTime(95,t+.48)
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.46*power,t+.085);g.gain.exponentialRampToValueAtTime(.001,t+.49)
    p.pan.value=pan*.9
    s.connect(filter).connect(p).connect(g).connect(this.effectsBus);s.start(t,.4,.5)
  }
  hit(force,type='land'){
    if(!this.ctx)return
    const c=this.ctx,t=this.eventTime??c.currentTime,wood=type==='tree',broken=type!=='land'
    const impulse=(offset,hz,end,level,decay,noise)=>{
      let s=noise?c.createBufferSource():c.createOscillator(),g=c.createGain(),a=t+offset
      const filter=c.createBiquadFilter()
      if(noise){s.buffer=this.noise;s.connect(filter);filter.connect(g)}else{s.type=wood?'triangle':'sine';s.connect(g)}
      const freq=noise?filter.frequency:s.frequency
      freq.setValueAtTime(hz,a);freq.exponentialRampToValueAtTime(end,a+decay)
      g.gain.setValueAtTime(.001,a);g.gain.linearRampToValueAtTime(level*force,a+.006)
      g.gain.exponentialRampToValueAtTime(.001,a+decay)
      g.connect(this.effectsBus);s.start(a);s.stop(a+decay+.02)
    }
    impulse(0,wood?185:139,38,1.18,.52)
    if(!broken){
      impulse(.042,82,31,.82,.61)
      impulse(.019,4200,700,.76,.15,true)
      impulse(.155,820,125,.49,.54,true)
      this.sample(this.snow,7.02,.94,force*2.5,.78,-.34)
      this.sample(this.snow,3.38,.73,force*2.6,1.08,.45)
    }
    impulse(0,wood?5400:1800,100,.9,.39,true)
    impulse(.04,5400,340,.38,.77,true)
    this.sample(this.snow,5.5,1.22,force*3.2,wood?1.24:.91)
    if(type==='log')impulse(.02,255,72,.72,.36)
    if(type==='rock')impulse(.05,4700,65,1.15,.22,true)
    if(type==='fence'){impulse(.024,488,290,.39,.34);impulse(.083,347,160,.29,.42)}
    if(broken)for(let j=1;j<4;j++)impulse(j*.19,wood?240:108,42,.67/j,.31,j%2)
  }
}
