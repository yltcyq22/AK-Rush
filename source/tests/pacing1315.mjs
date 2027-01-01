import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {layout} from '../src/course.js';
import {move,person,speed,STEP} from '../src/physics.js';
import {canSee,hulls,pathFree,randomStream,slab,starts,LIMIT,MAX} from '../src/arena.js';

// Check all four corners of a guard, including the limits of an AD sweep,
// from each original handover position. Use exact hulls as the reference.
function clear(a,ay,b,by,pad=0){
  return hulls.every(h=>slab(a.x,ay,a.z,b.x-a.x,by-ay,b.z-a.z,h,1,pad)===Infinity);
}
let layouts=0;
for(const side of [-1,1])for(const leg of [-1,1])for(const classic of [true,false]){
  for(let seed=1;seed<=18;seed++){
    const count=4+seed%3,marks=layout(randomStream(9241*seed),side,leg,count,classic);
    assert.equal(marks.length,count);
    for(let j=0;j<12;j++){
      const a={x:side*1.6+1.15*Math.cos(j*Math.PI/6),z:leg*10.9728+1.15*Math.sin(j*Math.PI/6)};
      for(const m of marks){
        const pad=m.rail ? .35 : .27;
        for(const x of m.rail?[m.x,m.rail.lo,m.rail.hi]:[m.x]){
          for(const dx of [-pad,pad])for(const dz of [-.27,.27]){
            assert.equal(clear(a,1.63,{x:x+dx,z:m.z+dz},1.63),false);
          }
        }
      }
    }
    layouts++;
  }
}
const rng=randomStream(5711),point=()=>({x:rng()*26-13,z:rng()*33-16.5});
for(let i=0;i<16000;i++){
  const a=point(),b=point(),ay=rng()*3,by=rng()*3,pad=.25+.21*rng();
  assert.equal(canSee(a,ay,b,by),clear(a,ay,b,by));
  assert.equal(pathFree(a,b,pad),clear(a,.3,b,.3,pad));
}
console.log('PASS',layouts,'spawn and guard sweeps, 32000 exact sight and path checks');

// Separate a friction stop from collision with the ramp or boundary.
for(const [i,a] of starts.entries()){
  const p=person(0,'YOU',a.x,a.z,0,'ak','deagle');
  const tick=(dx,n)=>{for(let j=0;j<n;j++)move(p,dx,0,false,false,false,STEP,()=>{})};
  tick(-1,336);assert.equal(speed(p),MAX);
  const full={...p};
  tick(0,91);assert(speed(p)>LIMIT);
  Object.assign(p,full);
  tick(1,92);assert(speed(p)<LIMIT);
  Object.assign(p,full);
  tick(-1,685-336);tick(0,91);
  if(i===4||i===5)assert.equal(speed(p),0);
  else assert(speed(p)>LIMIT);
}
console.log('PASS full-speed coast, counter-strafe and outer collisions across six spawns');

// Hold a physical movement key across a death retry. No second keyDown
// arrives from AppKit until the key is physically released and pressed.
const ctx=vm.createContext({});
vm.runInContext('Date.now=()=>13833;Math.random=()=>.341;',ctx);
vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core,state=()=>JSON.parse(c.state());
c.start(JSON.stringify({cross:5,best:[],color:0,prep:0,practice:0,count:5,level:2,autoNext:false,sensitivity:.8}),true,true,0);
let t=0;
while(t<30&&!state().ended){c.tick(t+=.1,1280,720,120);c.clearSounds()}
assert.equal(state().player.hp,0);
c.input('key','KeyD',1,t);c.input('key','KeyB',1,t);
const start=state().player;
assert(state().retrying);
c.tick(t+=.11,1280,720,120);
assert(state().player.x>start.x+.05);
c.input('key','KeyD',0,t);
for(let i=0;i<4;i++)c.tick(t+=.1,1280,720,120);
const stopped=state().player.x;
c.tick(t+=.05,1280,720,120);
assert.equal(state().player.x,stopped);
console.log('PASS native death retry keeps D held and releases normally');
