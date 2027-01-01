import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {ballIndex,ballPoints,saveBallScore,ballTip,findBalls,counts,BALL_BASE,BALL_RECORDS,ballOptions} from '../src/balls.js';
import {turnView,steady,speed} from '../src/physics.js';
import {roundData} from '../src/analysis.js';
import {FlatScene,vertices} from '../src/flat.js';
import {beginPlan} from '../src/plan.js';
import {recordCount} from '../src/training.js';
import {setViewport,horizontalScale} from '../src/view.js';
const prefs={best:[]};
const run=(g,n)=>{while(n-->0)g.step()};
function open(extra={}){
  const g=new Match(()=>{},223);
  g.configure({ballMode:true,prep:0,primary:'awp',practice:3,headOnly:true,flashMode:true,...extra});
  g.reset();
  assert(g.ballMode&&!g.ranked&&!g.practice&&!g.flashMode&&!g.headOnly&&!g.bots.length);
  return g;
}
function aim(g,i=0){
  const p=g.player,b=p.balls,q=b.targets[i];
  p.yaw=Math.atan2(q.x-p.x,p.z-q.z);
  p.pitch=Math.atan2(q.y-b.center,Math.hypot(q.x-p.x,q.z-p.z));
}
function click(g){g.triggerDown();g.input.shoot=false}
const keys=new Set(),mesh=vertices(true),scene=new FlatScene();
assert.equal(BALL_BASE+BALL_RECORDS,276);assert.equal(recordCount,330);
assert.deepEqual(ballOptions({ballCount:2,ballSize:5}),{ballMode:false,ballStop:false,ballCount:3,ballSize:1});
for(const ballCount of counts)for(const ballSize of [0,1,2])for(const ballStop of [false,true]){
  const g=open({ballCount,ballSize,ballStop}),p=g.player,b=p.balls;
  assert.equal(b.targets.length,ballCount);
  assert.equal(g.recordIndex,ballIndex(g));keys.add(g.recordIndex);
  assert(g.recordIndex>=BALL_BASE&&g.recordIndex<recordCount);
  for(const mode of [0,1]){
    setViewport(g,16/9,mode);
    scene.update(p,[],16/9,.01,0,false,false,mode);
    const [n,start,length]=mesh.batches[scene.mask];
    assert(start+length<=mesh.length/7&&scene.data.every(Number.isFinite));
    if(ballStop){
      assert.equal(n,1);assert(start>0);
      const slots=new Set();
      for(let j=start;j<start+length;j++){
        const slot=mesh[j*7+6];slots.add(slot);
        if(slot===6)assert(Math.abs(mesh[j*7+1])<.01,'no raised geometry');
        if(slot===0)assert(mesh[j*7+2]>.999,'backdrop only');
      }
      assert.deepEqual(slots,new Set([0,6,...Array.from({length:ballCount},(_,i)=>i+1)]));
      assert.deepEqual(scene.m[6],scene.world);
    }else{
      assert(n===3&&start===0&&length>500);
      assert(mesh.batches[scene.mask][6]>1000);
    }
    const m=scene.m[1];assert(Math.abs(m[0]*16/9-m[5])<1e-5);
  }
  if(ballStop)continue;
  const before=structuredClone(b.targets);
  for(let j=0;j<250;j++){
    const i=j%ballCount,old=b.targets.slice();
    aim(g,i);click(g);assert.equal(g.stats.hits,j+1);
    for(let k=0;k<ballCount;k++){
      assert.equal(b.targets[k]===old[k],i!==k);
      const a=b.targets[i],q=old[k];assert(Math.hypot(a.x-q.x,a.y-q.y)>2.69*b.r+.51);
    }
    g.step();
  }
  assert.equal(ballPoints(g),25000);assert.equal(b.longest,250);
  g.reset(true);assert.deepEqual(g.player.balls.targets,before);
  g.reset('manual');assert.notDeepEqual(g.player.balls.targets,before);
}
assert.equal(keys.size,BALL_RECORDS);
for(const mode of [0,1])for(const ratio of [.995,1.005]){
  const g=open({ballCount:1,viewMode:mode}),p=g.player,b=p.balls;
  const a=Math.asin(b.r*ratio/(12*horizontalScale(mode)));
  b.targets[0]={x:0,y:b.center,z:-12};p.yaw=a;
  click(g);assert.equal(g.stats.hits,+(ratio<1));
}
{
  const g=open({prep:3}),p=g.player;
  aim(g);g.triggerDown();Object.assign(g.input,{jump:true,f:1,s:1,duck:true});
  run(g,3000);assert.equal(g.clock,0);assert.equal(g.stats.shots,0);
  g.input.shoot=false;g.triggerDown();g.triggerDown();run(g,1000);
  assert.equal(g.stats.shots,1);assert.equal(g.stats.hits,1);assert.equal(p.x,0);assert.equal(p.z,0);
  g.scope();g.weaponKey('Digit3');assert(!p.zoom&&p.weapon==='ak');
  g.input.shoot=false;click(g);assert.equal(ballPoints(g),75);
  turnView(p,99999,-20000,{sensitivity:1.2},scene);
  assert(p.yaw<=.84&&p.pitch<=.48);
  run(g,28999);assert(!g.ended);g.step();assert(g.ended&&g.clock===30);
  const record=roundData(g);
  assert.equal(record.mode,'staticBall_3_1');assert.equal(record.m.ballPoints,75);
  assert.equal(roundData(g),null);assert(saveBallScore(g,prefs));assert(!saveBallScore(g,prefs));
  click(g);run(g,3);assert.equal(g.stats.shots,2);assert.equal(g.session.rounds,1);
  g.reset('auto');g.reset(true);assert.equal(g.freeze,3000);
}
function reverse(side){
  const g=open({ballStop:true});g.input.s=side;run(g,580);assert(!steady(g.player));
  g.input.s=-side;
  return g;
}
for(const side of [-1,1]){
  for(const delay of [0,100,101,640,2000]){
    const g=reverse(side),b=g.player.balls;
    for(let i=0;i<120&&b.ready==null;i++)g.step();
    assert.equal(b.ready-580,75);g.input.s=0;run(g,delay);
    assert.match(ballTip(g),/点击/);
    aim(g);click(g);aim(g);click(g);
    assert.equal(g.stats.hits,2);assert.equal(b.badStop,0);
    assert.equal(b.timed,1);assert.equal(b.delaySum,delay);
    g.input.s=side;run(g,120);aim(g);click(g);
    assert.equal(g.stats.hits,2);assert.equal(b.badStop,1);
  }
  const g=reverse(side);run(g,55);aim(g);click(g);run(g,30);
  assert.match(ballTip(g),/停稳.*点击/);assert.doesNotMatch(ballTip(g),/移动中/);
  aim(g);click(g);
  assert.equal(g.stats.hits,1);assert.equal(g.player.balls.early,1);
  const h=reverse(side);h.input.s=0;run(h,260);aim(h);click(h);assert.equal(h.stats.hits,1);
  // The edge is not a brake. Sliding along it must keep the other axis free.
  const w=open({ballStop:true});w.input.s=side;run(w,2400);assert.equal(w.player.x,10.8*side);
  aim(w);assert.match(ballTip(w),/边界/);click(w);assert.equal(w.stats.hits,0);
  w.player.yaw=0;w.input.f=1;run(w,390);assert(w.player.z<-.5&&w.player.x===10.8*side);
}
for(const viewMode of [0,1])for(const side of [-1,1])for(const forward of [-1,1]){
  const g=open({ballStop:true,viewMode}),p=g.player,b=p.balls;
  g.input.f=forward;run(g,360);
  assert(p.z*forward<-.8);assert(!steady(p));aim(g);click(g);assert.equal(g.stats.hits,0);
  p.yaw=0;g.input.f=-forward;run(g,75);g.input.f=0;run(g,550);
  aim(g);click(g);assert.equal(g.stats.hits,1);
  p.yaw=side*.43;g.input.s=side;g.input.f=forward;run(g,230);
  assert(!steady(p)&&speed(p)<=215.0001);
  g.input.s=-side;g.input.f=-forward;run(g,55);
  g.input.s=g.input.f=0;run(g,350);aim(g);click(g);
  assert.equal(g.stats.hits,2);assert.equal(b.early,1);
  p.yaw=0;g.input.f=forward;run(g,1800);
  assert.equal(p.z,-forward*6);assert.equal(b.ready,null);
}
for(const side of [-1,1])for(const forward of [-1,1]){
  const g=open({ballStop:true,ballCount:5,ballSize:2}),p=g.player,b=p.balls;
  p.x=10.8*side;p.z=6*forward;b.ready=0;
  for(let i=0;i<200;i++){
    const target=b.targets[i%5];assert(target.y>b.r);
    aim(g,i%5);assert(Math.abs(p.yaw)<1.32&&Math.abs(p.pitch)<.72);
    click(g);assert.equal(g.stats.hits,i+1);
  }
}
console.log('PASS 10.21 free floor, both axes, diagonal brakes, corners, continued clicks, zero to 2000ms');
{
  const g=open({ballCount:1}),p=g.player;
  p.balls.targets[0].x=-6.8;p.yaw=.7;
  assert.match(findBalls(g),/向左/);aim(g);assert.equal(findBalls(g),'');
  beginPlan(g,{ballMode:true,ballCount:1,primary:'awp'},[['stop',1]]);g.reset();
  assert(!g.ballMode&&g.practice===1);g.plan.left=0;g.reset('manual');
  assert(g.ballMode&&g.player.balls.targets.length===1);
}
console.log('PASS 10.18 balls: 18 records, 2250 replacements, rays, hold, timer, stop scoring, plan and replay');

import {saveRound,readDays,recent,summarize} from '../src/diary.js';
import {mergeBest,resultNotes} from '../src/training.js';
{
  const best=[];
  for(const [i,first,second] of [[2,4.125,3.9],[262,75,100]]){
    assert(mergeBest(best,i,first));assert(mergeBest(best,i,second));
    for(const wrong of [first,second,0,NaN,Infinity,-1])assert(!mergeBest(best,i,wrong));
    assert.equal(best[i],second);
  }
  assert(!mergeBest(best,recordCount,99));
  const idle=open();run(idle,30000);assert.equal(roundData(idle),null);
  const g=open({ballStop:true});
  aim(g);click(g);assert.equal(g.player.balls.noBrake,1);
  g.input.s=1;run(g,165);g.input.s=-1;run(g,5);
  assert.equal(ballTip(g),'减速中');
  aim(g);click(g);assert.equal(g.player.balls.early,1);
  run(g,60);aim(g);click(g);assert.equal(g.stats.hits,1);
  run(g,30000);
  assert.match(resultNotes(g)[1],/移动中点击 1.*未完成急停 1/);
  const r=roundData(g);assert.equal(r.m.brakeClicks,3);assert.equal(r.m.brakeValid,1);
  const h=reverse(-1);run(h,75);h.input.s=0;run(h,101);aim(h);click(h);
  assert.equal(h.stats.hits,1);assert.equal(h.player.balls.badStop,0);
}
{
  // Simulate local midnight without touching the machine clock or any user data.
  const data=new Map(),before=new Date(2026,11,31,23,59),now=new Date(2027,0,1,0,1);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)
  }});
  for(let i=0;i<20;i++)assert(saveRound({mode:'duel',m:{rounds:1,wins:i%2,first:1,openHits:i%2}},before));
  const history=recent();assert.equal(history.length,20);
  for(const ballCount of counts)for(const ballSize of [0,1,2])for(const ballStop of [false,true]){
    const g=open({ballStop,ballCount,ballSize});
    if(ballStop){
      g.input.s=1;run(g,400);g.input.s=-1;
      for(let j=0;j<100&&g.player.balls.ready==null;j++)g.step();
      assert.equal(g.player.balls.ready-400,75);
      g.input.s=0;run(g,25);
    }
    aim(g);click(g);aim(g);click(g);run(g,30000);
    const record=roundData(g);
    assert(saveRound(record,now));assert.equal(roundData(g),null);
    const one=summarize(readDays(),7,record.mode,now).curr;
    assert.equal(one.rounds,1);assert.equal(one.ballPeak,2);
    if(ballStop){assert.equal(one.brakeDelay,25);assert.equal(one.brakeTimed,1)}
  }
  assert.deepEqual(recent(),history);
  const days=readDays();assert.deepEqual(days.map(([k])=>k),['2026-12-31','2027-01-01']);
  const all=summarize(days,7,'',now).curr;
  assert.equal(all.ballRounds,18);assert.equal(all.combatRounds,20);
  assert.equal(all.wins,10);assert.equal(all.first,20);assert.equal(all.ballPeak,2);
  assert.equal(summarize(days,0,'staticBall',now).curr.ballHits,18);
  assert.equal(summarize(days,0,'brakeBall',now).curr.ballHits,18);
  assert.equal(summarize(days,0,'duel',now).curr.ballRounds,undefined);
  delete globalThis.localStorage;
}
console.log('PASS 10.19 per-spec archive, midnight, empty rounds, record merge, timing errors and recommendation isolation');

// A ball behind the camera must never tell the player to turn farther
// into the pitch stop. Test both corners, projections and aspect ratios.
for(const mode of [0,1])for(const aspect of [4/3,16/9,21/9]){
  const g=open({ballStop:true,ballCount:1}),p=g.player,b=p.balls;
  setViewport(g,aspect,mode);
  for(const sign of [-1,1])for(const pitch of [-.48,.72])for(const y of [1,5.65]){
    Object.assign(p,{x:10.8*sign,z:-6,yaw:1.32*sign,pitch});
    b.targets[0]={x:-6.88*sign,y,z:-12};
    assert.equal(findBalls(g),sign>0?'向左找球':'向右找球');
    aim(g);assert.equal(findBalls(g),'');
  }
  aim(g);click(g);assert.equal(ballTip(g),'先移动再急停');
  run(g,320);assert.doesNotMatch(ballTip(g),/^先移动再急停$/);
}
import {ballValues,ballStance} from '../src/balls.js';
{
  const g=open({ballStop:true,ballCount:3}),p=g.player,b=p.balls;
  const a=ballValues(g,prefs);run(g,13);
  assert.equal(ballValues(g,prefs,a),a);
  // Exercise the same ray with two intersecting silhouettes. The nearer
  // surface must be substituted even if the far one is first in the array.
  const far={x:0,y:b.center,z:-13},near={x:0,y:b.center,z:-12};
  b.targets[0]=far;b.targets[1]=near;b.ready=0;
  click(g);
  assert.equal(b.targets[0],far);assert.notEqual(b.targets[1],near);
  const h=ballValues(g,prefs,a);
  assert.equal(h.hits,1);assert.notEqual(h,a);
  g.reset(true);
  const r=ballValues(g,prefs,h);assert.equal(r.hits,0);
  assert.notEqual(ballValues(g,prefs,a),a);
}
for(const [s,f] of [[-1,0],[1,0],[0,1],[0,-1],[-1,-1],[1,-1],[-1,1],[1,1]]){
  const g=open({ballStop:true}),p=g.player,b=p.balls;
  Object.assign(g.input,{s,f});run(g,6200);
  assert.equal(b.ready,null);assert.equal(ballStance(g),'边界');
  aim(g);click(g);assert.equal(g.stats.hits,0);assert.equal(b.noBrake,1);
  p.yaw=p.pitch=0;g.input.s=-s;g.input.f=-f;run(g,350);g.input.s=g.input.f=0;run(g,350);
  assert.equal(ballStance(g),'可点击');aim(g);click(g);assert.equal(g.stats.hits,1);
}
console.log('PASS 10.30.1 open floor, all boundaries, angular cue, first click, nearest sphere, HUD cache reset');
