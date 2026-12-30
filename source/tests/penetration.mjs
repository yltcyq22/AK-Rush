import assert from 'node:assert/strict';
import {ballistics,through,downrange,armoredHit} from '../src/ballistics.js';
import {cover,EYE,U,canSee,isFree,X,Z,randomStream} from '../src/arena.js';
import {traceBullet,trace,person,fire,updateGun,reload,STEP,eye,guns} from '../src/physics.js';
import {Match} from '../src/match.js';
import {FlatScene} from '../src/flat.js';

const near=(a,b)=>assert(Math.abs(a-b)<1e-6,[a,b].join(' / '));
const line=(x,z=5)=>({x,y:EYE,z,dx:0,dy:0,dz:-1});
const victim=(x,z=0,id=1)=>person(id,'TEST',x,z,Math.PI);
const cross=(x,gun='ak',z=0)=>traceBullet(line(x),[victim(x,z)],gun);
const weapons=['ak','deagle','awp'];
// Numeric fixtures use one 500-unit falloff step, followed by 8 units
// of concrete. They are model checks, not measurements from a server.
for(const [key,profile,air,inside,body,head] of [
 ['ak',[36,2,.98,1.55,4],35.28,13.0518666667,10,40],
 ['deagle',[53,2,.85,1.864,3.9],45.05,21.2586666667,19,77],
 ['awp',[115,2.5,.99,1.95,4],113.85,81.3006666667,79,317]
]){
  const w=ballistics[key];
  assert.deepEqual([w.base,w.power,w.falloff,w.armor,w.head],profile);
  near(downrange(w,w.base,12.7),air);
  near(downrange(w,downrange(w,w.base,3),9.7),air);
  const raw=through(w,air,8*U,'concrete');
  near(raw,inside);assert.equal(armoredHit(w,raw,'head'),head);
  assert.equal(armoredHit(w,raw,'chest'),body);
  assert.equal(armoredHit(w,raw,'leg'),Math.floor(inside*.75));
  assert.equal(armoredHit(w,raw,'gut'),Math.floor(inside*1.25*w.armor/2));
  const both=through(w,air,8*U,'metal','concrete');
  near(both,through(w,air,8*U,'concrete','metal'));
  assert(through(w,air,8*U,'metal')<both&&both<raw);
  assert(through(w,air,8*U,'flesh')>raw);
  assert.equal(through(w,air,100*U,'concrete'),0);
}
console.log('PASS weapon profiles, distance, armour, hit groups, metal, mixed surfaces, concrete, flesh');
for(const w of weapons){
  const direct=cross(0,w),one=cross(.24,w);
  assert.equal(direct.contacts[0].passes,0);
  assert.equal(direct.contacts[0].penetratedDamage,undefined);
  assert.equal(one.contacts[0].passes,1);
  assert(one.contacts[0].raw<direct.contacts[0].raw);
  assert.equal(one.marks[0].object,one.marks[1].object);
  assert.deepEqual(one.marks.slice(0,2).map(m=>m.material),['metal','concrete']);
  assert(one.marks[0].normal[2]>0&&one.marks[1].normal[2]<0);
  assert.equal(cross(2,w).contacts.length,0);
  const side=cover.find(o=>o.label==='outer'&&o.z>0&&o.x>0);
  const solid=traceBullet(line(side.x,15.3),[victim(side.x,10)],w);
  assert.equal(solid.contacts.length,0);assert.equal(solid.end.object,side);
  const ceiling=traceBullet({...line(0),dy:1,dz:0},[],w);
  assert.equal(ceiling.end.object.type,'boundary');assert.equal(ceiling.marks.length,1);
  const bank=traceBullet({...line(7),dx:1,dz:0},[],w);
  assert.equal(bank.end.object.type,'bank');assert.equal(bank.marks.length,1);
}
assert(!canSee(line(.24),EYE,victim(.24),EYE));
assert(!trace(line(.24),[victim(.24)]).target);
assert(cross(.25).contacts[0].raw>cross(.28).contacts[0].raw);
assert.deepEqual(weapons.map(w=>cross(.24,w).contacts[0].penetratedDamage),[40,92,318]);
assert.deepEqual(weapons.map(w=>cross(.30,w).contacts.length),[0,1,1]);
assert.deepEqual(weapons.map(w=>cross(.34,w).contacts.length),[0,0,1]);
assert.deepEqual(weapons.map(w=>cross(.40,w).contacts.length),[0,0,0]);
// Extra travel before and after an identical crossing must each count once.
for(const key of weapons){
  const close=cross(.25,key).contacts[0];
  const far=traceBullet(line(.25,10),[victim(.25)],key).contacts[0];
  const beyond=cross(.25,key,-1).contacts[0];
  near(beyond.raw,downrange(ballistics[key],close.raw,1));
  assert(far.raw<close.raw);
}
const two=w=>traceBullet(line(.24,10),[victim(.24,-10)],w);
assert.deepEqual(weapons.map(w=>two(w).contacts.length),[0,0,1]);
assert.equal(two('ak').marks.length,3);
assert.equal(two('awp').marks.length,5);
assert.equal(two('awp').contacts[0].passes,2);
assert.equal(two('awp').contacts[0].penetratedDamage,205);
const stopped=traceBullet(line(.24,10),[victim(.24,-10)],'ak');
assert.equal(stopped.end.object.label,'inner');
assert.equal(stopped.end,stopped.marks.at(-1));
const five=traceBullet(line(6,10),[6,5,4,3,2].map((z,i)=>victim(6,z,i+1)),'awp');
assert.equal(five.contacts.length,5);
assert.deepEqual(five.contacts.map(c=>c.passes),[0,1,2,3,4]);
assert.equal(five.end.target.id,5);
const offset=traceBullet(line(6.10,10),[victim(6,6),victim(6.10,5)],'awp');
assert(offset.contacts[0].depth<five.contacts[0].depth);
assert(offset.contacts[1].raw>five.contacts[1].raw);
// A diagonal shot crossing 30 cm near the leading corner of an axis-aligned box.
const box=cover.find(o=>o.label==='outer'&&o.z>0&&o.x>0);
const sq=Math.SQRT1_2,graze={x:box.x0-sq,y:1.2,z:box.z0+1.3*sq,dx:sq,dy:0,dz:-sq};
const grazing=traceBullet(graze,[],'ak');
near(grazing.marks[0].t,1);near(grazing.marks[1].t,1.3);
const top=traceBullet({...graze,y:box.h-1.24*sq,dx:.5,dy:sq,dz:-.5,x:box.x0-.5,z:box.z0+1},[],'ak');
near(top.marks[0].t,1);near(top.marks[1].t,1.24);near(top.marks[1].normal[1],1);
const rng=randomStream(9637);
for(let j=0;j<3200;j++){
  let x,z;do{x=(2*rng()-1)*X;z=(2*rng()-1)*Z}while(!isFree(x,z));
  const a=rng()*2*Math.PI,b=rng()*.55-.275;
  const r={x,y:1.2,z,dx:Math.sin(a)*Math.cos(b),dy:Math.sin(b),dz:Math.cos(a)*Math.cos(b)};
  const {marks,end}=traceBullet(r,[],weapons[j%3]);
  near(trace(r,[]).t,marks[0].t);
  if(end.object)assert(marks.length%2===1&&marks.at(-1)===end);
  else assert(marks.length%2===0&&end.t>=marks.at(-1).t);
  let prev=0;
  for(const [i,h] of marks.entries()){
    assert(Number.isFinite(h.t)&&h.t>prev);prev=h.t;
    const [u,v,w]=h.normal;
    assert((u*r.dx+v*r.dy+w*r.dz)*(i%2?1:-1)>0);
  }
}
console.log('PASS cover, visibility, melee, banks, top exits, weapon limits, two-layer loss, 3200 random rays');

function fixture(primary='ak',count=3){
  const events=[],m=new Match((...args)=>events.push(args),17);
  m.configure({count,primary,infinite:true});m.reset();m.freeze=0;m.rng=m.botRandom=()=>0;
  m.think=()=>{};events.length=0;
  return {m,events,p:m.player};
}
{
  const {m,events,p}=fixture();const b=m.bots[1];
  Object.assign(p,{x:.24,z:5});Object.assign(b,{x:.24,z:0});
  m.shoot(p);assert.equal(b.hp,60);
  const [,who,hit,ray,d]=events.find(e=>e[0]==='shot');
  assert.equal(hit.target,b);assert.equal(hit.passes,1);assert.equal(d,40);
  const scene=new FlatScene();scene.shot(who,hit,ray);
  assert.equal(scene.mark,2);assert.equal(scene.trails.own,1);
  near(scene.trails.pool[0].to[2],hit.end.z);
  const past=events.find(e=>e[0]==='hit');assert.equal(past[5],1);
  assert.deepEqual([m.stats.shots,m.stats.hits,m.stats.dmg],[1,1,40]);
  m.shoot(b);
  assert.equal(p.hp,60);assert.equal(b.mag,29);
  assert.equal(m.stats.taken,40);
  m.bots[0].x=.24;m.bots[0].z=1;b.rx=b.ry=0;
  b.cool=0;m.shoot(b);assert.equal(p.hp,60);assert.equal(m.bots[0].hp,100);
}
{
  const {m,events,p}=fixture('awp');
  Object.assign(p,{x:6,z:10,pitch:Math.atan2(1.27-eye(p),7)});
  for(const [j,b] of m.bots.entries())Object.assign(b,{x:6,z:1+j,yaw:Math.PI,hp:[50,78,100][j]});
  m.shoot(p);
  assert.deepEqual(events.filter(e=>e[0]==='hit').map(e=>e[2].id),[3,2,1]);
  assert.deepEqual(events.filter(e=>e[0]==='kill').map(e=>e[4]),[0,1,2]);
  assert.equal(events.filter(e=>e[0]==='shot').length,1);
  assert.equal(events.filter(e=>e[0]==='end').length,1);assert.equal(events.at(-1)[0],'end');
  assert(m.win);assert.equal(m.session.kills,3);assert.equal(m.session.hits,1);
  assert.equal(m.session.shots,1);assert.equal(m.session.dmg,111+78+50);
}
console.log('PASS bot attenuation and ally shielding, entry/exit decals, single tracer, collateral kill order, round and accuracy stats');
for(const weapon of weapons){
  const p=person(0,'YOU',5,1,0,weapon);p.infinite=true;
  const n=weapon==='ak'?1000:20;
  if(weapon==='awp')p.zoom=2;
  for(let i=0;i<n;i++){
    assert(fire(p,()=>0));assert.equal(fire(p,()=>0),null);
    assert.equal(p.mag,guns[weapon].size);assert(!reload(p));assert.equal(p.reserve,guns[weapon].spares);
    for(let j=0;j<Math.ceil(guns[weapon].interval*1000);j++)updateGun(p,STEP);
    assert(Number.isFinite(p.ry)&&Number.isFinite(p.rx));
    if(weapon==='ak'&&i>=30)assert(p.ry>.15*.7&&p.ry<.22*.7&&Math.abs(p.rx)<.09*.7);
    if(weapon==='awp')assert.equal(p.zoom,2);
  }
  for(let i=0;i<812;i++)updateGun(p,STEP);
  assert.equal(p.seq,0);assert.equal(p.ry,0);
}
{
 const {m,p}=fixture();m.setInfinite(false);m.shoot(p);
 assert.equal(p.mag,29);m.weaponKey('Digit2');p.draw=0;m.shoot(p);
 assert.equal(p.mag,6);assert(reload(p));m.setInfinite(true);
 assert.equal(p.reload,0);assert.equal(p.mag,7);assert.equal(p.holster.ak.mag,30);
 m.weaponKey('Digit3');m.weaponKey('Digit1');assert.equal(p.mag,30);
 m.reset();assert(m.player.infinite);assert(!m.bots.some(b=>b.infinite));
}
console.log('PASS unlimited AK 1000 rounds, 20 AWP / Deagle, scope recovery, toggle during reload, switch, normal bot ammo');
