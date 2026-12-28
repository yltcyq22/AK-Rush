import {angle,dist,wrap} from './arena.js';
import {DEG,eye,STEP} from './physics.js';

const ms=x=>Math.round(x*1000);
export function initRound(g){
  g.metrics={};g.strafe=null;g.lastTurn=null;g.stopFeedback='';g.feedbackUntil=0;
  g.pendingStop=null;g.archived=false;
  if(g.practice===4)g.flick={trail:[],next:0,exposed:null,scope:null,firstHit:null,shots:0};
  else g.flick=null;
}
function bump(m,key,value=1){m[key]=(m[key]||0)+value}
// Lateral distance in metres from the last change of direction. Classify
// a reversal by the strafe being stopped, not by the key doing the braking.
export function sideStep(g,p){
  const side=g.input.s;
  if(!side||!p.ground){if(!p.ground)g.strafe=null;return}
  if(!g.strafe||g.strafe.side!==side){
    g.strafe={side,length:0};
  }
  g.strafe.length+=Math.max(0,side*(p.vx*Math.cos(p.yaw)+p.vz*Math.sin(p.yaw)))*.0000254;
}
export function beginBrake(g,a,p){
  const v=p.vx*Math.cos(p.yaw)+p.vz*Math.sin(p.yaw);
  if(Math.abs(v)<Math.abs(p.vx*Math.sin(p.yaw)-p.vz*Math.cos(p.yaw)))return;
  a.side=v<0?'left':'right';
  a.size=g.strafe?.length>=1?'wide':'short';
  a.chain=!!g.lastTurn&&g.lastTurn.side!==a.side&&g.clock-g.lastTurn.time<=.55;
  g.lastTurn={time:g.clock,side:a.side};
}
export function scoreBrake(g,shot,hit,attempt){
  if(!attempt?.opposite||!attempt.side||g.practice===2)return;
  const m=g.metrics,dt=shot.offset;
  const timing=shot.ok&&!shot.recover&&dt!=null&&dt>=0&&dt<=100;
  const ok=timing&&hit;
  for(const label of ['stops',attempt.side,attempt.size,...(attempt.chain?['chain']:[])]){
    bump(m,label);if(timing)bump(m,label+'Ready');if(ok)bump(m,label+'Hit');
  }
  if(dt==null)bump(m,'unsettled');
  else bump(m,dt< -30?'early30':dt<0?'early':dt<=30?'perfect':dt<=100?'ready':'late');
  if(timing&&!hit)bump(m,attempt.centered?'centerMiss':'aimMiss');
  if(!timing&&attempt.centered)bump(m,'stopMiss');
  const why=dt>100?'出枪偏晚':shot.recover||'尚未停稳';
  const msg=ok?'停稳命中':timing?(attempt.centered?'已瞄准 · 未命中':'停稳 · 瞄偏'):(attempt.centered?'已瞄准 · ':'')+why;
  g.stopFeedback=(attempt.side==='left'?'左拉':'右拉')+' · '+(attempt.chain?'连续 AD':attempt.size==='wide'?'大身位':'小身位')+' · '+msg;
  g.feedbackUntil=g.clock+.9;
}
export function resolveStop(g,force=false){
  const a=g.pendingStop;
  if(!a)return;
  if(a.opposite&&a.early?.offset==null&&g.attempt===a&&!force)return;
  scoreBrake(g,a.early,a.hit,a);g.pendingStop=null;
}
// Select one intended opponent. Prefer the actual hit or the
// nearest visible silhouette. Never charge a shot to every visible enemy.
export function intended(g,contacts,yaw,pitch){
  if(contacts.length)return contacts[0].target;
  const p=g.player;let best=null,err=Infinity;
  for(const b of g.bots){
    if(b.hidden||!b.hp||g.contacts[b.id]?.last!==g.clock)continue;
    const range=dist(p,b),off=wrap(angle(p,b)-yaw);
    const head=Math.atan2(eye(b)-eye(p),range),feet=Math.atan2(b.y-eye(p),range);
    const e=Math.hypot(off,Math.max(0,pitch-head,feet-pitch));
    if(e<err&&e<.09+Math.atan2(.25,range)){err=e;best=b}
  }
  return best;
}
export function trackFlick(g,force=false){
  const f=g.flick,t=g.clock,b=g.bots[0],p=g.player;
  if(!f||b.hidden||(!force&&t<f.next))return;
  if(f.exposed==null){f.exposed=t+STEP;f.base=p.yaw;f.up=p.pitch}
  f.next=t+.008;
  const x=wrap(p.yaw-f.base)/DEG,y=(p.pitch-f.up)/DEG;
  const tx=wrap(angle(p,b)-f.base)/DEG,ty=(Math.atan2(eye(b)-.22-eye(p),dist(p,b))-f.up)/DEG;
  if(f.trail.length>=192)f.trail.shift();
  f.trail.push({x,y,tx,ty});
}
export function flickShot(g,scoped,hit){
  const f=g.flick;
  if(!f||f.exposed==null)return;
  trackFlick(g,true);f.shots++;
  if(hit&&f.firstHit==null)f.firstHit=Math.max(0,ms(g.clock-f.exposed));
  if(f.firstShot==null)f.firstShot=Math.max(0,ms(g.clock-f.exposed));
  f.scoped=!!scoped;f.scopeMS=scoped&&f.scope!=null?ms(g.clock-f.scope):null;
  const a=f.trail;let dir=0,extreme=a[0].x,over=0,reversals=0;
  // Ignore sub-0.25° jitter. Overshoot is relative to the moving target,
  // measured on the initial sweep until its first significant reversal.
  for(let j=1;j<a.length;j++){
    const pt=a[j],dx=pt.x-extreme;
    if(!dir&&Math.abs(dx)>=.25)dir=Math.sign(dx);
    if(dir&&dir*dx<=-.25){reversals++;dir=-dir}
    if(dir*dx>0)extreme=pt.x;
    if(dir&&!reversals)over=Math.max(over,dir*(pt.x-pt.tx));
  }
  f.over=+over.toFixed(2);f.reversals=reversals;f.path=a.slice();f.trail.length=0;
}
export function drawFlick(f,size,line,point){
  const path=f?.path;if(!path?.length)return;
  let extent=2;
  for(const p of path)extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y),Math.abs(p.tx),Math.abs(p.ty));
  const mid=size*.5,k=(mid-8)/extent;
  line(mid,0,mid,size,1,0x3b4b58);line(0,mid,size,mid,1,0x3b4b58);
  for(const target of [true,false]){
    const color=target?0xffbe40:0x67ebde;
    let u,v;
    for(const p of path){
      const x=mid+(target?p.tx:p.x)*k,y=mid-(target?p.ty:p.y)*k;
      if(u!=null&&(x!==u||y!==v))line(u,v,x,y,target?1.5:2,color);
      u=x;v=y;
    }
    point(u,v,6,color);
  }
}
export function flickText(f){
  return ['甩狙复盘',f.scoped?'开镜 · '+(f.scopeMS??'—')+' ms':'盲狙 · 独立成绩',
    '首次命中 '+(f.firstHit??'—')+' ms','目标轨迹','鼠标轨迹','横向过甩 '+f.over+'°','回拉 '+f.reversals+' 次','出现到首枪 '+f.firstShot+' ms'];
}
export function stopNotes(g){
  const m=g.metrics;
  if(!m?.stops||g.practice===2)return [];
  const pct=k=>m[k]?Math.round((m[k+'Ready']||0)*100/m[k])+'%':'—';
  const lines=['急停时机  左 '+pct('left')+'  /  右 '+pct('right')+'  ·  停稳命中 '+(m.stopsHit||0)+' / '+m.stops];
  if(g.practice===1)lines.push('小身位 '+pct('short')+'  ·  大身位 '+pct('wide')+'  ·  连续 AD '+pct('chain'),
    '提前 '+((m.early||0)+(m.early30||0))+'  /  窗口内 '+((m.ready||0)+(m.perfect||0))+'  /  偏晚 '+(m.late||0));
  return lines;
}
// Only aggregate counters leave the match. Raw traces stay in this round.
export function roundData(g){
  if(g.retrying||g.practice===2||g.archived)return null;
  g.archived=true;
  const m={...g.metrics,rounds:1,wins:+g.win};
  for(const k of ['kills','hs','shots','hits','first','openHits','flashes','dodges'])m[k]=g.stats[k];
  for(const c of g.contacts)if(c?.fire!=null){bump(m,'reactionMS',ms(c.fire-c.first));bump(m,'reactions')}
  const f=g.flick;
  if(f?.firstHit!=null){
    bump(m,'flicks');bump(m,'flickMS',f.firstHit);bump(m,'overSum',f.over);bump(m,'corrections',f.reversals);
    if(f.scopeMS!=null){bump(m,'scopeMS',f.scopeMS);bump(m,'scopedShots')}
  }
  for(const d of [g.duel?.previous,g.duel])if(d){
    if(d.real&&d.pop!=null){bump(m,'angleSum',d.angle);bump(m,'blindSum',ms(d.blind))}
    if(d.returnMS!=null){bump(m,'returns');bump(m,'returnSum',d.returnMS)}
    if(d.lockMS!=null){bump(m,'locks');bump(m,'lockSum',d.lockMS)}
    if(d.real&&d.killMS!=null){bump(m,'flashKills');bump(m,'flashKillMS',d.killMS)}
  }
  const mode=g.flashMode?(g.advanced?'mixed':'flash'):g.practice===4?(f.scoped?'scope':'blind'):g.practice===3?'transfer':g.practice===1?(g.burst?'burst':'stop'):'duel';
  return {mode,m};
}
