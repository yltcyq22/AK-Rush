import assert from 'node:assert/strict';
import {canSee,movingSight,hulls,cover,randomStream,R} from '../src/arena.js';

let comparisons=0,changes=0;
const rand=randomStream(230056);
const x=()=>rand()*26-13,z=()=>rand()*33-16.5,height=()=>1.12+rand()*.55;
function check(k,a,ay,b,by){
  const expected=canSee(a,ay,b,by);
  assert.equal(movingSight(a,ay,b,by,k),expected,'moving line '+comparisons);
  comparisons++;
  return expected;
}
// Reuse the same key while both endpoints and both heights vary.
// Include teleports, swapped ends, free-space probes and box-top jumps.
for(let j=0;j<2000;j++){
  const key={},a={x:x(),z:z()},b={x:x(),z:z()};
  let prior=check(key,a,height(),b,height());
  for(let i=0;i<80;i++){
    a.x+=rand()*.012-.006;a.z+=rand()*.012-.006;
    b.x+=rand()*.016-.008;b.z+=rand()*.016-.008;
    if(i===26){a.x=x();a.z=z()}
    if(i===55){b.z=z();b.x=x()}
    const ay=i%13===8?2.4384:i%13===9?0:height(),by=i%19===0?3.44:height();
    const open=i%21===0?check(key,b,by,a,ay):check(key,a,ay,b,by);
    if(prior!==open)changes++;
    prior=open;
  }
}
// Side-step across each of the tilted box edges at sub-mm spacing.
for(const b of cover)for(const e of b.edges||[]){
  const key={};
  for(const sign of [-1,1]){
    let prior;
    for(let j=-500;j<=500;j++){
      const d=j*.00025*sign;
      const a={x:e.x-e.dx+e.nx*d,z:e.z-e.dz+e.nz*d};
      const b={x:a.x+3*e.dx,z:a.z+3*e.dz};
      const open=check(key,a,1.6256,b,1.15);
      if(prior!=null&&open!==prior)changes++;
      prior=open;
    }
  }
}
// The eyes can clear the sloping part of a bank at head height.
for(const h of hulls.filter(b=>b.axis)){
  const k={},a={x:0,z:0},b={x:0,z:0};
  a[h.axis]=h.sign*(h.base-R);
  b[h.axis]=h.sign*(h.base+R);
  for(let i=1;i<=2800;i++)check(k,a,i/1000,b,i/1000);
}
assert(changes>500);
console.log('PASS',comparisons,'moving rays,',changes,'visibility transitions including jumps and corners');
