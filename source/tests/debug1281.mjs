import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {R,dist,randomStream} from '../src/arena.js';
import {separate,steady} from '../src/physics.js';
import {Match} from '../src/match.js';
import {strafeGuard,updateCourse,courseHint} from '../src/course.js';
import {encode,startExercise} from '../src/scenarios.js';
import {beginPlan} from '../src/plan.js';
import {roundData} from '../src/analysis.js';
import {loseDuel} from './preaim-fixture.mjs';
const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
const make=(seed,options={},emit)=>{
 const g=new Match(emit,seed);g.configure({practice:2,level:2,preaimCount:6,prep:0,...options});g.reset();
 return g;
};
const streamKeys=['rng','aiRandom','botRandom','peekRandom'];
const streams=g=>streamKeys.map(k=>g[k].state());
function turn(g){
 const d=g.drill;
 for(const b of g.bots)b.hp=0;
 d.left=0;Object.assign(g.player,d.exit);updateCourse(g);assert(d.turn);
 Object.assign(g.player,d.exit);updateCourse(g);assert.equal(d.leg,-1);
}
// Hold a player still beside an actual strafe path. Check the swept body
// before the player separation pass could hide a push.
let contacts=0;
for(const level of [0,1,2])for(const dir of [-1,1]){
 const g=make(42,{level}),p=g.player,b=g.bots.find(b=>b.strafe),s=b.strafe;
 for(const [dx,dz] of [[.76,.8],[.86,0],[1,0],[1.1,0],[1.19,0],[1.28,0],[1.02,.15],[1.06,.38]]){
  Object.assign(p,{x:6.35+dir*dx,z:7+dz,half:1});
  Object.assign(b,{x:6.35,z:7,half:1,vx:0,vz:0});
  Object.assign(s,{lo:b.x-.48,hi:b.x+.48,dir,pace:1,rest:0});
  const start={x:p.x,z:p.z},original=b.x;
  let near=0,far=0;
  for(let t=0;t<2900;t++){
   strafeGuard(g,b,false);
   assert(dist(p,b)>=2*R-1e-9);
   separate([p,b],true);assert.equal(dist(p,start),0);
   assert.equal(b.z,7);assert(b.x>=s.lo&&b.x<=s.hi);
   near=Math.max(near,dir*(b.x-original));far=Math.max(far,-dir*(b.x-original));
  }
  assert(far>.46);
  if(dx===.76)assert(near>.46);
  // Opening up the lane restores both sides without a new layout.
  p.z=9;
  let reached=false;
  for(let t=0;t<1700;t++){strafeGuard(g,b,false);if(dir*(b.x-original)>.46)reached=true}
  assert(reached);contacts++;
 }
 // Hold the guard at a wall, release, and ensure no RNG churn at rest.
 Object.assign(b,{x:6.35,z:7,vx:0,vz:0});Object.assign(s,{lo:b.x,hi:b.x+.48,dir:1,rest:0});
 Object.assign(p,{x:b.x+2*R+.001,z:7});
 const state=s.rng.state();
 for(let t=0;t<1500;t++)strafeGuard(g,b,true);
 assert.equal(s.rng.state(),state);assert.equal(b.vx,0);assert.equal(b.x,6.35);
 p.x+=1.6;b.ai.ready=2;
 for(let t=0;t<300;t++)strafeGuard(g,b,true);
 assert(b.x>6.45);
}
console.log('PASS preaim circular contact, no push, reverse, reopen and pinned holds',contacts);
function duel(g){
 const p=g.player,b=g.bots.find(b=>b.strafe),s=g.drill.side;
 for(const other of g.bots)other.hidden=other!==b;
 Object.assign(p,{x:s*6.35,z:-10.9728,yaw:Math.PI,pitch:0,vx:0,vz:0});
 Object.assign(b,{x:p.x,z:-5,yaw:0});
 Object.assign(b.strafe,{lo:p.x-.48,hi:p.x+.48});
 const t0=g.clock;tick(g,1);const ready=Math.round((b.ai.ready-t0)*1000);
 for(let j=0;j<2000&&b.mag===30;j++)g.step();
 assert(b.mag<30&&steady(b));return [ready,Math.round((g.clock-t0)*1000),b.x,b.ai.aimY,p.hp,streams(g)];
}
for(let j=0;j<27;j++){
 const g=make(7351*j+8,{level:j%3,preaimCount:4+Math.floor(j/3)%3});
 // Vary the length and shot count of the outbound encounter.
 tick(g,500+j*53);
 for(const key of streamKeys)for(let i=0;i<j*3+9;i++)g[key]();
 turn(g);const entry=streams(g),expected=duel(g);
 for(let n=0;n<3;n++){
  g.finish(false);if(n===1){g.prep=2;g.reset('auto');tick(g,1999);assert(g.canRetry)}
  assert(g.rewind());assert.equal(g.drill.leg,-1);assert(g.drill.single);
  tick(g,g.freeze);assert.deepEqual(streams(g),entry);assert.deepEqual(duel(g),expected);
 }
}
console.log('PASS return-side B reproduces first reaction, stopped first shot, aim, damage and RNG in 81 retries');
for(const leg of [1,-1])for(const count of [4,5,6]){
 const g=make(count*71,{preaimCount:count});if(leg===-1)turn(g);
 const prior=structuredClone(g.drill.spots),seed=g.roundSeed;
 loseDuel(g);const rounds=g.session.rounds;
 g.prep=3;g.reset('auto');tick(g,2999);
 assert.equal(g.freeze,1);assert(g.canRetry);
 assert(courseHint(g).includes(leg===1?'上局去程':'上局回程'));
 g.noGuide=true;assert.equal(courseHint(g),'');g.noGuide=false;
 assert(g.rewind()&&g.retrying&&g.drill.single);assert(!g.rewind());
 assert.equal(g.roundSeed,seed);assert.equal(g.drill.leg,leg);
 assert.deepEqual(g.drill.spots,prior);assert.equal(g.freeze,3000);tick(g,3000);
 g.finish(true);assert.equal(roundData(g),null);assert.equal(g.session.rounds,rounds);
 g.reset(true);assert(!g.retrying);assert.equal(g.drill.leg,1);assert.deepEqual(g.drill.spots,prior);
 g.reset('manual');assert.notDeepEqual(g.drill.spots,prior);assert(!g.rewind());
}
{
 const g=make(478);
 for(const win of [false,true]){
  g.finish(win);g.prep=1;g.reset('auto');assert.equal(g.canRetry,!win);
  tick(g,1000);assert(!g.rewind());
 }
 const codes=[encode(make(15)),encode(make(16,{preaimCount:4}))];
 assert(startExercise(g,{prep:1},{kind:'book',codes}));g.reset();tick(g,1000);loseDuel(g);
 g.reset('auto');assert.equal(encode(g),codes[1]);assert(!g.rewind());
 beginPlan(g,{prep:1},[['preaim',1],['duel',1]]);g.reset();tick(g,1000);loseDuel(g);
 g.plan.left=0;g.reset('auto');assert.equal(g.practice,0);assert(!g.rewind());
}
console.log('PASS both legs on last countdown tick, B skips stats, Y, T, expiry, victory and book/plan isolation');
{
 // Drive a complete auto-next transition through the packaged native JS engine.
 const ctx=vm.createContext({});
 vm.runInContext('Date.now=()=>7432',ctx);
 vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
 const e=ctx.core,read=()=>JSON.parse(e.state());
 e.start(JSON.stringify({practice:2,level:2,preaimCount:6,prep:2,autoNext:true,sensitivity:1.2,volume:0,best:[]}),true,true,0);
 const d=read().drill,k=d.side===1?'KeyD':'KeyA';
 let t=0;
 const pass=()=>{t+=.05;e.input('move',0,0,t)};
 for(let i=0;i<40;i++)pass();
 e.input('key',k,1,t);for(let j=0;j<19;j++)pass();e.input('key',k,0,t);
 for(let j=0;j<400&&!read().freeze;j++)pass();
 assert(read().freeze>0,JSON.stringify([read().clock,read().player.hp,read().player.x,read().ended]));
 e.input('key','KeyB',1,t);
 const state=read();assert(state.retrying&&state.drill.single&&state.freeze===2000);
 assert.deepEqual(state.drill.spots,d.spots);assert.equal(state.session.rounds,1);
}
console.log('PASS 10.28.1 native auto-next and B');
