import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {R,dist,isFree,angle,canSee} from '../src/arena.js';
import {eye,speed,DEG} from '../src/physics.js';
import {resultNotes} from '../src/training.js';
import {roundData} from '../src/analysis.js';
import {routeTarget,courseHint} from '../src/course.js';
function start(seed=0,primary='ak'){
  const g=new Match(undefined,seed);
  g.configure({practice:2,primary,prep:0,infinite:true});g.reset();return g;
}
function tick(g,n){while(n-->0&&!g.ended)g.step()}
function shoot(g){g.triggerDown();g.input.shoot=false}
const sides=new Set(),locations=new Set();
let road=0,inside=0,rear=0;
for(let i=0;i<500;i++){
  const g=start(131*i),d=g.drill;
  sides.add(d.side);assert.equal(g.player.half,d.side);assert.equal(d.spots.length,8);
  for(const [n,q] of d.spots.entries()){
    assert(q.x*d.side*(n<4?1:-1)>=R);assert(isFree(q.x,q.z,R));
    locations.add([q.x,q.z].join('/'));
    if(Math.abs(q.x)>5&&Math.abs(q.x)<8&&Math.abs(q.z)<5)road++;
    if(Math.abs(q.x)<2)inside++;
    if(Math.abs(q.x)>11&&Math.abs(q.z)>12)rear++;
  }
  g.reset(true);assert.deepEqual(g.drill.spots,d.spots);
}
assert.equal(sides.size,2);assert(locations.size>3900&&road&&rear&&inside);
console.log('PASS 10.16 preaim floor sampling',locations.size,'unique, road',road,'centre',inside,'far corners',rear);
function simulate(seed,primary,fault=''){
  const g=start(seed,primary),p=g.player,d=g.drill;
  let n=-1,turned=false,wasStopped=false,wait=0;
  g.rng=()=>0;
  for(let j=0;j<54000&&!g.ended;j++){
    const b=g.bots[0],i=g.input;
    if(n!==d.index&&!d.turn){
      n=d.index;wasStopped=false;wait=0;
      // Use a repeatable line of sight. All travel, shots and stopping
      // are simulated by ordinary input, never teleport the player.
      b.x=d.side*6.35;b.z=d.leg*[5.5,1,-4.7,-13.2][d.zone];
    }
    if(d.turn){turned=true;assert(!p.half);assert(p.z<=-9.45)}
    else assert(p.half===d.side&&p.x*d.side>=R-1e-6);
    let q=routeTarget(d);
    if(d.stop&&fault==='skip')q=d.exit;
    const near=dist(p,q)<.47;
    i.f=i.s=0;i.duck=false;
    if(!d.turn&&b.hp>0){
      i.duck=false;
      p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p),dist(b,p));
      if(speed(p)<1&&p.cool<=0){
        assert(canSee(p,eye(p),b,eye(b)));
        if(primary==='awp'&&!p.zoom){g.scope();wait=110}
        if(wait>0)wait--;else shoot(g);
      }
    }else if(!d.turn&&d.stop&&!d.checked&&near&&fault!=='skip'){
      wasStopped=true;
    }else{
      if(!d.turn&&d.crouch&&d.checked&&fault!=='stand')i.duck=true;
      if(!d.turn&&d.stop&&d.checked)assert(wasStopped);
      const dx=q.x-p.x,dz=q.z-p.z;
      if(Math.abs(dx)>Math.abs(dz)){p.yaw=0;i.s=Math.sign(dx)}
      else {p.yaw=dz<0?0:Math.PI;i.f=1}
      if(fault==='duck'&&!n)i.duck=true;
    }
    g.step();
  }
  if(fault){
    assert(g.ended&&p.hp===0&&!g.win);assert.equal(d.fault.code,fault);assert.match(resultNotes(g).join(' '),/下次/);
    assert(g.tape.ready);g.tape.key(g,'KeyK');assert.equal(g.tape.frame().camera.id,0);
    g.tape.key(g,'KeyK');assert(!g.tape.playing);
    const m=roundData(g).m;assert.equal(m.walkFail,1);assert.equal(m.gates,d.rounds.length);return;
  }
  assert(g.win,JSON.stringify([seed,n,p.x,p.z,d.fault,courseHint(g),speed(p),bState(g)]));
  assert(turned);assert.equal(d.rounds.length,8);assert.equal(g.stats.kills,8);
  assert.equal(g.stats.shots,8);assert.equal(g.session.rounds,1);
  const row=roundData(g);assert.equal(row.mode,'preaim');assert.equal(row.m.gates,8);
  assert.equal(row.m.preSeen,8);assert.equal(row.m.preHits,8);assert.equal(roundData(g),null);
}
function bState(g){const b=g.bots[0];return [b.hp,b.x,b.z]}
for(const seed of [0,348])for(const weapon of ['ak','awp'])simulate(seed,weapon);
for(const fault of ['skip','stand','duck'])simulate(0,'ak',fault);
for(const seed of [0,348]){
  const g=start(seed),p=g.player;
  g.input.s=-g.drill.side;tick(g,1800);assert(p.x*g.drill.side>=R-1e-6);
  g.input.jump=true;tick(g,2);assert.equal(g.drill.fault.code,'jump');
  g.reset(true);g.input.s=g.drill.side;tick(g,315);shoot(g);
  assert.equal(g.drill.fault.code,'moving');assert.equal(g.stats.shots,0);
}
console.log('PASS 10.16 two complete legs with AK and AWP in both directions, divider, eight stops, errors and review');
