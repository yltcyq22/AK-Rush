import assert from 'node:assert/strict';
import {person,move,updateGun,STEP,FOCUS} from '../src/physics.js';
import {R,hulls} from '../src/arena.js';

// A player who has released the keys still settles, crouches and slides
// out of the half-map divider. Exercise both the 1 ms and variable steps.
for(const dt of [STEP,.003,.011]){
  const p=person(0,'rest',0,0,0);
  Object.assign(p,{range:true,x:0,z:12,stride:.23,lean:-.16,facing:.4,moveHeat:.46});
  for(let i=0;i<100;i++){
    const {lean,facing,stride,moveHeat}=p;
    move(p,0,0,false,true,false,dt);
    assert.equal(p.lean,lean+(0-lean)*(1-Math.exp(-dt*15)));
    assert.equal(p.facing,facing+(0-facing)*(1-Math.exp(-dt*13)));
    assert.equal(p.stride,stride+(0-stride)*(1-Math.exp(-dt*20)));
    assert.equal(p.moveHeat,Math.max(0,moveHeat-dt));
    assert.equal(p.y,0);assert.equal(p.z,12);
  }
  assert(p.duck>0);
  Object.assign(p,{range:false,half:1,x:-.1,z:13});
  move(p,0,0,false,false,false,dt);
  assert.equal(p.x,R);
}
// Ground movement must still test the support below elevated players.
const edge=person(1,'edge',0,0,0);
Object.assign(edge,{y:hulls[0].h,z:13});
move(edge,0,0,false,false,false,STEP);
assert(edge.y<hulls[0].h&&!edge.ground);
let land=0;
for(let i=0;i<1300;i++)move(edge,0,0,false,false,false,STEP,e=>{if(e==='land')land++});
assert(edge.ground&&edge.y===0&&land===1);

// An expired timer is allowed to transition into another live timer.
const p=person(0,'bolt',0,0,0,'awp');
Object.assign(p,{cool:1.455,rescope:2,hurt:.43,tag:.31,draw:1,flash:.045,jumpWait:.39});
p.holster.deagle.cool=.225;
for(let i=0;i<1454;i++)updateGun(p,STEP);
assert(p.cool>0&&!p.zoom&&p.rescope===2);
updateGun(p,STEP);
assert.equal(p.zoom,2);assert.equal(p.focus,FOCUS);
for(let i=0;i<100;i++)updateGun(p,STEP);
for(const key of ['rescope','cool','focus','zoomTime','hurt','tag','draw','flash','jumpWait'])assert.equal(p[key],0,key);
assert.equal(p.holster.deagle.cool,0);
console.log('PASS grounded pose settling, side wall, raised floor, bolt transition and simultaneous timers');
