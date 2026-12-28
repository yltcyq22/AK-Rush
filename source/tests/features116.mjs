import assert from 'node:assert/strict';
import {FlatScene} from '../src/flat.js';
import {Display} from '../src/display.js';
import {gpuLabel} from '../src/training.js';
import {Match} from '../src/match.js';
import {angle,dist,canSee,wrap,R} from '../src/arena.js';
import {eye,pose,steady,DEG,speed,spread,trace,zoomScale} from '../src/physics.js';
import {resultNotes,statRows,endNote} from '../src/training.js';
import {setViewport} from '../src/view.js';
import {roundData} from '../src/analysis.js';
import {viewAngle,flashOpacity} from '../src/flash.js';
const start=(practice=0,seed=38,extras={})=>{const g=new Match(undefined,seed);g.configure({practice,infinite:true,prep:0,...extras});g.reset();setViewport(g,16/9,1);return g};
const tick=(g,n)=>{for(let j=0;j<n&&!g.ended;j++)g.step()};
const fire=g=>{g.triggerDown();g.input.shoot=false;};
const aim=(g,b,offset=0)=>{const p=g.player;p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)+offset-eye(p),dist(p,b))-p.ry};

for(const side of [-1,1]){
  const g=start(0,38,{flashMode:true,loopFlash:true,advancedFlash:true,flashRandom:true,flashSide:side});
  assert.equal(g.bots.length,0);assert(!g.advanced);fire(g);assert.equal(g.stats.shots,0);
  const turns=()=>{
    for(let i=0;i<24000&&!g.ended;i++){
      const d=g.duel,p=g.player;
      if(d.phase==='flight'&&g.clock>=d.cast+.11)p.yaw=1.9;
      if(d.phase==='pop'&&g.clock>=d.pop+.19)p.yaw=angle(p,d.spot);
      g.step();
    }
    assert(g.win);assert.equal(resultNotes(g).length,5);
    const r=roundData(g);assert.equal(r.mode,'return');assert.equal(r.m.loopDone,5);
    assert.equal(r.m[side<0?'leftDodge':'rightDodge'],5);
    assert.equal(r.m.turns,5);assert(r.m.turnMS>=550&&r.m.turnMS<=555);
    assert.equal(r.m.returns,5);assert.equal(r.m.flashes,5);assert.equal(r.m.kills,0);
    return g.loopResults.map(d=>d.idx);
  };
  const first=turns();g.reset(true);assert.deepEqual(turns(),first);
  g.reset(true);tick(g,25000);assert(g.ended&&!g.win);assert.equal(g.stats.dodges,0);
  assert.equal(g.loopResults.length,5);assert.equal(roundData(g).m.returns,undefined);
}
{
  const g=start(0,38,{flashMode:true,loopFlash:true,flashRandom:false});
  tick(g,4000);assert.equal(g.duel.cast,null);assert.equal(g.stats.flashes,0);
  g.player.x=6;g.player.z=8;tick(g,1600);assert.equal(g.stats.flashes,1);
}
for(const turn of [false,true]){
  const g=start(0,959,{flashMode:true,advancedFlash:true,flashRandom:true});
  const d=g.duel;assert.equal(d.type,'fake');tick(g,Math.ceil(d.cast*1000)+310);
  assert.equal(d.phase,'pop');if(turn)g.player.yaw=1.8;
  tick(g,100);g.finish(false);
  const r=roundData(g);assert.equal(r.m.fakes,1);assert.equal(r.m.fooled||0,+turn);assert.equal(r.m.flashes,0);
}
console.log('PASS 10.16 five returns, both sides, trigger, timeout, fake classification, replay route');
for(const count of [3,4,5]){
  const g=start(0,87,{count}),p=g.player,b=g.bots.at(-1);
  g.think=()=>{};Object.assign(p,{x:6,z:6});
  for(const x of g.bots)x.hidden=x!==b;
  Object.assign(b,{x:6,z:-8,yaw:Math.PI});
  tick(g,1060);b.ai.firstSeen=g.clock;tick(g,140);
  for(let i=0;i<1150;i++){g.observe(b);b.ai.seen=g.clock;g.step()}
  p.hp=1;g.botRandom=()=>0;g.shoot(b);
  const t=g.tape;assert(g.ended&&t.ready);assert.equal(t.duration,2);
  assert.match(t.lead,/对手先发现 140 ms/);
  const saved=JSON.stringify([g.player,g.session,g.clock,g.stats,g.checkpoint]);
  assert(t.key(g,'KeyK'));assert(g.pinned);tickPlayback(g,120);assert.equal(t.frame().camera.id,b.id);
  assert.equal(t.frame().others.length,count);
  t.key(g,'KeyJ');assert.equal(t.frame().camera.id,0);t.key(g,'KeyL');assert.equal(t.rate,.25);
  const scene=new FlatScene(),v=t.frame();
  const data=scene.update(v.camera,v.others,16/9,.016,0,false,false,1,true);
  assert(data.every(Number.isFinite));tickPlayback(g,8200);assert(!t.playing&&!g.pinned);
  assert.equal(saved,JSON.stringify([g.player,g.session,g.clock,g.stats,g.checkpoint]));
  t.key(g,'KeyK');assert(g.rewind()&&!g.tape.ready&&!g.tape.playing);assert(g.retrying);assert.equal(roundData(g),null);
}
function tickPlayback(g,n){while(n-->0&&g.tape.playing)g.step()}
console.log('PASS 10.16 replay, 2s window, killer and user views, speed, no double scoring, B');
for(const behavior of [0,1,2]){
  const g=start(0,32,{primary:'awp',behavior}),p=g.player,b=g.bots[0];
  Object.assign(p,{x:6,z:6});Object.assign(b,{x:5,z:-10,yaw:Math.PI});
  Object.assign(b.ai,{wake:0,lane:null});p.pitch=.4;fire(g);g.think(b,0);
  assert.equal(!!b.ai.rushAt,!behavior);
  if(!behavior){
    g.clock=.2;g.think(b,0);assert(b.vz>0);
    p.x=0;p.z=10;g.clock=.3;g.think(b,0);assert(!b.ai.contact);
    p.x=6;p.z=6;g.clock=.6;g.think(b,0);assert(b.ai.repeat);
  }
  b.hp=32;g.think(b,0);
  assert.equal(!!b.ai.retreat,!behavior);
  if(!behavior){
    for(let i=0;i<550;i++){g.clock+=.001;g.think(b,0)}
    assert(!canSee(b,eye(b),p,eye(p)));
  }
}
console.log('PASS 10.16 adaptive contact memory, AWP advance, wounded retreat and style isolation');
{
  let ready=false,bad=false,read=0;
  const ext={GPU_DISJOINT_EXT:1,TIME_ELAPSED_EXT:2};
  const obj={nextSample:0,gl:{getExtension:()=>ext,createQuery:()=>({}),beginQuery(){},deleteQuery(){},getParameter:()=>bad,
    QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,getQueryParameter(q,p){if(p===3)return ready;read++;return 2530000}}};
  const poll=(a,t)=>Display.prototype.sampleGPU.call(obj,a,t);
  assert(poll(true,0));assert(!poll(true,.3));assert.equal(read,0);
  ready=true;assert(poll(true,.4));assert.equal(gpuLabel(obj.gpu),'GPU 2.53 ms');
  bad=true;assert(!poll(true,.7));assert.equal(gpuLabel(obj.gpu),'GPU —');assert.equal(read,1);
  assert(!poll(false,.9));obj.timerExt=null;assert(!poll(true,1.5));
}
console.log('PASS 10.16 GPU label, disjoint and unavailable results, no blocking reads');
