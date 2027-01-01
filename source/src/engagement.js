import {startTactics,tickTactics,tacticHint,tacticNotes} from './tactics.js';
// The drills share the real warehouse, damage and stationary guard AI.
// Position randomness belongs to the round seed, never to the gun RNG.
import {angle,canSee,movingSight,wrap} from './arena.js';
import {STEP,eye,brake,move,speed,aimError} from './physics.js';
import {guardSight} from './course.js';

const ms=t=>Math.round(1000*t);
const styles=['小拉','大拉','蹲拉','骗枪'];
export const engagementMode=['hold','antiTrade','double','slice','support','sound','custom'];
// Locate the tangent to the tilted far crate from the actual starting lane.
function edgeAt(p,s,z){
  let lo=1.2,hi=6;
  for(let i=0;i<16;i++){
    const x=(lo+hi)*.5;
    if(canSee(p,eye(p),{x:s*x,z},1.63))hi=x;else lo=x;
  }
  return hi;
}
export function startEngagement(g,rng,s){
  const kind=g.practice,p=g.player,hold=kind===6;
  Object.assign(p,{x:s*(hold?6.2:9.15),z:hold?9.4:14.8,yaw:0,pitch:0,half:s});
  g.origin={x:p.x,z:p.z};
  const d=g.drill={side:s,shots:0,overlap:0,coverTime:0,covered:false,order:[]};
  function guard(x,z){
    const b=g.makeGuard({x:s*x,z},s,1,g.bots.length);
    b.yaw=angle(b,p);b.vision={};g.bots.push(b);
    return b;
  }
  if(kind>=9)return startTactics(g,rng,s,guard);
  if(kind===8){
    // Distinct firing lines. Neither guard depends on the other being killed.
    const near=.8+rng()*3.8,far=-6.8+rng()*4.5,swap=rng()<.5;
    guard(4.52+rng()*1.02,swap?far:near);
    // Keep the near outer guard close enough to the corner tangent to
    // avoid a long one-on-one interval before the second line opens.
    guard(swap?8.75+rng()*.68:9.22+rng()*.86,swap?near-1.65:far);
    if(g.count===3)guard(6.68+rng()*.37,-9.4+rng()*1.35);
    return;
  }
  if(!hold)guard(5.35+rng()*2.35,-1+rng()*5);
  const z=-9.6-rng()*.96;
  // For a trade the user is still behind the near crate at reset.
  const edge=edgeAt(hold?p:{...p,x:s*7.3},s,z);
  const style=hold?Math.floor(rng()*4):1;
  const b=guard(edge-(hold?.97:.62),z);
  b.hidden=!hold;b.peeking=true;
  if(hold)p.yaw=angle(p,{x:s*(edge+.48),z});
  d.delay=hold?.35+rng()*.94:.14+rng()*.55;
  d.runner={i:b.id-1,edge,style,phase:style===3?'bait':'out',at:hold?d.delay:null,
    target:edge+(style===0?.54:style===2?1.16:1.83+rng()*.84)};
  if(!hold){
    d.repeeks=[d.runner];d.coveredCount=0;d.coverChecks=0;
    for(let i=2;i<g.count;i++){
      const z=-9.6-rng()*.96;
      const edge=edgeAt({...p,x:s*7.3},s,z);
      const next=guard(edge-.62,z);
      next.hidden=true;next.peeking=true;
      d.repeeks.push({i,edge,style:1,phase:'out',at:null,target:edge+1.24+2.04*rng(),delay:.22+rng()*.49});
    }
  }
}
function runPeek(g,r,b){
  const d=g.drill,t=g.clock,s=d.side;
  if(r.at==null||t<r.at||!b.hp||!b.peeking)return;
  b.hidden=false;
  const pos=s*b.x,back=r.phase==='back',bait=r.phase==='bait';
  const target=back?r.edge-.82:bait?r.edge+.08:r.target;
  const duck=r.style===2&&pos>=r.edge-.12;
  const delta=(target-pos)*(back?-1:1);
  if(delta<=.02+.236*(speed(b)/215)**2)r.braking=true;
  const dx=r.braking?brake(b)[0]:s*(back?-1:1);
  move(b,dx,0,false,duck,false,STEP,g.movementEvent);
  b.yaw=angle(b,g.player);
  if(r.braking&&speed(b)<.01){
    r.braking=false;
    if(bait)r.phase='back';
    else if(back){r.phase='out';r.at=t+.21}
    else{b.peeking=false;b.lowHold=duck}
  }
}
// First sight uses eye-to-head rays at centre and both edges of the head.
// The player projection includes zoom / stretch. A bot's decision delay is
// intentionally independent of this measurement. Reuse stationary rays.
const oppositeRays=new WeakMap();
function edgeMask(from,fy,to,ty,sample){
  const a=angle(from,to),dx=Math.cos(a)*.145,dz=Math.sin(a)*.145;
  if(sample){sample.dx=dx;sample.dz=dz}
  const q=from.edgeProbe??={};
  q.x=to.x+dx;q.z=to.z+dz;
  // Keep the two edges independent even when a single tick crosses the
  // cover. Each direction has a stable per-target key for movingSight.
  const key=sample||q;
  let mask=movingSight(from,fy,q,ty,key)?1:0;
  if(mask&&!sample)return mask;
  q.x=to.x-dx;q.z=to.z-dz;
  let other=oppositeRays.get(key);
  if(!other){other={};oppositeRays.set(key,other)}
  if(movingSight(from,fy,q,ty,other))mask|=2;
  return mask;
}
// Use the same head silhouette for the first-sight timestamp and
// for the total duration of a second line. A visible ear still counts.
function exposedTo(p,b,open=guardSight(p,b)){
  if(open)return true;
  const v=b.edgeSight??={},q=b.sightRay;
  if(v.x!==q.x||v.y!==q.y||v.z!==q.z||v.bx!==q.bx||v.by!==q.by||v.bz!==q.bz){
    v.x=q.x;v.y=q.y;v.z=q.z;v.bx=q.bx;v.by=q.by;v.bz=q.bz;
    v.open=!!edgeMask(b,q.by,p,q.y);
  }
  return v.open;
}
export function sampleVision(g,b){
  if(!b.hp||b.hidden||g.ended||g.freeze)return;
  const v=b.vision,p=g.player;
  if(!v||v.you!=null&&v.them!=null)return;
  const open=guardSight(p,b),q=b.sightRay;
  if(v.x!==q.x||v.y!==q.y||v.z!==q.z||v.bx!==q.bx||v.by!==q.by||v.bz!==q.bz){
    v.x=q.x;v.y=q.y;v.z=q.z;v.bx=q.bx;v.by=q.by;v.bz=q.bz;
    v.edges=null;
    if(v.them==null)v.reverse=exposedTo(p,b,open);
  }
  if(v.you==null){
    // A visible edge must also be inside the very same projection.
    let seen=open&&g.inView(b);
    if(!seen){
      const mask=v.edges??=edgeMask(p,q.y,b,q.by,v);
      seen=((mask&1)&&g.inView(b,v.dx,v.dz))||((mask&2)&&g.inView(b,-v.dx,-v.dz));
    }
    if(seen){
      v.you=g.clock;
      // A mouse packet and the lethal shot may precede the next physics tick.
      if(g.practice===6)g.drill.entry=aimError(p,b);
    }
  }
  if(v.them==null&&v.reverse&&Math.abs(wrap(angle(b,p)-b.yaw))<1.71)v.them=g.clock;
}
export function visionText(b){
  const v=b.vision;
  if(v.you==null)return v.them==null?'尚未接敌':'你未看见对手';
  if(v.them==null)return '对手未看见你';
  const dt=ms(v.them-v.you);
  return dt===0?'同时发现':(dt>0?'你先看见 ':'对手先看见 ')+Math.abs(dt)+' ms';
}
export function updateEngagement(g){
  const d=g.drill,r=d.runner,p=g.player;
  if(r){
    const b=g.bots[r.i];
    runPeek(g,r,b);
  }
  if(g.practice>=9)tickTactics(g);
  let exposed=0;
  for(const b of g.bots){
    if(!b.hp||b.hidden)continue;
    sampleVision(g,b);
    if(g.practice===9?exposedTo(p,b):guardSight(p,b)){
      exposed++;
      if(b.peeking||g.ally)g.observe(b);
    }
  }
  if(exposed>=2)d.overlap+=STEP;
  if(g.practice===7&&d.firstKill!=null&&!d.covered){
    const b=g.bots[r.i];
    // Seeing the player on this tick ends the cover window before scoring.
    if(b.vision.them!=null)return;
    const q=d.line??={x:r.target*d.side,z:b.z};
    const py=eye(p),by=eye(b);
    if(q.px!==p.x||q.pz!==p.z||q.py!==py||q.by!==by){
      q.px=p.x;q.pz=p.z;q.py=py;q.by=by;
      q.open=movingSight(q,by,p,py)||!!edgeMask(q,by,p,py);
    }
    d.coverTime=q.open?0:d.coverTime+STEP;
    if(d.coverTime+1e-9>=.04){d.covered=true;d.coveredCount++}
  }
}
export function engagementShot(g,hits,time,scoped){
  const d=g.drill;
  d.shots++;
  if(!d.opening){
    const hit=hits[0]?.target;
    let b=hit,err;
    if(!b)for(const foe of g.bots){
      if(foe.hidden||!foe.hp)continue;
      const e=aimError(g.player,foe,scoped);
      if(!b||Math.abs(e.x)<Math.abs(err.x)){b=foe;err=e}
    }
    if(b)d.opening={id:b.id,time,hit:!!hit,error:err||aimError(g.player,b,scoped),
      bait:g.practice===6&&d.runner.style===3&&d.runner.phase!=='out'};
  }
  if(g.practice===8&&d.firstKill!=null&&d.switchHit==null){
    d.switchHit=hits.some(h=>h.target.id!==d.order[0]);
  }
  if(d.firstKill!=null&&hits.length&&d.transfer==null){
    d.transfer=ms(time-d.firstKill);
    const b=hits[0].target;
    if(b.vision.you!=null)d.secondReaction=ms(time-Math.max(d.firstKill,b.vision.you));
  }
}
export function engagementDown(g,b,time){
  const d=g.drill;
  d.order.push(b.id);
  if(g.practice===7&&d.order.length<g.count){
    d.runner=d.repeeks[d.order.length-1];
    d.runner.at=time+(d.runner.delay??d.delay);
    d.covered=false;d.coverTime=0;d.line=null;d.coverChecks++;
  }
  if(g.practice===9){
    const alone=exposedTo(g.player,b)&&!g.bots.some(other=>other.hp&&other!==b&&exposedTo(g.player,other));
    if(alone)d.isolatedKills++;
    else d.failedAt??=d.order.length;
    d.isolated=(d.isolated??true)&&alone;
  }
  if(g.practice===10&&d.tradeMS==null&&d.allyDown!=null&&d.join!=null&&!d.early)d.tradeMS=ms(time-d.allyDown);
  // A follow-up shot can drop both remaining opponents in a triple.
  // Preserve a genuine first transfer, but never time the same ray twice.
  if(d.firstKill==null)d.firstKill=time;
  else if(d.shots===d.lastKillShot)d.collateral=true;
  else if(d.transfer==null)d.transfer=ms(time-d.firstKill);
  d.lastKillShot=d.shots;
}
export function engagementHint(g){
  if(g.noGuide)return '';
  if(g.practice>=9)return tacticHint(g);
  const d=g.drill;
  if(g.practice===6)return g.freeze||g.clock<d.runner.at?'架住箱边  ·  留出横拉距离':'';
  if(d.firstKill!=null){
    if(g.practice===8)return '转火  ·  剩余 '+(g.count-g.stats.kills)+' 人';
    const v=g.bots[d.runner.i].vision;
    if(v.you!=null||v.them!=null)return '';
    return d.covered?'已回掩体  ·  再次出角':'回掩体  ·  防补枪';
  }
  if(g.bots.some(b=>b.vision.them!=null))return '';
  return (d.side>0?'A 左拉':'D 右拉')+(g.practice===8?(g.count===3?'  ·  三架  ·  连续定位':'  ·  双架  ·  连续定位'):'  ·  击杀后回掩体');
}
export function engagementNotes(g){
  if(g.practice>=9)return tacticNotes(g);
  const d=g.drill,a=d.opening,b=g.bots[0],lines=[];
  const lead=(foe,i)=>(g.practice===8?['内侧','外侧','中路'][i]:foe.name)+'  '+visionText(foe);
  const open='首发 '+(!a?'未开火':a.hit?'命中':'未命中');
  const took=t=>t==null?'—':t+' ms';
  if(g.practice===6){
    const e=a?.error,x=e?.x*d.side;
    lines.push(styles[d.runner.style]+'  ·  '+open+'  ·  '+visionText(b));
    if(d.entry)lines.push('初见预留 '+(d.entry.x*d.side).toFixed(1)+' cm'+(e?'  /  首发水平偏差 '+Math.abs(x).toFixed(1)+' cm':''));
    lines.push(!a?'留意对手的横拉距离':a.time<(b.vision.you??Infinity)?'预开枪':a.bait&&!a.hit?'骗枪  ·  等对手再拉':Math.abs(x)>15?(x>0?'架得太宽  ·  靠近箱边':'架得太近  ·  多留横拉距离'):Math.abs(e.y)>15?(e.y>0?'准星偏高':'准星偏低'):'首发接近头线');
  }else{
    lines.push(open+'  ·  '+(g.practice===7?'补枪出现至命中 '+took(d.secondReaction):d.collateral&&d.transfer==null?(d.order.length===3?'一枪三杀':'一枪双杀')+'  ·  不计转火':'首杀至转火命中 '+took(d.transfer)));
    if(g.count<=2)lines.push(g.bots.map(lead).join('  /  '));
    else if(g.practice===7)lines.push('回掩体 '+d.coveredCount+' / '+d.coverChecks+' 次  ·  击杀 '+g.stats.kills+' / '+g.count);
    else lines.push('三架  ·  击杀 '+g.stats.kills+' / 3'+(d.collateral&&d.transfer!=null?'  ·  一枪双杀':''));
    if(g.practice===7){
      const gap=g.bots[1].vision.you;
      if(g.count===2)lines.push(d.firstKill==null?'先完成首杀':(d.covered?'已回掩体':'未回掩体')+'  ·  首杀至接敌 '+took(gap==null?null:ms(gap-d.firstKill)));
    }else{
      const order=d.order.map(id=>['内侧','外侧','中路'][id-1]).join(' → ');
      lines.push('同时暴露 '+ms(d.overlap)+' ms'+(order?'  ·  击杀 '+order:''));
      if(a){
        const v=g.bots[a.id-1].vision.you;
        const first=v==null||a.time<v?'预开枪':a.time===v?'同刻开火':'初见至首发 '+took(ms(a.time-v));
        lines.push(first+(d.switchHit!=null?'  ·  转火第一枪 '+(d.switchHit?'命中':'未命中'):''));
      }
    }
  }
  if(g.death)lines.push(g.death.enemy+'  ·  '+g.death.reason);
  return lines;
}
