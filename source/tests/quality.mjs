import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Match} from '../src/match.js';
import {angle,isFree,R,canSee,wrap} from '../src/arena.js';
import {speed,steady,spread,DEG} from '../src/physics.js';
import {FrameMeter,resultNotes} from '../src/training.js';
import {requestTrade,aimError} from '../src/practice.js';
import {FlatScene,vertices,indexScene,RANGE_MASK} from '../src/flat.js';
import {calibration} from '../src/profiles.js';
const near=(a,b,e=1e-7)=>assert(Math.abs(a-b)<e,[a,b].join(' vs '));
const tick=(g,n)=>{while(n-->0)g.step()};
const run=(practice=0,seed=12)=>{
  const g=new Match(undefined,seed);
  g.configure({practice,infinite:true});g.reset();g.freeze=0;return g;
};
const fire=g=>{g.triggerDown();g.input.shoot=false};
const open=()=>{
  const g=run();g.think=()=>{};
  Object.assign(g.player,{x:6,z:6});
  for(const b of g.bots)b.hidden=true;
  return g;
};
const reverse=(g,d)=>{
  const p=g.player;g.input.s=d;let t=0;
  while(!steady(p)&&t<350){assert(spread(p)>.00701);g.step();t++}
  assert(steady(p));near(spread(p),.00701);
  return t;
};
for(const [duration,release,brake] of [[45,0,0],[90,32,9],[150,117,36],[260,184,64],[700,207,75]]){
  for(const side of [1,-1])for(const opposite of [0,1]){
    const g=open();g.player.x=side===1?5:9;g.input.s=side;tick(g,duration);
    const ms=reverse(g,-side*opposite);
    assert.equal(ms,opposite?brake:release);
  }
  console.log('AD (ms)',{duration,release,brake});
}
{
  const g=open();let windows=0;
  for(let i=0;i<24;i++){
    g.input.s=i%2?-1:1;let was=steady(g.player);
    for(let j=0;j<250;j++){
      g.step();const p=g.player;
      if(!was&&steady(p))windows++;
      assert.equal(spread(p)===.00701,steady(p));was=steady(p);
    }
  }
  assert.equal(windows,23);
  const tagged=(repeat,brake)=>{
    const g=open(),p=g.player;p.vx=215;p.tag=.24;g.input.s=1;
    tick(g,80);if(repeat)p.tag=.24;
    tick(g,40);const low=speed(p);
    if(brake)return reverse(g,-1);
    let ms=120;
    while(speed(p)<215-1e-8&&ms<800){g.step();ms++}
    near(speed(p),215);return [Math.round(low),ms];
  };
  const one=tagged(false,false),two=tagged(true,false);
  assert(one[0]<215&&one[0]>two[0]&&one[1]<two[1]);
  console.log('PASS continuous AD, tag [120ms speed, full speed ms] and brake ms',one,two,tagged(false,true),tagged(true,true));
}
for(let kind=1;kind<=4;kind++){
  for(let seed=0;seed<48;seed++){
    const g=run(kind,seed),p=g.player;g.rng=()=>0;
    const start=g.bots.map(b=>[b.x,b.z]);
    if(kind===1){
      g.input.s=g.drill.side;tick(g,520);
      reverse(g,-g.drill.side);
    }else if(kind===2){
      assert.equal(p.half,g.drill.side);
      const route=JSON.stringify(g.drill.spots);g.input.jump=true;tick(g,1);
      assert.equal(p.hp,100);assert(!g.ended&&!g.drill.fault);assert(!p.ground&&!g.drill.note);
      g.reset(true);assert.equal(JSON.stringify(g.drill.spots),route);
      continue;
    }else if(kind===4){
      assert.equal(p.weapon,'awp');assert(g.bots[0].hidden);g.scope();
      for(let j=0;j<3500;j++){g.step();const b=g.bots[0];if(j%20===0)assert(isFree(b.x,b.z,R-.001))}
      assert(Math.abs(g.bots[0].vx)>0);
    }
    for(const b of g.bots){
      assert.equal(g.bots.filter(x=>!x.hidden&&x.hp>0).length,1);
      assert(!b.hidden&&canSee(p,1.6,b,1.6)&&isFree(b.x,b.z,R-.001));
      p.yaw=angle(p,b);p.pitch=0;
      fire(g);tick(g,530)
    }
    assert(g.win&&g.stats.taken===0);
    g.reset(true);assert.deepEqual(g.bots.map(b=>[b.x,b.z]),start);
  }
}
{
  const g=run(1);g.input.s=g.drill.side;tick(g,530);
  g.player.yaw=angle(g.player,g.bots[0]);g.rng=()=>0;fire(g);assert(!g.win);
  const late=run(1);late.input.s=late.drill.side;tick(late,530);reverse(late,-late.drill.side);
  late.input.s=0;tick(late,101);late.player.yaw=angle(late.player,late.bots[0]);late.rng=()=>0;fire(late);assert(!late.win);
}
console.log('PASS 192 drill rounds, routes, hit tests, replay, early and late shot rejection');
for(const compensate of [false,true]){
  const g=open(),p=g.player;assert(!('recoil' in p));
  Object.assign(g.bots[0],{x:6,z:-10,hp:10000,hidden:false,yaw:Math.PI});
  for(let i=0;i<30;i++){
    if(compensate){p.yaw=-p.rx;p.pitch=-p.ry}
    fire(g);tick(g,100);
  }
  g.finish(true);const q=g.summary;assert.equal(q.groups.length,3);
  if(compensate){assert.deepEqual(q.groups,['0.00','0.00','0.00']);assert(g.stats.hits>20)}
  else assert(q.groups[0]>0&&+q.groups[0]<+q.groups[1]);
  const actual=[0,10,20].map(i=>(q.points.slice(i,i+10).reduce((r,b)=>r+Math.hypot(b.x,b.y),0)/10).toFixed(3));
  console.log('PASS AK full pattern',compensate?'compensated':'untouched','mean degrees per ten',q.groups,'with spread',actual,'hits',g.stats.hits);
}
{
  const g=run(2);assert(!g.ranked);assert.equal(g.drill.spots.length,8);
  assert(g.drill.spots.every(b=>isFree(b.x,b.z,R)));
}
{
  const g=open(),p=g.player,b=g.bots[0];Object.assign(b,{hidden:false,x:6,z:-8,yaw:Math.PI});
  tick(g,420);p.hp=59;g.rng();tick(g,80);const rng=g.rng.state();
  tick(g,1700);g.observe(b);tick(g,200);p.pitch=-.023;
  assert(aimError(p,b).y<0);p.yaw=.02;assert(aimError(p,b).x>0);p.yaw=0;
  fire(g);assert(b.hp<100);tick(g,100);
  p.hp=1;g.botRandom=()=>0;g.shoot(b);
  assert(g.ended&&g.canRetry);assert.equal(g.death.reaction,200);assert.equal(g.death.seen,2200);
  assert.match(resultNotes(g).join(' '),/预瞄偏低/);
  const prev=JSON.stringify(g.session),seed=g.roundSeed;
  g.reset('auto');assert(g.canRetry&&g.rewind());near(g.clock,.5);
  assert.equal(g.player.hp,59);assert.equal(g.roundSeed,seed);assert.equal(g.rng.state(),rng);
  tick(g,3000);near(g.clock,.5);assert.equal(g.player.hp,59);
  g.finish(true);assert(!g.ranked);assert.equal(JSON.stringify(g.session),prev);
  assert(g.rewind());assert.equal(g.player.hp,59);
  g.reset(true);assert(!g.retrying&&g.ranked&&!g.canRetry);assert.equal(g.roundSeed,seed);
  console.log('PASS death review, 2s rewind after auto-next, restored RNG, health, repeat, unranked and Y');
}
{
  const g=run(),[a,b]=g.bots;a.hp=0;a.ai.remember={time:0,x:4,z:2};
  Object.assign(b,{x:a.x-1,z:a.z});b.ai.lane=null;g.peekRandom=()=>0;
  requestTrade(g,a);near(b.ai.trade.at,.24);assert.equal(b.ai.trade.x,4);
  const x=b.x;g.think(b,0);near(x,b.x);
  b.ai.trade=null;g.clock=1;requestTrade(g,a);assert.equal(b.ai.trade,null);
  const styles=new Set();
  for(let seed=0;seed<100;seed++){
    const game=run(0,seed),b=game.bots[0];Object.assign(game.player,{x:6,z:6});
    Object.assign(b,{x:6,z:-6,yaw:Math.PI});b.ai.wake=0;
    game.think(b,0);styles.add(b.ai.style);
    game.player.x=0;game.player.z=10;game.clock=.1;
    game.think(b,0);assert.equal(b.ai.remember.x,6);assert(!b.ai.contact);
  }
  assert.deepEqual(styles,new Set(['bait','short','wide','duck']));
  console.log('PASS delayed trade, expired sighting, short, bait, duck and wide contacts');
}
{
  const m=new FrameMeter();let t=10;m.tick(t);
  for(let i=0;i<1000;i++)m.tick(t+=i===999?50:10);
  assert.match(m.detail,/0.1% LOW 20.*卡顿 1.*50 ms/);
  let n=0;m.chart(()=>n++);assert.equal(n,119);
  const g=open(),p=g.player,scene=new FlatScene(),mesh=vertices();
  Object.assign(g.bots[0],{x:6,z:-4,hidden:false});Object.assign(g.bots[1],{x:6,z:13,hidden:false});
  scene.update(p,g.bots,16/9,.01,0,false,false,1);assert.equal(scene.mask,1);
  for(const [mask,c] of mesh.batches.entries()){
    let end=0,total=0;const cap=mask&64?mesh.leanCount:mesh.length/7;
    assert(c[0]>0&&c[0]<=15);
    for(let i=0;i<c[0];i++){const a=c[i*2+1],len=c[i*2+2];assert(a>=end&&len>0&&len%3===0&&a%3===0);end=a+len;total+=len}
    assert(end<=cap);assert.equal(total===cap,(mask&63)===63);
  }
  console.log('PASS low frames, hitches and all 128 draw masks');
}
{
  const full=new FrameMeter(),compact=new FrameMeter(true);
  let seed=0x51f1a4;
  for(const delta of [
    i=>i%97===0?35:1000/240,i=>i/330+.1,i=>32-i/330,
    i=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%113/7,
    i=>i%151===0?620:0.5
  ]){
    full.reset();compact.reset();
    let time=1;
    for(let i=0;i<10000;i++){
      time+=delta(i);
      assert.equal(compact.tick(time),full.tick(time));
      assert.equal(compact.detail,full.detail);
      if(i%79===0&&full.size){
        const n=Math.ceil(full.size*.01);
        assert.deepEqual(compact.slowest(n),full.slowest(n).subarray(-n));
      }
    }
  }
  console.log('PASS compact 1% and 0.1% lows match sort across resets, ties and ring wraps');
}
const ctx=vm.createContext({});vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core,o={sensitivity:1.2,scope1:1,scope2:1,cross:5,color:0,volume:0,primary:'awp',infinite:true,frameGraph:true};
const k=.022*DEG*o.sensitivity;
for(const hz of [1000,2000,4000,8000]){
  c.start(JSON.stringify(o),true,true,0);
  let x=0,y=0;
  for(let i=1;i<=hz;i++){
    const dx=i%7<4?13:-9,dy=i%3===0?1:-.5;
    x+=dx;y+=dy;c.input('move',dx,dy,i/hz);
    if(i%(hz/125)===0){
      c.tick(i/hz,1280,720,125);
      const p=JSON.parse(c.state()).player;
      near(wrap(p.yaw-x*k),0);near(p.pitch,-y*k);
    }
  }
  console.log('PASS simulated mouse events per second',hz,'across 125 frames, no displacement loss');
}
for(const ms of [0,1,50,99,100]){
  c.start(JSON.stringify(o),true,true,0);
  for(let i=1;i<=30;i++)c.tick(i/10,1280,720,10);
  c.input('scope',1,0,3);
  const t=3+ms/1000;c.input('move',260,-30,t);c.input('click',1,0,t);c.input('move',-110,9,t);
  const st=JSON.parse(c.state());assert.equal(st.stats.shots,1);
  assert.equal(st.lastShot.remaining,100-ms);
  if(ms===0||ms>=50)near(st.lastShot.aim.yaw,260*k*(ms?40/90:1));
  assert(st.lastShot.aim.yaw>st.player.yaw);
}
near(calibration(1600,1.25).cm,20.78181818);
console.log('PASS same-frame scope, flick, fire and reversal, 100 ms focus, DPI calibration');

// Exact expansion protects seams, placement and the sign bit of team colors.
// Check each range against its real upload, including all ball counts.
{
  const original=vertices(true),{mesh,indices,batches}=indexScene(original);
  const src=new Uint32Array(original.buffer),dst=new Uint32Array(mesh.buffer);
  assert(indices.length===original.length/7&&mesh.length<original.length);
  for(let i=0;i<indices.length;i++)for(let k=0;k<7;k++)
    assert.equal(dst[indices[i]*7+k],src[i*7+k]);
  const scene=new FlatScene();
  for(const [mask,calls] of batches.entries()){
    scene.setLean(!!((mask>=RANGE_MASK?mask-RANGE_MASK:mask)&64));scene.mask=mask;
    assert(calls[0]<=15);
    const slots=scene.uploadFloats/16;
    for(let i=0;i<calls[0];i++){
      const first=calls[2*i+1],end=first+calls[2*i+2];assert(end<=indices.length);
      for(let j=first;j<end;j++){
        const offset=indices[j]*7;
        assert(mesh[offset+6]<slots);
        if(mesh[offset+4]<0)assert(slots>20);
      }
    }
  }
  console.log('PASS 10.23.3 bit-exact geometry and matrix bounds',indices.length,mesh.length/7,batches.length);
}
