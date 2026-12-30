import assert from 'node:assert/strict';
import {STEP,person,fire,spread,updateGun,equip,reload,setScope,damage,steady,speedLimit,stanceLabel,recoveryTime} from '../src/physics.js';
import {Match} from '../src/match.js';
import {encode,decode,startExercise} from '../src/scenarios.js';
import {randomStream} from '../src/arena.js';
const close=(a,b,epsilon=1e-10)=>assert(Math.abs(a-b)<epsilon,a+' vs '+b);
const wait=(p,t)=>{for(let i=0;i<t;i++)updateGun(p,STEP)};
const zero=()=>0;
const gun=(w,id=0)=>{
 const side=['deagle','usp'].includes(w);
 const p=person(id,'T',6,6,0,side?'ak':w,side?w:'usp');
 if(side){equip(p,w);wait(p,1000)}
 return p;
};
for(const [name,mag,spare,draw,cycle,lock,stand,crouch,moving,fireAdd,standT,duckT,damage500] of [
 ['ak',30,3,1000,100,2467,.00701,.00541,.17506,.0078,.368,.305257,[109,27,34,26]],
 ['usp',12,2,1000,170,2200,.0064,.00518,.01387,.052,.349532,.291277,[64,16,20,23]],
 ['deagle',7,3,1000,225,2200,.0062,.00418,.0481,.07223,.8112,.449927,[163,41,52,33]],
 ['awp',5,2,1267,1455,3667,.081,.0608,.17648,.05385,.34539,.24671,[444,111,138,85]]
]){
 const p=gun(name);
 assert.deepEqual([p.mag,p.reserve],[mag,spare]);
 equip(p,'knife');equip(p,name);
 wait(p,draw-1);assert.equal(fire(p,zero),null);wait(p,1);
 close(spread(p),stand);p.vx=speedLimit(p);assert(steady(p));close(spread(p),stand);
 p.vx=250;close(spread(p),stand+moving);p.vx=0;
 p.duck=1;close(spread(p),crouch);close(recoveryTime(p),duckT);p.duck=0;close(recoveryTime(p),standT);
 const first=fire(p,zero);assert(first);close(p.bloom,fireAdd);
 wait(p,cycle-1);assert.equal(fire(p,zero),null);wait(p,1);assert(fire(p,zero));
 assert.equal(p.mag,mag-2);assert(reload(p));wait(p,lock-1);assert(p.reload>0&&p.mag===mag-2&&!fire(p,zero));
 wait(p,1);assert.deepEqual([p.reload,p.mag,p.reserve],[0,mag,spare-1]);
 for(const fromPlayer of [false,true]){
  assert.deepEqual(['head','chest','gut','leg'].map(zone=>damage(zone,12.7,fromPlayer,name)),damage500);
 }
 for(const down of [0,1]){
  const q=gun(name);q.duck=down;fire(q,zero);
  wait(q,100);close(q.bloom,fireAdd*10**(-.1/(down?duckT:standT)));
  q.vx=250;const running=spread(q);q.vx=0;close(running-spread(q),moving);
  close(spread(q),(down?crouch:stand)+q.bloom);
 }
 const rng=randomStream(3495);
 for(let i=0;i<1000;i++){
  const q=gun(name);q.pitch=1.3;q.yaw=-1.4;
  const r=fire(q,rng);
  close(Math.hypot(r.dx,r.dy,r.dz),1);
  const dot=(r.dx*Math.sin(q.yaw)-r.dz*Math.cos(q.yaw))*Math.cos(q.pitch)+r.dy*Math.sin(q.pitch);
  assert(dot+1e-12>=1/Math.sqrt(1+stand*stand));
 }
 console.log('PASS',name,'ammo, draw, lockout, cycle, cone, stance, recovery, armored hits at 500u and 1000 off-axis rays');
}
{
 const p=gun('usp');fire(p,zero);wait(p,170);close(p.rx,0);assert.equal(stanceLabel(p),'点射恢复');
 assert(p.bloom>.016&&p.bloom<.018);wait(p,180);assert.equal(stanceLabel(p),'已停稳');assert(p.bloom>.005);
 assert.equal(damage('head',0,true,'usp'),70);assert.equal(damage('head',0,false,'ak'),111);
 const a=gun('awp');setScope(a,1);wait(a,100);close(spread(a),.0022);a.duck=1;close(spread(a),.0017);
 assert.equal(speedLimit(a),34);
 const k=gun('ak');k.seq=2;close(recoveryTime(k),.368);k.seq=5;close(recoveryTime(k),.506);k.duck=1;close(recoveryTime(k),.419728);
}
{
 const g=new Match(()=>{},55),opts={primary:'awp',secondary:'usp',prep:0,weaponMode:0,recoil:.5};
 g.configure(opts);g.reset();const code=encode(g);assert(decode(code));
 assert(startExercise(g,opts,{kind:'code',codes:[code]}));g.reset();
 const p=g.player;assert.equal(p.mag,5);assert.equal(p.holster.usp.mag,12);
 assert.equal(p.reserve,2);assert(!('recoil' in p));
 g.setInfinite(true);fire(p,zero);assert.equal(p.mag,5);g.setInfinite(false);
 g.reset(true);assert.equal(g.player.mag,5);
 const active=gun('ak'),bot=gun('ak',1);
 for(let i=0;i<30;i++){
  const ours=fire(active,zero),theirs=fire(bot,zero);
  close(Math.asin(ours.dy),.7*Math.asin(theirs.dy));
  close(Math.atan2(ours.dx,-ours.dz),.7*Math.atan2(theirs.dx,-theirs.dz));
  wait(active,100);wait(bot,100);
 }
}
console.log('PASS 10.27.1 scoped AWP, USP-S cadence cue, challenge, infinite toggle, Y, 70% player AK recoil and old preference removal');
