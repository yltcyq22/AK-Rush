import {startEngagement,updateEngagement,engagementHint} from './engagement.js';
import {startPlacement,updatePlacement} from './placement.js';
import {startCourse,updateCourse,courseHint,guardSight} from './course.js';
import {dist,angle,wrap,randomStream,R} from './arena.js';
import {eye,move,aimError,STEP,DEG} from './physics.js';

export const practiceNames=['残局','急停','预瞄','转火','甩狙','站桩定位','架点','防补枪','手撕双架','切割枪线','跟进补枪','听声辨位','自定义布点'];
export const practiceInfo=[
  '',
  '用 A 或 D 从箱边横拉，按反方向键急停。在停稳后 100 ms 内用第一枪命中。每次横拉只有一次机会。',
  '站架、蹲架和原地 AD 随机混排。留意箱缝、贴箱位和角箱。清完去绿圈换边，阵亡后按 B 重练本侧。',
  '四个目标依次出现。击中当前目标后立即转向下一个，尽量在一组扫射内完成。',
  '对手从随机方向横拉，开镜后用 AWP 命中躯干或头部。按 Y 重练同一条路线。',
  '红方原地不还击。击杀后随机补位，其他目标保持不动。',
  '架住远端箱边。对手随机小拉、大拉、蹲拉或骗枪，结算看预留距离与首枪偏差。',
  '从角箱横拉，击杀第一人后回掩体。第二人会随机延迟拉出，准备再次接敌。',
  '从角箱横拉，同时面对内外两条枪线。击杀顺序不限，争取首发命中并快速转火。',
  '贴角箱逐条清线，先独立击杀一人。两名敌人同时看到你的累计时间不能超过 60 ms。',
  '等蓝方队友先出角，再跟进击杀。队友阵亡后，尽快完成补枪。',
  '听左右脚步，预架即将出现的对手。小心急停、静步和假回头。',
  '按设定的时机逐个清除红方。'
];
export function startPractice(g,rng){
  const kind=g.practice,drawnSide=rng()<.5?-1:1;
  if(kind===5){startPlacement(g);return}
  const side=g.sideOverride||drawnSide;
  if(kind>=6)return startEngagement(g,rng,side);
  const p=g.player;
  const x=kind===1?2.57:6.8;
  Object.assign(p,{x:side*x,z:10.9728,yaw:0,pitch:0});
  g.origin={x:p.x,z:p.z};
  const far=kind===4&&rng()<.5;
  const line=[[4.45,-5.4],[9.93,-6.8],[5.25,-10.55],[9.7,-2.5]];
  if(kind===3){
    for(let i=line.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1));[line[i],line[j]]=[line[j],line[i]];
    }
    for(const mark of line){mark[0]+=(rng()-.5)*.42;mark[1]+=(rng()-.5)*.52}
  }else{rng();rng()}
  g.drill={side,burstHits:0,burstShots:0,burstUntil:-1,active:0,next:0,miss:'',until:0,shots:0,dir:far?-1:1,target:0,wait:.24+rng()*.65};
  if(kind===2){startCourse(g,rng);return}
  for(const [i,b] of g.bots.entries()){
    const [u,z]=kind===3?line[i]:kind===4?[far?9.98:4.47,-6.1-rng()*4]:[6.8,-10.9728];
    Object.assign(b,{x:side*u,z,yaw:Math.PI,hp:kind===4?100:g.burst?3:1,hidden:i>0||kind===4});
    b.yaw=angle(b,p);
  }
}
export function updatePractice(g){
  const d=g.drill,t=g.clock,kind=g.practice;
  if(kind>=6)return updateEngagement(g);
  if(kind===5){updatePlacement(g);return}
  if(kind===2){updateCourse(g);if(!g.ended)checkPreaim(g);return}
  if(kind===3){
    if(d.next&&t>=d.next){g.bots[d.active].hidden=false;d.next=0}
  }else if(kind===4&&t>=d.wait){
    const b=g.bots[0];b.hidden=false;b.yaw=angle(b,g.player);
    if(d.pause>t){move(b,0,0,false,false,false,STEP,g.movementEvent);return}
    if(d.change&&t>=d.change){
      d.change=0;d.pause=t+.095+.18*g.peekRandom();
      if(g.peekRandom()<.65){d.dir*=-1;d.target=0}
      return;
    }
    if(!d.target||d.dir*(b.x*d.side-d.target)>=0){
      if(d.target)d.dir*=-1;
      d.target=d.dir>0?8.3+g.peekRandom()*1.68:4.47+g.peekRandom()*1.53;
      d.change=g.peekRandom()<.68?t+.29+g.peekRandom()*.44:0;
      b.pace=[.63,.86,1][g.level]*(.89+.11*g.peekRandom());
    }
    move(b,d.dir*d.side,0,false,false,false,STEP,g.movementEvent);
    b.z=Math.min(b.z,-5.6);
  }
}
// Record the first visible frame only, even if the player ducks back.
export function checkPreaim(g){
  const p=g.player;
  if(!g.drill.left)return;
  for(const b of g.bots){
    const q=b.sample;
    if(b.hidden||!b.hp||q.ms!=null)continue;
    if(q.seen==null){
      if(!guardSight(p,b)||!g.inView(b))continue;
      q.seen=g.clock;q.pose=b.stance;q.error=aimError(p,b);
      q.entryYaw=p.yaw;q.entryPitch=p.pitch;q.fireStart=g.stats.shots;
    }
    q.adjust=Math.max(q.adjust,Math.hypot(wrap(p.yaw-q.entryYaw),p.pitch-q.entryPitch)/DEG);
  }
}
export function practiceHit(g,first,ok,recover,hit,time,contacts){
  const d=g.drill,a=g.attempt;
  if(g.practice===2){
    for(const {target:b} of contacts){
      const q=b.sample;
      if(q.seen==null||q.ms!=null)continue;
      q.ms=Math.round((time-q.seen)*1000);
      q.direct=g.stats.shots===q.fireStart&&q.adjust<=.25;
    }
    return true;
  }
  if(g.practice===1){
    const wrongSide=g.stopSide&&a?.lateral&&a.side!==(g.stopSide<0?'left':'right');
    const pass=!wrongSide&&first&&a?.opposite&&a.lateral&&a.reached&&!a.scored&&ok&&!recover&&time-a.ready<=.10000001;
    if(g.burst){
      if(pass){d.burstShots=0;d.burstHits=0;g.bots[0].hp=3}
      if(pass||(!first&&time<=d.burstUntil&&d.burstShots<6)){
        d.burstShots++;d.burstUntil=time+.13;
        if(hit&&ok&&!recover)d.burstHits++;
        if(d.burstShots===6&&d.burstHits<3){d.miss='连射不足三次命中 · 重新横拉';d.until=time+.65}
        return ok&&!recover;
      }
    }
    if(!pass){
      d.miss=a?.opposite&&!a.lateral?'请用 A/D 横拉并反向急停':!a?.opposite||a.scored?'重新横拉急停':
        wrongSide?(g.stopSide<0?'请左拉 · D 急停':'请右拉 · A 急停'):!a.reached?'开火过早':!first?'等待后坐恢复':'开火过晚';
      if(a?.lateral&&!a.scored&&(wrongSide||a.reached&&!first))a.rejected=d.miss;
      d.until=g.clock+.52;
    }
    return pass;
  }
  return true;
}
export function practiceHint(g){
  const d=g.drill;
  if(g.ended)return '';
  if(g.duelType===1&&g.freeze)return '残血残局  ·  '+g.count+' 人  ·  仅一份备用弹匣';
  if(g.practice>=6)return engagementHint(g);
  if(g.practice===5){
    if(g.clock<d.messageUntil)return d.message;
    if(Math.cos(g.player.yaw)<-.52)return '射击背墙  − / +  调整人数  ·  '+g.count+' 人';
    return g.freeze||g.clock<4?'背墙  − / +  调整人数'+(g.goal?'':'  ·  Enter 结算'):'';
  }
  if(g.practice===2&&g.noGuide)return '';
  if(g.stopFeedback&&g.clock<g.feedbackUntil&&(!d||g.practice===1)&&!(g.burst&&g.clock<=d.burstUntil))return g.stopFeedback;
  if(!d)return g.retrying&&g.freeze?'死亡重练  ·  不计战绩':g.freeze&&g.checkpoint?'B  重练上次死亡':'';
  if(g.clock<d.until)return d.miss;
  if(g.burst)return g.clock<=d.burstUntil?'急停连射 · '+d.burstShots+' / 6 发 · 命中 '+d.burstHits+' / 3':'横拉急停 · 六发内连中三枪';
  if(g.practice===1)return (d.side<0?'A 左拉 · D 急停':'D 右拉 · A 急停')+'  /  首发命中';
  if(g.practice===2)return courseHint(g);
  if(g.practice===3)return '连续转火  ·  '+g.stats.kills+' / 4';
  return g.freeze||g.bots[0].hidden?'AWP 甩狙  ·  等待横拉':'';
}

export {aimError};
// Both sides and the review must agree on when a new exchange begins.
export const lostContact=(now,last)=>now-last>.28+1e-9;
export function currentContact(g,b){
  const c=g.contacts[b.id];
  return c&&!lostContact(g.clock,c.last)?c:null;
}
// A normal duel can break and start again. Compare this contact only.
export function contactLead(g,b){
  const ours=currentContact(g,b)?.first,ai=b.ai;
  const theirs=ai&&!lostContact(g.clock,ai.seen)?ai.firstSeen:null;
  if(ours==null||theirs==null)return ours==null?'本次未看见对手':'对手发现时间未知';
  const diff=Math.round((theirs-ours)*1000);
  return !diff?'同时发现':(diff>0?'你先看见 ':'对手先发现 ')+Math.abs(diff)+' ms';
}
export function describeDeath(g,b,zone){
  const entry=currentContact(g,b),shot=entry?.shot;
  const error=entry?.error,offset=entry?.shot?.offset;
  const issues=[];
  if(!entry)issues.push('对手在视野外');
  else if(!shot)issues.push('未向该目标开火');
  else{
    if(offset<0)issues.push('急停未完成');
    else if(!shot.ground)issues.push('空中开火');
    else if(shot.recover)issues.push(shot.recover);
    else if(!shot.ok)issues.push('移动开火');
    else if(offset>100)issues.push('开火偏晚');
    if(error&&Math.abs(error.y)>10)issues.push(error.y<0?'预瞄偏低':'预瞄偏高');
    if(error&&Math.abs(error.x)>11)issues.push(error.x<0?'瞄准偏左':'瞄准偏右');
    if(!issues.length&&entry.fire-entry.first>.4)issues.push('首发偏慢');
  }
  return {enemy:b.name,meters:dist(b,g.player).toFixed(1),zone,
    damage:Math.min(100,100-b.hp),seen:entry?Math.round(entry.first*1000):null,repeat:!!entry&&entry.first!==entry.initial,
    prefire:!!entry?.prefire,sameTick:!!entry?.sameTick,reaction:entry?.fire==null||entry.prefire||entry.sameTick?null:Math.round((entry.fire-entry.first)*1000),offset:offset??null,
    error:error||null,reason:issues.join(' · ')||'首发无明显偏差'};
}

// Keep approximately 2 s at 10 Hz. Reuse the same buffers and replay PRNG
// positions. No framebuffer, audio buffers or unbounded shot history is copied.
const fields=['woundStart','metrics','strafe','lastTurn','pendingStop','feedbackUntil','stopFeedback','clock','player','bots','duel','lanes','contacts','origin','stats','lastKill','lastShot','lastBrake','attempt','pierce','lastNoise','noiseTime','quietShot','peekX','peekZ','roundSeed','central','skipStart','startIndex'];
const streams=['rng','botRandom','aiRandom','peekRandom'];
function copy(v,out){
  if(!v||typeof v!=='object')return v;
  if(Array.isArray(v)){
    if(!Array.isArray(out))out=[];
    out.length=v.length;
    for(let i=0;i<v.length;i++)out[i]=copy(v[i],out[i]);
  }else{
    if(!out||typeof out!=='object'||Array.isArray(out))out={};
    for(const k in out)if(!(k in v))delete out[k];
    for(const k in v)out[k]=copy(v[k],out[k]);
  }
  return out;
}
export class History{
  constructor(){this.pool=[];this.start()}
  start(){this.n=0;this.at=0}
  take(g){
    const slot=this.pool[this.n++%22]??={};
    for(const k of fields)slot[k]=copy(g[k],slot[k]);
    for(const k of streams)slot[k]=g[k].state?.()??g.roundSeed;
    this.at=g.clock+.1;
  }
  before(t){
    if(!this.n)return null;
    const wanted=Math.max(0,t-2);
    let best=this.pool[0];
    for(let i=1;i<Math.min(this.n,22);i++){
      const x=this.pool[i];
      if(Math.abs(x.clock-wanted)<Math.abs(best.clock-wanted))best=x;
    }
    return copy(best);
  }
  restore(g,s){
    for(const k of fields)g[k]=copy(s[k]);
    for(const k of streams)g[k]=randomStream(s[k]);
    // An automatic advanced-flash round can have a different roster.
    // Restore the count before Match.rewind emits the HUD reset.
    g.count=g.bots.length;
    g.actors=[g.player,...g.bots];
    if(g.pendingStop&&g.attempt?.start===g.pendingStop.start)g.pendingStop=g.attempt;
    g.lastEnemy=null;g.previousRound=null;
    if(g.attempt?.early&&g.attempt.early.time===g.lastShot?.time)g.attempt.early=g.lastShot;
    if(g.attempt?.early)for(const entry of g.contacts){
      if(entry?.shot?.time===g.attempt.early.time)entry.shot=g.attempt.early;
    }
  }
}

// A bot can only use a teammate's last known contact, never the player's
// future position. Reinforcements still obey the existing exposure gate.
export function requestTrade(g,fallen){
  if(g.flashMode||g.practice||g.behavior===2)return;
  const t=g.clock,spot=fallen.ai.remember;
  if(!spot||t-spot.time>.9)return;
  let next=null,nearest=12;
  for(const b of g.bots){
    if(b.hp<=0||b.hidden||b.ai.contact||b.ai.trade||b.ai.lane!=null||b.ai.midPeek)continue;
    const range=dist(b,fallen);if(range<nearest){next=b;nearest=range}
  }
  if(!next||g.peekRandom()>[.36,.57,.76][g.level])return;
  const delay=.24+g.peekRandom()*.38;
  next.ai.trade={at:t+delay,until:t+delay+1.65,x:spot.x,z:spot.z,from:fallen.id};
  next.ai.wake=Math.min(next.ai.wake,t+delay);next.ai.plan.length=0;
}
