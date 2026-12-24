import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {starts,dist} from '../src/arena.js';
import {eye,speedLimit,steady,readyToAim,currentFov,spread,stanceLabel,updateGun} from '../src/physics.js';
import {FrameMeter,plotReview,shotTip,statRows,pierceTip} from '../src/training.js';
import {vertices,FlatScene} from '../src/flat.js';
const tick=(g,n)=>{while(n-->0)g.step()};
const fresh=(opts={},seed=123)=>{
  const g=new Match(()=>{},seed);g.configure({infinite:true,...opts});g.reset();g.freeze=0;
  return g;
};
const quiet=(opts={})=>{
  const g=fresh(opts);g.think=()=>{};Object.assign(g.player,{x:-7.2,z:2.33,yaw:0});return g;
};
const report=Array(6).fill(0);
for(let i=1;i<=240;i++){
  const g=new Match(()=>{},i);g.session.rounds=1;g.reset();
  const p=g.player,origin=starts.findIndex(s=>s.x===p.x&&s.z===p.z);
  report[origin]++;assert(origin>=0);p.hp=1e5; // Isolate the reserve timer from damage by the independent guards.
  const reserves=[g.bots[1],g.bots[3]];
  tick(g,4200);
  assert.deepEqual(g.lanes,[Infinity,Infinity]);
  assert(reserves.every(b=>dist(b.ai.anchor,b)===0&&b.ai.lane!==null));
  // Step out of both rear corners or the central gate.
  g.input.s=origin===4?-1:origin===5?1:p.x<0?-1:1;
  for(let j=0;j<1620&&!g.lanes.some(isFinite);j++)g.step();
  assert(g.lanes.some(isFinite),'unreachable side from '+origin);
}
assert(report.every(Boolean));
console.log('PASS 240 stationary starts and side peeks across all 6 marks',report);
for(const [dt,offset] of [[60,-15],[75,0],[125,50],[175,100],[245,170]]){
  const g=quiet();g.input.s=1;tick(g,640);g.input.s=-1;tick(g,Math.min(75,dt));
  if(dt>75){g.input.s=0;tick(g,dt-75)}
  g.triggerDown();g.input.shoot=false;
  if(dt<75)tick(g,75-dt);
  assert.equal(g.lastShot.offset,offset);
  assert.equal(g.stats.braked,Number(offset>=0&&offset<=100));
  assert.equal(g.stats.moving,1);
  assert(shotTip(g.lastShot).includes(offset<0?'早':offset===0?'正好':'晚'));
}
{
  const g=quiet(),p=g.player;
  g.input.jump=true;do g.step();while(!p.ground&&g.clock<1);
  assert(steady(p)&&!readyToAim(p)&&stanceLabel(p)==='落地恢复');
  tick(g,185);assert(readyToAim(p));
  g.weaponKey('Digit2');tick(g,500);assert.equal(speedLimit(p),78.2);
}
{
  const g=quiet({primary:'awp'}),p=g.player;
  assert.equal(speedLimit(p),68);g.scope();assert.equal(currentFov(p),90);
  tick(g,50);assert.equal(currentFov(p),40);assert.equal(speedLimit(p),34);
  tick(g,49);assert(!readyToAim(p)&&spread(p)>.00064);
  tick(g,1);assert(readyToAim(p)&&spread(p)===.00064);
  g.scope();tick(g,100);assert.equal(currentFov(p),10);
  p.vx=35;assert(!steady(p));p.vx=0;
  g.triggerDown();g.input.shoot=false;tick(g,1455);
  assert.equal(p.zoom,2);assert.equal(p.focus,.1);tick(g,100);assert(readyToAim(p));
}
console.log('PASS 60/75/125/175/245 ms shots, jump, speed thresholds, 100ms AWP recovery and automatic rescope');
for(const behavior of [0,1,2]){
  const g=fresh({behavior});g.session.rounds++;g.reset();
  const snapshot=()=>JSON.stringify([g.player,g.bots,g.lanes,g.freeze]);
  const base=snapshot();g.input.s=1;tick(g,4650);const after=snapshot();
  g.triggerDown();tick(g,430);g.reset(true);assert.equal(snapshot(),base);
  g.input.s=1;tick(g,4650);assert.equal(snapshot(),after);
  if(behavior===2)assert(g.bots.every(b=>dist(b,b.ai.anchor)<1e-9));
}
const walk=behavior=>{
  const g=fresh({behavior});g.player.hp=1e4;tick(g,2600);
  return g.bots[0].z;
};
assert(walk(1)>walk(0));
for(const headOnly of [true,false])for(const user of [true,false])for(const head of [true,false]){
  const g=quiet({headOnly});g.rng=g.botRandom=()=>0;
  const [shooter,target]=user?[g.player,g.bots[0]]:[g.bots[0],g.player];
  Object.assign(shooter,{x:6,z:8,yaw:0,pitch:head?0:Math.atan2(1.2-eye(shooter),5)});
  Object.assign(target,{x:6,z:3,yaw:Math.PI});
  g.shoot(shooter);
  assert.equal(target.hp<100,head||!headOnly);
  if(user)assert.equal(g.stats.openHits,Number(head||!headOnly));
}
console.log('PASS identical retries, three strategies, two-sided head-only and standard hits');
{
  const g=quiet();g.rng=()=>0;const p=g.player;
  Object.assign(p,{x:.24,z:5});Object.assign(g.bots[2],{x:.24,z:0});
  g.triggerDown();g.input.shoot=false;
  assert(g.pierce.coverDepth>0&&g.pierce.dealt===40&&g.pierce.lost===68);
  assert(pierceTip(g.pierce).includes('cm'));assert.equal(g.stats.wallHits,1);
  tick(g,500);p.x=6;
  for(let j=0;j<35;j++){
    p.yaw=-p.rx;p.pitch=-p.ry;g.triggerDown();g.input.shoot=false;tick(g,100);
  }
  g.finish(false);assert.equal(g.summary.points.length,30);assert.equal(g.summary.mean,'0.00');
  assert.equal(g.stats.first,2);
  assert.deepEqual([g.summary.page,g.summary.total,g.summary.first],[2,3,1]);
  g.browseReview(1);
  assert.deepEqual([g.summary.group,g.summary.first,g.summary.last,g.summary.points.length],[2,31,35,5]);
  assert(g.pinned);
  g.browseReview(1);assert.equal(g.summary.page,1);assert.equal(g.summary.group,1);
  g.browseReview(1);assert.equal(g.summary.page,2);
  let dots=0;plotReview(g.summary,220,()=>{},()=>dots++);assert.equal(dots,30);
  g.pinned=true;tick(g,4000);assert.equal(g.after,0);assert.equal(statRows(g).length,15);
  const fx=new FlatScene();fx.setLean(true);
  fx.shot(p,{},{});fx.update(p,g.bots,16/9,.016,1);
  assert.equal(fx.mark,0);assert(fx.m[1].every(x=>x===0));assert(fx.m[105].every(x=>x===0));
  fx.setLean(false);fx.update(p,g.bots,16/9,.016,1);assert(fx.m[1].some(x=>x!==0));
}
const meter=new FrameMeter();
for(let i=1;i<=121;i++)meter.tick(10*i);
assert.equal(meter.text,'100 FPS  /  10.0 ms  /  1% LOW 100');
console.log('PASS review, zero compensated angular error, penetration loss, frame metrics, lean graphics');
{
  const g=fresh(),seed=g.roundSeed;
  g.finish(false);g.reset('auto');assert.notEqual(g.roundSeed,seed);
  g.reset(true);assert.equal(g.roundSeed,seed);
  const b=quiet();b.input.s=1;tick(b,640);b.input.s=-1;tick(b,1);b.input.s=0;tick(b,210);
  b.triggerDown();assert(!b.lastShot.opposite);assert.equal(b.stats.moving,0);
}
console.log('PASS automatic countdown retry, reject 1ms tap followed by coasting');
{
  const g=quiet();g.input.s=1;tick(g,640);g.input.s=-1;
  g.triggerDown();g.input.shoot=false;tick(g,75);
  assert.equal(g.lastShot.offset,-75);assert.equal(g.stats.moving,1);assert.equal(g.stats.braked,0);
  const s=quiet();s.input.s=1;tick(s,640);s.input.s=-1;
  s.triggerDown();s.input.shoot=false;tick(s,1);s.input.s=0;tick(s,210);
  assert.equal(s.stats.moving,0);assert.equal(s.lastBrake,null);
  const j=quiet();j.input.jump=true;do j.step();while(!j.player.ground);
  j.triggerDown();assert.equal(j.stats.good,0);assert.equal(j.lastShot.remaining,185);
  const a=quiet({primary:'awp'});a.scope();tick(a,99);a.triggerDown();
  assert.equal(a.lastShot.remaining,1);assert.equal(a.stats.good,0);
}
{
  const g=fresh();g.player.hp=10000;
  for(let i=0;i<200;i++){
    g.session.rounds++;g.reset();if(g.player.x===starts[1].x)break;
  }
  assert.equal(g.player.x,starts[1].x);g.input.f=-1;tick(g,3450);
  assert.deepEqual(g.lanes,[Infinity,Infinity]);
}
{
  const m=vertices();
  assert(m.leanCount>0&&m.leanCount%3===0&&m.leanCount<m.length/7);
  let terrain=0;
  for(let k=0;k<m.length;k+=21){
    const slot=m[k+6],actor=slot>0&&slot<101?(slot-1)%20:-1;
    const fx=actor===0||actor===17||slot===105||slot>=115;
    if(k<m.leanCount*7)assert(!fx);
    else if(slot===0)terrain++;else assert(fx);
  }
  assert.equal(terrain,40);
  console.log('PASS same-tick reversal, landing, zoom, backpedal, complete review, reduced draw',m.leanCount/3,'of',m.length/21);
}
