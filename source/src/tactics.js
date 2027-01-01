import {rangeTitle} from './plan.js';
import {angle,canSee,dist,searchSpots,isFree,R} from './arena.js';
import {person,STEP,move,speed,brake,updateGun,fire,traceBullet,damage,eye} from './physics.js';
import {guardSight} from './course.js';

export function specialStart(g,rng){
  g.woundStart=null;
  if(g.duelType!==1)return;
  const p=g.player;
  g.count=1+Math.floor(rng()*3);
  // A point-blank armored AK abdomen hit deals up to 34 HP.
  // Keep the same single RNG draw so the rest of a seeded setup is stable.
  p.hp=35+Math.floor(rng()*6);
  p.mag=g.primary==='ak'?4+Math.floor(rng()*11):1+Math.floor(rng()*4);
  p.reserve=1;p.holster[p.secondary].reserve=0;
  g.woundStart={hp:p.hp,mag:p.mag,count:g.count};
}
export function replenish(g,b){
  const p=g.player,rows=searchSpots,offset=Math.floor(g.aiRandom()*rows.length);
  let best,score=-Infinity;
  for(let i=0;i<rows.length;i++){
    const [x,z]=rows[(i+offset)%rows.length],q={x,z},d=dist(q,p);
    // The two home corners and their outside passages are never spawn
    // points, even after the player has crossed the middle of the room.
    if(z>9.5&&Math.abs(x)>6.7)continue;
    if(d<7||!isFree(x,z,R)||g.bots.some(a=>a.hp&&dist(a,q)<1.6))continue;
    const val=(canSee(p,eye(p),q,1.63)?0:50)+g.aiRandom()*6-Math.abs(d-13);
    if(val>score){best=q;score=val}
  }
  if(!best)return;
  const next=g.makeGuard(best,0,1,b.id-1);
  // Keep identifiers stable for the feed, but distinguish separate
  // lives when seeking a replay that straddles a respawn.
  next.name=b.name;next.life=(b.life||0)+1;
  next.ai.wake=g.clock+.32;next.ai.route=[{x:p.x,z:p.z}];
  for(const key of Object.keys(b))if(!(key in next))delete b[key];
  Object.assign(b,next,{fixed:false,yaw:angle(best,p)});
  g.contacts[b.id]=null;
}
export function startTactics(g,rng,s,guard){
  const p=g.player,d=g.drill;
  p.x=s*9.65;p.z=15.55;
  if(g.practice===9){
    guard(4.54+rng()*.35,5+rng()*.8);
    if(g.count===2)guard(9.85+rng()*.3,rng()*2);
    else guard(10.15+rng()*.18,2+rng()*.56);
    // Ordered by the tangent at the home corner. Each line has its own
    // interval in which it is exposed before the next one.
    for(const [x,z] of [[6.27,3.1],[9.23,-1.1],[8.37,-6.1]].slice(0,g.count-2)){
      guard(x+(rng()-.5)*.14,z+rng()*.35);
    }
    d.isolatedKills=0;
  }else if(g.practice===10){
    const b=guard(5+rng()*2.3,-1+rng()*4);
    for(const [x,z] of [[9.65,1.5],[4.8,-7.9],[8.03,-4.95],[6.3,5.2]].slice(0,g.count-1)){
      guard(x+(rng()-.5)*.32,z+rng()*.41);
    }
    const a=g.ally=person(g.count+1,'ACE',s*8.98,14.78,0);
    Object.assign(a,{hp:50,friend:true,half:s,fixed:true,yaw:angle(a,b)});
    d.go=.35+rng()*.3;d.fired=0;
  }else if(g.practice===11){
    p.x=s*6.58;p.z=5.1;
    const outer=rng()<.5,dir=outer?-1:1,z=outer?-15.1:-9.95;
    let lo=outer?10.95:1,hi=outer?5:6;
    for(let i=0;i<16;i++){
      const x=(lo+hi)/2;
      if(canSee(p,eye(p),{x:s*x,z},1.63))hi=x;else lo=x;
    }
    const b=guard(hi-dir*1.5,z);
    b.peeking=true;
    d.cue={dir:s*dir,edge:hi*s,style:Math.floor(rng()*4),at:.3+rng()*.85,phase:0};
    d.where=s*dir>0?'左':'右';
  }else{
    Object.assign(p,{x:0,z:10.97,half:0});
    for(const q of g.layout){
      const b=guard(q.x*s,q.z);
      Object.assign(b,{half:0,yaw:q.yaw*Math.PI/180,duck:+q.duck,lowHold:q.duck,hidden:q.delay>0});
    }
  }
  g.origin={x:p.x,z:p.z};
}
// Horizontal sprint, counter-strafe and hold. All sound comes from the
// moving actor, including the retreat. No footsteps during the slow exit.
function advance(g,a,x,walk=false){
  const delta=x-a.x;
  const dx=Math.abs(delta)<.02+.236*(speed(a)/215)**2?brake(a)[0]:Math.sign(delta);
  move(a,dx,0,walk,false,false,STEP,g.movementEvent);
  return Math.abs(delta)<.08&&speed(a)<1;
}
function coverFire(g,a,b,d){
  if(d.fired>=2||a.cool>0||g.clock<d.allyAt+.37)return;
  a.pitch=Math.atan2(eye(b)-eye(a)-.36,dist(a,b));
  const ray=fire(a,g.botRandom);
  if(!ray)return;
  d.fired++;
  const {contacts,end,marks}=traceBullet(ray,[b],'ak',true);
  // Cover fire can wound but never complete the player's assignment.
  const hit=contacts[0];
  const dealt=hit&&(!g.headOnly||hit.zone==='head')?Math.min(b.hp-1,hit.penetratedDamage??damage(hit.zone,hit.t,true,'ak')):0;
  if(dealt){b.hp-=dealt;b.hurt=1}
  g.emit('shot',a,{...(hit||end),end,marks},ray,dealt);
}
export function tickTactics(g){
  const d=g.drill,t=g.clock,p=g.player,b=g.bots[0];
  if(g.practice===12){
    d.blocked=false;
    for(const foe of g.bots){
      if(!foe.hidden||t<g.layout[foe.id-1].delay)continue;
      if(dist(foe,p)>2*R)foe.hidden=false;
      else d.blocked=true;
    }
  }else if(g.practice===10){
    const a=g.ally;
    if(a.hp){
      updateGun(a,STEP);
      if(t>=d.go&&!d.ready)d.ready=advance(g,a,d.side*7.12);
      // Cache sight per guard. A guard behind cover cannot target the
      // ally simply because a different guard has spotted them.
      let target=null;
      for(const foe of g.bots){
        foe.allyVisible=!!foe.hp&&guardSight(a,foe);
        if(foe.allyVisible&&!target)target=foe;
      }
      d.allyVisible=!!target;
      if(target){
        a.yaw=angle(a,target);d.allyAt??=t;
        if(d.ready)coverFire(g,a,target,d);
      }
    }else a.dead+=STEP;
    if(d.join==null&&g.bots.some(foe=>foe.hp&&guardSight(p,foe))){
      d.join=t;d.spacing=dist(p,a);d.early=d.allyAt==null;
    }
  }else if(g.practice===11&&b.peeking){
    const r=d.cue;
    if(t<r.at)return;
    if(!r.sounded){g.emit('step',b);r.sounded=true}
    const offset=r.style===0||r.phase===2?1.72:r.phase===1?-1.38:-.42;
    if(advance(g,b,r.edge+r.dir*offset,r.style===2&&r.phase===2)){
      if(r.phase===2||!r.style)b.peeking=false;
      else if(r.style===3&&!r.phase)r.phase=1;
      else{r.phase=2;r.at=t+(r.style===1?.52:.18)}
    }
    b.yaw=angle(b,p);
    if(d.predicted==null&&guardSight(p,b)){
      d.predicted=Math.sin(p.yaw)*r.dir<-.035&&Math.cos(p.yaw)>.5;d.appear=t;
    }
  }
}
// Physics advances in milliseconds. Compare the same integer printed
// by the result view instead of summing binary fractions at the cutoff.
const overSliceLimit=d=>Math.round(d.overlap*1000)>60;
export const cleanSlice=d=>!!d.isolated&&!overSliceLimit(d);
export function sliceTip(d){
  if(overSliceLimit(d))return '双线暴露超过 60 ms，缩小横拉幅度';
  if(d.firstKill==null)return '先借角箱挡住一侧，单独处理第一人';
  if(!d.isolated)return (d.failedAt>1?'第 '+d.failedAt+' 杀':'首杀')+'没有隔开枪线，贴近箱边再拉';
  return '逐条清线，避免同时露给多人';
}
export function tacticHint(g){
  const d=g.drill;
  if(g.practice===9)return d.firstKill!=null?'继续切线  ·  剩余 '+(g.count-g.stats.kills)+' 人':(d.side>0?'A 左拉':'D 右拉')+'  ·  只露一条线';
  if(g.practice===10)return d.early?'出角过早  ·  Y 重练':!g.ally.hp?'队友倒地  ·  立即补枪':d.allyAt==null?'等蓝方先出角':'跟进  ·  协同击杀';
  if(g.practice===11)return '听脚步  ·  预架出角方向';
  if(d.blocked)return '让开出场位置';
  return rangeTitle(g)+'  ·  剩余 '+(g.count-g.stats.kills)+' 人';
}
export function tacticNotes(g){
  const d=g.drill,ms=v=>Math.round(v*1000)+' ms',lines=[];
  if(g.practice===9){
    const status=g.win?'成功切割':cleanSlice(d)?(g.count===2?'第二人未清':'还有敌人未清'):'未能切割';
    lines.push('双线暴露 '+ms(d.overlap)+'  ·  '+status,g.count>2?'单独清除 '+d.isolatedKills+' / '+g.count+' 人'+(g.win?'':'  ·  '+sliceTip(d)):g.win?'两条枪线已清除':sliceTip(d));
  }
  if(g.practice===10){
    lines.push((d.early?'出角过早':d.join==null?'未跟进':'跟进距离 '+d.spacing.toFixed(1)+' m')+(!d.early&&d.join!=null&&d.allyAt!=null?'  ·  间隔 '+ms(d.join-d.allyAt):''));
    lines.push(d.early?'等待队友先接敌':d.join==null?'先跟进到队友的枪线':d.tradeMS!=null?'队友倒地至补枪 '+d.tradeMS+' ms':d.allyDown!=null?'队友倒地  ·  未补枪':d.firstKill!=null&&!d.early?'协同击杀':'让蓝方先接敌，再跟进');
  }
  if(g.practice===11)lines.push(d.where+'侧  ·  '+['跑动','急停再拉','静步出角','假回头'][d.cue.style]+'  ·  '+(d.predicted==null?'未出角':d.predicted?'预架方向正确':'未预架对应方向'));
  if(g.practice===12)lines.push(rangeTitle(g)+'  ·  清除 '+g.stats.kills+' / '+g.count);
  if(g.death)lines.push(g.death.enemy+'  ·  '+g.death.reason);
  return lines;
}
