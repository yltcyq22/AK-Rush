import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {guardSight} from '../src/course.js';
import {startExercise,encode,decode} from '../src/scenarios.js';
import {angle,dist,isFree,OUTER} from '../src/arena.js';
import {eye} from '../src/physics.js';
import {mixedTitle} from '../src/mixed.js';
const g=new Match(undefined,57),tick=n=>{while(n-->0&&!g.ended)g.step()};
const layout=q=>[q.player.x,q.player.z,q.bots.map(b=>[b.x,b.z,b.duck,b.hidden]),q.drill?.cue?.style,q.duel?.idx];
const hit=b=>{
 const p=g.player;p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;
 g.rng=()=>0;g.triggerDown();g.input.shoot=false;
};
assert(startExercise(g,{prep:0,infinite:true,level:1},{kind:'mixed'}));
const counts=new Map(),other=new Match(undefined,33);let last='',feints=0;
for(let i=0;i<140;i++){
 g.reset();
 const a=g.exercise.current.id,s=g.sideOverride,p=g.player,c=encode(g);
 assert.notEqual(a,last);last=a;
 assert.equal(g.level,1);assert.equal(g.noGuide,true);
 counts.set(a,1+(counts.get(a)||0));
 assert(decode(c).opts.mixedStart);assert(isFree(p.x,p.z));
 // On a 90 degree horizontal camera the inside edge must be in frame.
 assert(Math.abs(p.x)-(OUTER.x-OUTER.w/2)<p.z-(OUTER.z+OUTER.d/2));
 assert(startExercise(other,{prep:0},{kind:'friend',codes:[c]}));other.reset();
 assert.deepEqual(layout(other),layout(g));
 assert.equal(encode(other),c);assert(!g.ranked);
 if(mixedTitle(g)==='假脚步')feints++;
 tick(1200);assert.equal(p.hp,100);
 assert(!g.bots.some(b=>!b.hidden&&guardSight(p,b)));
 assert(g.duel?.cast==null);
 g.input.s=-s;tick(446);g.input.s=0;tick(220);
 if(g.flashMode){
   assert(g.duel.cast);
   while(!g.ended&&g.clock<3&&g.duel.phase==='waiting')tick(1);
   tick(45);p.yaw=s*1.65;tick(Math.ceil(g.duel.flight*1000));p.yaw=0;assert(g.duel.dodged);
 }
 for(let j=0;j<65&&!g.ended;j++){
   const b=g.bots.find(b=>!b.hidden&&b.hp&&guardSight(p,b));if(b)hit(b);
   tick(110);
 }
 assert(g.ended&&g.win,a);
}
assert.equal(counts.size,7);assert([...counts.values()].every(v=>v===20));assert(feints>0&&feints<20);
assert(startExercise(g,{prep:2,level:1},{kind:'mixed',dynamic:true}));g.reset();
for(let i=0;i<8;i++){
 const c=encode(g);g.freeze=0;g.finish(true);
 g.reset('auto');const fresh=encode(g);assert.notEqual(fresh,c);
 g.reset(true);assert.equal(encode(g),c);g.finish(true);
 g.reset(false);assert.equal(encode(g),fresh);
}
assert.equal(g.level,2);
for(let i=0;i<8;i++){g.finish(false);g.reset()}
assert.equal(g.level,1);
console.log('PASS seven mixed encounters × 20 including feints, spawn safety, full real bot rounds with assisted aim, codes, retries, adaptive levels');
