import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {R,isFree,canSee,dist,angle,starts} from '../src/arena.js';
import {constrain,trace,traceBullet,eye} from '../src/physics.js';
import {flashStrength,drillHint,orbAt,viewAngle,inLane,flashOpacity,paintOrb} from '../src/flash.js';
import {recordCount,resultNotes,resultTitle,InputMeter,statRows} from '../src/training.js';
const tick=(g,n)=>{for(let i=0;i<n;i++)g.step()};
const until=(g,f,n=4200)=>{while(n-->0&&!f())g.step();assert(f(),g.duel?.portal+' '+g.duel?.phase+' timeout')};
function spawn(seed,flashSide,flashRandom=false){
  const g=new Match(()=>{},seed);
  g.configure({classicFlash:true,flashMode:true,flashSide,flashRandom,infinite:true});
  g.reset();return g;
}
function lane(g){
  g.freeze=0;g.input.s=g.flashSide;tick(g,490);g.input.s=0;
  assert(inLane(g));until(g,()=>g.duel.phase==='flight');
  assert(g.bots[0].hidden);
}
function kill(g){
  const p=g.player,b=g.bots[0],d=g.duel;
  p.yaw=0;p.pitch=0;
  until(g,()=>d.visibleAt!=null&&g.clock-d.visibleAt>.26,1800);
  assert(canSee(p,eye(p),b,eye(b)));
  p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b));
  g.rng=()=>0;
  g.triggerDown();g.input.shoot=false;
  assert.equal(g.stats.kills,1,d.portal+' headshot');
  assert(g.ended&&d.killMS>0);
}
function faceAt(g,degrees){
  const p=g.player,s=g.duel.spot,range=dist(p,s);
  const elevation=Math.atan2(s.y-eye(p),range);
  p.pitch=0;
  p.yaw=angle(p,s)+g.flashSide*Math.acos(Math.cos(degrees*Math.PI/180)/Math.cos(elevation));
  assert(Math.abs(viewAngle(p,s)-degrees)<1e-7);
}
function testAngles(seed,side){
  for(const degrees of [69,69.99,70,70.01,75,80,89,90,125]){
    const g=spawn(seed,side),d=g.duel;lane(g);
    until(g,()=>Math.round((g.clock-d.cast)*1000)===400,440);
    faceAt(g,degrees);until(g,()=>d.pop!=null,120);
    assert.equal(d.dodged,degrees>=70);
    assert.equal(g.stats.dodges,+(degrees>=70));
    assert.equal(d.margin,degrees>=70?100:null);
    assert.equal(drillHint(g).includes('背闪成功'),d.dodged);
    const opacity=flashOpacity(d,d.pop);
    assert.equal(opacity===0,degrees>=90);
    assert.equal(flashOpacity(d,d.pop+d.blind),0);
    if(degrees===70){
      assert(Math.abs(opacity-.29)<.005);
      assert.equal(Math.round(d.blind*1000),126);
      assert(flashOpacity(d,d.pop+.09)<opacity/2);
      assert(resultNotes(g).join(' ').includes('70°'));
      assert(resultNotes(g).join(' ').includes('余闪 126 ms'));
    }
    if(degrees===80)assert.equal(Math.round(d.blind*1000),19);
    if(degrees===69||degrees===70){
      kill(g);assert.equal(g.win,degrees===70);assert.equal(g.session.dodges,+g.win);
    }
  }
  const back=spawn(seed,side);lane(back);tick(back,280);
  faceAt(back,75);tick(back,75);faceAt(back,62);
  until(back,()=>back.duel.pop!==null,200);
  assert.equal(back.duel.dodged,false);assert.equal(back.duel.margin,null);
  const second=spawn(seed,side);lane(second);tick(second,270);
  faceAt(second,78);tick(second,50);faceAt(second,55);
  until(second,()=>Math.round((second.clock-second.duel.cast)*1000)===472,180);
  faceAt(second,73);tick(second,36);assert.equal(second.duel.margin,28);
  const pre=spawn(seed,side,true);
  pre.freeze=0;
  until(pre,()=>pre.clock+1e-9>=pre.duel.cast);
  pre.duel.spot=orbAt(pre.duel,1);faceAt(pre,75);
  until(pre,()=>pre.duel.pop!==null);
  assert(!pre.duel.dodged&&!pre.duel.wasFacing&&pre.duel.blind>0);
  assert.equal(drillHint(pre),'提前背身');
}
let last=1;
for(let i=0;i<=1800;i++){
  const value=flashStrength(i/10);
  assert(value>=0&&value<=last);
  if(i>100&&i<=900)assert(value<last);
  last=value;
}
assert.equal(flashStrength(0),1);assert.equal(flashStrength(90),0);
const times=[],keys=new Set();
for(const side of [-1,1]){
  const g=spawn(7,side),marks=new Set();
  for(let i=0;i<70;i++){
    const last=g.startIndex;
    g.reset('manual');
    assert.notEqual(g.startIndex,last);marks.add(g.startIndex);
    assert.equal(g.bots.length,1);
    for(const p of g.actors)assert(p.x*side>=R&&isFree(p.x,p.z));
    const state=JSON.stringify([g.startIndex,g.duel]);g.reset(true);
    assert.equal(JSON.stringify([g.startIndex,g.duel]),state);
  }
  assert.deepEqual([...marks].sort(),side===1?[1,4]:[2,3,5]);
  for(const mark of marks){
    const a=spawn(mark,side);
    Object.assign(a.player,starts[mark]);a.origin={...a.player};
    tick(a,7999);assert.equal(a.duel.cast,null);
    assert.equal(a.player.hp,100);assert(a.bots[0].hidden);assert.equal(a.stats.flashes,0);
    Object.assign(a.player,{x:side*.64,z:11.1,yaw:0});a.input.s=-side;a.input.jump=true;
    tick(a,530);assert.equal(a.player.x,side*R);assert(a.player.y>0);assert.equal(a.player.vx,0);
    Object.assign(a.player,{x:-side*5,z:11.1});constrain(a.player);assert.equal(a.player.x,side*R);
  }
  const seen=new Set();
  for(let seed=1;seed<100&&seen.size<3;seed++){
    const m=spawn(seed,side),d=m.duel;
    if(seen.has(d.idx))continue;
    seen.add(d.idx);testAngles(seed,side);
    for(let i=0;i<=100;i++){
      const a=orbAt(d,i/100);assert(isFree(a.x,a.z,.025));assert(a.x*side>R);
    }
    const events=[];
    m.emit=kind=>{if(kind==='cast'||kind==='pop')events.push([kind,m.clock])};
    lane(m);
    const bot=m.bots[0],p=m.player;
    const ray={x:bot.x,y:eye(bot),z:bot.z+.55,dx:0,dy:0,dz:-1};
    assert(!trace(ray,[bot]).target);assert(!traceBullet(ray,[bot],'awp').contacts.length);
    until(m,()=>Math.round((m.clock-d.cast)*1000)===275,300);p.yaw=side*2.32;
    until(m,()=>d.pop!=null,270);
    assert.deepEqual(events.map(e=>e[0]),['cast','pop']);
    assert.equal(Math.round((d.pop-d.cast)*1000),500);
    assert.equal(d.margin,225);assert(d.dodged&&!d.blind&&!d.covered&&bot.hidden);
    tick(m,25);p.yaw=0;tick(m,10);assert.equal(d.returnMS,26);
    kill(m);assert(m.win);assert.equal(Math.round(m.session.best*1000),d.killMS);assert.equal(m.session.dodges,1);
    assert(resultNotes(m).join('').includes('提前 225 ms'));
    assert(statRows(m).some(([k,v])=>k==='背闪成功率'&&v==='100%'));
    times.push([side,d.portal,Math.round((d.visibleAt-d.pop)*1000),d.killMS]);
    const prev=[m.startIndex,d.idx,d.delay];m.reset('auto');m.reset(true);
    assert.deepEqual([m.startIndex,m.duel.idx,m.duel.delay],prev);
    const fail=spawn(seed,side);lane(fail);
    until(fail,()=>fail.duel.pop!=null);
    assert.equal(fail.duel.blind,1.5);assert(!fail.duel.dodged);
    assert.equal(flashOpacity(fail.duel,fail.duel.pop),1);
    assert.equal(flashOpacity(fail.duel,fail.duel.pop+1.51),0);
    kill(fail);assert(!fail.win);assert.equal(resultTitle(fail),'击杀未背闪');
    const turn=spawn(seed,side);lane(turn);tick(turn,150);turn.player.yaw=side*1.06;tick(turn,380);
    assert(turn.duel.blind>0&&turn.duel.blind<1.5);
    const late=spawn(seed,side);lane(late);tick(late,501);late.player.yaw=Math.PI;tick(late,10);
    assert(!late.duel.dodged&&late.duel.blind===1.5);
    const hide=spawn(seed,side);lane(hide);tick(hide,120);
    Object.assign(hide.player,starts[side>0?4:5],{vx:0,vz:0,yaw:Math.PI});
    let drawn=0;const draw=()=>drawn++;
    paintOrb(hide,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],800,600,draw,draw);
    assert.equal(drawn,0);
    tick(hide,410);assert(hide.duel.covered&&!hide.duel.dodged&&!hide.duel.blind);
    until(hide,()=>{
      const b=hide.bots[0];
      assert(b.x*side>=R&&(!b.ai.goal||b.ai.goal.x*side>=R)&&b.ai.plan.every(n=>n.x*side>=R));
      return hide.duel.visibleAt!=null||hide.ended;
    },14000);
    assert(hide.duel.visibleAt!=null&&hide.bots[0].x*side>=R);
    const early=spawn(seed,side,true),r=early.duel;
    assert(r.cast>=.85&&r.cast<=2.35);
    early.player.yaw=Math.PI;tick(early,3000);
    assert.equal(early.clock,0);assert.equal(r.phase,'waiting');
    until(early,()=>r.pop!=null);assert.equal(r.blind,0);assert(!r.dodged&&!r.covered);
    assert(viewAngle(early.player,r.spot)>120);
    const duel=spawn(seed,side);lane(duel);
    until(duel,()=>duel.ended,30000);
    assert(duel.death&&duel.stats.taken>=100&&!duel.win);
    assert.equal(duel.stats.flashes,1);
  }
  assert.equal(seen.size,3);
  for(const primary of ['ak','awp'])for(const headOnly of [true,false])for(const level of [0,1,2])for(const flashRandom of [true,false]){
    g.configure({classicFlash:true,flashMode:true,flashSide:side,primary,headOnly,level,flashRandom});
    assert(g.recordIndex>=108&&g.recordIndex<recordCount);keys.add(g.recordIndex);
  }
  g.configure({count:4});g.resetSession();g.reset();
  assert(!g.duel&&!g.player.half&&g.count===4&&g.bots.every(b=>!b.hidden&&!b.half));
}
assert.equal(keys.size,48);
const meter=new InputMeter();
assert(meter.add(1,4,20).includes('4.0 ms'));meter.add(2,7,200);assert(meter.add(3,9,300).includes('8.0 ms'));
console.log('PASS 70-degree threshold, 6 exits, monotonic fade, exposure, pre-turns and early returns');console.table(times);console.log('PASS divider, spawn marks, 6 routes, timing, occlusion, exposure, kills, replay, death and records');

