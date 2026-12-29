import {loseDuel} from './preaim-fixture.mjs';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {schedule,beginPlan,recommend} from '../src/plan.js';
import {gradeReturn} from '../src/flash.js';
import {angle} from '../src/arena.js';
import {DEG} from '../src/physics.js';
import {roundData} from '../src/analysis.js';
import {updateCourse,courseHint,courseReview} from '../src/course.js';
import {statRows} from '../src/training.js';
import {actions} from '../src/diary.js';
const start=(seed=0,opts={})=>{
  const g=new Match(undefined,seed);g.configure({practice:2,prep:0,infinite:true,...opts});g.reset();return g;
};
const tick=(g,n)=>{while(n--)g.step()};
let safe=0;
for(let i=0;i<500;i++){
  const g=start(131*i),d=g.drill;
  assert(d.spots[0].z<=g.player.z-.98);assert(d.spots[4].z>=-g.player.z+.98);
  const free=start(131*i,{allAngles:true});
  // A legacy profile cannot re-enable the retired rear spawns.
  assert.deepEqual(free.drill.spots,d.spots);
  for(const [j,q] of d.spots.entries()){
    assert(q.z*(j<4?1:-1)<g.player.z-1.4);safe++;
  }
}
assert.equal(safe,4000);console.log('PASS 500 starts per leg, behind spawn 0, legacy profiles');
for(const preaimCount of [4,5,6]){
 const g=start(77,{noGuide:true,preaimCount}),d=g.drill;
 assert.equal(courseHint(g),'');assert(statRows(g).length);
 Object.assign(g.player,d.exit);updateCourse(g);
 assert(!d.turn&&d.left===preaimCount);
 for(const b of g.bots)b.hp=0;
 d.left=0;updateCourse(g);assert(d.turn);
 Object.assign(g.player,d.exit);updateCourse(g);assert.equal(d.leg,-1);
 assert(g.bots.every(b=>b.hp===100&&b.mag===30));
 loseDuel(g);assert(g.rewind());assert(g.drill.single&&g.drill.leg===-1&&g.player.half===-d.home);
 assert.equal(g.drill.total,preaimCount);assert.equal(g.drill.rounds.length,0);
 for(const b of g.bots)b.hp=0;
 g.drill.left=0;Object.assign(g.player,g.drill.exit);tick(g,1);
 assert(g.ended&&g.win&&g.session.rounds===1);assert.equal(roundData(g),null);
 assert(g.rewind());g.reset(true);assert.deepEqual(g.drill.spots,d.spots);assert(!g.retrying&&g.drill.leg===1);
}
console.log('PASS free clear, locked crossing, return B, no extra credit, Y both sides, Tab');
{
 const g=start(524);g.bots[0].ai.wake=3;tick(g,2850);g.input.f=1;tick(g,650);
 g.bots[0].ai.wake=0;loseDuel(g);const t=g.tape;
 assert(g.ended&&t.ready);t.key(g,'KeyK');tick(g,4200);assert(t.paused&&t.playing);
 const end=t.at;t.key(g,'ArrowLeft');assert(t.at<end);const pos=t.at;
 t.key(g,'ArrowRight');assert(t.at>pos);
 t.drag(true);t.scrub(-900);assert.equal(t.at,0);assert(t.frame().camera.hp>0);
 t.drag(false);t.key(g,'Space');tick(g,30);assert(t.at>0);t.key(g,'Space');
 const frozen=t.at;tick(g,250);assert.equal(t.at,frozen);t.key(g,'KeyK');assert(!g.pinned);
}
{
 const g=start(),p=g.player,d={spot:{x:4,z:-8}};
 for(const [n,letter] of [[0,'S'],[4,'A'],[8,'B'],[16,'C']]){
   p.yaw=angle(p,d.spot)+n*DEG;gradeReturn(d,p,d.spot);assert.equal(d.grade,letter);
 }
 g.bots[0].sample.error={x:-4,y:6};g.finish(false);const m=roundData(g).m;
 assert.equal(m.aimLeft,1);assert.equal(m.biasX,-4);assert.equal(m.aimHigh,1);assert.equal(m.biasY,6);
}
console.log('PASS replay rewind across buffer wrap, pause, step, scrub, grades and signed biases');
const weak=recommend([...[...Array(5)].map(()=>({flash:[0,100]})),...Array(20).fill({stop:[1,4],flash:[3,4]})]);
assert.equal(weak.id,'stop');assert.equal(weak.n,80);
assert.deepEqual(actions({mode:'duel',m:{openHits:2,first:4}}).duel,[2,4]);
for(const minutes of [5,15,30])for(const id of [null,'flash','return','preaim','stop','scope','duel','transfer']){
 const g=start(),opts={practice:2,prep:1,primary:'ak',infinite:true};
 const slots=schedule(minutes,id&&{id});
 assert.equal(slots.reduce((n,s)=>n+s[1],0),minutes);assert(slots.every(s=>s[1]>=1));
 if(id)assert.equal(slots[0][0],id);
 beginPlan(g,opts,slots);g.reset();
 for(const [i,[name,n]] of slots.entries()){
   assert.equal(g.plan.i,i);assert.equal(g.plan.left,n*60000);tick(g,1000);assert.equal(g.plan.left,n*60000);
   g.plan.left=3;tick(g,4);assert.equal(g.plan.left,0);g.finish(true);
   if(i===slots.length-1)assert(g.plan.done&&g.pinned);
   g.reset('manual');
 }
 assert(!g.plan&&g.practice===2);
}
console.log('PASS rolling 20, 24 plan combinations, freeze excluded, transitions and restoring preferences');
