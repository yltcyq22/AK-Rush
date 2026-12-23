import assert from 'node:assert/strict';
import {Match} from '../src/match.js';import {MAX,LIMIT,U,randomStream,canSee,spawn,dist,isFree,cover,R} from '../src/arena.js';
import {STEP,move,person,speed,spread,eye,fire,updateGun,hitBody,trace} from '../src/physics.js';
const rng=randomStream(35);
const quiet=()=>{const g=new Match(()=>{},741);while(g.freeze)g.step();for(const b of g.bots)b.ai.wake=1e4;return g};
const keys=(g,s,f,t)=>{g.input.s=s;g.input.f=f;for(let i=0;i<t;i++)g.step()};
for(const [s,f] of [[1,0],[-1,0],[0,1],[0,-1],[-1,1],[1,1]]){
 const g=quiet();const p=g.player;
 p.x=-7.2;p.z=2.33;
 keys(g,s,f,640);
 assert(speed(p)>214);
 keys(g,-s,-f,74);assert(!g.attempt.reached);
 keys(g,-s,-f,1);assert(g.attempt.reached&&g.attempt.opposite&&g.attempt.elapsed===75);
 g.triggerDown();assert(g.lastShot.ok&&g.lastShot.opposite);
}
const timed=quiet(),shots=[];timed.emit=(event,p)=>{if(event==='shot'&&!p.id)shots.push(timed.clock)};
timed.triggerDown();keys(timed,0,0,2950);assert.equal(shots.length,30);
assert(Math.abs(shots.at(-1)-2.90)<=STEP+.0001);assert.equal(timed.player.mag,0);
timed.input.shoot=false;keys(timed,0,0,3060);assert.equal(timed.player.mag,30);assert.equal(timed.player.reserve,2);
console.log('30发用时',shots.at(-1),'秒, 近似射速',Math.round(60*29/shots.at(-1)));
const trials=20000;
for(const v of [0,65,73,85,130,215]){
 let hits=0,falloff=0;
 for(let i=0;i<trials;i++){
   const p=person(0,'test',0,10,0);p.vx=v;
   const ray=fire(p,rng);const err=Math.hypot(ray.dx,ray.dy)*15;
   if(err<=.1515)hits++;falloff+=err;
 }
 console.log('15m',v+' u/s',hits/trials,falloff/trials);
 if(v<=73)assert.equal(hits,trials);if(v===215)assert(hits/trials<.07);
}
const wall=cover.find(c=>c.label==='gate'&&c.z>0&&c.x<0);
const s=quiet();s.player.x=-1.08;s.player.z=spawn.z;s.player.vz=-155;s.player.yaw=0;s.input.jump=true;
let peak=0;for(let j=0;j<1200;j++){s.input.f=1;s.step();peak=Math.max(peak,s.player.y);assert(isFree(s.player.x,s.player.z,R-1e-5))}
assert(peak>1.44&&peak<1.46);assert(s.player.z>wall.z);assert.equal(s.player.y,0);
let count=0;
for(let j=0;j<400;j++){
 const m=new Match(()=>{},j*192+963);for(const b of m.bots)assert(isFree(b.x,b.z));while(m.freeze)m.step();
 for(let i=0;i<2500&&!m.ended;i++){if(i%133===0){m.input.f=rng()>.5?1:0;m.input.s=(rng()*3|0)-1;m.player.yaw=rng()*6.28}
 m.step();count++;for(const p of m.actors)assert(Number.isFinite(p.x+p.z+p.y+p.hp));}
}
console.log('positions and collision checks passed',count);
