import assert from 'node:assert/strict';
import {Match,FREEZE_TICKS} from '../src/match.js';
import {MAX,spawn,GROUP,GAP,R,FIRST_EDGE,FIRST_FACE,isFree,canSee,randomStream} from '../src/arena.js';
import {damage,eye,person,updateGun,move,STEP,speed,BOT_NEAR} from '../src/physics.js';
const ticks=(g,n)=>{for(let i=0;i<n;i++)g.step()};
const opening=g=>{assert.equal(g.freeze,3000);ticks(g,3000);assert.equal(g.freeze,0);assert.equal(g.clock,0)};
const cues=[],g=new Match((t,v)=>{if(t==='countdown')cues.push(v)},123);
for(let k=0;k<3;k++){
  if(k)g.reset();
  const p=g.player;
  assert.equal(g.freeze,3000);
  const snapshot=JSON.stringify(g.actors);
  g.input.s=-1;g.input.duck=true;g.input.jump=true;g.triggerDown();g.shoot(g.bots[1]);
  ticks(g,2999);
  assert.equal(JSON.stringify(g.actors),snapshot);
  assert.equal(g.freeze,1);assert.equal(g.clock,0);
  g.input.shoot=false;g.input.duck=false;
  g.step();assert.equal(JSON.stringify(g.actors),snapshot);assert.equal(g.freeze,0);
  g.step();assert.equal(p.mag,30);assert(p.x<0&&p.ground&&p.duck===0);
  g.triggerDown();assert.equal(p.mag,29);
}
assert.deepEqual(cues,[2,1,0,2,1,0,2,1,0]);
console.log('PASS 3000 ticks locked on start and restart for all 6 actors');
function travel(p,dx,dz,n){
  for(let j=0;j<n;j++){
    move(p,dx,dz,false,false,false,STEP);
    assert(isFree(p.x,p.z,R-1e-5),JSON.stringify([p.x,p.z]));
  }
}
for(const end of [-1,1])for(const side of [-1,1]){
  const a=person(0,'test',6*side,end*GROUP,0);
  travel(a,-side,0,2300);
  assert(Math.abs(a.x*side-3.10)<.035&&Math.abs(a.z-end*GROUP)<.26);
  travel(a,side,0,900);assert(a.x*side>5);
  const b=person(0,'test',0,side>0?end*spawn.z:0,0);
  travel(b,0,-end*side,2500);
  assert(Math.abs(b.x)<.01&&Math.abs((b.z*end-GROUP)*side-(side>0?1.838:1.751))<.02);
  travel(b,0,end*side,800);assert((b.z*end-GROUP)*side>4);
}
const middle=person(0,'cross',-6,0,0);
travel(middle,1,0,2450);assert(middle.x>6);
assert(GAP<=.36&&!isFree(0,GROUP+1.35));
assert(canSee(spawn,1.26,{x:0,z:-spawn.z},1.26));
console.log('PASS both four-box clusters, all 8 pockets enter / block / back out, full-width crossing, centre sightline');
const parts={chest:[0,1.2],gut:[0,.93],arm:[.254,1.3],leg:[.16,.46],head:[0,1.65]};
for(const byPlayer of [true,false])for(const distance of [4,15,15.001,29.9]){
  for(const [part,[dx,y]] of Object.entries(parts)){
    const m=new Match(()=>{},63);opening(m);
    const [from,to]=byPlayer?[m.player,m.bots[0]]:[m.bots[0],m.player];
    for(const other of m.bots)if(other!==from&&other!==to)other.hp=0;
    from.x=to.x=6.55;from.z=15;to.z=15-distance;to.yaw=Math.PI;
    from.yaw=Math.atan2(dx,distance);from.pitch=Math.atan2(y-eye(from),Math.hypot(dx,distance));
    m.rng=()=>0;
    const perHit=part==='head'?(byPlayer?108:87):byPlayer?27:distance<=15?25:20;
    const required=part==='head'?(byPlayer?1:2):byPlayer||distance<=15?4:5;
    let n=0;
    m.emit=(t,who,hit,ray,d)=>{if(t==='shot'){assert.equal(hit.zone,part,JSON.stringify({part,distance,byPlayer,zone:hit.zone}));assert.equal(d,perHit)}};
    while(to.hp>0&&n<7){
      m.shoot(from);n++;assert.equal(to.hp,Math.max(0,100-n*perHit));
      for(let j=0;j<530;j++)updateGun(from,STEP);
    }
    assert.equal(n,required);
  }
}
console.log('PASS 40 shot sequences, 5 hit zones x 4 ranges x 2 sides');
const delays=[],shoulders=[];let early=0;
for(const side of [-1,1])for(const late of [0,750,1600])for(let i=0;i<20;i++){
  const m=new Match(()=>{},39020*i+15);
  m.level=i%3;m.reset();opening(m);
  const user=m.player,bot=m.bots[side<0?1:3],guard=m.bots[side<0?0:4];
  const start={x:bot.x,z:bot.z};
  let edge=-1,shoulder=-1,centre=-1,seenGuard=false;
  // Keep measuring the angle even if the outer guard hits first.
  for(let j=0;j<late+2050;j++){
    m.input.s=j<late?0:j<late+1000?side:j<late+1120?-side:0;
    user.hp=1000;
    m.step();
    if(edge<0&&Math.abs(user.x)>=FIRST_EDGE)edge=j;
    if(edge<0)assert(bot.x===start.x&&bot.z===start.z);
    if(canSee(user,eye(user),guard,eye(guard)))seenGuard=true;
    if(shoulder<0&&canSee(user,eye(user),{x:bot.x+side*.25,z:bot.z},1.3))shoulder=j;
    if(canSee(user,eye(user),bot,eye(bot))){centre=j;break}
  }
  assert(edge>=0&&centre>edge&&shoulder>edge,JSON.stringify({side,i,late,edge,shoulder,centre,start,x:bot.x,z:bot.z}));
  if(seenGuard)early++;
  delays.push(centre-edge);shoulders.push(shoulder-edge);
}
console.log('120 opening peeks, ms to visible shoulder',Math.min(...shoulders),Math.max(...shoulders),'centre',Math.min(...delays),Math.max(...delays),'outer guards seen independently',early);
assert(Math.min(...shoulders)>310&&Math.max(...delays)<750&&early>20);
