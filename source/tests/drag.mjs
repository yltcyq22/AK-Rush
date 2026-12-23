// Native end-to-end test. Use ordinary mouse motion. No access to aims,
// target positions, hit results or per-shot pattern until the run ends.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomStream} from '../src/arena.js';
const ctx={};
const start=vm.compileFunction(readFileSync(process.argv[2]||'mac/core.js','utf8'),['globalThis','Date']);
let e;
const options=JSON.stringify({level:1,best:[0,0,0],sensitivity:1.2,autoNext:false,follow:false,marker:true,volume:0,cross:5,color:0,coach:true,fps:true});
const rng=randomStream(57896);
const sample=Array.from({length:100},(_,i)=>({
  fps:[60,144,240,360][i%4],poll:[2,4,8,4,2][i%5],
  delay:120+(rng()-.5)*32,
  rate:.0079*(.95+rng()*.1),
  // Chest height at the new 864-unit baseline. The two marks differ by
  // 16 lateral units. At 1.20 sensitivity that takes 40 mouse counts.
  x:Math.round((rng()-.5)*5),y:42+Math.round((rng()-.5)*5)
}));
function run(input,mode){
  const {fps,poll,rate,x,y,delay}=input;
  e.start(options,true,true,0);
  const begin=4350;
  let oldY=0,frame=0;
  for(let t=0;t<=begin+580;t++){
    if(t===2800)e.input('move',x-40,y,t/1000);
    if(t===begin)e.input('click',1,0,t/1000);
    const elapsed=t-begin;
    if(mode!=='none'&&elapsed>0&&elapsed%poll===0){
      const nextY=Math.round((mode==='linear'?elapsed*.00625:Math.max(0,elapsed-delay)*rate)/.0264);
      if(nextY!==oldY)e.input('move',0,nextY-oldY,t/1000);
      oldY=nextY;
    }
    if(t*fps>=frame*1000){e.tick(t/1000,1440,900,fps);frame++}
  }
  e.input('click',0,0,(begin+585)/1000);
  const record=JSON.parse(e.state());
  if(record.stats.shots!==6)assert(record.player.hp===0,JSON.stringify(record.stats));
  return record;
}
const table={};
for(const mode of ['none','linear','delayed']){
  start(ctx,{now:()=>210794});e=ctx.core;
  const summary={died:0,kills:0,bodyKills:0,headKills:0,hits:0,trials:sample.length,byFPS:[0,0,0,0]};
  for(const input of sample){
    const {stats,bots,player}=run(input,mode);
    summary.died+=!player.hp;
    summary.hits+=stats.hits;
    if(!bots[2].hp){
      summary.kills++;summary.byFPS[[60,144,240,360].indexOf(input.fps)]++;
      if(stats.hs)summary.headKills++;else summary.bodyKills++;
    }
  }
  table[mode]=summary;
}
console.table(table);
assert(table.linear.bodyKills>85);
assert(table.delayed.bodyKills>50);
// The half-height third shot can rise from chest to head. Count body
// kills and actual contacts to distinguish recoil control from headshots.
assert(table.delayed.bodyKills>table.none.bodyKills+30);
// At 21.95 m many uncorrected bursts finish with a fourth-shot headshot.
// Require near-perfect four-hit body sequences as well as a direct gain.
for(const mode of [table.linear,table.delayed]){
  assert(mode.hits>table.none.hits&&mode.hits>=3.8*mode.trials);
  assert(mode.kills>=.95*mode.trials&&mode.bodyKills>=.85*mode.trials);
}
console.log('PASS spawn to spawn, first six, vertical mouse input with no horizontal corrections');

// Four continuous strokes over 1.45 s. Hold left from the run through
// the stop at the slit. Exact same path for every frame / mouse rate.
// Inputs are mouse counts at 1.2 sensitivity. Pull down, curve to right,
// sweep left across the recoil reversal, then ease further left.
const strokes=[[0,0,0],[120,0,0],[420,0,91],[738,31,178.5],[1010,-52.5,185],[1410,-84.5,197.5]];
function aimAtTime(t){
  for(let j=1;j<strokes.length;j++){
    const [end,x,y]=strokes[j], [start,a,b]=strokes[j-1];
    if(t<=end){const f=(t-start)/(end-start);return [a+(x-a)*f,b+(y-b)*f]}
  }
  return strokes.at(-1).slice(1);
}
function runBrake({x,y,fps,poll},steer){
  e.start(options,true,true,0);
  const key=(code,value,t)=>e.input('key',code,value,t/1000);
  let lastX=0,lastY=0,frame=0,check;
  for(let t=0;t<=5390;t++){
    if(t===3000)key('KeyD',1,t);
    if(t===3720){key('KeyD',0,t);key('KeyA',1,t)}
    if(t===3900)e.input('move',x-24,y,t/1000);
    if(t===3940)e.input('click',1,0,t/1000);
    if(t===4560){key('KeyA',0,t);key('KeyD',1,t)}
    if(t===4680)key('KeyD',0,t);
    const dt=t-3940;
    if(dt>0&&dt%poll===0){
      let [a,b]=aimAtTime(dt);
      const dx=steer?Math.round(a):0,dy=Math.round(b);
      if(dx!==lastX||dy!==lastY)e.input('move',dx-lastX,dy-lastY,t/1000);
      lastX=dx;lastY=dy;
    }
    if(t*fps>=frame*1000){e.tick(t/1000,1440,900,fps);frame++}
    if(t===4650){
      e.input('move',0,0,t/1000);
      check=JSON.parse(e.state());
    }
  }
  e.input('click',0,0,5.395);
  const end=JSON.parse(e.state());
  assert(check.lastShot.ok&&check.lastShot.bullet===8&&check.lastShot.ms===75);
  assert(end.stats.shots===15||end.player.hp===0);
  return {kill:!end.bots[2].hp,hits:end.stats.hits,after:end.stats.hits-check.stats.hits};
}
const totals=[];
for(const steer of [false,true]){
  start(ctx,{now:()=>214972});e=ctx.core;
  const result={steer,total:0,kills:0,hits:0,after:0};
  for(const input of sample){
    const {kill,hits,after}=runBrake(input,steer);
    result.total++;result.hits+=hits;result.after+=after;result.kills+=kill;
  }
  totals.push(result);
}
console.table(totals);
assert(totals[1].after>totals[0].after+50);
