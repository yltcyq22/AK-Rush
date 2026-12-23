import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Match} from '../src/match.js';
import {spread} from '../src/physics.js';
function run(path,recoil){
  const ctx={};
  vm.compileFunction(readFileSync(path,'utf8'),['globalThis','Date'])(ctx,{now:()=>34191});
  const game=ctx.core;
  const settings={recoil,best:[0,0,0],sensitivity:1.2,level:0,autoNext:false,follow:true,coach:true,volume:0,color:0,cross:5};
  game.start(JSON.stringify(settings),true,true,-3);
  for(let i=1;i<=90;i++)game.input('move',0,0,-3+i/30);
  game.input('move',520,30,0); // Face the near box instead of a bot.
  game.input('click',1,0,0);
  const frames=[];
  for(let j=0;j<300;j++){
    const t=j*.01;
    game.input('move',j%7===0?-2:1,j%3===0?1:0,t);
    game.tick(t,1920,1080,100);
    const p=JSON.parse(game.state()).player;
    frames.push(p);
  }
  assert.equal(frames.at(-1).mag,0);
  assert.equal(frames.at(-1).seq,30);
  return frames;
}
const reference=run(process.argv[2]||'mac/core.js',1);
const half=run('mac/core.js',undefined);
const fine=run('mac/core.js',.65);
const scaled=['rx','ry','camX','camY','kick','goalX','goalY'];
for(const [factor,test] of [[.50,half],[.65,fine]]){
 for(let i=0;i<reference.length;i++){
   const a=reference[i],b=test[i];
   for(const k of ['pitch','yaw','seq','phase','bloom','mag','cool','idle'])assert.equal(a[k],b[k]);
   assert.equal(spread(a),spread(b));
   for(const k of scaled)assert(Math.abs(a[k]*factor-b[k])<1e-11,k+' '+i);
 }
}
const profile=frames=>['rx','ry','camY'].map(key=>Math.max(...frames.filter((_,j)=>j%10===0).map(p=>Math.abs(p[key])))*180/Math.PI);
console.log('Angular peak at shot time (x,y,vertical camera), deg',profile(reference),profile(half));
const m=new Match(()=>{},977);while(m.freeze)m.step();
m.triggerDown();for(let j=0;j<570;j++)m.step();
const p=m.player,before={...p};
m.setRecoil(.75);
for(const k of scaled)assert(Math.abs(p[k]-1.5*before[k])<1e-10);
for(const k of ['phase','seq','bloom','mag'])assert.equal(p[k],before[k]);
m.reset();assert.equal(m.player.recoil,.75);
assert(m.bots.every(b=>b.recoil===1));
console.log('PASS 30-shot matched mouse inputs, recovery phase, same spread/aim, scaling mid-burst and on reset');
