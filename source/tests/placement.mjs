import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {angle,canSee,dist,isFree,R} from '../src/arena.js';
import {eye,setScope,traceBullet} from '../src/physics.js';
import {panels,panelHit,placementLine,placementResult,resizePlacement,resumePlacement} from '../src/placement.js';
import {autoAdvance} from '../src/series.js';
import {summarize} from '../src/diary.js';
import {roundData} from '../src/analysis.js';
import {resultNotes,resultTitle,statRows} from '../src/training.js';
import {updateCourse} from '../src/course.js';
const tick=(g,n)=>{while(n-->0)g.step()};
const start=(options={},seed=82)=>{
 const g=new Match(undefined,seed);
 g.configure({practice:5,prep:0,infinite:true,...options});g.reset();
 return g;
};
const positions=g=>g.bots.map(({x,z})=>[x,z]);
function fire(g,b,body=false){
 const p=g.player;
 p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p)-(body?.38:0),dist(p,b));
 g.rng=()=>0;
 g.triggerDown();g.input.shoot=false;
}
let hidden=0,kills=0;
for(const count of [1,3,5])for(const goal of [0,30,100]){
 const g=start({placementCount:count,placementGoal:goal,headOnly:true},count*193+goal),p=g.player;
 const orig=positions(g);
 assert.equal(g.count,count);assert(!g.ranked&&p.range);
 tick(g,2250);assert.deepEqual(positions(g),orig);assert.equal(p.hp,100);
 assert(g.bots.every(b=>b.fixed&&b.mag===30));
 if(goal)assert(!g.settlePlacement());
 else assert(!autoAdvance(g,{autoNext:true}));
 fire(g,g.bots[0],true);tick(g,540);assert.equal(g.stats.kills,0);assert.equal(g.bots[0].hp,100);
 const total=goal||175;
 for(let i=0;i<total;i++){
   const b=g.bots.find(b=>b.hp>0);
   assert(b&&!b.hidden);
   const a=angle(p,b),v=positions(g);
   if(!canSee(p,eye(p),b,eye(b)))hidden++;
   fire(g,b);
   assert.equal(g.stats.kills,i+1);assert.equal(g.stats.hs,i+1);assert(b.hidden&&b.hp===0);
   assert.equal(g.ended,!!goal&&i+1===total);
   tick(g,530);
   for(let j=0;j<count;j++)if(j!==b.id-1)assert.deepEqual(positions(g)[j],v[j]);
   const now=g.bots[b.id-1];
   if(now.hp>0)assert(Math.abs(a-angle(p,now))>.066);
   assert.equal(g.bots.filter(q=>q.hp).length,goal?Math.min(goal-i-1,count):count);
   assert(g.bots.every((q,j)=>g.actors[j+1]===q));
   kills++;
 }
 if(!goal){assert(g.settlePlacement());assert(!g.settlePlacement())}
 assert(g.win&&g.ended&&g.stats.kills===total);
 const row=roundData(g);assert.equal(row.mode,'placement');assert(!roundData(g));
 const aggregate=summarize([['2025-01-01',{placement:row.m,duel:{rounds:3,wins:1,kills:4}}]],0,'',new Date(2025,0,2)).curr;
 assert.deepEqual([aggregate.rangeKills,aggregate.combatRounds,aggregate.wins,aggregate.kills],[total,3,1,4]);
 assert.equal(statRows(g)[0][1],total);assert.match(resultTitle(g),/定位/);assert.match(placementResult(g),/爆头率 100%/);
 assert(resultNotes(g).length);assert.match(placementLine(g),/杀/);
 g.reset(true);assert.deepEqual(positions(g),orig);
 g.reset('manual');assert.notDeepEqual(positions(g),orig);
}
assert(hidden>75);
console.log('PASS live AK, head-only, fixed targets, 1/3/5, 30/100/endless, independent refills, replay',kills,'kills,',hidden,'shots through former cover');
{
 const g=start({prep:1,placementCount:11,placementGoal:7});assert.equal(g.count,5);assert.equal(g.goal,0);
 assert(!g.settlePlacement());assert.equal(g.stats.kills,0);
 tick(g,1000);const p=g.player,orig=positions(g);
 for(const k of [-1,1]){
   g.input.s=k;g.input.f=k;tick(g,2500);
   assert(Math.abs(p.x-2.5*k)<1e-7&&Math.abs(p.z-(12.2-1.4*k))<1e-7);
 }
 assert.deepEqual(positions(g),orig);assert.equal(p.hp,100);
 const r={x:2,y:1.62,z:12,dx:0,dy:0,dz:-1};
 assert(traceBullet(r,[],'ak',true).end.t<10);
 assert(traceBullet(r,[],'ak',true,true).end.t>20);
 g.configure({practice:2,level:2});g.reset();assert(!g.player.range);
 assert(traceBullet(r,[],'ak',true).end.t<10);
}
{
 const g=start({placementCount:1,primary:'awp'});fire(g,g.bots[0],true);assert.equal(g.stats.kills,1);tick(g,170);assert.equal(g.bots[0].hp,100);
}
console.log('PASS bounds, blocked countdown, AWP body hit, restored cover on exit');
let n=0,seam=0,far=0,wide=0,near=0,open=0;
const cells=new Set(),edges=new Set();
for(let i=0;i<1800;i++){
 const count=4+i%3,g=start({practice:2,preaimCount:count,level:Math.floor(i/3)%3},i*271);
 const d=g.drill,marks=structuredClone(d.spots);
 assert.equal(marks.length,2*count);
 for(const l of [1,-1]){
   const side=d.home*l,origin={x:side*1.6,z:10.9728*l},list=g.guards[l===1?0:1];
   assert.equal(list.length,count);
   for(const q of list){
     const x=side*q.x,z=l*q.z;
     assert(q.fixed&&x>=R&&z<9.62&&isFree(q.x,q.z)&&dist(q,origin)>=7);
     for(const b of list)if(q!==b)assert(dist(b,q)>=1.85);
     for(let j=0;j<16;j++){
       const a=j*Math.PI/8,entry={x:origin.x+.95*Math.cos(a),z:origin.z+.95*Math.sin(a)};
       assert(!canSee(q,1.63,entry,1.63));
     }
     n++;cells.add(Math.floor(x)+'/'+Math.floor(z));
     if(x<2.5&&Math.abs(z)<1.2)seam++;
     if(z< -12&&x>11){far++;edges.add(side+'/'+l)}
     if(x>4.6&&z>2)near++;
     if(x>7.6&&z<-5&&z>-9)wide++;
     if(x>3.5&&x<6.5&&Math.abs(z)<3)open++;
   }
 }
 if(i<32){
   tick(g,1100);assert.equal(g.player.hp,100);assert(g.bots.every(b=>b.mag===30));
   const second=g.guards[1];for(const b of g.bots)b.hp=0;
   d.left=0;Object.assign(g.player,d.exit);updateCourse(g);Object.assign(g.player,d.exit);updateCourse(g);
   assert(g.bots===second);assert.deepEqual(d.spots,marks);assert.equal(d.leg,-1);
   tick(g,1000);assert.equal(g.player.hp,100);assert(g.bots.every(b=>b.mag===30));
   g.finish(false);assert(g.rewind());assert.deepEqual(g.drill.spots,marks);assert.equal(g.drill.leg,-1);
 }
 if(i<128){g.reset(true);assert.deepEqual(g.drill.spots,marks);g.reset('manual');assert.notDeepEqual(g.drill.spots,marks)}
}
assert(seam&&near&&open&&wide&&far&&edges.size===4&&cells.size>105);
console.log('PASS all levels unrestricted sampling, headroom, safe entries, immutable return and B retry',n,'guards',cells.size,'cells',{seam,near,open,wide,far});

const press=(g,delta)=>{
 const p=g.player,q=panels.find(a=>a.delta===delta);
 p.yaw=angle(p,q);p.pitch=Math.atan2(q.y-eye(p),dist(p,q));p.rx=p.ry=0;
 g.rng=()=>0;g.triggerDown();
};
for(const q of panels){
 for(const dx of [-.429,0,.429,.431]){
   const r={x:q.x+dx,y:q.y,z:12,dx:0,dy:0,dz:1};
   assert.equal(panelHit(r)?.delta,dx>.43?undefined:q.delta);
   assert(!panelHit({...r,dz:-1}));
 }
}
// Control shots must leave the first real shot and scope intact.
for(const primary of ['ak','awp']){
 const g=start({primary,infinite:false}),p=g.player;
 if(primary==='awp'){p.mag=1;setScope(p,2);tick(g,120)}
 for(const delta of [1,1,-1]){
   const q=panels.find(q=>q.delta===delta),seed=g.rng.state(),n=g.count;
   p.yaw=angle(p,q);p.pitch=Math.atan2(q.y-eye(p),dist(p,q));g.triggerDown();
   assert.equal(g.count,n+delta);assert(!g.input.shoot);
   assert.deepEqual([p.seq,p.cool,p.bloom,p.rx,p.ry,g.rng.state()],[0,0,0,0,0,seed]);
   assert.equal(p.zoom,primary==='awp'?2:0);assert.equal(p.mag,primary==='awp'?1:30);
 }
 tick(g,140);fire(g,g.bots[0]);
 assert.equal(g.stats.first,1);assert.equal(g.stats.hits,1);assert.equal(g.stats.shots,1);
 assert.equal(p.mag,primary==='awp'?0:29);
}
{
 const g=start({infinite:false}),p=g.player;
 p.yaw=Math.PI;p.pitch=0;g.rng=()=>0;g.triggerDown();g.input.shoot=false;
 assert.equal(g.stats.shots,1);assert.equal(g.count,5);assert.equal(p.mag,29);assert.equal(p.seq,1);
}
{
 const g=start({placementCount:10}),b=g.bots[8];
 fire(g,b,true);assert.equal(b.hp,73);tick(g,100);assert(Math.abs(b.hurt-.54)<1e-6);
 assert(b.tag>0);tick(g,150);assert.equal(b.tag,0);assert.equal(b.hurt,0);
}
{
 const g=start({placementCount:5,placementGoal:30,prep:1});
 resumePlacement(g,9);assert.equal(g.freeze,1000);tick(g,1000);
 fire(g,g.bots[1]);tick(g,100);fire(g,g.bots[2]);tick(g,8);
 assert.equal(g.drill.pending,2);const clock=g.clock,stats=structuredClone(g.stats);
 resumePlacement(g,8);assert.equal(g.drill.pending,1);
 resumePlacement(g,10);assert.deepEqual(g.stats,stats);assert.equal(g.clock,clock);
 tick(g,80);assert.equal(g.drill.pending,1);tick(g,60);assert.equal(g.drill.pending,0);
 assert.equal(g.bots.length,10);assert(g.bots.every((b,i)=>b.hp&&b===g.actors[i+1]));
 resumePlacement(g,1);assert.equal(g.bots.length,1);assert.deepEqual(g.stats,stats);
}
console.log('PASS 10.24.2 panel control / first shots, last AWP round, feedback and paused refill');
for(const headOnly of [false,true])for(const infinite of [false,true]){
 const g=start({placementCount:1,headOnly,infinite}),p=g.player;
 const stats=structuredClone(g.stats),first=g.bots[0],ammo=p.mag;
 for(const delta of [1,-1]){
   for(let j=0;j<12;j++){
     const before=g.count;press(g,delta);tick(g,550);
     const n=Math.min(10,Math.max(1,before+delta));
     assert.equal(g.count,n);assert.equal(g.actors.length,n+1);
     assert.equal(g.bots.length,n);assert.equal(new Set(g.bots.map(b=>b.name)).size,n);
     assert.equal(g.bots[0],first);assert.equal(p.mag,ammo);
     assert.deepEqual(g.stats,stats);
     assert(g.bots.every((b,j)=>b.hp===100&&b.id===j+1&&g.actors[j+1]===b));
     assert(!g.ended&&!g.input.shoot);
   }
 }
}
for(const count of [2,5,7,10]){
 const g=start({placementCount:count,placementGoal:30});
 fire(g,g.bots[0]);assert.equal(g.drill.pending,1);
 const alive=positions(g).slice(1).sort();
 resizePlacement(g,-1);tick(g,600);assert.equal(g.drill.pending,0);
 assert.deepEqual(positions(g).sort(),alive);
 assert(g.bots.every((b,i)=>b.hp>0&&b===g.actors[i+1]&&b.id===i+1));
 while(g.count<10)resizePlacement(g,1);
 for(let k=1;k<30;k++){
   const target=g.bots.filter(b=>b.hp).at(-1);
   fire(g,target);assert.equal(g.stats.kills,k+1);
   tick(g,550);
   if(k===28){
     for(let i=0;i<9;i++)assert(resizePlacement(g,-1));
     assert(g.bots[0].hp>0);
     for(let i=0;i<9;i++)assert(resizePlacement(g,1));
   }
   assert.equal(g.bots.filter(b=>b.hp>0).length,Math.min(10,29-k));
 }
 assert(g.ended&&g.win&&!resizePlacement(g,1));
}
for(const mode of [0,1,2,3]){
 for(let j=0;j<30;j++){
  const opts={practice:2,courseRun:mode,preaimCount:4+j%3};
  const x=[0,1,2].map(level=>start({...opts,level},j*3333));
  assert.deepEqual(x[0].drill.spots,x[2].drill.spots);assert.deepEqual(x[1].drill.spots,x[2].drill.spots);
  assert(x.every(g=>g.drill.spots.every(q=>q.kind==='free')));
 }
}
for(const n of [1,5,10]){
 const g=start({placementCount:n,prep:1});
 assert(!resizePlacement(g,1));press(g,1);assert.equal(n,g.count);
 const d=start({practice:2,level:1});assert(!resizePlacement(d,1));
}
console.log('PASS 10.24.1 all-tier layouts, 1..10 limits, physical panels, ammo, stats, pending and final kills');

// Exercise the actual native HUD code, including its JSON font metrics.
{
 const {build}=await import('esbuild');
 const built=await build({entryPoints:['src/nativeHUD.js'],bundle:true,format:'esm',write:false});
 const {HUD}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'));
 const {crossShape}=await import('../src/view.js');
 const g=start({placementCount:10}),hud=new HUD();
 const opts={minimal:false,best:[],cross:5,crossY:5,color:0,coach:true,viewMode:1};
 opts.reticle=crossShape(opts);
 const paint=()=>hud.paint(g,opts,1440,900,'144 FPS');
 for(let j=0;j<5000;j++){
   g.clock+=.1;g.stats.kills++;
   hud.event(g,opts,'kill',g.player,g.bots[j%10],'head',0);
   assert(hud.feed.length<=5);
 }
 assert.deepEqual(hud.feed.map(x=>x.to),g.bots.slice(-5).map(x=>x.name));
 const loaded=paint();g.clock+=3.2;
 assert(paint()<loaded);assert.equal(hud.feed.length,0);assert.equal(g.stats.kills,5000);
 opts.minimal=true;hud.event(g,opts,'kill',g.player,g.bots[0],'head',0);
 assert.equal(hud.feed.length,0);
 console.log('PASS 10.24.3 native HUD bounds, 5000 kills and expiry');
}
