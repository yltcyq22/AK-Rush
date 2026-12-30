import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {layout,updateCourse,guardSight,courseReview} from '../src/course.js';
import {R,canSee,isFree,dist,circleBox,cover,randomStream} from '../src/arena.js';
import {eye,pose,steady,speed} from '../src/physics.js';
import {decode,encode,startExercise} from '../src/scenarios.js';
const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
function make(seed,count,level,emit){
 const g=new Match(emit,seed);
 g.configure({practice:2,level,preaimCount:count,prep:0});g.reset();return g;
}
const roster=g=>g.bots.map(b=>[b.x,b.z,b.duck,b.vx,b.strafe?.dir,b.strafe?.rest]);
const totals={stand:0,crouch:0,ad:0},rng=randomStream(4628137);
let groups=0,all=0,near=0,edge=0,gaps=0,sweeps=0;
for(let i=0;i<2400;i++){
 const leg=i%2?-1:1,side=(i>>1)%2?1:-1,n=4+i%3;
 const marks=layout(rng,side,leg,n),origin={x:side*1.6,z:leg*10.9728};
 assert.equal(new Set(marks.map(q=>q.stance)).size,3);
 const lanes=new Set();
 for(const q of marks){
   totals[q.stance]++;
   const x=q.x*side,z=q.z*leg;
   if(z>0)near++;
   if(x<3.4&&Math.abs(z)<4.8)gaps++;
   if(cover.some(b=>circleBox(q.x,q.z,.82,b)))edge++;
   lanes.add(x<3.8?0:x<8.2?1:2);
   if(q.stance!=='ad'){assert(!q.rail);continue}
   const {lo,hi}=q.rail;
   assert(hi-lo>=.48-1e-8&&q.x-lo<=.48+1e-8&&hi-q.x<=.48+1e-8);
   for(let j=0;j<=8;j++){
    const v={x:lo+(hi-lo)*j/8,z:q.z};
    assert(v.x*side>=R&&z<9.45&&dist(v,origin)>=7&&isFree(v.x,v.z,R));
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6,e={x:origin.x+.95*Math.cos(a),z:origin.z+.95*Math.sin(a)};
      assert(!canSee(v,1.63,e,1.63));
    }
    for(const other of marks)if(q!==other){
      const vx=other.rail?Math.max(other.rail.lo,Math.min(other.rail.hi,v.x)):other.x;
      assert(dist(v,{x:vx,z:other.z})>2*R);
    }
    sweeps++;
   }
 }
 if(lanes.size===3)all++;groups++;
}
assert(all/groups>.39&&near>2050&&edge>2100&&gaps>1700);
for(const v of Object.values(totals))assert(v>3500&&v<4500);
for(const r of [0,.5,.9999999])for(const leg of [1,-1])for(const side of [1,-1])assert.equal(layout(()=>r,side,leg,6).length,6);
console.log('PASS random layouts, simultaneous swept hulls, free floor and both safe starts', {totals,all,groups,near,edge,gaps,sweeps});
for(let j=0;j<18;j++){
 const g=make(j*371,4+j%3,Math.floor(j/3)%3),d=g.drill;
 const initial=roster(g),saved=structuredClone(d.spots);
 g.freeze=3000;tick(g,3000);assert.deepEqual(roster(g),initial);
 const back=g.guards[1].map(b=>[b.x,b.z,b.duck,b.strafe?.rest]);
 const span=g.bots.map(b=>[b.x,b.x]);
 for(let t=0;t<2100;t++){
   g.step();
   for(const [j,b] of g.bots.entries()){
     const q=d.spots[j];
     assert(b.z===q.z&&b.duck===+(q.stance==='crouch')&&!guardSight(g.player,b));
     assert.equal(b.mag,30);
     if(b.strafe){
       assert(b.x>=q.rail.lo&&b.x<=q.rail.hi);
       span[j]=[Math.min(span[j][0],b.x),Math.max(span[j][1],b.x)];
     }else assert.equal(b.x,q.x);
   }
 }
 assert.deepEqual(back,g.guards[1].map(b=>[b.x,b.z,b.duck,b.strafe?.rest]));
 for(const [i,b] of g.bots.entries())if(b.strafe)assert(span[i][1]-span[i][0]>.43);
 const stand=g.bots.find(b=>b.stance==='stand'),low=g.bots.find(b=>b.stance==='crouch');
 assert(Math.abs(eye(stand)-eye(low)-.46)<1e-6);
 assert(Math.abs(pose(stand).head[1]-pose(low).head[1]-.46)<1e-6);
 const after=roster(g);
 assert.deepEqual(saved,d.spots);
 g.reset(true);tick(g,2100);assert.deepEqual(roster(g),after);
 for(const b of g.bots)b.hp=0;
 const fresh=g.drill;fresh.left=0;Object.assign(g.player,fresh.exit);updateCourse(g);
 Object.assign(g.player,fresh.exit);updateCourse(g);
 assert.equal(g.drill.leg,-1);
 tick(g,1480);const reverse=roster(g);assert.equal(g.player.hp,100);
 g.finish(false);assert(g.rewind());tick(g,1480);
 assert.deepEqual(roster(g),reverse);
 g.reset(true);assert.deepEqual(g.drill.spots,saved);
 const code=encode(g),h=make(2,4,0);
 assert(startExercise(h,{prep:0},{kind:'friend',codes:[code]}));h.reset();
 assert.deepEqual(h.drill.spots,saved);tick(h,2100);assert.deepEqual(roster(h),after);
 g.reset('manual');assert.notDeepEqual(g.drill.spots,saved);
}
console.log('PASS freeze, active leg only, real crouch height, AD travel, Y/B/T and shared challenges');
{
 const code='R1-X0OG0V-I0Z-HP',g=make(1,4,0);
 assert(decode(code).opts.classicCourse);
 assert(startExercise(g,{prep:0},{kind:'friend',codes:[code]}));g.reset();
 assert.equal(encode(g),code);assert(g.guards.flat().every(b=>b.stance==='stand'));
 assert.deepEqual(g.drill.spots[0],{x:-4.4877773988608265,z:1.3870435159184051,kind:'free'});
 assert.deepEqual(g.drill.spots.at(-1),{x:5.173311442146822,z:10.148359840498678,kind:'free'});
}
console.log('PASS 10.27.2 code retains legacy placement and standing defenders');
let fired=0;
for(const level of [0,1,2])for(const stance of ['stand','crouch','ad']){
 const g=make(82146,6,level,(key,b)=>{
  if(key==='shot'&&b.id){assert(steady(b)&&speed(b)<73.11);fired++}
 });
 const guard=g.bots.find(b=>b.stance===stance),s=g.drill.side;
 for(const b of g.bots)b.hidden=b!==guard;
 Object.assign(guard,{x:6.35*s,z:4,yaw:Math.PI});
 if(guard.strafe)Object.assign(guard.strafe,{lo:guard.x-.48,hi:guard.x+.48});
 Object.assign(g.player,{x:6.35*s,z:10,yaw:0});
 tick(g,20000);assert(g.death&&g.lastEnemy===guard&&g.tape.ready);
 assert(courseReview(g).some(row=>row.includes({stand:'站架',crouch:'蹲架',ad:'AD 架枪'}[stance])));
}
console.log('PASS all three difficulties and stances, stopped AK bursts, lethal shooter review',fired);
