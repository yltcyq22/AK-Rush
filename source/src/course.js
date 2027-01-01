import {resetGhost} from './ghost.js';
import {R,X,Z,U,clamp,cover,circleBox,isFree,dist,canSee,movingSight,pathFree,randomStream} from './arena.js';
import {speed,steady,eye,move,STEP} from './physics.js';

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
// Each approach to a spawn sees a fixed silhouette of its front box.
// Beyond the box, a target fully between both tangent rays is guaranteed
// to be hidden. Near an edge, retain the original four exact sight tests.
function spawnViews(side,leg){
  const box=cover.find(b=>b.label==='gate'&&b.x*side>0&&b.z*leg>0);
  return approaches.map(delta=>{
    const p={x:side*spawnX+delta.x,z:leg*endZ+delta.z};
    const slopes=box.corners.map(([x,z])=>(x-p.x)/((p.z-z)*leg));
    const left=Math.min(...slopes),right=Math.max(...slopes);
    return {p,leg,far:box.z*leg-box.extZ-.27,left,right,
      insetL:.27*Math.abs(left)+1e-7,insetR:.27*Math.abs(right)+1e-7};
  });
}
const entries=[spawnViews(-1,-1),spawnViews(1,-1),spawnViews(-1,1),spawnViews(1,1)];
function protectedEntry(origin,q,pad=.27){
  const views=entries[(origin.x>0?1:0)+(origin.z>0?2:0)];
  for(const v of views){
    const p=v.p,d=(p.z-q.z)*v.leg;
    if(q.z*v.leg<v.far&&q.x-pad>p.x+d*v.left+v.insetL&&q.x+pad<p.x+d*v.right-v.insetR)continue;
    for(const x of [-pad,pad])for(const z of [-.27,.27]){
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
// A lateral hold never advances down the lane. The widest pair of sweeps
// still leaves 1.85 - 2*.48 m between centres, more than two body radii.
function lateralSpace(q,origin,side){
  if(!protectedEntry(origin,q,.35))return null;
  let lo=q.x,hi=q.x;
  for(const sign of [-1,1]){
    for(let j=1;j<=3;j++){
      const v={x:q.x+sign*.16*j,z:q.z};
      const nearest={x:clamp(origin.x,Math.min(q.x,v.x),Math.max(q.x,v.x)),z:q.z};
      if(v.x*side<R||dist(origin,nearest)<7||!isFree(v.x,v.z,R)||
         !pathFree(q,v,R)||!protectedEntry(origin,v,.35)||!accessible(v,side))break;
      if(sign<0)lo=v.x;else hi=v.x;
    }
  }
  return hi-lo>=.4799?{lo,hi}:null;
}
function roles(rng,n){
  const bag=['stand','crouch','ad'];
  while(bag.length<n)bag.push(bag[Math.floor(rng()*3)]);
  for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [bag[i],bag[j]]=[bag[j],bag[i]];
  }
  return bag;
}
// Prefer a new sightline without assigning anyone to a fixed sector.
function weight(q,marks,leg){
  const lane=v=>Math.min(2,Math.floor(Math.abs(v.x)/4.1));
  const depth=v=>v.z*leg>0?0:v.z*leg>-8?1:2;
  const edge=cover.some(b=>circleBox(q.x,q.z,.85,b));
  return (marks.some(m=>lane(m)===lane(q))?1:3.6)*
    (marks.some(m=>depth(m)===depth(q))?1:2.5)*
    (edge?2:1)*(depth(q)===0?2.6:1);
}
// Old challenge codes keep their exact sequence of draws and standing holds.
export function layout(rng,side,leg,n,classic=false){
  const origin=mark(side,leg,spawnX,endZ),marks=[];
  const far=-Z+R,near=endZ-entryRadius-R,bag=classic?null:roles(rng,n);
  const draw=(u,v,stance)=>{
    const q=mark(side,leg,R+(X-2*R)*u,far+(near-far)*v);
    if(q.z*leg>=near||q.x*side<R||dist(origin,q)<7||!isFree(q.x,q.z,R)||
       marks.some(m=>dist(q,m)<1.85)||canSee(origin,1.63,q,1.63)||
       !protectedEntry(origin,q)||!accessible(q,side))return;
    if(stance==='ad'){
      q.rail=lateralSpace(q,origin,side);
      if(!q.rail)return;
    }
    q.kind='free';
    if(!classic)q.stance=stance;
    return q;
  };
  let tries=0;
  while(marks.length<n){
    const stance=bag?.[marks.length];
    let best,total=0,valid=0;
    // Draw continuous positions, then choose among a small random sample.
    // Every valid spot retains a chance, including open floor and corners.
    while(tries<512&&valid<(classic?1:4)){
      tries++;
      const q=draw(rng(),rng(),stance);
      if(!q)continue;
      valid++;
      if(classic){best=q;break}
      const w=weight(q,marks,leg);
      total+=w;
      if(rng()*total<w)best=q;
    }
    if(!best)break;
    marks.push(best);
  }
  for(let i=0;i<2048&&marks.length<n;i++){
    const q=draw((i*.61803398875)%1,(i*.41421356237)%1,bag?.[marks.length]);
    if(q)marks.push(q);
  }
  if(marks.length!==n)throw Error('Insufficient safe guard locations');
  for(const q of marks)if(q.rail){
    // Keep at least 48 cm of travel. Vary the two turn points separately.
    const s=q.rail;
    s.lo+=clamp(s.hi-s.lo-.48,0,Math.min(q.x-s.lo,.16))*rng();
    s.hi-=clamp(s.hi-s.lo-.48,0,Math.min(s.hi-q.x,.16))*rng();
    s.seed=Math.floor(rng()*4294967296);
  }
  return marks;
}
function postGuard(g,q,side,leg,i){
  const b=g.makeGuard(q,side,leg,i);
  b.stance=q.stance||'stand';
  if(b.stance==='crouch'){b.lowHold=true;b.duck=1}
  if(q.rail){
    // Keep the saved route immutable. Each defender has a private stream
    // so turning a corner cannot change a teammate's rhythm or aim rolls.
    const {lo,hi,seed}=q.rail,rng=randomStream(seed);
    const dir=b.x-lo<.15?1:hi-b.x<.15?-1:rng()<.5?-1:1;
    b.strafe={lo,hi,dir,rng,rest:Math.floor(rng()*280),pace:.87+.13*rng()};
  }
  return b;
}
// Drive the regular ground movement and weapon accuracy code. Brake ahead
// of each burst and stay planted until its last shot. No movement on Z.
export function strafeGuard(g,b,visible){
  const s=b.strafe,v=b.vx;
  const fireSoon=visible&&!b.reload&&(b.ai.shots>0||b.ai.ready-g.clock<.125);
  // Clip the current sweep to the player's circular hull. Start braking
  // before contact, then reverse. Never move the anchor or push a player
  // who is standing still. The full interval reopens as they move away.
  let lo=s.lo,hi=s.hi;
  const p=g.player,dz=p.z-b.z;
  if(Math.abs(dz)<2*R&&Math.abs(p.y-b.y)<=1.5){
    const dx=Math.sqrt(4*R*R-dz*dz)+1e-7;
    if(p.x>b.x)hi=Math.max(b.x,Math.min(hi,p.x-dx));
    else lo=Math.min(b.x,Math.max(lo,p.x+dx));
  }
  // A blocked sliver is too short to take a step. Don't reroll the
  // reaction rhythm or jitter between both endpoints while pinned.
  if(hi-lo<.02){
    b.vx=0;
    move(b,0,0,false,false,false,STEP,g.movementEvent);
    return;
  }
  const left=s.dir>0?hi-b.x:b.x-lo;
  const braking=v*s.dir>0&&left<=U*v*v/(2*1450);
  let dx=s.dir;
  if(s.rest>0||fireSoon||braking){
    if(s.rest>0)s.rest--;
    dx=Math.abs(v)>2?-Math.sign(v):0;
  }
  b.pace=(.64+.13*g.level)*s.pace;
  move(b,dx,0,false,false,false,STEP,g.movementEvent);
  if((s.dir>0?b.x>=hi:b.x<=lo)||(braking&&Math.abs(b.vx)<3)){
    b.x=clamp(b.x,lo,hi);
    b.vx=0;s.dir*=-1;
    s.rest=Math.round((60+s.rng()*190)*(1.12-g.level*.19));
    s.pace=.79+.21*s.rng();
  }
}
// The return leg inherits the random draws already consumed on the
// outbound leg. B must start from the actual handover, even on repeat B.
const courseStreams=['rng','aiRandom','botRandom','peekRandom'];
export function courseCheckpoint(g){
  const {leg,spots,home,entryStreams}=g.drill;
  return {leg,spots,home,entryStreams,ghost:g.ghostOrigin};
}
export function startCourse(g,rng){
  const d=g.drill,p=g.player;
  d.home=d.side;d.rounds=[];d.path=[];d.total=2*g.count;

  let leg=1;
  const saved=g.segment;
  if(saved){
    g.segment=null;g.retrying=d.single=true;
    d.home=saved.home;d.spots=saved.spots;leg=saved.leg;d.total=g.count;
  }else{
    const classic=!!g.exercise?.current?.opts?.classicCourse;
    d.spots=[...layout(rng,d.home,1,g.count,classic),...layout(rng,-d.home,-1,g.count,classic)];
  }
  Object.assign(p,{...mark(d.home*leg,leg,spawnX,endZ),yaw:leg===1?0:Math.PI,pitch:0});
  g.origin={x:p.x,z:p.z};
  // Create both teams once. The divider isolates the unused side from
  // drawing, bullet traces, damage, collisions, and the replay ring.
  g.guards=[1,-1].map(l=>{
    const start=l===1?0:g.count,side=d.home*l;
    return d.spots.slice(start,start+g.count).map((q,i)=>postGuard(g,q,side,l,i));
  });
  enter(g,leg,saved?.entryStreams,saved?.ghost);
}
function enter(g,leg,restore,ghost){
  resetGhost(g,ghost);
  const d=g.drill,p=g.player;
  d.entryStreams={};
  for(const key of courseStreams){
    if(restore?.[key]!=null)g[key]=randomStream(restore[key]);
    d.entryStreams[key]=g[key].state?.();
  }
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
  // Support drills sample both players against each guard. Do not
  // evict the human sight ray every time the teammate is tested.
  const q=p.friend?(b.allyRay??={}):(b.sightRay??={}),py=eye(p),by=eye(b);
  if(q.x!==p.x||q.y!==py||q.z!==p.z||q.bx!==b.x||q.by!==by||q.bz!==b.z){
    q.x=p.x;q.y=py;q.z=p.z;q.bx=b.x;q.by=by;q.bz=b.z;
    q.open=movingSight(b,by,p,py,q);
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
export const routeLabel=d=>d.single?'本侧重练':'清点  '+d.rounds.length+' / '+d.total;
export const gateVisible=g=>g.practice===2&&!g.drill.left&&!g.player.zoom&&!g.ended&&!g.noGuide;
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
  if(g.freeze&&g.previousRound?.course)return 'B 重练上局'+legName(g.previousRound.course)+'  ·  Y 重练整组';
  if(g.freeze&&d.single)return legName(d)+'重练  ·  不计战绩';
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
    const style=b.stance==='ad'?'AD 架枪':b.stance==='crouch'?'蹲架':'站架';
    notes.push(legName(d)+' · '+d.area+'  /  '+b.name+' · '+style+' · '+death.meters+' m');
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
// Each route sample is appended as a new object. Its identity changes
// even when the rolling history is full or B restores a previous route.
export const trailKey=d=>d.path[d.path.length-1]||d.path;
const mapX=x=>76+x*5,mapZ=z=>92+z*5;
const outlines=cover.map(b=>(b.corners||[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]])
  .map(([x,z])=>[mapX(x),mapZ(z)]));
function stroke(line,a,b,w,c){line(mapX(a.x),mapZ(a.z),mapX(b.x),mapZ(b.z),w,c)}
// The route sampler and the render clock run at different rates. Only
// the divider and recorded trail can change in this layer.
export function plotTrail(d,line){
  for(const pts of outlines){
    for(let i=0;i<4;i++){
      const a=pts[i],b=pts[(i+1)%4];
      line(a[0],a[1],b[0],b[1],1.65,0x99afc9);
    }
  }
  line(76,mapZ(d.turn?-9.45:-16),76,mapZ(16),2,0x516378);
  for(let i=1;i<d.path.length;i++)stroke(line,d.path[i-1],d.path[i],1.8,0x52d9ca);
}
// Player position, facing and review markers stay live on every frame.
export function plotMarkers(g,line,dot){
  const d=g.drill,p=g.player,x=mapX(p.x),z=mapZ(p.z);
  if(g.death){
    for(const b of g.bots)if(b.hp){
      if(b===g.lastEnemy)stroke(line,b,p,1.7,0xff5357);
      else if(guardSight(p,b))stroke(line,b,p,1,0xffaf59);
      dot(mapX(b.x),mapZ(b.z),b===g.lastEnemy?4:2.5,b===g.lastEnemy?0xff5357:0xffaf59);
    }
  }else if(!g.ended&&!d.left){
    const goal=routeTarget(d),gx=mapX(goal.x),gz=mapZ(goal.z);
    dot(gx,gz,7,0x52ebad);dot(gx,gz,4,0x101923);
  }
  line(x,z,mapX(p.x+Math.sin(p.yaw)*1.65),mapZ(p.z-Math.cos(p.yaw)*1.65),2,0x62baff);
  if(g.death)dot(x,z,5,0xffffff);
  dot(x,z,3.5,0x449fff);
}

// Project the actual acceptance radius on the floor. Reject points behind
// the camera or cover, and keep the small route map for off-screen marks.
const circle=Array.from({length:41},(_,j)=>[Math.cos(j*Math.PI/20),Math.sin(j*Math.PI/20)]);
export function paintGate(g,m,w,h,line){
  if(!m||!gateVisible(g))return;
  const d=g.drill,p=g.player,q=routeTarget(d);
  const r=d.turn?entryRadius:exitRadius;
  const c=0x52ebad,y=.035,viewY=eye(p);
  let u=0,v=0,last=false;
  const test={x:0,z:0};
  for(let i=0;i<circle.length;i++){
    const x=test.x=q.x+r*circle[i][0],z=test.z=q.z+r*circle[i][1];
    const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(depth<.38){last=false;continue}
    const a=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/depth)*w/2;
    const b=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/depth)*h/2;
    // Each rim point keeps its own visibility bounds. Crossing a cover
    // edge or jumping above it still falls back to the exact segment.
    if(a< -80||a>w+80||b< -80||b>h+80||!movingSight(p,viewY,test,y,circle[i])){last=false;continue}
    if(last){
      line(u,v,a,b,Math.max(2,h*.008),0x101a29,.42);
      line(u,v,a,b,Math.max(1.5,h*.004),c,.98);
    }
    u=a;v=b;last=true;
  }
}
