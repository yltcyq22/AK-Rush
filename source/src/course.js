import {R,X,Z,cover,isFree,dist,canSee} from './arena.js';
import {speed,steady,eye} from './physics.js';

// Fold the return leg onto the outbound one for rules and distance checks.
// A sector is a continuous walkable area, not a list of preferred angles.

const areas=['出生箱外沿','近箱侧口','中间横缝','对面出生区'];
const areaName=i=>i===7?'己方出生区':areas[i%4];
export const sectionName=i=>(i<4?'去程':'回程')+'第 '+(i%4+1)+' 段 · '+areaName(i);
const endZ=10.9728;
const mark=(side,leg,x,z)=>({x:side*x,z:leg*z});
const spawnX=1.6;

const entryRadius=.95,exitRadius=1.22;
// Both legs start behind a box. Cover the entire handover circle (not
// just the nominal spawn) and the sides of the guard, not just its eye.
const approaches=Array.from({length:12},(_,i)=>{
  const a=i*Math.PI/6;
  return {x:1.15*Math.cos(a),z:1.15*Math.sin(a)};
});
function protectedEntry(origin,q){
  for(const delta of approaches){
    const p={x:origin.x+delta.x,z:origin.z+delta.z};
    for(const x of [-.27,.27])for(const z of [-.27,.27]){
      if(canSee(p,1.63,{x:q.x+x,z:q.z+z},1.63))return false;
    }
  }
  return true;
}
// Every guard must be reachable by a shot from the same half of the map.
// The centre seam contains floor pockets that a body cannot enter.
function accessible(q,side){
  for(const z of [q.z,0,4.4,-4.4,endZ,-endZ,15,-15]){
    for(const x of [6.35,10,3.8]){
      const v={x:x*side,z};
      if(isFree(v.x,v.z,R)&&canSee(v,1.63,q,1.63)&&dist(v,q)>1.2)return true;
    }
  }
  return false;
}
// Work in coordinates relative to the start of this leg. A returning
// player faces the opposite way, so the same restrictions apply to both.
export function layout(rng,side,leg,n){
  const origin=mark(side,leg,spawnX,endZ),marks=[];
  const valid=q=>q.z*leg<endZ-entryRadius-R && q.x*side>=R &&
    dist(origin,q)>=7 && isFree(q.x,q.z,R) &&
    marks.every(m=>dist(q,m)>=1.85) &&
    !canSee(origin,1.63,q,1.63) && protectedEntry(origin,q) && accessible(q,side);
  // All skill levels sample the same continuous floor, without quotas.
  // Mirror only the draw space. Test against the actual asymmetric hulls.
  const far=-Z+R,near=endZ-entryRadius-R;
  const take=(u,v)=>{
    const q=mark(side,leg,R+(X-2*R)*u,far+(near-far)*v);
    if(valid(q))marks.push({...q,kind:'free'});
  };
  for(let i=0;i<512&&marks.length<n;i++)take(rng(),rng());
  // Bounded deterministic recovery even with a pathological RNG.
  if(marks.length<n){
    for(let i=0;i<2048&&marks.length<n;i++)take((i*.61803398875)%1,(i*.41421356237)%1);
  }
  if(marks.length!==n)throw Error('Insufficient safe guard locations');
  return marks;
}
export function startCourse(g,rng){
  const d=g.drill,p=g.player;
  d.home=d.side;d.rounds=[];d.path=[];d.total=2*g.count;

  let leg=1;
  if(g.segment){
    const saved=g.segment;g.segment=null;g.retrying=d.single=true;
    d.home=saved.home;d.spots=saved.spots;leg=saved.leg;d.total=g.count;
  }else d.spots=[...layout(rng,d.home,1,g.count),...layout(rng,-d.home,-1,g.count)];
  Object.assign(p,{...mark(d.home*leg,leg,spawnX,endZ),yaw:leg===1?0:Math.PI,pitch:0});
  g.origin={x:p.x,z:p.z};
  // Create both teams once. The divider isolates the unused side from
  // drawing, bullet traces, damage, collisions, and the replay ring.
  g.guards=[1,-1].map(l=>{
    const start=l===1?0:g.count,side=d.home*l;
    return d.spots.slice(start,start+g.count).map((q,i)=>g.makeGuard(q,side,l,i));
  });
  enter(g,leg);
}
function enter(g,leg){
  const d=g.drill,p=g.player;
  d.side=d.home*leg;d.leg=leg;p.half=d.side;
  g.bots=g.guards[leg===1?0:1];g.actors=[p,...g.bots];
  Object.assign(d,{exit:mark(d.side,leg,6.35,-endZ),turn:false,left:g.count,
    area:areaName(leg===1?0:4),zone:0,note:null,fault:null,threats:0,damage:[],phaseStart:g.clock});
  if(leg===-1&&g.input){
    // Keep locomotion and gun state, drop an old mouse press and the
    // previous leg's transient aim feedback and trigger timestamp.
    g.input.shoot=g.input.tap=false;g.input.pressedAt=null;
    g.lastShot=null;g.attempt=g.pendingStop=null;g.stopFeedback='';
  }
  g.contacts=[];g.tape.reset();g.lastEnemy=g.lastBrake=g.pierce=null;
  g.lastNoise=null;g.noiseTime=-10;g.quietShot=null;
}
const legName=d=>d.leg===1?'去程':'回程';
function note(g,code,reason,tip){
  const d=g.drill,p=g.player;
  if(g.ended||!d.left)return;
  if(d.note?.code===code&&g.clock-d.note.time<.075)return;
  d.note={code,reason,tip,x:p.x,z:p.z,v:Math.round(speed(p)),duck:p.duck>.5,time:g.clock};
}
// No geometry moves in the course. Reuse the eye ray between the AI,
// first-sight scoring and review until either endpoint actually changes.
export function guardSight(p,b){
  const q=b.sightRay??={},py=eye(p),by=eye(b);
  if(q.x!==p.x||q.y!==py||q.z!==p.z||q.bx!==b.x||q.by!==by||q.bz!==b.z){
    q.x=p.x;q.y=py;q.z=p.z;q.bx=b.x;q.by=by;q.bz=b.z;
    q.open=canSee(b,by,p,py);
  }
  return q.open;
}
export function courseFire(g){
  const d=g.drill;
  if(d.turn||!d.left)return false;
  if(!g.player.ground)note(g,'jump','空中开火','先落地，等精度恢复再开枪');
  else if(!steady(g.player))note(g,'moving','移动中开枪','先松方向键或反向急停，停稳再开火');
  return true;
}
export function guardDown(g,b){
  const d=g.drill;
  d.rounds.push({...b.sample,area:d.area,leg:d.leg,name:b.name});
  d.left--;d.note=null;
  if(!d.left){g.input.shoot=g.input.tap=false;g.input.pressedAt=null}
}
export function courseDamage(g,b,hit,amount){
  const d=g.drill;
  d.damage.push({name:b.name,time:g.clock,amount,zone:hit.zone,air:!g.player.ground});
  if(d.damage.length>16)d.damage.shift();
}
export function reviewCourseDeath(g){
  const d=g.drill,p=g.player,death=g.death;
  const open=g.bots.filter(b=>!b.hidden&&b.hp>0&&guardSight(p,b));
  d.threats=open.length;
  const recent=d.damage.filter(h=>g.clock-h.time<=2);
  death.attackers=new Set(recent.map(h=>h.name)).size;
  death.final=recent.at(-1)?.amount;
  // A harmless jump, a previous kill or an old error is not a cause of death.
  d.fault=d.note&&g.clock-d.note.time<1.25?d.note:null;
  // After full landing recovery, credit a previous jump only if the
  // player actually took damage in that jump. Keep subsequent duels separate.
  if(d.fault?.code==='jump'&&p.ground&&!p.land&&!recent.some(h=>h.air&&h.time>=d.takeoff)){
    d.fault=null;d.note=null;
  }
  if(!d.fault&&d.threats>1)note(g,'cross','同时暴露在多条枪线','贴回箱边，小步横拉，每次只露给一人');
  if(d.threats>1&&!d.fault)d.fault=d.note;
  d.path.push({x:p.x,z:p.z});
}
export function updateCourse(g){
  const d=g.drill,p=g.player;
  if(g.clock>=(d.traceAt||0)){
    if(d.path.length>=280)d.path.shift();
    d.path.push({x:p.x,z:p.z});d.traceAt=g.clock+.06;
  }
  if(d.turn){
    if(p.z> -9.45){p.z=-9.45;p.vz=Math.min(0,p.vz)}
    if(dist(p,d.exit)<entryRadius&&p.ground)enter(g,-1);
    return;
  }
  const v=p.z*d.leg;
  d.zone=v>5?0:v>0?1:v>-5?2:3;
  d.area=areaName((d.leg===1?0:4)+d.zone);
  if(d.left){
    if(!p.ground){
      if(!d.airborne)d.takeoff=g.clock;
      if(g.bots.some(b=>!b.hidden&&b.hp&&guardSight(p,b)))note(g,'jump','跳起暴露身位','保持贴地，用横移逐个打开视角');
    }
    d.airborne=!p.ground;
    return;
  }
  if(dist(p,d.exit)>exitRadius||!p.ground)return;
  if(d.single||d.leg===-1){g.finish(true);return}
  d.turn=true;p.half=0;d.exit=mark(-d.home,1,spawnX,-endZ);
}
export const routeTarget=d=>d.exit;
export function routeGuide(g){
  const d=g.drill;
  if(g.death)return '红线 · 致命枪线';
  if(g.win)return d.single?'本侧完成':'往返完成';
  if(d.turn)return '绿圈 · 换边';
  return d.left?legName(d)+' · 剩余 '+d.left+' 人':'绿圈 · 到达终点';
}
export function courseHint(g){
  const d=g.drill;
  if(g.noGuide)return '';
  if(d.turn)return '沿对面出生区换边 · 走到绿圈后转身';
  if(!d.left)return '本侧已清 · 前往绿圈';
  const start=d.zone===0&&Math.abs(g.player.x)<3.5;
  const side=d.side*d.leg;
  return legName(d)+' · 剩余 '+d.left+' 人  /  '+(start?
    (Math.cos(g.player.yaw)*d.leg<.65?'转身，面向走廊':(side>0?'D 右拉':'A 左拉')+' · 逐个清角'):
    d.zone===2?'中缝分段探，换头线再拉':'自由清点 · 留意交叉枪线');
}
export function courseReview(g){
  const d=g.drill,f=d.fault,death=g.death,notes=[];
  if(d.single)notes.push('本侧重练 · 不计战绩');
  if(death){
    const b=g.lastEnemy;
    const zone={head:'头部',chest:'胸部',gut:'腹部',stomach:'腹部',legs:'腿部',leg:'腿部',arm:'手臂'}[death.zone]||'身体';
    notes.push(legName(d)+' · '+d.area+'  /  '+b.name+' · '+death.meters+' m');
    notes.push('致命一枪 · '+zone+'  −'+death.final+' HP  /  对手剩余 '+b.hp+' HP');
    if(death.attackers>1||d.threats>1)notes.push('近 2 秒受击来源 '+death.attackers+' 人  ·  阵亡时暴露给 '+d.threats+' 人');
    const reaction=death.prefire?'预开枪':death.sameTick?'同刻开火':death.reaction==null?'':'首枪 '+death.reaction+' ms';
    if(death.lead)notes.push(death.lead+(reaction?' · '+reaction:''));
    if(death.reason!=='移动开火'||f?.code!=='moving')notes.push(death.reason);
    if(f){notes.push(f.reason+'  ·  '+(f.code==='jump'?'空中':f.duck?'蹲姿':'站姿')+' '+f.v+' u/s');notes.push('下次  ·  '+f.tip)}
    const e=b.sample.error;
    if(e){
      const cm=(n,l,r)=>!n?'0':(n<0?l:r)+Math.abs(n).toFixed(1);
      notes.push('初见距头  ·  '+cm(e.x,'左','右')+' / '+cm(e.y,'下','上')+' cm');
    }
  }else if(g.win){
    const done=d.rounds.filter(q=>q.ms!=null);
    notes.push('清点完成 · '+d.rounds.length+' 人');
    if(done.length)notes.push('直接命中 '+done.filter(q=>q.direct).length+'/'+done.length+' · 初见至命中均值 '+Math.round(done.reduce((n,q)=>n+q.ms,0)/done.length)+' ms');
  }
  return notes;
}
export const courseSamples=g=>g.drill.rounds.concat(g.bots.filter(b=>b.hp&&b.sample.error).map(b=>b.sample));
// Shared top-down route plot. Only reveal the target on review.
export function plotRoute(g,line,dot){
  const d=g.drill,p=g.player,goal=routeTarget(d),map=q=>[76+q.x*5,92+q.z*5];
  const stroke=(a,b,w,c)=>line(...map(a),...map(b),w,c);
  for(const b of cover){
    const pts=(b.corners||[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]]).map(([x,z])=>({x,z}));
    for(let i=0;i<4;i++)stroke(pts[i],pts[(i+1)%4],1.65,0x99afc9);
  }
  stroke({x:0,z:d.turn?-9.45:-16},{x:0,z:16},2,0x516378);
  for(let i=1;i<d.path.length;i++)stroke(d.path[i-1],d.path[i],1.8,0x52d9ca);
  if(g.death){
    for(const b of g.bots)if(b.hp){
      if(b===g.lastEnemy)stroke(b,p,1.7,0xff5357);
      else if(guardSight(p,b))stroke(b,p,1,0xffaf59);
      dot(...map(b),b===g.lastEnemy?4:2.5,b===g.lastEnemy?0xff5357:0xffaf59);
    }
  }else if(!g.ended&&!d.left){
    dot(...map(goal),7,0x52ebad);dot(...map(goal),4,0x101923);
  }
  stroke(p,{x:p.x+Math.sin(p.yaw)*1.65,z:p.z-Math.cos(p.yaw)*1.65},2,0x62baff);
  if(g.death)dot(...map(p),5,0xffffff);
  dot(...map(p),3.5,0x449fff);
}

// Project the actual acceptance radius on the floor. Reject points behind
// the camera or cover, and keep the small route map for off-screen marks.
const circle=Array.from({length:41},(_,j)=>[Math.cos(j*Math.PI/20),Math.sin(j*Math.PI/20)]);
export function paintGate(g,m,w,h,line){
  const d=g.drill,p=g.player,q=routeTarget(d);
  if(d.left||p.zoom||g.ended||g.noGuide||!m)return;
  const r=d.turn?entryRadius:exitRadius;
  const c=0x52ebad,y=.035;
  let u=0,v=0,last=false;
  const test={x:0,z:0};
  for(let i=0;i<circle.length;i++){
    const x=test.x=q.x+r*circle[i][0],z=test.z=q.z+r*circle[i][1];
    const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(depth<.38){last=false;continue}
    const a=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/depth)*w/2;
    const b=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/depth)*h/2;
    if(a< -80||a>w+80||b< -80||b>h+80||!canSee(p,eye(p),test,y)){last=false;continue}
    if(last){
      line(u,v,a,b,Math.max(2,h*.008),0x101a29,.42);
      line(u,v,a,b,Math.max(1.5,h*.004),c,.98);
    }
    u=a;v=b;last=true;
  }
}
