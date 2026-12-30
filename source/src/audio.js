import {report,bolt} from './gunAudio.js';
import {clamp,randomStream,dist,angle} from './arena.js';
const PI2=Math.PI*2;
const hz=44100;
function sample(context,seconds,fill){
  const b=context.createBuffer(1,Math.ceil(hz*seconds),hz),data=b.getChannelData(0);
  const rng=randomStream((seconds*100007)|0);
  const noise=()=>2*rng()-1;
  fill(data,noise);
  let peak=.01;
  for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
  for(let i=0;i<data.length;i++)data[i]=data[i]/peak;
  return b;
}
function filter(rng,cut){
  let x=0,y=0;
  const k=1-Math.exp(-PI2*cut/hz);
  return ()=>{x+=k*(rng()-x);y+=k*(x-y);return y};
}
function click(ctx,kind=0){
  return sample(ctx,.213+kind*.001,(d,rnd)=>{
    const r=filter(rnd,kind===2?898:3304);
    for(let i=0;i<d.length;i++){
      let t=i/hz;
      const a=kind===0?[0,.019,.028]:kind===1?[0,.007,.031,.074]:[0,.025,.054];
      let y=0;
      for(let j=0;j<a.length;j++){
        const dt=t-a[j];if(dt<0)continue;
        y+=r()*Math.exp(-dt*85)+.055*Math.sin(PI2*dt*(1076+331*j+kind*216))*Math.exp(-dt*61);
        y+=.15*Math.sin(PI2*dt*(251+kind*130))*Math.exp(-dt*63);
      }
      d[i]=y;
    }
  });
}
function stride(ctx){
  return sample(ctx,.289,(d,rnd)=>{
    const heel=filter(rnd,590),fabric=filter(rnd,4700);
    for(let i=0;i<d.length;i++){
      const t=i/hz;
      const crush=heel()*3.91*Math.exp(-t*41)+.23*Math.sin(PI2*t*98)*Math.exp(-t*46);
      const grit=(.09*rnd()+.22*fabric())*(1+Math.sin(183*t)*.18)*Math.exp(-t*19);
      const drag=t<.057?0:heel()*1.1*Math.exp(-34*(t-.057));
      d[i]=(crush+grit+drag)*Math.min(1,t*1282);
    }
  });
}
function tone(ctx,duration,start,end,rate,noise=0){
  return sample(ctx,duration,(d,rnd)=>{
    let phi=0;
    const filt=filter(rnd,1900);
    for(let i=0;i<d.length;i++){
      const t=i/hz;
      phi+=PI2*(end+(start-end)*Math.exp(-t*26))/hz;
      d[i]=((Math.sin(phi)+.22*Math.sin(phi*2.019))*(1-noise)+2.6*noise*filt())*Math.min(1,t*858)*Math.exp(-t*rate);
    }
  });
}
function swish(ctx){
  return sample(ctx,.264,(d,rnd)=>{
    const air=filter(rnd,1350),edge=filter(rnd,5250);
    for(let i=0;i<d.length;i++){
      const t=i/hz,u=(t-.103)/.058;
      const k=Math.exp(-u*u)*Math.min(t*200,1);
      d[i]=k*(air()*1.46+edge()*.31+.037*Math.sin(PI2*(550*t-615*t*t)));
    }
  });
}
function suppressed(ctx){
  return sample(ctx,.47,(d,rnd)=>{
    const air=filter(rnd,1750),low=filter(rnd,470),metal=filter(rnd,7300);
    for(let i=0;i<d.length;i++){
      const t=i/hz,attack=1-Math.exp(-t*5100);
      const pop=1.3*low()+.74*air()+.44*Math.sin(PI2*(102*t+1.07*(1-Math.exp(-210*t))));
      let a=pop*Math.exp(-t*48)+.48*metal()*Math.exp(-t*175);
      for(const [delay,rate,gain] of [[.011,2970,.32],[.062,1360,.26],[.066,3250,.14]]){
        const u=t-delay;
        if(u>=0)a+=gain*(metal()+.27*Math.sin(PI2*rate*u))*Math.exp(-u*212);
      }
      d[i]=a*attack;
    }
    for(let i=d.length-1;i>=0;i--){
      for(const [delay,gain] of [[730,.125],[1320,-.12],[2094,.08],[3291,.044],[5347,-.023],[7433,.013]]){
        if(i>=delay)d[i]+=d[i-delay]*gain;
      }
    }
  });
}
export const clipNames=['rifle','snap','rack','mag','step','hit','helmet','zip','tick','ok','bass','chime','swish','steel','awp','deagle','bolt','distant','usp'];
export function soundBank(c,records){
  return {
    rifle:report(c,records.rifle),snap:click(c),rack:click(c,1),mag:click(c,2),step:stride(c),
    hit:tone(c,.16,357,125,42,.89),helmet:tone(c,.215,1824,1126,29,.39),
    zip:tone(c,.173,3255,986,36,.76),tick:tone(c,.131,823,865,46,.12),
    ok:tone(c,.295,733,742,16,.016),bass:tone(c,.59,127,64,8.7,.12),chime:tone(c,.382,1121,1115,14,.016),swish:swish(c),steel:tone(c,.254,3350,2240,18,.58),
    awp:report(c,records.awp),deagle:report(c,records.deagle),bolt:bolt(c),distant:report(c,records.distant),usp:suppressed(c)
  };
}
export class Sound {
  constructor(records){
    this.records=records;
    this.custom={};this.volume=.53;this.ctx=null;this.live=new Set();this.initialized=false;
  }
  async unlock(){
    try{
      if(!this.ctx){
        const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
        const c=this.ctx=new A({latencyHint:'interactive'});
        this.master=c.createGain();
        const limiter=c.createDynamicsCompressor();
        limiter.threshold.value=-9;limiter.knee.value=9;limiter.ratio.value=5;limiter.attack.value=.002;limiter.release.value=.064;
        this.master.connect(limiter);limiter.connect(c.destination);this.setVolume(this.volume);
        this.defaults=soundBank(c,this.records);this.buffers={...this.defaults};this.syncClips();this.initialized=true;
      }
      await this.ctx.resume();
    }catch(e){console.warn('Audio unavailable',e.message)}
  }
  syncClips(){
    if(!this.defaults)return;
    for(const id of ['rifle','awp','deagle','usp']){
      const item=this.custom[id];
      if(!item){this.buffers[id]=this.defaults[id];continue}
      const b=this.ctx.createBuffer(1,item.wave.length,hz);
      b.copyToChannel(item.wave,0);this.buffers[id]=b;
    }
  }
  setVolume(v){
    this.volume=v;
    if(this.master)this.master.gain.setTargetAtTime(v*.78,this.ctx.currentTime,.012);
  }
  stop(){
    for(const src of this.live){try{src.stop()}catch{}}
    this.live.clear();
  }
  pause(){
    this.stop();
    this.ctx?.suspend().catch(()=>{});
  }
  cancelReload(){
    for(const src of this.live)if(src.reloadSound)try{src.stop()}catch{}
  }
  play(id,vol=1,rate=1,pan=0,delay=0,cutoff=0){
    if(!this.initialized||!this.volume||!this.buffers[id]||this.live.size>72)return;
    const c=this.ctx,src=c.createBufferSource(),g=c.createGain();
    src.reloadSound=this.reloading;src.buffer=this.buffers[id];src.playbackRate.value=rate;g.gain.value=vol;
    let out=src;
    if(cutoff){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=cutoff;out.connect(f);out=f}
    if(pan&&c.createStereoPanner){
      const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);out.connect(p);out=p;
    }
    out.connect(g);g.connect(this.master);src.start(c.currentTime+delay);
    this.live.add(src);src.onended=()=>{this.live.delete(src);src.disconnect();g.disconnect()};
  }
  event(type,me,p,b,c){
    if(type==='ball'){
      if(p){this.play('ok',.19,1.4);this.play('hit',.12,1.6)}
      else this.play('tick',.115,.61);
      return;
    }
    if(type==='countdown'){
      this.play(p?'tick':'ok',p?.068:.095,p?.83:1.22);
      return;
    }
    if(!this.initialized)return;
    const self=p===me,d=p?.x!==undefined&&!self?dist(me,p):0;
    const pan=d?Math.sin(angle(me,p)-me.yaw)*.91:0;
    const fall=1/(1+.115*d),vary=()=>.954+Math.random()*.087;
    switch(type){
      case 'cast':
        this.play('swish',.40,.68,pan);this.play('tick',.105,1.48,pan);break;
      case 'pop':
        this.play('snap',.31,.79,pan);this.play('bass',.32,1.43,pan);
        if(b>0)this.play('chime',.135*c,1.65,pan);
        break;
      case 'step':this.play('step',self?.245:.419*fall,vary()*(self?.86:1),pan,0,self?0:4902);break;
      case 'jump':this.play('step',.21,1.36);break;
      case 'land':this.play('step',.49,.75);this.play('mag',.123,.85,0,.032);break;
      case 'zoom':this.play('snap',.14,1.64);break;
      case 'shot':
        if(self){
          if(p.weapon==='awp'){
            this.play('awp',.81);
            if(p.mag&&!this.custom.awp){
              this.reloading=true;
              this.play('bolt',.35,1,.16,.19);
              this.reloading=false;
            }
          }else if(p.weapon==='usp'){
            this.play('usp',.57,this.custom.usp?1:.985+.03*Math.random());
          }else if(p.weapon==='deagle'){
            this.play('deagle',.73);
          }else this.play('rifle',.70);
          if(!b.target&&b.t<36)this.play('mag',.074,.951+Math.random()*.65,Math.random()*.44-.22,b.t/346+.017);
        }else{
          this.play(this.custom.rifle?'rifle':'distant',.19+.46*fall,.982+Math.random()*.036,pan,0,3000+6300*fall);
          if(!b.target&&Math.random()<.19)this.play('zip',.127,vary(),pan,0,.017);
        }
        break;
      case 'equip':{
        if(self)this.cancelReload();
        if(b==='knife'){
          this.play('swish',.14,1.2);this.play('steel',.115,.77,.16,.067);
          this.play('snap',.17,1.28,.18,.207);
        }else{
          this.play('mag',.21,.91);this.play('rack',.26,1.04,.07,.232);
        }
        break;
      }
      case 'swing':this.play('swish',.43,vary(),.17*p.hand);break;
      case 'reload':{
        if(self)this.cancelReload();
        this.reloading=self;
        const vol=self?.39:.31*fall;
        if(p.weapon==='awp'||p.weapon==='deagle'||p.weapon==='usp'){
          const factor=p.weapon==='awp'?1.48:.87;
          this.play('mag',vol,.94,pan,.23*factor);this.play('snap',vol,.95,pan,.56*factor);
          this.play('mag',vol,.89,pan,1.38*factor);this.play('rack',vol,.95,pan,1.96*factor);
          this.reloading=false;break;
        }
        this.play('mag',vol,.84,pan,.212);
        this.play('snap',vol,1.119,pan,.482);this.play('mag',vol,.92,pan,.671);
        this.play('mag',vol,.79,pan,1.311);this.play('snap',vol*1.45,.86,pan,1.475);
        this.play('rack',vol*1.1,.85,pan,1.909);this.play('snap',vol*1.21,1.04,pan,2.047);
        this.reloading=false;
        break;
      }
      case 'hit':
        if(self){this.play('hit',.36,1.04);if(c==='head')this.play('helmet',.33,vary(),0,.012)}
        else{this.play('hit',.69,.7,pan);this.play('mag',.22,.62,pan)}
        break;
      case 'kill':
        if(self){this.play('tick',.133,c==='head'?1.49:.99,0,.027);this.play('bass',.24,1.32)}
        break;
      case 'empty':this.play('snap',.14,1.1);break;
      case 'end':this.play('bass',.33,p?1.14:.72,0,.087);
        if(p){this.play('ok',.135,1,0,.104);this.play('chime',.14,1,0,.204)}
        break;
    }
  }
}
