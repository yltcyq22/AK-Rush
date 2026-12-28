import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {ballIndex,ballPoints,saveBallScore,ballTip,findBalls,counts,BALL_BASE,BALL_RECORDS,ballOptions} from '../src/balls.js';
import {turnView,steady} from '../src/physics.js';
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
  p.yaw=Math.atan2(q.x-p.x,-q.z);
  p.pitch=Math.atan2(q.y-b.center,Math.hypot(q.x-p.x,q.z));
}
function click(g){g.triggerDown();g.input.shoot=false}
const keys=new Set(),mesh=vertices(true),scene=new FlatScene();
assert.equal(BALL_BASE+BALL_RECORDS,recordCount);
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
    assert(n===1&&start+length<=mesh.length/7&&scene.data.every(Number.isFinite));
    assert.deepEqual([...mesh.slice(start*7+3,start*7+6)],[1,1,1]);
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
  for(const delay of [0,100,101]){
    const g=reverse(side);
    for(let i=0;i<120&&!g.attempt?.reached;i++)g.step();
    assert.equal(g.attempt.elapsed,75);g.input.s=0;run(g,delay);
    if(delay<=100)assert.match(ballTip(g),/点击/);
    aim(g);click(g);assert.equal(g.stats.hits,+(delay<=100));
    aim(g);click(g);assert.equal(g.stats.hits,+(delay<=100));
    assert.equal(g.player.balls.badStop,delay<=100?1:2);
  }
  const g=reverse(side);run(g,55);aim(g);click(g);run(g,30);aim(g);click(g);
  assert.equal(g.stats.hits,0);
  const h=reverse(side);h.input.s=0;run(h,215);aim(h);click(h);assert.equal(h.stats.hits,0);
  h.input.s=side;run(h,1200);aim(h);click(h);assert.equal(h.stats.hits,0);
}
{
  const g=open({ballCount:1}),p=g.player;
  p.balls.targets[0].x=-6.8;p.yaw=.7;
  assert.match(findBalls(g),/向左/);aim(g);assert.equal(findBalls(g),'');
  beginPlan(g,{ballMode:true,ballCount:1,primary:'awp'},[['stop',1]]);g.reset();
  assert(!g.ballMode&&g.practice===1);g.plan.left=0;g.reset('manual');
  assert(g.ballMode&&g.player.balls.targets.length===1);
}
console.log('PASS 10.18 balls: 18 records, 2250 replacements, rays, hold, timer, brake at 0/100/101 ms, plan and replay');
