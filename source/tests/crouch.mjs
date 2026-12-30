import assert from 'node:assert/strict';
import {STEP,person,move,fire,speed,steady,spread,updateGun,stanceLabel} from '../src/physics.js';
import {LIMIT,MAX,randomStream} from '../src/arena.js';
import {Match} from '../src/match.js';

const run=(p,x,z,down,n=1,walk=false)=>{
  for(let j=0;j<n;j++){
    updateGun(p,STEP);move(p,x,z,walk,down,false,STEP);
  }
};
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
const target=person(0,'fixed',7,6,0),mover=person(0,'mobile',2,0,0);
run(target,0,0,true,500);
run(mover,1,0,false,800);
close(speed(mover),MAX);
const oldNoise=spread(mover);
run(mover,1,0,true,80);
assert(!steady(mover)&&speed(mover)>LIMIT);
run(mover,1,0,true,79);
assert.equal(mover.duck,1);
close(speed(mover),LIMIT);assert(steady(mover));
assert(oldNoise>30*spread(mover));
console.log('Run to crouch, ms 159, speed',speed(mover),'u/s');
const m=randomStream(9426),s=randomStream(9426);
let peak=0,noise=0;
for(let shot=0;shot<30;shot++){
  assert.equal(stanceLabel(mover),'蹲姿稳定');
  assert.equal(spread(mover),spread(target));
  const r=fire(mover,m),q=fire(target,s);
  for(const k of ['dx','dy','dz'])assert.equal(r[k],q[k]);
  noise+=Math.abs(Math.asin(r.dy)-mover.ry);
  for(let j=0;j<100;j++){
    // Enter diagonals, snap 90 degrees, rotate while holding movement, reverse.
    const t=shot*100+j,angle=t<250?Math.PI/4:t<550?-Math.PI/4:Math.PI*Math.floor(t/380)+t*.009;
    run(mover,Math.cos(angle),Math.sin(angle),true,1,t>2200);
    run(target,0,0,true);
    peak=Math.max(peak,speed(mover));
    assert(steady(mover));
    assert.equal(spread(mover),spread(target));
    assert.equal(mover.ry,target.ry);assert.equal(mover.rx,target.rx);
  }
}
assert(noise>0&&mover.seq===30&&mover.ry>.08);
close(peak,LIMIT);
run(mover,-1,0,false,185);assert(!steady(mover)&&spread(mover)>.04);
move(target,1,0,false,true,true,STEP);
assert(!steady(target)&&spread(target)>.1&&stanceLabel(target)==='空中');
run(target,0,0,true,760);assert(target.ground&&target.land>0&&spread(target)>.01);
run(target,0,0,true,200);assert(target.land>0);run(target,0,0,true,1700);close(spread(target),.00541);
const g=new Match(()=>{},2626);
while(g.freeze)g.step();
for(const b of g.bots)b.ai.wake=60;
const shots=[];
g.emit=(e,a)=>{if(e==='shot'&&!a.id)shots.push({...g.lastShot})};
g.input.s=1;for(let i=0;i<720;i++)g.step();
g.triggerDown();g.input.duck=true;
for(let i=0;i<1050;i++){
  if(i>200)g.input.f=Math.floor(i/80)%3-1;
  g.step();
}
assert.deepEqual(shots.map(a=>a.ok),[false,false,...Array(9).fill(true)]);
assert(shots.slice(2).every((a,i)=>a.crouched&&a.bullet===i+3&&a.v<=LIMIT+1e-8));
assert.equal(g.player.mag,19);
console.log('PASS crouch strafe vs. stationary crouch: all 30 rays match, nonzero spread, peak',peak,'u/s, first steady bullet during run-to-duck',shots.find(a=>a.ok).bullet);
