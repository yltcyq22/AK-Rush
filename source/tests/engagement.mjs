import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {angle,dist,isFree,canSee,R} from '../src/arena.js';
import {eye,setScope} from '../src/physics.js';
import {resultNotes,resultTitle,statRows,endNote} from '../src/training.js';
import {sampleVision,visionText} from '../src/engagement.js';
import {roundData} from '../src/analysis.js';
import {summarize} from '../src/diary.js';
import {practiceHint,aimError} from '../src/practice.js';
import {setViewport} from '../src/view.js';
import {coachTip} from '../src/replay.js';
const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
const start=(practice,seed,options={})=>{
  const g=new Match(undefined,seed);
  g.configure({practice,prep:0,infinite:true,level:seed%3,...options});g.reset();
  return g;
};
function fire(g,b,body=false){
  const p=g.player;
  p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p)-(body?.37:0),dist(p,b))-p.ry;
  g.rng=()=>0;g.triggerDown();g.input.shoot=false;
}
function peek(g){
  // Reach the same visible lane after the faster ground launch.
  g.input.s=-g.drill.side;tick(g,331);g.input.s=0;
  tick(g,175);
}
const layout=g=>JSON.stringify([g.drill.side,g.drill.delay,g.drill.runner,g.player.x,g.player.z,...g.bots.map(b=>[b.x,b.z])]);
const styles=new Set(),sides=new Set();
let shots=0,delta=0;
for(const kind of [6,7,8]){
  const g=start(kind,6,{prep:3});
  const spawn=layout(g);
  g.input.s=-g.drill.side;g.triggerDown();tick(g,3000);
  assert.equal(layout(g),spawn);assert.equal(g.clock,0);assert.equal(g.stats.shots,0);
  assert(g.bots.every(b=>b.vision.you==null&&b.vision.them==null&&b.mag===30));
  for(let seed=1;seed<=192;seed++){
    const g=start(kind,seed),p=g.player,s=g.drill.side;
    assert.equal(g.count,kind===6?1:2);assert.equal(g.bots.length,g.count);
    assert(!g.ranked);sides.add(s);
    for(const b of g.actors)assert(isFree(b.x,b.z,R),'occupied '+JSON.stringify([kind,seed,b.x,b.z]));
    assert(g.bots.every(b=>b.hp===100&&b.weapon==='ak'&&b.fixed));
    const original=layout(g);g.reset(true);assert.equal(layout(g),original);
    g.reset('manual');assert.equal(g.drill.side,-s);
    const mirror=layout(g);g.reset(true);assert.equal(layout(g),mirror);
    const d=g.drill,[b,c]=g.bots;
    if(kind===6){
      const r=d.runner;styles.add(r.style);
      tick(g,Math.floor(d.delay*1000));
      assert.equal(b.vision.you,undefined);assert.equal(b.mag,30);
      let hidAgain=false;
      for(let i=0;i<2650&&b.peeking;i++){
        g.step();
        if(b.vision.you!=null&&!canSee(g.player,eye(g.player),b,eye(b))&&r.phase==='out'&&r.at>g.clock)hidAgain=true;
      }
      assert(!b.peeking,'bot stuck '+seed+' '+JSON.stringify(r));
      assert(b.vision.you>0&&b.vision.them>0&&d.entry);
      assert.equal(r.style===3,hidAgain,'bait history '+seed);
      assert.equal(b.duck>.5,r.style===2);
      assert(Math.abs(b.x*d.side-r.target)<.2);
      if(seed%2){fire(g,b);assert(g.win&&g.stats.hs===1);assert.match(resultNotes(g).join(' '),/初见预留/)}
      else{tick(g,1300);assert(b.mag<30);shots++}
    }else{
      tick(g,1150);assert(g.player.hp===100&&g.bots.every(q=>q.mag===30&&q.vision.them==null&&q.vision.you==null));
      if(kind===7){
        assert(c.hidden);
        peek(g);assert.equal(c.vision.you,undefined);assert.equal(c.vision.them,undefined);
        assert(b.vision.you>0);fire(g,b);
        assert(!b.hp&&g.stats.kills===1&&!g.ended);
        assert(Math.abs(d.runner.at-d.firstKill-d.delay)<1e-8);
        assert(d.delay>=.14&&d.delay<.69);
        tick(g,Math.floor(d.delay*1000));assert(c.hidden&&c.mag===30);
        tick(g,2);assert(!c.hidden&&c.peeking);
        tick(g,880);assert(c.vision.you>0&&c.vision.them>0&&!c.peeking);
        assert(!d.covered);
        fire(g,c);assert(g.win&&d.secondReaction>=0);
      }else{
        assert(!b.hidden&&!c.hidden);
        peek(g);assert(d.overlap>.08);
        assert(g.bots.every(q=>q.vision.you>0&&q.vision.them>0&&q.ai.contact));
        delta=Math.max(delta,Math.abs(b.vision.you-c.vision.you));
        if(seed%4<2){
          const i=seed%2;
          fire(g,g.bots[i]);assert.equal(g.stats.kills,1);assert(!g.ended);
          tick(g,108);fire(g,g.bots[1-i]);
          assert(g.win,JSON.stringify([seed,g.player.hp,g.bots.map(q=>[q.hp,q.mag]),g.stats.shots,d]));assert.deepEqual(d.order,[i+1,2-i]);assert.equal(d.transfer,108);
          assert.match(resultTitle(g),/手撕双架完成/);assert(d.opening.hit);
          assert.match(resultNotes(g).join(' '),/108 ms/);
        }else{
          tick(g,1490);
          if(g.player.hp)assert(b.mag<30&&c.mag<30);
          if(b.mag<30&&c.mag<30)shots++;
        }
      }
    }
    assert(!JSON.stringify([statRows(g),resultNotes(g)]).match(/NaN|undefined|Infinity/));
    if(g.ended){
      const rec=roundData(g);assert.equal(rec.mode,['hold','antiTrade','double'][kind-6]);
      assert.equal(rec.m.visionCount,g.bots.length);assert.equal(roundData(g),null);
      const date=new Date(2026,11,28);
      const {curr}=summarize([['2026-12-28',{[rec.mode]:rec.m}]],7,rec.mode,date);
      assert.equal(curr.rounds,1);assert.equal(curr.wins,+g.win);
      assert.match(endNote(g,{}),/Y/);
    }
  }
}
assert.equal(styles.size,4);assert.equal(sides.size,2);
assert(delta<.15);assert(shots>=180);
console.log('PASS 10.25 576 starts, both sides, delay, both kill orders, peeks, diary; largest full-speed double reveal gap',Math.ceil(delta*1000),'ms');
{
  const g=start(8,18,{level:2});peek(g);tick(g,60000);
  assert(g.death&&g.tape.ready&&!g.canRetry);
  assert.equal(g.death.lead,visionText(g.lastEnemy));
  assert(!coachTip(g).includes('逐个清角'));
  assert(g.tape.key(g,'KeyK'));assert(g.tape.key(g,'KeyJ'));assert.equal(g.tape.id,0);
  g.tape.seek(.05);assert(g.tape.key(g,'KeyK'));g.reset(true);assert(!g.ended&&!g.tape.ready);
}
{
  const g=start(7,24,{level:0});peek(g);
  const [a,b]=g.bots;fire(g,a);
  g.player.yaw=0;g.input.s=g.drill.side;tick(g,425);g.input.s=0;tick(g,1190);
  assert(g.drill.covered);assert.equal(b.vision.you,undefined);assert.equal(b.mag,30);
  peek(g);fire(g,b);assert(g.win);assert.equal(roundData(g).m.tradeCovered,1);
}
{
  const g=start(8,8,{headOnly:true,primary:'awp'});peek(g);
  setScope(g.player,1);tick(g,111);fire(g,g.bots[0],true);
  assert.equal(g.bots[0].hp,100);assert(!g.drill.opening.hit);
}
{
  const g=start(8,34);
  g.player.x=g.drill.side*7;g.player.yaw=Math.PI;
  const b=g.bots[0];sampleVision(g,b);
  assert.equal(b.vision.them,0);assert.equal(b.vision.you,undefined);
  g.clock=.125;g.player.yaw=angle(g.player,b);g.trackLook();
  assert.equal(visionText(b),'对手先看见 125 ms');
}
for(const practiceRun of [1,2]){
  const g=start(8,4,{practiceRun}),before=layout(g),side=g.drill.side;
  peek(g);fire(g,g.bots[1]);tick(g,200);fire(g,g.bots[0]);assert(g.win);
  g.reset('auto');assert.equal(g.freeze,0);
  if(practiceRun===1)assert.equal(g.drill.side,-side);else assert.equal(layout(g),before);
}
console.log('PASS 10.25 guard replay, series, simulated sight delta, AWP head-only, retreat');

function openTrade(seed){
  const g=start(7,seed,{level:2});
  g.player.x=g.drill.side*7;tick(g,50);fire(g,g.bots[0]);g.player.yaw=0;
  assert.equal(g.stats.kills,1);return g;
}
// Centre behind the box but one temple still visible. Partial cover
// interrupts the continuous 40 ms interval, even on tick 40.
let replayed=0;
for(let seed=1;seed<=100;seed++){
  const g=openTrade(seed),p=g.player,d=g.drill,s=d.side,b=g.bots[1];
  const q={x:d.runner.target*s,z:b.z};
  for(let i=0;i<300;i++){
    p.x=(8.15+i*.003)*s;
    if(!canSee(q,eye(b),p,eye(p)))break;
  }
  const edge=p.x+.03*s;
  p.x=edge;
  assert(!canSee(q,eye(b),p,eye(p)));
  assert(canSee(q,eye(b),{x:p.x-s*.13,z:p.z},eye(p)));
  tick(g,42);assert(!d.covered);
  p.x=s*9.1;tick(g,39);assert(!d.covered);
  p.x=edge;tick(g,1);assert.equal(d.coverTime,0);
  p.x=s*9.1;tick(g,39);assert(!d.covered);
  tick(g,1);assert(d.covered);assert.match(practiceHint(g),/已回掩体/);
  const h=openTrade(seed);tick(h,12000);
  const t=h.tape;
  if(!t.ready||h.lastEnemy?.id!==2)continue;
  t.key(h,'KeyK');
  assert(!t.frame().camera.hidden);
  if(t.people[2].hidden){
    replayed++;assert.equal(t.id,0);
    t.seek(t.duration);assert.equal(t.frame().camera.id,2);
    t.seek(0);assert.equal(t.frame().camera.id,0);
    t.key(h,'KeyJ');t.seek(t.duration);assert.equal(t.frame().camera.id,0);
    t.key(h,'KeyJ');assert.equal(t.frame().camera.id,2);
    t.key(h,'KeyK');t.key(h,'KeyK');assert.equal(t.frame().camera.id,0);
  }
  t.key(h,'KeyY');h.reset(true);
  assert(!t.playing&&!t.ready&&!t.view&&!t.people&&!h.drill.covered);
}
assert(replayed>0);
console.log('PASS 10.25.1 100 partial cover and boundary cases, hidden POV, J, rewind and Y',replayed);
// A sight packet may be followed by a lethal click with no intervening tick.
for(const primary of ['ak','awp'])for(const seed of [1,4,8,14,18,43]){
  const g=start(6,seed,{level:0,primary}),p=g.player,b=g.bots[0];
  p.yaw=Math.PI;
  for(let i=0;i<4200&&b.peeking;i++)g.step();
  assert(!b.peeking&&!g.drill.entry);
  if(primary==='awp'){setScope(p,2);tick(g,101)}
  p.yaw=angle(p,b)+.02;
  const expected=aimError(p,b);g.trackLook();
  assert.deepEqual(g.drill.entry,expected);
  fire(g,b);assert(g.win);
  assert.deepEqual(g.drill.entry,expected);
  assert.match(resultNotes(g).join(' '),/初见预留/);
}
{
  const g=start(6,1);
  for(let i=0;i<60&&g.drill.runner.style!==3;i++)g.reset('manual');
  assert.equal(g.drill.runner.style,3);g.triggerDown();g.input.shoot=false;
  tick(g,2900);assert.equal(resultNotes(g)[2],'预开枪');
}
for(const mode of [0,1]){
  // AWP edge is visible but head centre is still outside the scope.
  const g=start(8,8,{primary:'awp'}),p=g.player,b=g.bots[0];
  setViewport(g,16/9,mode);
  p.x=7*g.drill.side;p.yaw=Math.PI;setScope(p,2);tick(g,100);
  assert.equal(b.vision.you,undefined);
  const theta=Math.atan(.93*Math.tan(5*Math.PI/180)*g.halfWidth/g.aspect);
  p.yaw=angle(p,b)+theta+.002;
  assert.equal(g.inView(b),false);g.trackLook();
  assert.equal(b.vision.you,g.clock);
}
{
  const g=start(8,42,{primary:'awp'}),p=g.player,s=g.drill.side;
  p.x=6*s;p.z=9;
  for(const [i,b] of g.bots.entries()){b.x=p.x;b.z=2-i*4}
  tick(g,100);fire(g,g.bots[0]);
  assert(g.win&&g.stats.kills===2&&g.stats.shots===1);
  assert.match(resultNotes(g)[0],/一枪双杀/);
  assert.equal(g.drill.transfer,undefined);
  const m=roundData(g).m;
  assert(m.pairCollateral===1&&m.collateralJudged===1&&!m.pairTransfers&&!m.switchShots);
}
console.log('PASS 10.25.1 instant shots, bait prefire, scope edges, collateral exclusion');
{
  // Replay a sweep with the same guards while testing each tick as the
  // first possible sighting. Compare both directions to exact rays.
  const g=start(8,211,{angleCount:3}),p=g.player,side=g.drill.side;
  setViewport(g,16/9,1);
  let samples=0,edgeOnly=0,blocked=0;
  function sees(from,to,project){
    const a=angle(from,to),dx=Math.cos(a)*.145,dz=Math.sin(a)*.145;
    for(const sign of [0,1,-1]){
      const x=sign*dx,z=sign*dz;
      if(project&&!g.inView(to,x,z))continue;
      if(canSee(from,eye(from),{x:to.x+x,z:to.z+z},eye(to)))return sign?2:1;
    }
    return 0;
  }
  for(let i=0;i<4200;i++){
    p.x=side*(7+2.6*Math.cos(i*.005));
    p.z=12.9+2*Math.sin(i*.007);p.yaw=.25*Math.cos(i*.011);
    p.y=Math.max(0,1.25*Math.sin(i*.007));p.duck=.5+.5*Math.cos(i*.03);
    g.clock=i/1000;
    for(const b of g.bots){
      b.yaw=angle(b,p);b.duck=.5+.5*Math.sin(i*.021+b.id);
      b.vision.you=b.vision.them=null;
      const seen=sees(p,b,true),reverse=sees(b,p,false);
      sampleVision(g,b);
      assert.equal(b.vision.you,seen?g.clock:null);
      assert.equal(b.vision.them,reverse?g.clock:null);
      if(seen===2||reverse===2)edgeOnly++;
      if(!seen&&!reverse)blocked++;
      samples++;
    }
  }
  assert(edgeOnly&&blocked);
  console.log('PASS moving head edges on both sides',samples,edgeOnly,blocked);
}
