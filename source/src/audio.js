import {eye} from './physics.js';
import {report} from './gunAudio.js';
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
// Preserve custom shot slot numbers shared with SoundMix.c (0, 14, 15, 18).
const flybys=['zip','zip1','zip2','zip3','zip4','zip5','zip6','zip7','zip8'];
export const clipNames=['rifle','snap','rack','mag','step','hit','helmet','zip','tick','ok','bass','chime','swish','steel',
  'awp','deagle','bolt','distant','usp','headBreak',...flybys.slice(1),'close','akOut','akBolt','awpIn','awpOut',
  'deagleIn','deagleOut','deagleSlide','uspIn','uspOut','uspSlide','slash','knifeHit','zoom','dryPistol','wall0','wall1','wall2'];
export function soundBank(c,records){
  const bank={};
  for(const [name,planes] of Object.entries(records))bank[name]=report(c,planes);
  return Object.assign(bank,{
    step:stride(c),
    tick:tone(c,.131,823,865,46,.12),ok:tone(c,.295,733,742,16,.016),
    bass:tone(c,.59,127,64,8.7,.12),chime:tone(c,.382,1121,1115,14,.016)
  });
}
const reloadCues={
  ak:[['akOut',.43],['mag',1.37],['akBolt',1.91]],
  awp:[['awpOut',.68],['awpIn',2.02],['bolt',2.71]],
  deagle:[['deagleOut',.39],['deagleIn',1.19],['deagleSlide',1.72]],
  usp:[['uspOut',.37],['uspIn',1.05],['uspSlide',1.69]]
};
// Enemy AK shots always have a distance filter, even with a user recording.
// Reserve precedence for local fire and hit confirmation under heavy overlap.
export function foregroundSound(id,cutoff){
  return id==='headBreak'||id==='helmet'||id==='hit'||id==='knifeHit'||
    !cutoff&&(id==='rifle'||id==='awp'||id==='usp'||id==='deagle');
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
    if(!this.initialized||!this.volume||!this.buffers[id])return;
    const foreground=foregroundSound(id,cutoff);
    if(this.live.size>=72){
      // A long custom AK tail can otherwise mute the next shot entirely.
      let oldest=null;
      for(const voice of this.live)if(!voice.foreground&&!voice.reloadSound){oldest=voice;break}
      if(!oldest&&!foreground)return;
      oldest??=this.live.values().next().value;
      this.live.delete(oldest);oldest.stop();
    }
    const c=this.ctx,src=c.createBufferSource(),g=c.createGain();
    src.foreground=foreground;src.reloadSound=this.reloading;src.buffer=this.buffers[id];src.playbackRate.value=rate;g.gain.value=vol;
    let out=src;
    if(cutoff){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=cutoff;out.connect(f);out=f}
    if(pan&&c.createStereoPanner){
      const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);out.connect(p);out=p;
    }
    out.connect(g);g.connect(this.master);src.start(c.currentTime+delay);
    this.live.add(src);src.onended=()=>{this.live.delete(src);src.disconnect();g.disconnect()};
  }
  // Project the listener onto the actual, finite bullet path. The nearest
  // point must be in front of the muzzle and before the stopping surface.
  passBy(me,hit,ray){
    if(hit.target||!ray)return;
    const {x,y,z,dx,dy,dz}=ray,ex=x-me.x,ey=y-eye(me),ez=z-me.z;
    const along=-(ex*dx+ey*dy+ez*dz);
    if(!(along>.35&&along<(hit.end||hit).t))return;
    const rx=ex+dx*along,ry=ey+dy*along,rz=ez+dz*along;
    const distance=Math.hypot(rx,ry,rz);
    if(distance>=1.38)return;
    const side=(rx*Math.cos(me.yaw)+rz*Math.sin(me.yaw))/Math.max(.25,distance);
    const clip=flybys[Math.floor(Math.random()*flybys.length)];
    this.play(clip,.39*(1-distance/1.38),1,.92*side,along/880);
  }
  draw(weapon){
    const clip=weapon==='knife'?'steel':weapon==='ak'?'rack':weapon==='awp'?'awpIn':weapon+'Slide';
    this.play(clip,.30,1,.12);
  }
  event(type,me,p,b,c,amount,extra,detail){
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
      case 'zoom':this.play('zoom',.60);break;
      case 'shot':
        if(self){
          if(p.weapon==='awp'){
            this.play('awp',.81);
            if(p.mag&&!this.custom.awp){
              this.reloading=true;
              this.play('bolt',.58,1,.16,.24);
              this.reloading=false;
            }
          }else if(p.weapon==='usp'){
            this.play('usp',.57);
          }else if(p.weapon==='deagle'){
            this.play('deagle',.73);
          }else this.play('rifle',.70);
          if(!b.target&&b.object&&b.t<36)this.play('wall'+Math.floor(Math.random()*3),.115/(1+.09*b.t),1,0,b.t/346+.01);
        }else{
          const near=d<10;
          const clip=this.custom.rifle?'rifle':near?'close':'distant';
          this.play(clip,((near||this.custom.rifle) ? .19 : .29)+.46*fall,.982+Math.random()*.036,pan,0,3000+6300*fall);
          this.passBy(me,b,c);
        }
        break;
      case 'equip':
        if(self)this.cancelReload();
        this.draw(b);
        break;
      case 'swing':this.play(p.hand>0?'swish':'slash',.76,vary(),.17*p.hand);break;
      case 'reload':{
        if(self)this.cancelReload();
        this.reloading=self;
        for(const [id,delay] of reloadCues[p.weapon])this.play(id,self?.46:.29*fall,1,pan,delay);
        this.reloading=false;
        break;
      }
      case 'hit':
        if(detail?.secondary||amount===0)break;
        if(self&&c==='head'){
          const gain=(b.hp<=0 ? .92 : .64)*clamp(1.04-dist(me,b)*.009,.77,1);
          this.play(b.hp<=0?'headBreak':'helmet',gain,1,Math.sin(angle(me,b)-me.yaw)*.65);
        }else if(self)this.play(c==='knife'?'knifeHit':'hit',.40);
        else{this.play('hit',.69,.7,pan);this.play('mag',.22,.62,pan)}
        break;
      case 'kill':
        if(self&&c!=='head'&&!extra){this.play('tick',.133,.99,0,.027);this.play('bass',.24,1.32)}
        break;
      case 'empty':this.play(p.weapon==='usp'||p.weapon==='deagle'?'dryPistol':'snap',.29);break;
      case 'end':
        if(b===true)break; // Leave the final headshot clear.
        this.play('bass',.33,p?1.14:.72,0,.087);
        if(p){this.play('ok',.135,1,0,.104);this.play('chime',.14,1,0,.204)}
        break;
    }
  }
}
