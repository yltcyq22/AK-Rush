import {wrap,clamp} from './arena.js';

// 2 seconds at 50 Hz and one terminal sample. This buffer is purely visual,
// isolated from the deterministic checkpoint used by B.
const keys='x y z yaw pitch vx vy vz duck stride facing bob lean dead hurt flash rx ry camX camY draw reload cool idle kick slash focus zoomTime zoomFrom zoom mag hand hidden ground hp'.split(' ');
const discrete=keys.indexOf('zoomTime'),weapons=['ak','awp','deagle','knife'];
const size=keys.length+1,stride=size*6,capacity=102;
export const replayKeys=g=>(g.tape.canSwap?'J  切视角     ':'')+'L  变速     K  返回     '+(g.practice===2?'Y  原路重练':'B  重练');
export class ReplayTape{
  constructor(){
    this.samples=new Float32Array(capacity*stride);
    this.times=new Float64Array(capacity);this.reset();
  }
  reset(){this.n=this.next=0;this.playing=this.ready=false;this.view=null;this.at=0}
  take(g){
    const slot=this.n++%capacity;
    this.times[slot]=g.clock;this.next=g.clock+.02;
    let off=slot*stride;
    for(const a of g.actors){
      for(let i=0;i<keys.length;i++)this.samples[off++]=a[keys[i]]||0;
      this.samples[off++]=weapons.indexOf(a.weapon);
    }
  }
  seal(g){
    const who=g.actors.indexOf(g.lastEnemy);
    if(who<1||!this.n)return;
    this.take(g);
    this.begin=Math.max(0,this.n-capacity);this.end=g.clock;
    this.start=Math.max(this.times[this.begin%capacity],this.end-2);
    this.duration=this.end-this.start;
    if(this.duration<=0)return;
    this.ready=true;this.canSwap=g.lastEnemy.hp>0;this.enemy=who;this.rate=.5;
    this.people=g.actors.map(a=>({id:a.id,name:a.name}));
    this.setCamera(who);
    const theirs=g.lastEnemy.ai?.firstSeen,ours=g.contacts[g.lastEnemy.id]?.initial;
    const diff=theirs==null||ours==null?null:Math.round((theirs-ours)*1000);
    this.lead=diff==null?(ours==null?'对手未进入视野':'对手发现时间未知'):!diff?'同时发现':(diff>0?'你先看见 ':'对手先发现 ')+Math.abs(diff)+' ms';
    if(g.death)g.death.lead=this.lead;
    else{this.lead=g.drill.fault.reason;this.setCamera(0)}
  }
  setCamera(id){
    this.id=id;this.view={camera:this.people[id],others:this.people.filter((a,i)=>i!==id)};
  }
  key(g,k){
    if(!this.ready||!g.ended)return false;
    if(k==='KeyK'){
      if(!this.playing){
        this.at=0;this.cursor=this.begin;this.playing=true;this.wasPinned=g.pinned;g.pinned=true;
      }else this.stop(g);
      return true;
    }
    if(!this.playing)return false;
    if(k==='KeyJ'&&this.canSwap)this.setCamera(this.id?0:this.enemy);
    else if(k==='KeyL')this.rate=this.rate===.5?.25:.5;
    else return k==='KeyH'||k.startsWith('Arrow')||k==='KeyR';
    return true;
  }
  stop(g){this.playing=false;g.after=0;g.pinned=this.wasPinned}
  advance(g,dt){
    this.at+=dt*this.rate;
    if(this.at>this.duration+.35*this.rate)this.stop(g);
  }
  get fraction(){return Math.min(1,this.at/this.duration)}
  get label(){return (this.id?'对手视角  '+this.view.camera.name:'我的视角')+'   /   '+this.rate+'x   /   -'+Math.max(0,this.duration-this.at).toFixed(2)+' s'}
  frame(){
    if(!this.playing)return null;
    const t=Math.min(this.start+this.at,this.end),a=this.samples;
    while(this.cursor<this.n-2&&this.times[(this.cursor+1)%capacity]<=t)this.cursor++;
    const l=this.cursor%capacity,r=(this.cursor+1)%capacity;
    const u=t>=this.end?1:clamp((t-this.times[l])/Math.max(1e-9,this.times[r]-this.times[l]),0,1);
    let i=l*stride,j=r*stride;
    for(const p of this.people){
      for(let k=0;k<keys.length;k++,i++,j++){
        const x=a[i],y=a[j];
        p[keys[k]]=k>=discrete?(u<1?x:y):x+u*(k===3?wrap(y-x):y-x);
      }
      p.weapon=weapons[a[u<1?i:j]];i++;j++;
    }
    return this.view;
  }
}
