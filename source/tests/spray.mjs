import assert from 'node:assert/strict';
import {randomStream,MAX,LIMIT,U} from '../src/arena.js';
import {person,STEP,DEG,fire,spread,trace,eye,updateGun,accelerate,steady,sight} from '../src/physics.js';
import {Match} from '../src/match.js';
import {FlatScene} from '../src/flat.js';
import {vec3} from 'gl-matrix';
// Reference angles in degrees, unscaled
// https://fpstools.net/cs2/spray-patterns/ak47
const reference=[[0,0],[0.11,0.21],[0,1.27],[0.15,2.87],[0.2,4.62],[-0.46,6.27],[-0.9,7.76],[-1.61,8.88],[-0.8,9.74],[1.49,9.53],[2.71,9.75],[2.08,10.28],[2.85,10.37],[4.22,10.03],[4.46,10.23],[2.47,10.46],[1.3,10.79],[0.47,11.12],[-0.92,11.15],[-2.77,10.67],[-1.78,10.69],[-1.99,10.81],[-1.61,11.1],[-1.17,11.37],[-2.15,11.22],[-2.5,11.28],[-1.45,11.4],[0.36,11.24],[2.74,10.38],[3.65,10.29]].map(([x,y])=>[x*DEG*.7,y*DEG*.7]);
function tick(p,n=100){for(let i=0;i<n;i++)updateGun(p,STEP)}
const prop=person(0,'probe',6,12,0);
for(const [x,y] of reference){
  const shot=fire(prop,()=>0);
  assert(Math.abs(Math.atan2(shot.dx,-shot.dz)-x)<.0275*DEG);
  assert(Math.abs(Math.asin(shot.dy)-y)<.0275*DEG);
  tick(prop);
}
assert.equal(prop.mag,0);
tick(prop,440);
assert.equal(prop.rx,0);assert.equal(prop.ry,0);assert.equal(prop.seq,0);
const session=new Match(()=>{},9182);
while(session.freeze)session.step();
for(const b of session.bots)b.ai.wake=100;
const frames=[],feedback=[];
session.emit=(event,a,h,ray)=>{
  if(event==='shot'&&!a.id)frames.push({...session.lastShot,ray});
  if(event==='accuracy')feedback.push({...a});
};
function advance(n,key){session.input.s=key;for(let i=0;i<n;i++)session.step()}
// Use ordinary movement, hold fire through the counter-strafe, never reset the gun.
advance(450,1);session.triggerDown();advance(620,1);advance(80,-1);
assert.equal(session.player.seq,8);
assert.equal(session.player.mag,22);
assert.equal(session.lastShot.bullet,8);assert.equal(session.lastShot.ok,true);
assert.equal(session.lastShot.ms,75);assert.equal(session.lastShot.opposite,true);
assert.deepEqual(feedback.map(s=>[s.ok,s.bullet]),[[false,1],[true,8]]);
advance(40,-1);advance(370,0);
assert(steady(session.player));assert.equal(session.lastShot.bullet,12);
advance(240,-1);advance(120,1);advance(100,0);
// The second peek now exceeds the threshold by bullet 13. The next
// reversal has its own early-shot report; never count it as a clean brake.
assert.deepEqual(feedback.map(s=>[s.bullet,s.ok]),[[1,false],[8,true],[13,false],[15,false],[16,true]]);
assert.equal(feedback[3].offset,-10);
for(const {ok,bullet,ray} of frames){
  const [x,y]=reference[bullet-1];
  const err=Math.hypot(Math.atan2(ray.dx,-ray.dz)-x,Math.asin(ray.dy)-y);
  if(ok)assert(err<.021);
}
console.log('held LMB',feedback.map(a=>[a.bullet,a.ok,a.ms]));
// Confirm follow reticle matches the gun's physical axis in the actual camera.
const cam=new FlatScene(),p=session.player;
p.pitch=-.29;p.yaw=-.46;p.hurt=.4;
cam.update(p,session.bots,16/9,.006,1.1);
const dir=p.yaw+p.rx,elev=p.pitch+p.ry;
const point=[p.x+Math.sin(dir)*Math.cos(elev)*9,eye(p)+Math.sin(elev)*9,p.z-Math.cos(dir)*Math.cos(elev)*9];
const ndc=vec3.transformMat4(vec3.create(),point,cam.world),offset=sight(p,720);
assert(Math.hypot(offset[0]-ndc[0]*960,offset[1]+ndc[1]*540)<.004);
// Use a repeatable angular target, with the same mouse input on each trial.
// At 15 m this is the rig's chest centre. No hitboxes are enlarged for the test.
const range=15,target=person(1,'target',6,0,Math.PI);
const trials=400,results={};
for(const mode of ['uncontrolled','running','still','brake']){
  const rng=randomStream(414233);
  let hits=0,total=0,sum=0,center=0;
  for(let i=0;i<trials;i++){
    const a=person(0,'player',6,range,0);
    if(mode==='running'||mode==='brake')a.vx=MAX;
    const mouseStep=1.2*.022*DEG;
    for(let j=0;j<30;j++){
      const [x,y]=reference[j],comp=mode==='uncontrolled'?0:1;
      a.yaw=Math.round(-x*comp/mouseStep)*mouseStep;
      a.pitch=Math.atan2(1.27-eye(a),range)+Math.round(-y*comp/mouseStep)*mouseStep;
      const ray=fire(a,rng);
      if(j>=7){
        const d=-range/ray.dz;
        const err=Math.hypot(d*ray.dx,ray.y+ray.dy*d-1.27);
        sum+=err;center+=err<.08;hits+=trace(ray,[target]).target===target;total++;
      }
      for(let k=0;k<100;k++){
        if(mode==='brake'&&j>=6)accelerate(a,j===6&&k<20?1:j===6||j===7&&k<40?-1:0,0,false,STEP);
        updateGun(a,STEP);
      }
    }
  }
  results[mode]={hits,total,within8cm:center,meanCm:+(sum*100/total).toFixed(2)};
}
console.table(results);
assert(results.brake.hits>results.running.hits*4);
assert(results.brake.hits>results.uncontrolled.hits*4);
assert(results.brake.meanCm>12&&results.brake.meanCm<17);
assert.deepEqual(results.brake,results.still);
console.log('PASS graph alignment, continuous spray recovery, reticle, nonzero residual dispersion and 15 m trace');

// Real spawn-to-spawn line. Test against the game's box rays, including the
// edges of every slit. Reuse a fresh static target rather than a larger hitbox.
import {spawn,canSee,GAP} from '../src/arena.js';
const full=2*spawn.z,far=person(1,'far',-spawn.x,-spawn.z,Math.PI);
const mouseStep=1.20*.022*DEG;
const table={};
for(const mode of ['raw','run','still','brake','imperfect']){
  const rng=randomStream(919418),errors=randomStream(127853);
  let count=0,hits=0,wall=0;
  const dev=[];
  for(let i=0;i<trials;i++){
    const p=person(0,'spawn',spawn.x,spawn.z,0);
    if(mode==='run'||mode==='brake')p.vx=MAX;
    for(let j=0;j<30;j++){
      const [x,y]=reference[j],m=mode==='raw'?0:1;
      const err=()=>mode==='imperfect'?(errors()-.5)*.65*DEG:0;
      p.yaw=mouseStep*Math.round((Math.atan2(-2*spawn.x,full)-m*x+err())/mouseStep);
      p.pitch=mouseStep*Math.round((Math.atan2(1.27-eye(p),full)-m*y+err())/mouseStep);
      const ray=fire(p,rng);
      if(j>=7){
        const hit=trace(ray,[far]);
        const d=-full/ray.dz;
        dev.push(Math.hypot(p.x-far.x+d*ray.dx,ray.y+d*ray.dy-1.27)*100);
        count++;hits+=hit.target===far;wall+=hit.object?.type==='cube';
      }
      for(let k=0;k<100;k++){
        if(mode==='brake'&&j>=6)accelerate(p,j===6&&k<20?1:j===6||j===7&&k<40?-1:0,0,false,STEP);
        updateGun(p,STEP);
      }
    }
  }
  dev.sort((a,b)=>a-b);
  table[mode]={count,hits,wall,mean:+(dev.reduce((a,b)=>a+b,0)/count).toFixed(2),p95:+dev[Math.floor(count*.95)].toFixed(2)};
}
console.log('Spawn to spawn',full,'m, gap',GAP,'m, radial error (cm), rounds 8-30');
console.table(table);
assert.deepEqual(table.still,table.brake);
assert(table.imperfect.hits>table.run.hits*4);


assert(table.brake.mean/full>.95&&table.brake.mean/full<1.05&&table.brake.p95/full<2.0);
assert(table.imperfect.hits/table.imperfect.count>.65&&table.imperfect.wall>0);
// End-to-end run. Both teams start at their real positions with normal AI.
// All inputs use a fixed script. Never read the target position to aim.
for(const strafe of [false,true]){
  let kills=0,firstHits=0,late=0;
  for(let k=0;k<80;k++){
    const g=new Match(()=>{},12844+k*3678);
    while(g.freeze)g.step();
    const p=g.player,when=strafe?940:1650;
    const record=[];
    const errors=randomStream(k*34+350);
    const offsets=reference.map(([x,y])=>[
      mouseStep*Math.round((Math.atan2(strafe?-.24:-2*spawn.x,full)-x+(errors()-.5)*.25*DEG)/mouseStep),
      mouseStep*Math.round((Math.atan2(1.27-eye(p),full)-y+(errors()-.5)*.25*DEG)/mouseStep)
    ]);
    g.emit=(event,who,hit,ray,d)=>{
      if(event==='shot'&&!who.id)record.push({bullet:who.seq,x:who.x,ok:g.lastShot.ok,d,hit:hit.target===g.bots[2]});
    };
    for(let t=0;t<2440&&!g.ended;t++){
      g.input.s=!strafe?0:t<720?1:t<1560?-1:t<1680?1:0;
      if(t>=when){
        const n=Math.floor((t-when)/100),u=(t-when)%100/100;
        p.yaw=offsets[n][0]*(1-u)+offsets[n+1][0]*u;
        p.pitch=offsets[n][1]*(1-u)+offsets[n+1][1]*u;
        if(t===when)g.triggerDown();
      }
      g.step();
      if(g.bots[2].hp===0)break;
    }
    if(strafe){
      const s=record[7];
      assert(!record[6].ok&&s.ok&&s.bullet===8&&Math.abs(s.x-spawn.x)<.055);
    }
    const tagged=record.filter(r=>r.hit);
    if(tagged.length)firstHits++;
    if(!g.bots[2].hp){kills++;if(tagged[0].bullet>=8)late++}
  }
  console.log('1v5 live centre opponent',strafe?'mid-spray stop':'stand at spawn',{firstHits,kills,late,total:80});
  assert(kills>60);
  if(strafe)assert(late>58);
}
