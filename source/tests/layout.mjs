import assert from 'node:assert/strict';
import {X,Z,U,R,EYE,starts,opponents,canSee,cover,isFree,pathFree,findPath,spawn,GAP,MID_HOME,MID_AWAY} from '../src/arena.js';
import {Match} from '../src/match.js';
const near=(v,w,tol=.01)=>assert(Math.abs(v-w)<=tol,JSON.stringify({actual:v,expected:w}));
near(X*2/U,1008);near(Z*2/U,1280);near((MID_HOME-MID_AWAY)/U,105.2,.05);
near(GAP/U,14.98,.01);near(2*spawn.z/U,864);near(spawn.x/U,8);
assert.equal(cover.length,12);
for(const b of cover){
  near(b.h/U,96);
  if(b.label==='outer'){
    near(Math.abs(b.x/U),376);near(Math.abs(b.z/U),512);
    near(b.w/U,96);near(b.d/U,96);
    near((X-Math.abs(b.x)-b.w/2)/U,80);
    near((Z-Math.abs(b.z)-b.d/2)/U,80);
  }else{
    const sizes=b.label==='gate'?[109.207,109.485]:[83.655,83.98];
    b.edges.map(e=>Math.hypot(e.dx,e.dz)/U).sort((a,b)=>a-b).forEach((v,i)=>near(v,sizes[i>>1]));
    const nominal=b.label==='gate'?(b.z>0?260.53:276.09):(b.z>0?97.10:110.95);
    near(Math.abs(b.z/U),nominal,.11);
  }
}
const key=p=>[p.x,p.z].map(x=>+(x/U).toFixed(4)).join(',');
const players=new Set(['8,432','168,432','-104,432','-144,432','376,608','-360,608']);
const bots=new Set(['-408,-608','-328,-608','-136,-432','-88,-432','-8,-432','72,-432','120,-432','312,-608','392,-608']);
assert.deepEqual(new Set(starts.map(key)),players);
assert.deepEqual(new Set(opponents.flat().map(key)),bots);
assert(canSee(spawn,EYE,opponents[2][0],EYE));
for(const p of starts)for(const b of opponents.flat()){
  assert(isFree(p.x,p.z)&&isFree(b.x,b.z));
  let prev=b;
  for(const point of findPath(b,p)){
    assert(pathFree(prev,point,R-.01));
    prev=point;
  }
  assert.equal(prev,p);
}
for(const count of [3,4,5]){
  const g=new Match(()=>{},13589);
  g.configure({count});g.resetSession();g.reset();
  assert.equal(key(g.player),'8,432');
  const seenP=new Set(),seenB=new Set();
  for(let i=0;i<320;i++){
    assert.equal(g.bots.length,count);
    assert.equal(new Set(g.bots.map(key)).size,count);
    seenP.add(key(g.player));
    for(const b of g.bots){
      assert(bots.has(key(b)));assert.equal(b.yaw,Math.PI);
      seenB.add(key(b));
    }
    for(const actor of g.actors)assert(isFree(actor.x,actor.z));
    g.finish(false);g.reset();
  }
  assert.deepEqual(seenP,players);
  if(count>=4)assert.deepEqual(seenB,bots);
}
console.log('PASS 12 cover dimensions, room, gaps, all 54 paths and 960 rounds of exact spawn positions');
