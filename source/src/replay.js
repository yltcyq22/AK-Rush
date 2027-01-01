import {sliceTip} from './tactics.js';
import {visionText} from './engagement.js';
import {currentContact,contactLead} from './practice.js';
import {eye,pose} from './physics.js';
import {wrap,clamp,canSee,cover} from './arena.js';

// 2 seconds at 50 Hz and one terminal sample. This buffer is purely visual,
// isolated from the deterministic checkpoint used by B.
const keys='x y z yaw pitch vx vy vz duck stride facing bob lean dead hurt flash rx ry camX camY draw reload cool idle kick slash focus zoomTime zoomFrom zoom mag hand hidden ground hp life headHit'.split(' ');
const life=keys.indexOf('life'),discrete=keys.indexOf('zoomTime'),weapons=['ak','awp','deagle','knife','usp'];
const size=keys.length+1,stride=size*7,capacity=102;
export const replayKeys=g=>(g.tape.canSwap?'J 视角   ':'')+'空格 播放/暂停   ← → 逐帧   左键拖动   L 变速   K 返回'+(g.practice>=6?'   Y 重练':'   B 重练');
export function coachTip(g){
  if(g.practice===9&&!g.win)return sliceTip(g.drill);
  if(g.practice===10&&!g.win)return g.drill.early?'等蓝方先出，再跟进':'靠近队友，缩短补枪时间';
  if(g.practice===11&&g.drill.predicted===false)return '先听左右，再预架箱边';
  if(g.drill?.fault)return g.drill.fault.tip;
  if(g.practice===7&&g.drill.firstKill!=null&&!g.drill.covered)return g.count>2?'击杀后先回掩体，再次出角':'首杀后先回掩体，再次出角';
  if(g.practice===8){
    if(!g.drill.opening)return '横拉前先选好第一条枪线';
    if(!g.drill.opening.hit)return '先对准第一人头线，再开枪';
    if(!g.win&&g.drill.firstKill==null)return '先完成首杀，再转火';
    if(g.drill.switchHit===false)return '转火时对准第二人再开枪';
    return g.win?'':'首杀后立刻转向另一条头线';
  }
  if(g.practice===6)return '';
  if(g.practice===4&&g.metrics?.overAim)return '甩过头了，提前减速';
  if(g.practice===4&&g.metrics?.underAim)return '甩动不足，准星到位再开火';
  const d=g.death;
  if(d){
    if(d.reason.includes('视野外'))return '退回掩体，逐个清角';
    if(d.reason.includes('未向'))return '缩小横拉幅度，先架住近角';
    if(d.reason.includes('恢复')||d.reason.includes('空中'))return '等精度恢复再开枪';
    if(d.reason.includes('急停')||d.reason.includes('移动'))return '提前反向急停，等地速降下来';
    if(d.error&&Math.abs(d.error.y)>10)return d.error.y<0?'抬高准星，保持头线':'降低准星，保持头线';
    if(d.error&&Math.abs(d.error.x)>11)return d.error.x<0?'准星向右修正':'准星向左修正';
    if(d.reason.includes('偏晚')||d.reason.includes('偏慢'))return '停稳后尽早开第一枪';
    return '开枪后回到掩体，再次出角';
  }
  if(g.loopFlash&&!g.win)return g.stats.dodges===5?'爆闪后尽快回到出口头线':'等出闪再转开至少 70°';
  if(g.duel?.real&&!g.win&&!g.duel.dodged)return '出闪后转开至少 70° 再回拉';
  if(g.practice===1&&g.metrics?.unsettled)return '反向键制动后再开枪';
  return '';
}
// In the player's replay, project the same posed head used by the hit test.
// Never reveal a hidden or occluded enemy. Green marks the drill's safe gate.
export function paintCoach(g,m,w,h,line){
  const t=g.tape;if(!m||!t.paused)return;
  const p=t.view.camera,b=t.people[t.id?0:t.enemy];
  const marker=(x,y,z,r,col)=>{
    const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(depth<.1)return;
    const a=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/depth)*w/2;
    const c=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/depth)*h/2;
    for(const i of [-1,1])for(const j of [-1,1]){
      line(a+i*r,c+j*r,a+i*r*.45,c+j*r,2.5,col);
      line(a+i*r,c+j*r,a+i*r,c+j*r*.45,2.5,col);
    }
  };
  if(b?.hp>0&&!b.hidden){
    const [x,y,z]=pose(b).head,c=Math.cos(b.yaw),s=Math.sin(b.yaw);
    const q={x:b.x+c*x-s*z,z:b.z+s*x+c*z};
    if(canSee(p,eye(p),q,b.y+y))marker(q.x,b.y+y,q.z,Math.max(10,h*.019),0xffcc54);
  }
  const d=g.drill;
  const goal=t.routeGoal||t.ref;
  // Small north-up diagram, including when the gate lies behind the camera.
  const k=Math.min(h/200,w/310,5),ox=k*18,oy=h*.42;
  line(ox,oy-k*18.5,ox,oy+k*18.5,31*k,0x111f32,.88);
  const map=(q)=>[ox+k*q.x,oy+k*q.z];
  const stroke=(a,b,width,col)=>line(...map(a),...map(b),width,col);
  for(const b of cover){
    const v=(b.corners||[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]]).map(([x,z])=>({x,z}));
    for(let j=0;j<4;j++)stroke(v[j],v[(j+1)%4],Math.max(1,k*.43),0xa3b4cb);
  }
  const pin=(q,col,r)=>{
    const [x,z]=map(q);line(x-r,z,x+r,z,r*2,0x142439);line(x-r*.68,z,x+r*.68,z,r*1.36,col);
  };
  // Never draw events later than the replay cursor. Sample only the
  // path, keeping shots and counter-strafes at their exact simulation point.
  const now=t.start+t.at+1e-6;
  let prev=null;
  for(let j=t.begin;j<t.n;j++){
    const slot=j%capacity,time=t.times[slot];
    if(time<t.start||time>now)continue;
    if(prev&&j%3!==0&&j!==t.n-1)continue;
    const i=slot*stride,q={x:t.samples[i],z:t.samples[i+2]};
    if(prev)stroke(prev,q,2.2,0x51baff);
    prev=q;
  }
  if(prev)stroke(prev,t.people[0],2.2,0x51baff);
  for(const event of t.events){
    if(!event||event.time<t.start||event.time>now)continue;
    if(event.to)stroke(event,event.to,1.1,0xef616a);
    else pin(event,event.stop?0x4ddcbc:0xffc440,.86*k);
  }
  if(goal)pin(goal,0x52ebad,k*1.9);
  const me=t.people[0];
  for(const foe of t.people){
    if(foe.id&&(g.practice>=6||foe.id===t.people[t.enemy].id)&&!foe.hidden&&foe.hp>0)pin(foe,foe.friend?0x449fff:0xff5357,k*1.25);
  }
  stroke(me,{x:me.x+2.8*Math.sin(me.yaw),z:me.z-2.8*Math.cos(me.yaw)},2,0x62baff);
  pin(me,0x449fff,k*1.25);
  if(goal&&canSee(p,eye(p),goal,.04))marker(goal.x,.04,goal.z,18,0x52ebad);
}
export class ReplayTape{
  constructor(){
    this.samples=new Float32Array(capacity*stride);
    this.times=new Float64Array(capacity);this.events=new Array(160);this.reset();
  }
  markEvent(time,actor,to=null,stop=false){
    this.events[this.eventIndex++%this.events.length]={time,x:actor.x,z:actor.z,to:to?{x:to.x,z:to.z}:null,stop};
  }
  reset(){this.events.fill(null);this.eventIndex=0;this.paused=this.dragging=this.autoPause=false;this.n=this.next=0;this.playing=this.ready=false;this.view=null;this.at=0;
    this.people=null;this.id=this.requested=0;this.canSwap=false;this.tip=this.lead='';this.ref=null;
  }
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
    this.people=g.actors.map(a=>({id:a.id,name:a.name,friend:!!a.friend,latest:a.life||0}));
    this.setCamera(who);
    this.ref=null;
    this.tip=coachTip(g)||g.death?.reason||'';
    this.routeGoal=null;
    const c=currentContact(g,g.lastEnemy),ours=c?.first;
    this.lead=g.practice>=6?visionText(g.lastEnemy):contactLead(g,g.lastEnemy);
    g.death.lead=this.lead;
    const inTape=t=>t!=null&&t>=this.start&&t<=this.end;
    const shot=inTape(c?.fire),exposed=inTape(ours);
    this.mark=(shot?c.fire:exposed?ours:this.end)-this.start;
    this.event=shot?'首枪':exposed?(c.initial===ours?'初见':'再次接敌'):'阵亡';
    if(!this.routeGoal)this.ref=this.coverAt(this.start+this.mark);
  }
  // Run once after death, outside the simulation. Evaluate every previous
  // grounded sample against the same enemy poses the replay shows at the cue.
  coverAt(at){
    this.cursor=this.begin;
    this.sample(at);
    const foes=this.people.slice(1).filter(a=>!a.friend&&!a.hidden&&a.hp>0);
    if(!foes.length)return null;
    const a=this.samples,pos={};
    for(let j=this.n-1;j>=this.begin;j--){
      const slot=j%capacity,t=this.times[slot],k=slot*stride;
      if(t<this.start)break;
      if(t>=at-1e-7||!a[k+keys.indexOf('ground')])continue;
      pos.x=a[k];pos.y=a[k+1];pos.z=a[k+2];pos.duck=a[k+keys.indexOf('duck')];
      if(foes.every(b=>!canSee(b,eye(b),pos,eye(pos))))return pos;
    }
    return null;
  }
  setCamera(id){
    this.requested=id;
    this.syncCamera();
  }
  syncCamera(){
    // The second attacker may not exist at the start of the two-second tape.
    // Keep the requested POV across seeking. Never render a hidden camera.
    const actor=this.people[this.requested];
    const id=actor.hidden||actor.latest&&actor.life!==actor.latest?0:this.requested;
    if(this.view?.camera===this.people[id])return;
    this.id=id;this.view={camera:this.people[id],others:this.people.filter((a,i)=>i!==id)};
  }
  key(g,k){
    if(!this.ready||!g.ended)return false;
    if(k==='KeyK'){
      if(!this.playing){
        this.paused=this.dragging=false;this.autoPause=true;this.at=0;this.cursor=this.begin;this.playing=true;this.wasPinned=g.pinned;g.pinned=true;
        this.setCamera(this.enemy);this.sample(this.start);
      }else this.stop(g);
      return true;
    }
    if(!this.playing)return false;
    if(k==='KeyJ'&&this.canSwap)this.setCamera(this.requested?0:this.enemy);
    else if(k==='KeyL'){this.rate=this.rate===.5?.25:.5;this.autoPause=false}
    else if(k==='Space'){
      this.autoPause=false;
      if(this.paused&&this.at>=this.duration){this.seek(0);this.paused=false}
      else this.paused=!this.paused;
    }else if(k==='ArrowLeft'||k==='ArrowRight'){
      const right=k==='ArrowRight',time=this.start+this.at;
      let dest=right?this.duration:0;
      for(let j=this.begin;j<this.n;j++){
        const x=this.times[j%capacity];
        if(right&&x>time+1e-7){dest=x-this.start;break}
        if(!right&&x<time-1e-7)dest=x-this.start;
      }
      this.seek(dest);
    }
    else return k==='KeyH'||k.startsWith('Arrow')||k==='KeyR';
    return true;
  }
  seek(at){
    this.at=clamp(at,0,this.duration);this.cursor=this.begin;this.paused=true;this.autoPause=false;
  }
  drag(down){this.dragging=!!down;if(down)this.seek(this.at)}
  scrub(dx){if(this.dragging)this.seek(this.at+dx/480*this.duration)}
  stop(g){this.dragging=this.paused=this.playing=false;g.after=0;g.pinned=this.wasPinned}
  advance(g,dt){
    if(this.paused)return;
    this.at+=dt*this.rate;
    if(this.autoPause&&this.at>=this.mark){
      this.seek(this.mark);if(this.event==='首枪')this.setCamera(0);return;
    }
    if(this.at>this.duration+.35*this.rate)this.stop(g);
  }
  // A held scrub can move without a keyboard event. Only the released,
  // paused view can sleep until the next control or resize.
  get still(){return this.playing&&this.paused&&!this.dragging}
  get legend(){
    return !this.paused?'':'蓝线 走位   青点 急停   黄点 开枪   红线 敌方枪线'+(this.ref?'   绿 遮挡点':this.routeGoal?'   绿 路线目标':'');
  }
  get fraction(){return Math.min(1,this.at/this.duration)}
  get label(){return (this.id?'对手视角  '+this.view.camera.name:'我的视角')+'   /   '+this.rate+'x'+(this.paused?' · 暂停':'')+'   /   -'+Math.max(0,this.duration-this.at).toFixed(2)+' s'}
  frame(){
    if(!this.playing)return null;
    return this.sample(Math.min(this.start+this.at,this.end));
  }
  sample(t){
    const a=this.samples;
    while(this.cursor<this.n-2&&this.times[(this.cursor+1)%capacity]<=t)this.cursor++;
    const l=this.cursor%capacity,r=(this.cursor+1)%capacity;
    const u=t>=this.end?1:clamp((t-this.times[l])/Math.max(1e-9,this.times[r]-this.times[l]),0,1);
    let i=l*stride,j=r*stride;
    for(const p of this.people){
      // Do not interpolate across the room from a corpse to a fresh bot.
      const blend=a[i+life]!==a[j+life]&&u<1?0:u;
      for(let k=0;k<keys.length;k++,i++,j++){
        const x=a[i],y=a[j];
        p[keys[k]]=k>=discrete?(u<1?x:y):x+blend*(k===3?wrap(y-x):y-x);
      }
      p.weapon=weapons[a[u<1?i:j]];i++;j++;
    }
    this.syncCamera();
    return this.view;
  }
}
