import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {STEP,fire,updateGun,speedLimit,topSpeed,spread,damage,steady,eye} from '../src/physics.js';
import {FlatScene} from '../src/flat.js';
import {ballistics,through} from '../src/ballistics.js';
import {recordCount,transferRecord,mergeBest} from '../src/training.js';
import {daily,encode,decode,editorCode} from '../src/scenarios.js';
import {angle,dist} from '../src/arena.js';
import {roundData} from '../src/analysis.js';
import {describeDeath} from '../src/practice.js';
import {loseDuel} from './preaim-fixture.mjs';
import {clipNames} from '../src/audio.js';
const options={secondary:'usp',startPistol:true,prep:0,infinite:false};
const init=(o={},seed=45)=>{
 const g=new Match(()=>{},seed);g.configure({...options,...o});g.reset();return g;
};
const tick=(g,n)=>{for(let i=0;i<n;i++)g.step()};
const tap=g=>{g.triggerDown();g.input.shoot=false};
{
 const g=init({practice:5}),p=g.player;
 assert.deepEqual([p.weapon,p.mag,p.reserve,p.previous,p.draw],['usp',12,2,'ak',0]);
 assert.equal(topSpeed(p),240);assert(Math.abs(speedLimit(p)-81.6)<.001);
 const calm=spread(p);p.vx=81.6;assert(steady(p));assert.equal(spread(p),calm);
 p.vx=240;assert(Math.abs(spread(p)-.02027)<1e-9);p.vx=0;p.duck=1;assert(spread(p)<calm);p.duck=0;
 p.pitch=.4;const ray=fire(p,()=>0);assert(ray&&p.mag===11&&p.flash===0);
 for(let n=0;n<169;n++)updateGun(p,STEP);
 assert.equal(fire(p,()=>0),null);updateGun(p,STEP);assert(fire(p,()=>0));assert(spread(p)>calm);
 tick(g,300);assert(spread(p)>calm);g.triggerDown();tick(g,400);assert.equal(p.mag,9);g.input.shoot=false;
 g.input.reload=true;tick(g,90);assert(p.reload>0);g.weaponKey('Digit3');g.weaponKey('KeyQ');tick(g,1000);
 assert.deepEqual([p.mag,p.reserve,p.reload],[9,2,0]);
 g.input.reload=true;tick(g,2201);assert.deepEqual([p.mag,p.reserve],[12,1]);
 g.setInfinite(true);tap(g);assert.equal(p.mag,12);assert(g.quietShot&&g.lastNoise===null);
 assert.equal(damage('head',0,true,'usp'),70);assert(damage('head',32,true,'usp')===55);
 assert(damage('body',20,true,'usp')<damage('body',1,true,'usp'));
 assert(through(ballistics.usp,35,.1,'concrete')>0);assert.equal(through(ballistics.usp,35,.55,'concrete'),0);
}
for(const primary of ['ak','awp'])for(const secondary of ['usp','deagle']){
 const g=init({primary,secondary,duelType:1,infinite:true}),p=g.player;
 assert.equal(p.weapon,secondary);assert.equal(p.infinite,false);assert.equal(p.reserve,0);
 assert.equal(p.mag,secondary==='usp'?12:7);
 assert.equal(p.holster[primary].mag,g.woundStart.mag);assert.equal(p.holster[primary].reserve,1);
 g.weaponKey('Digit1');assert.equal(p.weapon,primary);g.weaponKey('Digit2');assert.equal(p.weapon,secondary);
 const c=decode(encode(g));assert.equal(c.opts.secondary,secondary);assert(c.opts.startPistol);
 const next=init({primary,secondary,practice:5}),q=next.player;
 q.mag=1;q.reserve=0;q.pitch=.5;tap(next);tick(next,1500);assert.equal(q.weapon,primary);
 q.mag=1;q.reserve=0;tick(next,1300);tap(next);assert(next.ended&&!next.win);
}
for(const o of [{practice:4},{practice:1,stopBurst:true},{ballMode:true},{flashMode:true,loopFlash:true}]){
 const g=init(o);g.weaponKey('Digit2');assert(!g.startPistol);assert.equal(g.player.weapon,o.practice===4?'awp':'ak');
}
{
 const g=init({startPistol:false,secondary:'bad'});g.weaponKey('Digit2');assert.equal(g.player.weapon,'deagle');
 const old=daily(new Date('2026-12-30'));assert.equal(decode(old.code).opts.secondary,'deagle');
 const layout=[{x:6.1,z:1.9,yaw:178,duck:true,delay:1.5}];
 const c=decode(editorCode(layout,options));assert.equal(c.opts.secondary,'usp');assert(c.opts.startPistol);assert.deepEqual(c.opts.layout,layout);
}
{
 const g=init({practice:3});g.rng=()=>0;
 const previous=g.roundSeed;
 g.reset(true);assert.equal(g.roundSeed,previous);assert.equal(g.player.weapon,'usp');
 for(const b of [...g.bots]){
  const a=g.player;a.yaw=angle(a,b)-a.rx;a.pitch=Math.atan2(eye(b)-eye(a),dist(a,b))-a.ry;
  tap(g);tick(g,370);if(b.hp>0){a.yaw=angle(a,b)-a.rx;a.pitch=Math.atan2(eye(b)-eye(a),dist(a,b))-a.ry;tap(g);tick(g,370)}
 }
 assert(g.win);assert.equal(g.stats.kills,4);assert.equal(g.transferGun,'usp');assert.equal(roundData(g).mode,'transfer_usp');
 const best=Array(recordCount).fill(0);
 const i=g.recordIndex;assert(i>=276);assert(mergeBest(best,i,2));assert(mergeBest(best,i,1));assert(!mergeBest(best,i,3));assert(mergeBest(best,275,500));assert(!mergeBest(best,275,499));assert.equal(transferRecord({level:2,headOnly:true},'mixed'),257);
 const m=init({practice:3});tap(m);m.weaponKey('Digit1');tick(m,1000);tap(m);assert.equal(m.transferGun,'mixed');
}
{
 const g=init(),p=g.player,b=g.bots[0];g.think=()=>{};p.pitch=.37;
 tick(g,10);tap(g);tick(g,2400);g.lastEnemy=b;g.death=describeDeath(g,b,'body');g.finish(false);
 assert(g.canRetry&&g.tape.ready);g.tape.key(g,'KeyK');
 const killcam=g.tape.frame(),scene3=new FlatScene();
 scene3.update(killcam.camera,killcam.others,16/9,1/60,1,false,false,1,true);
 assert(scene3.m[137].some(Boolean));
 g.tape.key(g,'KeyJ');
 const frame=g.tape.frame();assert.equal(frame.camera.weapon,'usp');
 const scene=new FlatScene();
 for(const left of [true,false])for(const lean of [true,false]){
  scene.setLean(lean);scene.update(frame.camera,frame.others,16/9,1/60,1,left,false,1,true);
  assert(scene.m[135].some(Boolean)&&scene.m[136].some(Boolean));assert(!scene.m[130].some(Boolean)&&!scene.m[125].some(Boolean));assert(scene.data.every(Number.isFinite));
 }
 assert(g.rewind());assert.equal(g.player.weapon,'usp');assert.equal(g.player.mag,11);assert(!g.ranked);
 const course=init({practice:2});loseDuel(course);assert(course.rewind());assert.equal(course.player.weapon,'usp');
}
for(const hand of [false,true]){
 const g=init({practice:5}),p=g.player,scene=new FlatScene();
 scene.update(p,g.bots,16/9,1/60,1,hand,false,1);
 assert(scene.m[135].some(Boolean)&&scene.m[136].some(Boolean));
 g.weaponKey('Digit1');scene.update(p,g.bots,16/9,1/60,1,hand,false,1);
 assert(!scene.m[135].some(Boolean)&&!scene.m[136].some(Boolean));
}
assert.equal(clipNames.indexOf('usp'),18);
console.log('PASS 10.27 USP-S, finite / unlimited, timing, switch, wounded, transfer, challenge codes, replay and B');
