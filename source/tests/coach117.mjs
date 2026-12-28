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
let rear=0;
for(let i=0;i<500;i++){
  const g=start(131*i),d=g.drill;
  assert(d.spots[0].z<=g.player.z-.98);assert(d.spots[4].z>=-g.player.z+.98);
  const free=start(131*i,{allAngles:true});
  rear+=+(free.drill.spots[0].z>free.player.z);
}
assert(rear>100);console.log('PASS 500 starts per leg, behind spawn 0, all angles',rear);
for(const held of [0,23,79,80]){
  const g=start(77,{noGuide:true}),d=g.drill,p=g.player,b=g.bots[0];
  assert.equal(courseHint(g),'');assert(statRows(g).length);
  Object.assign(p,d.exit);b.hp=0;updateCourse(g);assert.equal(d.index,1);
  const entry={...d.entry};Object.assign(p,d.stop);
  tick(g,held);assert.equal(d.checked,held===80);
  p.z=3.25;tick(g,1);
  if(held===80){assert(d.cleared&&!g.ended);continue}
  assert.equal(d.fault.held,held);assert.equal(d.fault.missing,80-held);
  assert(courseReview(g).join('').includes('还差 '+(80-held)));
  assert.equal(roundData(g).m.skipFail,1);
  assert(g.rewind());assert.equal(g.drill.index,1);assert.deepEqual(g.drill.entry,entry);
  assert.equal(g.drill.single,true);assert.equal(g.drill.rounds.length,0);
  Object.assign(g.player,g.drill.stop);tick(g,80);g.bots[0].hp=0;Object.assign(g.player,g.drill.exit);tick(g,1);
  assert(g.ended&&g.win&&g.session.rounds===1);assert.equal(roundData(g),null);
  assert(g.rewind());g.reset(true);assert.deepEqual(g.drill.spots,d.spots);assert(!g.retrying&&g.drill.index===0);
}
for(const seed of [0,348]){
 const g=start(seed),d=g.drill;
 for(let i=0;i<8;i++){
   assert.equal(d.index,i);d.cleared=true;g.bots[0].hp=0;Object.assign(g.player,d.exit);updateCourse(g);
   if(d.turn){Object.assign(g.player,d.exit);updateCourse(g)}
   if(i===6)break;
 }
 const x=d.entry.x;g.input.jump=true;g.step();
 assert(g.rewind());assert.equal(g.drill.index,7);assert.equal(g.player.x,x);
 assert.equal(g.player.half,-d.home);assert.equal(g.drill.leg,-1);
}
console.log('PASS 0,23,79,80 ms, eighth segment B, one stage only, no extra credit, Y all eight, Tab');
{
 const g=start(524);tick(g,2850);g.input.f=1;tick(g,650);const t=g.tape;
 assert(g.ended&&t.ready);t.key(g,'KeyK');tick(g,4200);assert(t.paused&&t.playing);
 const end=t.at;t.key(g,'ArrowLeft');assert(t.at<end);const pos=t.frame().camera.z;
 t.key(g,'ArrowRight');assert(t.frame().camera.z<pos);
 t.drag(true);t.scrub(-900);assert.equal(t.at,0);assert(t.frame().camera.z>pos);
 t.drag(false);t.key(g,'Space');tick(g,30);assert(t.at>0);t.key(g,'Space');
 const frozen=t.at;tick(g,250);assert.equal(t.at,frozen);t.key(g,'KeyK');assert(!g.pinned);
}
{
 const g=start(),p=g.player,d={spot:{x:4,z:-8}};
 for(const [n,letter] of [[0,'S'],[4,'A'],[8,'B'],[16,'C']]){
   p.yaw=angle(p,d.spot)+n*DEG;gradeReturn(d,p,d.spot);assert.equal(d.grade,letter);
 }
 g.drill.error={x:-4,y:6};g.finish(false);const m=roundData(g).m;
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
