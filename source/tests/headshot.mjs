import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {FlatScene,SLOTS} from '../src/flat.js';
import {Sound,soundBank,clipNames} from '../src/audio.js';
import recordings from '../src/recordings.js';
import {eye} from '../src/physics.js';
const bank=soundBank({createBuffer(channels,n){
  const data=Array.from({length:channels},()=>new Float32Array(n));
  return {getChannelData:i=>data[i]};
}},recordings);
assert.equal(new Set(clipNames).size,clipNames.length);
assert.deepEqual([0,14,15,18].map(i=>clipNames[i]),['rifle','awp','deagle','usp']);
for(const id of clipNames){
  const a=bank[id].getChannelData(0);
  assert(a.every(Number.isFinite)&&a.some(x=>Math.abs(x)>.02),id);
}
for(const id of ['rifle','deagle','usp','awp','helmet','headBreak']){
  assert(bank[id].getChannelData(0).findIndex(x=>Math.abs(x)>.02)<88,id);
}
// The short, quieter cue must come from the same recording as the kill.
const kill=bank.headBreak.getChannelData(0),tag=bank.helmet.getChannelData(0);
assert.equal(kill.length,17156);
assert.equal(tag.length,4630);
assert.deepEqual(tag.subarray(0,1700),kill.subarray(0,1700));
for(const [id,pcm] of [['helmet',tag],['headBreak',kill]]){
  const source=Buffer.from(recordings[id][0],'base64');
  assert.equal(source.length,pcm.length*2);
  for(let i=0;i<pcm.length;i++)assert.equal(pcm[i],source.readInt16LE(2*i)/32768);
}
const sound=new Sound(),calls=[];
sound.initialized=true;sound.play=(...args)=>calls.push(args);
function fire({pitch=0,health=[100],final=false,heads=false,low=false}={}){
  const events=[],scene=new FlatScene();
  const g=new Match(()=>{},261);
  g.emit=(type,...args)=>{
    if(type==='shot')scene.shot(...args.slice(0,3),false);
    events.push([type,...args]);
    sound.event(type,g.player,...args);
  };
  g.freeze=0;g.think=()=>{};g.rng=()=>0;g.headOnly=heads;
  if(final)g.bots.length=1;
  Object.assign(g.player,{x:6,z:10,yaw:0,pitch,draw:0});
  for(const [i,b] of g.bots.entries())Object.assign(b,{x:6,z:6-9*i,hidden:i>=health.length,yaw:Math.PI,duck:0,hp:health[i]||100});
  calls.length=0;scene.setLean(low);
  g.triggerDown();g.input.shoot=false;
  const paint=(replay=false)=>scene.update(g.player,g.bots,16/9,.016,g.clock,false,false,0,replay);
  paint();
  return {g,events,scene,paint,clips:calls.map(c=>c[0])};
}
{
  const {g,scene,clips,paint}=fire();
  assert.deepEqual(clips,['rifle','headBreak']);
  assert(g.bots[0].headHit&&g.stats.hs===1&&g.stats.hits===1);
  assert(!calls[1][4],'no delayed headshot beep');
  const killGain=calls[1][1];
  assert.equal(calls[1][2],1);
  assert.equal(scene.sparks.length,1);
  assert(scene.data.every(Number.isFinite)&&SLOTS*64<=16384);
  for(let k=0;k<9;k++)paint();
  assert(!scene.sparks.some(Boolean));
  assert.deepEqual(fire({health:[150]}).clips,['rifle','helmet']);
  assert(calls[1][1]<killGain&&calls[1][2]===1&&!calls[1][4]);
  assert.deepEqual(fire({pitch:-.04}).clips,['rifle','hit']);
  const only=fire({pitch:-.04,heads:true});
  assert(!only.g.stats.hits&&!only.scene.sparks.length&&!only.clips.includes('helmet'));
  const final=fire({final:true});
  assert(final.g.ended&&final.g.win);
  assert.deepEqual(final.clips,['rifle','headBreak']);
  assert(!fire({low:true}).scene.sparks.length);
  const r=fire();r.paint(true);assert(!r.scene.sparks.length);
  const a=fire();a.scene.clear();assert(!a.scene.sparks.length);
}
for(const pitch of [0,-.015]){
  const {g,events,clips}=fire({pitch,health:[100,1]});
  assert.deepEqual(clips,['rifle','headBreak']);
  assert.equal(g.stats.kills,2);assert.equal(g.stats.hits,1);
  assert.equal(g.stats.hs,pitch?1:2);
  assert.equal(events.filter(e=>e[0]==='kill').length,2);
  assert.equal(events.filter(e=>e[0]==='hit'&&!e.at(-1).secondary).length,1);
}
{
  // A non-fatal helmet strike followed by a lethal headshot on the same ray.
  const {clips,events}=fire({health:[150,1]});
  assert.deepEqual(clips,['rifle','headBreak']);
  assert.equal(events.find(e=>e[0]==='shot')[2].helmet.target.id,2);
}
const me={x:0,y:0,z:0,yaw:0,duck:0},bot={x:0,z:-12,weapon:'ak'};
function pass(x,t=18,target=null,h=0){
  calls.length=0;
  const ray={x,y:eye(me)+h,z:-12,dx:0,dy:0,dz:1};
  sound.event('shot',me,bot,{target,t,end:{t}},ray);
  const c=calls.find(([id])=>id.startsWith('zip'));
  if(c)assert(bank[c[0]]);
  return c;
}
assert(pass(-.5)[3]<0&&pass(.5)[3]>0);
assert(pass(.34)[1]>pass(1.03)[1]);
assert(!pass(.4,6)&&!pass(2)&&!pass(.4,20,me)&&!pass(.1,20,null,2));
me.yaw=Math.PI;assert(pass(.5)[3]<0);
me.duck=1;assert(pass(-.4)[3]>0);
for(const weapon of ['ak','usp','deagle','awp']){
  me.weapon=weapon;calls.length=0;sound.event('reload',me,me);
  assert.equal(calls.length,3);
  for(const [id] of calls)assert(bank[id],id);
}
console.log('PASS sound bank, headshot priority, end cue, penetration, sparks, near misses and reloads');
