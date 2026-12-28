import {R,X,Z,starts,cover,isFree,angle,dist,wrap,canSee} from './arena.js';
import {speed,steady,eye,DEG} from './physics.js';

// Fold the return leg onto the outbound one for rules and distance checks.
// A sector is a continuous walkable area, not a list of preferred angles.
const bands=[[5,Z],[0,5],[-5,0],[-Z,-5]];
const areas=['出生箱外沿','近箱侧口','中间横缝','对面出生区'];
const areaName=i=>i===7?'己方出生区':areas[i%4];
export const sectionName=i=>(i<4?'去程':'回程')+'第 '+(i%4+1)+' 段 · '+areaName(i);
const endZ=10.9728;
const mark=(side,leg,x,z)=>({x:side*x,z:leg*z});
const spawnX=side=>Math.abs(starts[side===1?1:2].x);
export function sampleFloor(rng,side,leg,index){
  const [lo,hi]=bands[index];
  for(let j=0;j<96;j++){
    const q=mark(side,leg,R+rng()*(X-2*R),lo+(hi-lo)*rng());
    if(isFree(q.x,q.z,R))return q;
  }
  return mark(side,leg,6.2,(lo+hi)/2);
}
export function startCourse(g,rng){
  const d=g.drill,p=g.player;
  d.home=d.side;d.rounds=[];d.path=[];d.index=0;d.leg=1;
  d.spots=Array.from({length:8},(_,i)=>{
    const leg=i<4?1:-1,side=d.home*leg;
    // Reserve the spawn and handover radius before play so the player's
    // actual approach never changes the marks restored with Y.
    for(let j=0;j<32;j++){
      const q=sampleFloor(rng,side,leg,i%4);
      // The first target of each leg must be ahead of the starting line.
      if(i%4===0&&!g.allAngles&&q.z*leg>endZ-.98)continue;
      if(i%4||dist(q,mark(side,leg,spawnX(side),endZ))>=(i===0?1.35:1.8))return q;
    }
    return mark(side,leg,7.7,8.3);
  });
  Object.assign(p,{...mark(d.side,1,spawnX(d.side),endZ),half:d.side,yaw:0,pitch:0});
  g.origin={x:p.x,z:p.z};stage(g);
}
function stage(g){
  const d=g.drill,b=g.bots[0],p=g.player,i=d.index%4;
  const side=d.side,leg=d.leg,to=(x,z)=>mark(side,leg,x,z);
  const stop=i===1?to(6,4.8):i===2?to(5.5,0):null;
  const exit=to(6.35,[endZ,3.25,-2.6,-endZ][i]);
  const q=d.spots[d.index];
  d.entry={x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,duck:p.duck,index:d.index};
  Object.assign(b,q,{half:side,hp:1,dead:0,hurt:0,hidden:false,tag:0,vx:0,vz:0});
  b.yaw=angle(b,p);b.pitch=0;
  Object.assign(d,{stop,exit,area:areaName(d.index),crouch:i===2,cleared:false,checked:false,
    still:0,longest:0,paused:0,progress:0,turn:false,seen:null,error:null,adjust:0,hitMS:null,
    direct:false,fireStart:g.stats.shots,phaseStart:g.clock,zone:i,atExit:false});
  d.style=(stop?'分段':'平滑')+' · '+(d.crouch?'停后蹲拉':'站姿');
  g.tape.reset();g.contacts=[];
}
// Run the failed segment with fresh ammunition. Keep only real entry
// coordinates, never copy previous kills, gaze samples or elapsed time.
export function resumeSegment(g,entry){
  const d=g.drill,p=g.player;
  d.index=entry.index;d.leg=entry.index<4?1:-1;d.side=d.home*d.leg;
  const {x,z,yaw,pitch,duck}=entry;
  Object.assign(p,{x,z,yaw,pitch,duck,half:d.side});g.origin={x,z};
  g.retrying=true;d.single=true;stage(g);
}
function beginTurn(g){
  const d=g.drill;d.turn=true;g.player.half=0;
  d.exit=mark(-d.home,1,spawnX(-d.home),-endZ);
}
function fail(g,code,reason,tip){
  const d=g.drill,p=g.player,b=g.bots[0];if(g.ended)return;
  d.fault={code,reason,tip,held:d.longest,missing:80-d.longest,x:p.x,z:p.z,v:Math.round(speed(p)),duck:p.duck>.5};
  d.path.push({x:p.x,z:p.z});
  p.hp=0;g.stats.taken+=100;g.lastEnemy=b;
  // A training penalty is not an enemy bullet. Do not invent a hit,
  // a wall penetration, or an enemy reaction time in the post-round log.
  g.emit('hit',b,p,'body',100);g.finish(false);
}
export function courseFire(g){
  const d=g.drill,p=g.player;
  if(d.turn||!g.bots[0].hp)return false;
  if(!steady(p)){
    fail(g,'moving','移动中开枪','先松方向键或反向急停，停稳再开火');return false;
  }
  return true;
}
export function updateCourse(g){
  const d=g.drill,p=g.player,b=g.bots[0],s=d.side,l=d.leg;
  const u=p.x*s,v=p.z*l;
  if(g.clock>=(d.traceAt||0)){
    if(d.path.length>=280)d.path.shift();
    d.path.push({x:p.x,z:p.z});d.traceAt=g.clock+.06;
  }
  if(d.turn){
    // Only the far spawn apron joins the lanes. Close the gate immediately
    // after reaching the start of the return leg, without teleporting.
    if(p.z> -9.45){p.z=-9.45;p.vz=Math.min(0,p.vz)}
    if(dist(p,d.exit)<.95){
      d.leg=-1;d.side=-d.home;p.half=d.side;stage(g);
    }
    return;
  }
  if(b.hp>0)b.yaw=angle(b,p);
  if(!d.cleared){
    if(!p.ground)return fail(g,'jump','跳过清点区','保持贴地，用横移逐个打开视角');
    if(d.stop&&!d.checked){
      const near=dist(p,d.stop)<=1.38&&(!d.crouch||v>-.75);
      d.still=near&&speed(p)<32&&p.duck<.35?d.still+1:0;
      d.longest=Math.max(d.longest,d.still);
      if(d.still>=80)d.checked=true;
      if(!d.checked&&v<d.stop.z*l-1.22){
        const missed=Math.abs(u-Math.abs(d.stop.x))>1.38;
        return fail(g,'skip',missed?'绕过了分段停点':'未停稳就越过侧口',
          missed?'先靠近黄圈，在圈内站停 80 ms':'提前松键，黄圈内站停 80 ms 再拉');
      }
    }
    if(d.stop&&d.checked){
      if(d.crouch&&v<-.85&&p.duck<.8)
        return fail(g,'stand','站着探出中缝','停在黄圈后按住 Ctrl 或 C，蹲稳再出');
      if(d.crouch&&v<=-1.6)d.cleared=true;
      if(!d.crouch&&v<=3.95){
        if(p.duck>.35)return fail(g,'duck','近箱侧口过早下蹲','站停看近点，再站着横移清下一个角');
        d.cleared=true;
      }
    }else if(!d.stop){
      const opening=d.zone===0;
      const travel=opening?u-spawnX(s):-v-2.6,span=opening?5.65-spawnX(s):5.6;
      const active=travel>.48&&travel<span;
      if(active&&p.duck>.55)return fail(g,'duck','开阔处蹲着慢挪','站姿连续移动，出角后再急停');
      // A deliberate stop to engage a visible threat is valid. A second
      // stop in an empty opening just leaves the player exposed.
      if(active&&g.clock-d.phaseStart>.6&&speed(p)<32&&!(b.hp>0&&g.inView(b)&&canSee(p,eye(p),b,eye(b)))&&g.clock-(d.killAt??-10)>.38){
        if(++d.paused>=320)return fail(g,'stall','无目标时停在开放枪线','站着平滑通过，接敌时再停枪');
      }else d.paused=0;
      if(travel>=span)d.cleared=true;
      if(opening&&Math.abs(v-endZ)>2.05&&travel<span)
        return fail(g,'drift','没清箱边就往纵深走','先横拉到外沿，别贴着箱子往前挤');
    }
  }
  if(!d.cleared||b.hp>0||dist(p,d.exit)>1.22||!p.ground)return;
  d.rounds.push({area:d.area,style:d.style,ms:d.hitMS,error:d.error,adjust:d.adjust,direct:d.direct});
  if(d.single){g.finish(true);return}
  if(++d.index===8){g.finish(true);return}
  if(d.index===4){beginTurn(g);return}
  stage(g);
}
const legName=d=>d.leg===1?'去程':'回程';
function bearing(p,q){
  const a=wrap(angle(p,q)-p.yaw)/DEG;
  return Math.abs(a)<15?'正前方':(a>0?'右':'左')+(Math.abs(a)>110?'后方':'侧');
}
export function routeTarget(d){
  return !d.turn&&d.stop&&!d.checked?d.stop:d.exit;
}
export function routeGuide(g){
  const d=g.drill;
  if(d.fault)return '蓝点 · 阵亡位置';
  if(g.win)return d.single?'本段完成':'往返完成';
  if(d.turn)return '绿圈 · 换边';
  if(!d.cleared&&d.stop&&!d.checked)return '黄圈 · 站停';
  if(d.cleared&&g.bots[0].hp)return '先清目标';
  return '绿圈 · 推进';
}
export function courseHint(g){
  const d=g.drill,p=g.player,b=g.bots[0];
  if(g.noGuide)return '';
  if(d.turn)return '换边 · 沿对面出生区走到绿圈';
  const title=legName(d)+' '+(d.zone+1)+'/4  ·  ';
  if(!d.cleared){
    if(d.stop&&!d.checked)return title+(dist(p,d.stop)<1.38?(p.duck>.35?'松开蹲键，站稳 80 ms':d.crouch&&p.z*d.leg<=-.75?'先退回黄圈中心':'黄圈内站停 '+d.still+'/80 ms'):'分段 · 黄圈内站停 80 ms');
    if(d.crouch)return title+(p.duck<.8?'先按 Ctrl / C 蹲稳':'保持蹲姿穿过中缝');
    if(d.stop)return title+'站姿继续清角';
    return title+(d.zone===0?(d.side*d.leg>0?'D 右拉':'A 左拉')+' · 站姿平滑出箱':'站姿平滑通过 · 接敌再停');
  }
  if(b.hp>0)return title+(g.inView(b)&&canSee(p,eye(p),b,eye(b))?'停稳后命中':'搜点 · '+bearing(p,b));
  return title+'已清点 · 走到绿圈';
}
export function courseReview(g){
  const d=g.drill,f=d.fault;
  const notes=[(g.win&&!d.single?'往返完成':legName(d)+' · '+d.area)+'  /  '+d.style];
  if(d.single)notes.push('单段重练 · 不计战绩');
  if(f){
    notes.push(f.reason+'  ·  '+(f.duck?'蹲姿':'站姿')+' '+f.v+' u/s');
    notes.push('下次  ·  '+f.tip);
    if(f.code==='skip')notes.push('圈内最长站停 '+f.held+' / 80 ms  ·  还差 '+f.missing+' ms');
    if(f.code==='stand')notes.push('再探时改变头线，别沿原高度出第二次');
  }
  const last=d.error?d:null;
  if(last?.error){
    const cm=(n,l,r)=>!n?'0':(n<0?l:r)+Math.abs(n).toFixed(1);
    notes.push('初见距头  ·  '+cm(last.error.x,'左','右')+' / '+cm(last.error.y,'下','上')+' cm');
  }
  const done=courseSamples(g).filter(q=>q.ms!=null);
  if(done.length){
    const best=done.filter(x=>x.direct).length;
    notes.push('直接命中 '+best+'/'+done.length+'  ·  初见至命中均值 '+Math.round(done.reduce((v,x)=>v+x.ms,0)/done.length)+' ms');
  }
  if(g.win&&!d.single){
    const worst=done.reduce((a,q)=>q.adjust>a.adjust?q:a,done[0]);
    if(worst){
      const i=d.rounds.indexOf(worst);
      notes.push((i<4?'去程':'回程')+' · '+worst.area+'  修正最大 '+worst.adjust.toFixed(1)+'°');
      notes.push(Math.abs(worst.error.y)>Math.abs(worst.error.x)?
        (worst.error.y>0?'首见偏高，下次降低预瞄高度':'首见偏低，下次提高预瞄高度'):
        (worst.error.x>0?'首见偏右，下次向左预留角度':'首见偏左，下次向右预留角度'));
    }
  }
  return notes;
}
export function courseSamples(g){
  const d=g.drill,out=d.rounds.slice();
  if(!g.win&&!d.turn&&d.error)out.push({error:d.error,adjust:d.adjust,direct:d.direct,ms:d.hitMS});
  return out;
}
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
  if(!g.win){
    const col=d.stop&&!d.checked&&!d.turn?0xffbf47:0x52ebad;
    dot(...map(goal),7,col);dot(...map(goal),4,0x101923);
    if(g.ended)dot(...map(g.bots[0]),3,0xff5357);
  }
  stroke(p,{x:p.x+Math.sin(p.yaw)*1.65,z:p.z-Math.cos(p.yaw)*1.65},2,0x62baff);
  if(d.fault)dot(...map(p),5,0xffffff);
  dot(...map(p),3.5,0x449fff);
}

// Project the actual acceptance radius on the floor. Reject points behind
// the camera or cover, and keep the small route map for off-screen marks.
const circle=Array.from({length:41},(_,j)=>[Math.cos(j*Math.PI/20),Math.sin(j*Math.PI/20)]);
export function paintGate(g,m,w,h,line){
  const d=g.drill,p=g.player,q=routeTarget(d);
  if(p.zoom||g.ended||g.noGuide||!m)return;
  const stop=d.stop&&!d.checked&&!d.turn,r=stop?1.38:d.turn?.95:1.22;
  const c=stop?0xffc24a:0x52ebad,y=.035;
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
