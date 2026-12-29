import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {autoAdvance,seriesLabel,seriesMode} from '../src/series.js';
import {roundDelay,resultTitle,statRows} from '../src/training.js';
import {roundData} from '../src/analysis.js';
import {isFree,R,canSee,dist,angle} from '../src/arena.js';
import {eye} from '../src/physics.js';
import {ballValues,ballRecord,saveBallScore} from '../src/balls.js';
import {updateCourse} from '../src/course.js';
import {beginPlan} from '../src/plan.js';
import {loseDuel} from './preaim-fixture.mjs';
function start(options,seed=42){
  const g=new Match(undefined,seed);g.configure({prep:0,infinite:true,...options});g.reset();return g;
}
const tick=(g,n)=>{while(n-->0)g.step()};
for(const run of [1,2])for(const opts of [{},{practice:1},{practice:2},{practice:3},{practice:4},{flashMode:true},{flashMode:true,loopFlash:true},{ballMode:true},{ballMode:true,ballStop:true}]){
 const g=start({...opts,duelRun:run,courseRun:run,practiceRun:run,flashRun:run,ballRun:run,prep:3});
 const seed=g.roundSeed,layout=()=>JSON.stringify([g.startIndex,g.drill?.spots,g.player.balls?.targets,g.bots.map(b=>[b.x,b.z])]);
 const old=layout();assert.equal(g.run,run);assert.equal(g.freeze,3000);
 tick(g,3000);g.finish(true);assert(autoAdvance(g,{autoNext:false}));
 g.reset('auto');assert.equal(g.freeze,0);assert.equal(g.roundSeed===seed,run===2);
 if(run===2)assert.equal(old,layout());
 g.reset('manual');assert.notEqual(g.roundSeed,seed);assert.equal(g.freeze,3000);
}
assert.equal(seriesMode({practice:1,practiceRun:3}),0);
assert.equal(seriesMode({flashMode:true,flashRun:3}),0);
assert.equal(seriesMode({ballMode:true,ballRun:-1}),0);
const plan=start({duelRun:3});
beginPlan(plan,{duelRun:3,courseRun:3},[['preaim',1]]);plan.reset();assert.equal(plan.run,0);
plan.plan.left=0;plan.reset('manual');assert.equal(plan.run,3);
console.log('PASS 10.23 nine families, repeat and rotate, fresh countdown, plan isolation');
const allBoxes=new Set(),faces=new Set();
let guards=0,slits=0;
for(let i=1;i<=900;i++){
 const n=4+i%3,g=start({practice:2,courseRun:2,preaimCount:n,allAngles:true,level:Math.floor(i/3)%3},i*211);
 const d=g.drill,marks=structuredClone(d.spots);
 for(const leg of [1,-1]){
   const origin={x:d.home*leg*1.6,z:leg*10.9728};
   const list=d.spots.slice(leg===1?0:n,leg===1?n:2*n);
   assert.equal(list.length,n);assert(list.every(p=>p.kind==='free'));
   for(const q of list){
     guards++;const z=q.z*leg,x=Math.abs(q.x);
     assert(q.x*d.home*leg>=R&&isFree(q.x,q.z)&&dist(q,origin)>=7&&z<9.45);
     assert(!canSee(q,1.63,origin,1.63));
     if(x<2.6&&(Math.abs(z)<1.1||z< -4&&z> -5.36))slits++;
     if(x>7.3&&z< -10.6){
       allBoxes.add(Math.sign(q.x)+'/'+Math.sign(q.z));
       faces.add(z<-14?'back':z> -11.79?'front':'side');
     }
   }
 }
 if(i<120){
   g.input.s=d.side;tick(g,315);
   assert(g.player.hp===100&&g.bots.every(b=>b.mag===30));
   const first=g.bots,second=g.guards[1];
   for(const b of first)b.hp=0;
   d.left=0;Object.assign(g.player,d.exit);updateCourse(g);
   assert(d.turn&&g.bots===first&&first.every(b=>b.hp===0));
   Object.assign(g.player,d.exit);updateCourse(g);
   assert(g.bots===second&&first.every(b=>b.hp===0));assert.deepEqual(d.spots,marks);
   assert.deepEqual(second.map(b=>[b.x,b.z]),marks.slice(n).map(q=>[q.x,q.z]));
 }
}
assert(slits>0);assert.equal(allBoxes.size,4);assert.equal(faces.size,3);
console.log('PASS 10.23 four corners, three faces, no spawns behind either entry, immutable return',guards,slits);
// A real jump can carry the camera above the near crate. Do not
// conflate this exposure with the protected standing spawn.
{
 let hurt=0;
 for(let i=0;i<36;i++){
  const g=start({practice:2,preaimCount:6,level:2},i*1729);
  tick(g,1800);assert.equal(g.player.hp,100);assert(!g.drill.note);
  const never=g.bots.every(b=>b.mag===30);assert(never);
  g.input.jump=true;tick(g,1);g.input.jump=false;
  let exposed=false;
  for(let t=0;t<850&&!g.ended;t++){
    g.step();
    if(!g.player.ground&&g.bots.some(b=>canSee(g.player,eye(g.player),b,eye(b))))exposed=true;
  }
  assert.equal(g.drill.note?.code==='jump',exposed);
  if(g.stats.taken){assert(exposed);hurt++}
 }
 assert(hurt>0);console.log('PASS 10.23 covered spawn, real jump exposure and damage',hurt);
}
for(const practice of [0,2]){
 const g=start({practice,duelRun:3,courseRun:3,level:0});
 assert(!g.ranked&&g.wave===1);
 // Force a clear line and fire through the normal weapon/damage path.
 g.think=()=>{};g.rng=()=>0;const p=g.player;
 const side=g.drill?.side||1;
 Object.assign(p,{hp:51,x:6.35*side,z:10,yaw:0,pitch:0});
 for(const b of g.bots.slice(1))b.hidden=true;
 const b=g.bots[0];Object.assign(b,{x:p.x,z:5});
 tick(g,200);p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p),5);
 g.triggerDown();g.input.shoot=false;assert.equal(b.hp,0);assert.equal(p.hp,76);
 g.recordKill();assert.equal(p.hp,100);
 p.hp=47;g.stats.kills=practice?8:5;g.finish(true);assert.equal(roundData(g),null);
 const prev=g.roundSeed;g.reset('auto');assert.notEqual(g.roundSeed,prev);
 assert.equal(g.player.hp,47);assert.equal(g.wave,2);assert.equal(g.priorKills,practice?8:5);
 assert(seriesLabel(g).includes('第 2 波'));assert.equal(statRows(g)[0][1],2);
 g.stats.kills=2;g.finish(false);assert.equal(g.session.bestRun,(practice?8:5)+2);
 g.reset('auto');assert.equal(g.wave,1);assert.equal(g.player.hp,100);assert.equal(g.priorKills,0);
 for(const manual of [true,'manual']){g.finish(true);g.reset(manual);assert.equal(g.wave,1)}
}
{
 const g=start({practice:2,courseRun:3,preaimCount:6});loseDuel(g);
 assert(g.death&&g.tape.ready&&roundDelay(g)===8);assert.match(resultTitle(g),/阵亡复盘/);
 assert.equal(roundData(g),null);
 assert(g.rewind()&&g.drill.single);g.player.hp=50;g.recordKill();assert.equal(g.player.hp,50);
 g.finish(true);g.reset('auto');assert.equal(g.wave,1);assert.equal(g.player.hp,100);
}
console.log('PASS 10.23 healing, wave carry, death, retries, real guard fire and record isolation');
for(const ballStop of [true,false]){
 const g=start({ballMode:true,ballStop,ballRun:3,prep:1,ballCount:5});
 const settings={best:[],autoNext:true};
 assert(!g.settleBalls());tick(g,1000);
 if(ballStop){g.input.s=1;tick(g,300);g.input.s=0;tick(g,500)}
 for(let i=0;i<10;i++){
   tick(g,30100);const p=g.player,q=p.balls.targets[0];
   p.yaw=angle(p,q);p.pitch=Math.atan2(q.y-eye(p),dist(p,q));
   g.triggerDown();g.input.shoot=false;
   assert(!g.ended);assert.equal(g.stats.hits,i+1);assert.equal(p.balls.targets.length,5);
 }
 assert(ballValues(g,settings).time>=301);
 assert(g.settleBalls()&&!g.settleBalls());assert.equal(g.session.rounds,1);
 assert(!autoAdvance(g,settings));assert(!saveBallScore(g,settings));
 assert.equal(ballRecord(g),null);assert.equal(roundData(g),null);assert.deepEqual(settings.best,[]);
}
console.log('PASS 10.23 both unlimited balls, 5 min, manual finish and separate scores');

// A held AK trigger while the magazine is being changed is not a shot.
{
 const g=start({practice:2,infinite:false}),p=g.player;
 p.mag=14;Object.assign(g.input,{reload:true,s:g.drill.side,shoot:true});
 tick(g,195);assert(p.reload>0);assert.equal(g.stats.shots,0);assert.equal(g.drill.note,null);
 p.reload=0;g.step();assert.equal(g.stats.shots,1);assert.equal(g.drill.note.code,'moving');
}
for(const stop of ['manual',true]){
 const g=start({practice:2,courseRun:3});
 g.stats.kills=3;g.stats.hits=3;g.stats.shots=4;g.recordKill();
 g.reset(stop);assert.equal(g.priorKills,0);assert.equal(g.session.bestRun,3);assert.equal(g.session.kills,3);
 g.finish(true);g.reset('auto');assert.equal(g.wave,2);
 g.reset(stop);assert.equal(g.session.bestWave,2);assert.equal(g.session.kills,3);
 assert.equal(g.wave,1);assert.equal(g.player.hp,100);
 g.resetSession();g.reset();assert.equal(g.session.bestRun,0);
}
for(const mode of [0,1,2,3]){
 const g=start({practice:2,courseRun:mode,preaimCount:6,infinite:false,prep:3});
 for(let j=0;j<64;j++){
   const d=g.drill,home=d.home,old=structuredClone(d.spots),p=g.player,b=g.guards[1];
   g.freeze=0;
   for(const foe of g.bots)foe.hp=0;
   d.left=0;Object.assign(p,d.exit);updateCourse(g);assert(d.turn);
   g.triggerDown();assert(!g.input.shoot);
   g.input.shoot=g.input.tap=true;g.input.pressedAt=1;
   Object.assign(p,d.exit);p.hp=52;p.mag=11;
   g.step();assert.equal(d.leg,-1);assert.equal(g.bots,b);assert(!g.input.shoot&&!g.input.tap);
   assert.equal(g.input.pressedAt,null);assert.equal(p.mag,11);assert.equal(g.stats.shots,0);
   assert.equal(g.lastShot,null);assert.equal(p.hp,52);assert.equal(d.left,6);
   g.triggerDown();assert.equal(g.stats.shots,1);assert.equal(p.mag,10);g.input.shoot=false;
   for(const foe of b)foe.hp=0;
   d.left=0;Object.assign(p,d.exit);g.step();assert(g.win);
   g.reset('auto');assert.equal(g.player.hp,mode===3?52:100);assert.equal(g.wave,mode===3?j+2:1);
   if(mode===2)assert.deepEqual(g.drill.spots,old);
   if(mode===1||mode===3)assert.equal(g.drill.home,-home);
 }
 g.reset('manual');const a=structuredClone(g.drill.spots);
 g.reset(true);assert.deepEqual(g.drill.spots,a);
 if(!mode){
   g.freeze=0;g.finish(true);g.reset('auto');assert(g.freeze);g.reset(true);
   assert.deepEqual(g.drill.spots,a);
 }
}
console.log('PASS 10.23.1 256 full transitions, trigger released, no phantom shots, best run, T Y and both lanes');
import {guardSight} from '../src/course.js';
{
 const g=start({practice:2,preaimCount:6,courseRun:1});
 let rays=0,edges=0;
 for(let i=0;i<64;i++){
  const p=g.player,d=g.drill;
  for(let j=0;j<420;j++){
   p.x=d.side*(1.6+Math.min(5.4,j/27));
   p.z=10.97-Math.max(0,j-147)*.083;
   p.duck=Math.max(0,Math.sin(j/23));p.y=1.45*Math.max(0,Math.sin(j/37));
   for(const b of g.bots){
    const last=b.sightRay?.open;
    const direct=canSee(b,eye(b),p,eye(p));
    assert.equal(guardSight(p,b),direct);assert.equal(guardSight(p,b),direct);
    assert.equal(guardSight(p,b),canSee(p,eye(p),b,eye(b)));
    if(last!=null&&direct!==last)edges++;rays++;
   }
  }
  g.finish(false);g.reset('auto');
 }
 assert(edges>200);console.log('PASS 10.23.1 sight lines and transitions',rays,edges);
}
