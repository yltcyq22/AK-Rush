import {startEngagement,updateEngagement,engagementHint} from './engagement.js';
import {startPlacement,updatePlacement} from './placement.js';
import {startCourse,updateCourse,courseHint,guardSight} from './course.js';
import {dist,angle,wrap,randomStream} from './arena.js';
import {move,aimError,STEP,DEG} from './physics.js';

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
    Object.assign(b,{x:side*u,z,yaw:Math.PI,hp:kind===3?1:100,hidden:i>0||kind===4});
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
// Grade the opening shot independently of the live target. Nothing here
// filters bullet contacts, changes damage or restores a wounded target.
function stopFault(g,first,ok,recover,time){
  const a=g.attempt;
  if(!a?.opposite)return ok?'未反向急停':'移动开火';
  if(!a.lateral)return '请用 A/D 横拉并反向急停';
  if(g.stopSide&&a.side!==(g.stopSide<0?'left':'right'))return g.stopSide<0?'请左拉 · D 急停':'请右拉 · A 急停';
  if(a.scored)return '重新横拉急停';
  if(!a.reached||time<a.ready||!ok)return '开火过早';
  if(recover)return recover;
  if(!first)return '等待后坐恢复';
  return time-a.ready>.10000001?'开火过晚':'';
}
// The two HUDs share the same window, wording and colors. The neutral
// speed state must not imply a valid brake just because velocity is low.
const waiting={label:'待横拉',color:0xb9dcff},failed={label:'急停失败',color:0xff7659};
const open={label:'可开火',color:0x74e3af},passed={label:'急停成功',color:0x74e3af};
const late={label:'已超时',color:0xff7659},wrong={label:'重新横拉',color:0xff7659},recoil={label:'后坐恢复',color:0xff7659};
export function stopIndicator(g,ready){
  const p=g.player,a=g.attempt,d=g.drill;
  if(a?.opposite&&!a.scored&&a.reached&&ready){
    const fault=stopFault(g,p.weapon!=='ak'||!p.seq,true,'',g.clock);
    return !fault?open:fault==='开火过晚'?late:fault==='等待后坐恢复'?recoil:wrong;
  }
  if(d.opener&&g.clock-g.lastShot.time<.89&&(!a||a.scored)){
    if(d.opener.stopError)return failed;
    if(ready)return passed;
  }
  return ready?waiting:null;
}
export function practiceShot(g,shot,first,contacts){
  const d=g.drill,a=g.attempt,{time,ok,recover}=shot;
  if(g.practice===2){
    for(const {target:b} of contacts){
      const q=b.sample;
      if(q.seen==null||q.ms!=null)continue;
      q.ms=Math.round((time-q.seen)*1000);
      q.direct=g.stats.shots===q.fireStart&&q.adjust<=.25;
    }
    return;
  }
  if(g.practice!==1)return;
  // A follow-up can finish a wounded target. Grade once per strafe, even
  // when recoil resets between taps. A new reversal gets a fresh grade.
  const hit=contacts.length>0;
  const opening=!d.opener||(a?.opposite&&!a.scored)||(first&&(!ok||!d.opener.stopHit||a&&!a.scored));
  if(opening){
    shot.stopError=stopFault(g,first,ok,recover,time);
    shot.stopHit=!shot.stopError&&hit;
    d.opener=shot;d.passed=!g.burst&&shot.stopHit;
    d.burstHits=d.burstShots=0;d.burstUntil=-1;
    d.miss=shot.stopError;d.until=time+.89;
    g.lastBrake=shot;g.stopFeedback='';
    if(a?.lateral&&!a.scored&&shot.stopError&&a.reached&&(time-a.ready<=.10000001))a.rejected=shot.stopError;
  }else{
    shot.followUp=true;
    shot.stopError=d.opener.stopError;
    shot.openingOffset=d.opener.offset;
    if(shot.stopError)d.until=time+.89;
  }
  if(!g.burst||shot.stopError||d.passed)return;
  if(opening||(!first&&time<=d.burstUntil+1e-9&&d.burstShots<6)){
    d.burstShots++;d.burstUntil=time+.13;
    if(hit&&ok&&!recover){
      d.burstHits++;
      // A qualifying lethal headshot ends the string before three hits.
      d.passed=d.burstHits>=3;
      shot.burstHead=contacts[0].zone==='head';
    }
    if(d.burstShots<6||d.passed)return;
  }
  d.miss='连射不足三次命中 · 重新横拉';d.until=time+.65;
}
// Shared by the DOM and Metal HUD. The low-health countdown has no
// drill object, and temporary strafe feedback must expire even in a duel.
export function needsDrillHUD(g){
  return !!(g.duel||g.drill||g.retrying||g.checkpoint||
    (g.duelType===1&&g.freeze)||(g.stopFeedback&&g.clock<g.feedbackUntil));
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
  if(g.practice===1){
    if(g.clock<d.damageUntil){
      const progress=g.burst&&d.burstShots&&!d.passed?' · 连射 '+d.burstHits+'/3':'';
      return '伤害 '+d.damage+' · 剩余 '+g.bots[0].hp+' HP'+progress;
    }
    if(g.clock<d.until&&d.miss)return d.miss;
  }
  if(g.stopFeedback&&g.clock<g.feedbackUntil&&(!d||g.practice===1)&&!(g.burst&&g.clock<=d.burstUntil))return g.stopFeedback;
  if(!d)return g.retrying&&g.freeze?'死亡重练  ·  不计战绩':g.freeze&&g.checkpoint?'B  重练上次死亡':'';
  if(g.practice===1&&d.passed)return '已达标 · 继续完成击杀';
  if(g.burst)return g.clock<=d.burstUntil?'急停连射 · '+d.burstShots+' / 6 发 · 命中 '+d.burstHits+' / 3':'急停 · 六发内命中三枪或爆头击杀';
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

// Keep 22 snapshots at 10 Hz, including PRNG positions. Reuse the ring
// slots, but never share mutable state between snapshots or with live play.
const fields=['woundStart','metrics','strafe','lastTurn','pendingStop','feedbackUntil','stopFeedback','clock','player','bots','duel','lanes','contacts','origin','stats','lastKill','lastShot','lastBrake','attempt','pierce','lastNoise','noiseTime','quietShot','peekX','peekZ','roundSeed','central','skipStart','startIndex'];
const streams=['rng','botRandom','aiRandom','peekRandom'];
// Follow shared references once per checkpoint. The live AI can use the
// same point as its memory, navigation goal and final waypoint. A shot can
// likewise belong to a brake attempt and a contact at the same time.
function copy(v,seen){
  if(!v||typeof v!=='object')return v;
  const prior=seen.get(v);
  if(prior)return prior;
  if(Array.isArray(v)){
    const items=new Array(v.length);
    seen.set(v,items);
    for(let i=0;i<v.length;i++)items[i]=copy(v[i],seen);
    return items;
  }
  const out={...v};
  seen.set(v,out);
  for(const k in v){
    const value=v[k];
    if(value&&typeof value==='object')out[k]=copy(value,seen);
  }
  return out;
}
export class History{
  constructor(){this.pool=[];this.start()}
  start(){this.n=0;this.at=0}
  take(g){
    const slot=this.pool[this.n++%22]??={};
    const seen=new Map();
    for(const k of fields)slot[k]=copy(g[k],seen);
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
    return copy(best,new Map());
  }
  restore(g,s){
    const seen=new Map();
    for(const k of fields)g[k]=copy(s[k],seen);
    for(const k of streams)g[k]=randomStream(s[k]);
    // An automatic advanced-flash round can have a different roster.
    // Restore the count before Match.rewind emits the HUD reset.
    g.count=g.bots.length;
    g.actors=[g.player,...g.bots];
    // The death screen and the next automatic countdown refer to
    // the abandoned round. Neither belongs to the restored actors.
    g.lastEnemy=null;g.previousRound=null;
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
