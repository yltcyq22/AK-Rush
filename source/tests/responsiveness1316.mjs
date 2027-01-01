import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Match} from '../src/match.js';
import {damage,eye,person} from '../src/physics.js';
import {randomStream,canSee,isFree,cover} from '../src/arena.js';
import {FlatScene,vertices,indexScene} from '../src/flat.js';

for(const primary of ['ak','awp'])for(const startPistol of [false,true]){
  const g=new Match(()=>{},49),hp=new Set();
  g.configure({duelType:1,prep:0,primary,startPistol,secondary:'usp',infinite:true});
  for(let i=0;i<120;i++){
    g.reset('manual');const p=g.player;
    assert(p.hp>=35&&p.hp<=40&&!p.infinite);hp.add(p.hp);
    assert.equal(g.woundStart.hp,p.hp);
    assert.deepEqual(g.woundStart,{hp:p.hp,mag:startPistol?p.holster[primary].mag:p.mag,count:g.bots.length});
    const before=g.woundStart;g.reset(true);assert.deepEqual(g.woundStart,before);
  }
  assert.equal(hp.size,6);
}
for(const [height,hits,part] of [[.92,2,'gut'],[1.29,2,'chest'],[1.64,1,'head']]){
  const g=new Match(()=>{},49);
  g.configure({duelType:1,prep:0});
  for(let i=0;i<100&&g.player.hp!==35;i++)g.reset('manual');
  const p=g.player,b=g.bots[0];assert.equal(p.hp,35);
  Object.assign(p,{x:6,z:6,yaw:0});
  for(const a of g.bots)a.hidden=a!==b;
  Object.assign(b,{x:6,z:-4,yaw:Math.PI,pitch:Math.atan2(height-eye(b),10)});
  g.botRandom=()=>0;
  g.shoot(b);assert.equal(g.stats.taken,damage(part,10,false,'ak'));
  if(hits===2){
    assert(!g.ended&&p.hp>0);
    b.cool=b.rx=b.ry=b.seq=b.phase=0;b.idle=3;
    g.shoot(b);
  }
  assert(g.ended&&p.hp===0);assert.equal(g.death.zone,part);
}
console.log('PASS 35–40 HP, 480 seeded rerolls and Y retries, live AK gut, chest and head damage');

const rng=randomStream(18375),scene=new FlatScene();
const loc=()=>{let x,z;do{x=rng()*24-12;z=rng()*31-15.5}while(!isFree(x,z));return {x,z}};
let hidden=0;
for(let i=0;i<12000;i++){
  const p=loc(),a=loc(),v=scene.coverView;
  v.prepare(p.x,p.z);
  if(!v.hides(a.x,a.z))continue;
  hidden++;
  for(let j=0;j<16;j++){
    const theta=j*Math.PI/8;
    const q={x:a.x+1.18*Math.cos(theta),z:a.z+1.18*Math.sin(theta)};
    assert(!canSee(p,1.63,q,1.87));
  }
}
assert(hidden>500);
// Sample the actual model, including the rifle and foot shadow. Identity
// world coordinates let us bound every vertex before perspective division.
// The ball arena reuses early transform slots. Inspect only the actual
// warehouse draw list for one visible enemy, ignoring the flash slot.
const {mesh,indices,groups}=indexScene(vertices(true));
const parts=new Set(),calls=groups(1,'ak')[1];
for(let j=0;j<calls[0];j++){
  const start=calls[2*j+1],end=start+calls[2*j+2];
  for(let k=start;k<end;k++){
    const i=indices[k]*7;
    if(mesh[i+6]>=1&&mesh[i+6]<=17)parts.add(i);
  }
}
assert(parts.size>100);
for(let i=0;i<250;i++){
  const a=person(1,'',0,0,6.28*rng());
  Object.assign(a,{duck:rng(),pitch:rng()*1.3-.65,hurt:rng(),headHit:i%2===0,
    stride:rng(),kick:rng(),lean:rng()*2-1,facing:rng()*2-1,bob:rng()*20,reload:rng()*2.4});
  scene.actor(a,0);
  for(const j of parts){
    const m=scene.m[mesh[j+6]],x=mesh[j],y=mesh[j+1],z=mesh[j+2];
    const coord=k=>m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12];
    assert(Math.hypot(coord(0),coord(2))<1.18&&coord(1)<2.3);
  }
}
const box=cover.find(b=>b.label==='gate'&&b.z>0&&b.x>0);
const p=person(0,'',box.x,11,0),a=person(1,'',box.x,-1,Math.PI);
const shown=()=>{scene.update(p,[a],16/9,.004,0);return !!(scene.mask&1)};
assert(!shown());a.flash=.01;assert(shown());a.flash=0;
a.dead=.15;assert(shown());a.dead=0;
p.y=1;assert(shown());p.y=0;
a.x=8;assert(shown());
console.log('PASS',hidden,'fully occluded rigs, bounds, edge peeks, flashes, falls and raised viewpoint');

// Rendering can pause without delaying automatic fire. Rejoining the frame
// clock must never advance a shot twice or replay a drained sound command.
const make=()=>{
  const ctx=vm.createContext({});
  vm.runInContext('Date.now=()=>13833;Math.random=()=>.341',ctx);
  vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
  const c=ctx.core;
  c.start(JSON.stringify({prep:0,practice:5,level:0,volume:.6,best:[],sensitivity:.8,cross:5,color:0}),true,true,0);
  c.tick(.001,1280,720,360);c.clearSounds();c.input('click',1,0,.002);
  return c;
};
const regular=make(),delayed=make();
function events(c){const a=Array.from(c.channels.slice(1,1+7*c.channels[0]));c.clearSounds();return a}
const ref=[],early=[];
for(let i=1;i<=42;i++){
  const time=i*.003;
  regular.tick(time,1280,720,360);ref.push(...events(regular));
  delayed.advance(time);early.push(...events(delayed));
}
assert.equal(JSON.parse(delayed.state()).stats.shots,2);
delayed.tick(.126,1280,720,360);
assert.equal(delayed.channels[0],0);assert.equal(delayed.state(),regular.state());
assert(ref.length>0);assert.deepEqual(early,ref);
console.log('PASS same automatic shots, audio order and state after 125 ms without drawing');
