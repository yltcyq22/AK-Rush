import {loseDuel} from './preaim-fixture.mjs';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {R,dist,isFree,angle,canSee} from '../src/arena.js';
import {eye,speed,DEG} from '../src/physics.js';
import {resultNotes} from '../src/training.js';
import {roundData} from '../src/analysis.js';
import {routeTarget,courseHint,updateCourse} from '../src/course.js';
function start(seed=0,primary='ak',preaimCount=4,allAngles=false){
  const g=new Match(undefined,seed);
  g.configure({practice:2,primary,prep:0,infinite:true,preaimCount,allAngles});g.reset();return g;
}
function tick(g,n){while(n-->0&&!g.ended)g.step()}
function shoot(g){g.triggerDown();g.input.shoot=false}
const sides=new Set(),locations=new Set();
let road=0,inside=0,rear=0,n=0;
for(let i=0;i<600;i++){
  const count=4+i%3,g=start(131*i,'ak',count,i%2===1),d=g.drill;
  sides.add(d.side);assert.equal(g.player.half,d.side);assert.equal(d.spots.length,2*count);
  assert.equal(g.bots.length,count);assert.equal(g.guards.flat().length,2*count);
  for(const [index,q] of d.spots.entries()){
    const leg=index<count?1:-1,side=d.side*leg;
    const origin={x:side*Math.abs(g.player.x),z:leg*g.player.z};
    assert(q.x*side>=R);assert(isFree(q.x,q.z,R));assert(dist(q,origin)>=7);
    assert(d.spots.every((m,j)=>j===index||Math.sign(m.x)!==side||dist(q,m)>=1.85));
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,entry={x:origin.x+.95*Math.cos(a),z:origin.z+.95*Math.sin(a)};
      assert(!canSee(q,1.63,entry,1.63));
    }
    locations.add([q.x,q.z].join('/'));n++;
    if(Math.abs(q.x)>5&&Math.abs(q.x)<8&&Math.abs(q.z)<5)road++;
    if(Math.abs(q.x)<3.4&&Math.abs(q.z)<4.8)inside++;
    if(Math.abs(q.x)>11&&Math.abs(q.z)>12)rear++;
  }
  if(i<12){tick(g,3000);assert.equal(g.player.hp,100);assert(g.bots.every(b=>b.mag===30))}
  g.reset(true);assert.deepEqual(g.drill.spots,d.spots);
}
assert.equal(sides.size,2);assert(locations.size>.97*n&&road&&rear&&inside);
console.log('PASS 10.22 protected rosters',n,'road',road,'gaps',inside,'corners',rear);
// Walk through both halves under normal input. Place the guards in a
// repeatable firing lane with their trigger disabled to isolate progression.
function simulate(seed,primary,count){
  const g=start(seed,primary,count),p=g.player,d=g.drill;
  p.hp=71;g.rng=()=>0;
  const planned=g.guards[1],order=[];
  for(const [leg,list] of [[1,g.guards[0]],[-1,g.guards[1]]]){
    for(const [i,b] of list.entries()){
      b.ai.wake=Infinity;b.x=d.home*leg*(4.43+i*1.13);b.z=leg*2.5;
    }
  }
  let turned=false;
  for(let j=0;j<70000&&!g.ended;j++){
    const i=g.input;i.s=i.f=0;
    const q=routeTarget(d);
    if(d.turn)turned=true;
    if(d.leg===-1)assert.equal(g.bots,planned);
    if(d.left>0&&Math.abs(p.x)>5.6){
      const b=g.bots.filter(b=>b.hp).at(-1);
      p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p),dist(b,p));
      if(speed(p)<1&&p.cool<=0&&p.idle>.52){
        if(primary==='awp'&&!p.zoom)g.scope();
        else if(!p.focus){shoot(g);if(!b.hp)order.push(b.id)}
      }
    }else{
      const dx=q.x-p.x,dz=q.z-p.z;
      if(d.left||Math.abs(dx)>Math.abs(dz)){p.yaw=0;i.s=d.left?d.side:Math.sign(dx)}
      else {p.yaw=dz<0?0:Math.PI;i.f=1}
    }
    g.step();
  }
  assert(g.win&&turned,JSON.stringify([d.leg,d.left,p.x,p.z,g.stats,order]));
  assert.equal(g.player.hp,71);assert.equal(g.stats.kills,count*2);
  assert.deepEqual(order,Array.from({length:2*count},(_,i)=>count-i%count));
  const row=roundData(g);
  assert.equal(row.m.preSeen,2*count);assert.equal(row.m.preHits,2*count);
  assert.deepEqual(actions(row).preaim.slice(0,4),[count*2,count*2,'',count*2]);
  assert.equal(roundData(g),null);
}
for(const seed of [0,348])for(const weapon of ['ak','awp'])for(const count of [4,5,6])simulate(seed,weapon,count);
console.log('PASS 10.22 two legs, AK and AWP, 4-6 simultaneous guards, reverse kill order');
for(const count of [4,5,6]){
  const g=start(44,'ak',count),d=g.drill,p=g.player;
  const marks=g.bots.map(b=>[b.x,b.z]);
  g.input.jump=true;tick(g,2);assert(!d.note&&p.hp===100);
  g.input.jump=false;tick(g,800);g.input.s=d.side;tick(g,910);g.input.s=0;
  tick(g,15000);
  for(const [i,b] of g.bots.entries()){
    assert.equal(b.z,marks[i][1]);
    if(b.strafe)assert(b.x>=b.strafe.lo&&b.x<=b.strafe.hi);
    else assert.equal(b.x,marks[i][0]);
  }
  assert(g.ended&&g.death&&g.stats.taken>=100);
  assert.equal(g.death.enemy,g.lastEnemy.name);assert(g.tape.ready);
  assert(resultNotes(g).join('').includes(g.lastEnemy.name));
  g.tape.key(g,'KeyK');assert.equal(g.tape.frame().camera.id,g.lastEnemy.id);
  g.tape.key(g,'KeyJ');assert.equal(g.tape.frame().camera.id,0);
  assert.equal(g.tape.frame().others.length,count);
  assert(g.rewind()&&g.retrying&&g.drill.single);assert(g.bots.every(b=>b.hp===100));
  assert.deepEqual(g.drill.spots,d.spots);
}
console.log('PASS 10.22 fixed guards, fatal shooter replay, covered jump, side retry');

// Under identical sight lines and random streams, the live guard and
// an ordinary flank guard must take exactly the same shots and steps.
import {randomStream} from '../src/arena.js';
import {actions} from '../src/diary.js';
import {recommend} from '../src/plan.js';
function encounter(level,practice){
  const events=[];
  const g=new Match((key,b,target,zone,amount)=>{
    if(key==='shot'&&b.id)events.push([g.clock,b.x,b.z,b.mag,g.player.hp]);
    if(key==='hit'&&b.id)assert(amount>=25&&amount<=111,amount);
  },0);
  g.configure({practice,level,count:3,prep:0,behavior:2});g.reset();
  const p=g.player,b=practice?g.bots.find(b=>b.stance==='stand'):g.bots[0];
  for(const other of g.bots)if(other!==b)other.hidden=true;
  const x=6.35;
  Object.assign(p,{x,z:10,yaw:0,pitch:0});Object.assign(b,{x,z:5,yaw:Math.PI,pitch:0});
  if(practice)p.half=b.half=1;
  b.ai.wake=0;
  g.aiRandom=randomStream(51);g.peekRandom=randomStream(22);g.botRandom=randomStream(151);
  tick(g,20000);
  assert(g.death&&g.ended&&!g.win&&p.hp===0&&g.tape.ready&&events.length>1);
  if(practice){
    assert(!g.drill.fault);assert(g.canRetrySegment);
    const row=roundData(g);
    assert(!row.m.walkFail&&row.m.duelFail===1);
    const report=actions(row);
    assert.equal(report.preaim[2],'fight');
    assert.match(recommend([report,report,report]).focus,/对枪落败/);
    assert(g.rewind()&&g.retrying&&g.drill.single);
    assert.equal(g.player.hp,100);assert.equal(g.bots[b.id-1].hp,100);
  }
  return events;
}
const firstShots=[0,1,2].map(level=>{
  const course=encounter(level,2);
  assert.deepEqual(course,encounter(level,0));
  return Math.round(course[0][0]*1000);
});
assert(firstShots[0]>firstShots[1]&&firstShots[1]>firstShots[2]);
console.log('PASS 10.22 identical guard shots, movement and damage vs holding duel, first shot ms',firstShots);
{
  const g=start(0),p=g.player,b=g.bots.find(b=>b.stance==='stand'),d=g.drill;
  p.half=b.half=1;Object.assign(p,{x:6.35,z:10,yaw:0,pitch:0,hp:63});
  Object.assign(b,{x:6.35,z:5,yaw:Math.PI});
  g.rng=()=>0;
  // Isolate damage and the first visible hit from target movement.
  g.think=()=>{};
  for(let i=0;i<4;i++){
    tick(g,i?405:50);p.yaw=-p.rx;p.pitch=Math.atan2(1.28-eye(p),5)-p.ry;
    shoot(g);
    assert.equal(b.hp,Math.max(0,100-27*(i+1)));
    assert.equal(b.sample.ms,50);
  }
  assert(!g.ended&&d.left===3&&g.stats.kills===1);
  Object.assign(p,d.exit);g.step();
  assert.equal(d.leg,1);assert.equal(p.hp,63);
  assert.equal(b.hp,0);assert.equal(b.mag,30);assert(!b.reload&&!b.ai.midPeek);
  assert(!d.fault&&!d.note);assert.equal(d.rounds[0].ms,50);
}
console.log('PASS four body hits, first hit retained, health carried, no respawn');

// Two identical gunfights, one with damage in the jump and one after a
// clean jump. A delayed ground death must not invent a route error.
for(const clean of [false,true]){
  const g=new Match(undefined,3333);
  g.configure({practice:2,level:2,prep:0,infinite:true});g.reset();
  g.input.jump=true;g.step();
  if(clean){
    const think=g.think;g.think=()=>{};g.player.x=g.drill.side*6.35;
    tick(g,1125);g.think=think;
    assert(g.player.ground&&!g.player.land&&g.drill.note?.code==='jump');
  }
  loseDuel(g);
  assert.equal(g.drill.damage.some(h=>h.air),!clean);
  const row=roundData(g),entry=actions(row);
  assert(!row.m.pathFail);
  assert.equal(!!row.m.jumpFail,!clean);
  if(clean){
    assert.notEqual(g.drill.fault?.code,'jump');
    assert.notEqual(entry.preaim[2],'jump');
  }else{
    assert.equal(g.drill.fault?.code,'jump');
    assert.equal(entry.preaim[2],'jump');
    assert.match(recommend([entry,entry,entry]).focus,/跳起/);
    assert(resultNotes(g).some(s=>s.includes('空中')));
  }
}
console.log('PASS 10.24.3 preaim jump, delayed ground fight and diary attribution');
