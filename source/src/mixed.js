// Draw only at a round boundary. Keep this stream separate from the bots,
// weapon spread, attempts at the same layout and manual restarts.
import {angle,randomStream} from './arena.js';
const drills={stand:12,crouch:12,double:8,trade:7,peek:6,flash:0,sound:11};
const titles={stand:'单人站架',crouch:'单人蹲架',double:'双架',trade:'防补枪',peek:'突然拉出',flash:'背闪接敌',sound:'脚步辨位'};
function draw(a){
  const rng=randomStream(a.state);
  // Sample without replacement for coverage, including across bag boundaries.
  if(!a.bag.length)a.bag=Object.keys(drills);
  const choices=a.bag.filter(id=>id!==a.last);
  const id=choices[Math.floor(rng()*choices.length)],side=rng()<.5?-1:1;
  a.bag.splice(a.bag.indexOf(id),1);a.last=id;
  const opts={...a.base,level:a.level,practice:drills[id],tradeCount:2,angleCount:2,mixedStart:true,
    flashMode:id==='flash',flashSide:side,flashRandom:false};
  if(opts.practice===12){
    // R1 stores tenths of a metre. Round here so the challenge, Y and
    // the very first attempt agree on the target and hitbox position.
    const x=(46+Math.floor(54*rng()))/10,z=(47-Math.floor(141*rng()))/10;
    opts.layout=[{x:x*side,z,yaw:180,duck:id==='crouch',delay:0}];
  }
  const start={roundSeed:(rng()*4294967296)>>>0,skipStart:-1,central:true,sideOverride:side};
  a.state=rng.state();
  return {id,opts,start};
}
function configure(g,p){
  g.configure({...g.exercise.current.opts,prep:p.prep,frameGraph:p.frameGraph,noGuide:true,viewMode:p.viewMode});
}
export function beginMixed(g,p,task){
  const {primary,secondary,startPistol,headOnly,infinite}=p;
  const level=[0,1,2].includes(task.level)?task.level:[0,1,2].includes(p.level)?p.level:1;
  g.resetSession();
  const a=g.exercise={kind:'mixed',base:{primary,secondary,startPistol,headOnly,infinite},
    dynamic:task.dynamic===true,level,state:(g.seeds()*4294967296)>>>0,bag:[],wins:0,samples:0};
  a.current=draw(a);
  configure(g,p);
  return true;
}
export function advanceMixed(g,repeat){
  const a=g.exercise;
  if(!a.started){a.started=true;return}
  if(repeat===true){
    if(g.freeze&&a.previous){
      // Y during the automatic countdown replays the last completed
      // situation. Keep the unseen draw for the following fresh round.
      a.pending=a.current;a.current=a.previous;
    }
    a.retry=true;
  }else{
    a.previous=repeat==='auto'?a.current:null;
    a.current=a.pending||draw(a);
    a.pending=null;a.retry=false;
  }
  if(repeat===true)a.previous=null;
  // Never restore only the old flash actors under a different exercise.
  g.checkpoint=null;
  configure(g,{prep:g.prep,frameGraph:g.splitTiming,viewMode:g.viewMode});
}
export function finishMixed(g,win){
  const a=g.exercise;
  if(!a.dynamic||a.retry||g.retrying)return;
  a.wins+=+win;
  if(++a.samples<8)return;
  const rate=a.wins/a.samples;
  a.level=Math.min(2,Math.max(0,a.level+(rate>.8?1:rate<.65?-1:0)));
  a.wins=a.samples=0;
}
// Leave enough room to see the inner edge, even on a 4:3 camera.
export const mixedSpawn=side=>({x:9.15*side,z:15.5});
export function positionMixed(g){
  // All seven situations start at the same corner. The exercise type
  // stays hidden until the result, including when opening the scoreboard.
  const side=g.flashMode?g.flashSide:g.drill.side;
  const p=g.player;
  Object.assign(p,{...mixedSpawn(side),yaw:0,pitch:0,half:side});
  g.origin={x:p.x,z:p.z};g.peekX=p.x;g.peekZ=p.z;
  if(g.practice===12)for(const b of g.bots)b.yaw=angle(b,p);
  if(g.practice===6)g.drill.runner.at+=.38;
  if(g.practice===11){
    const cue=g.drill.cue;
    cue.at+=.18;
    // Mix genuine peeks with extra feints. No scripted sound substitutes.
    if((g.roundSeed>>>8)&1)cue.style=3;
  }
}
export function mixedTitle(g){
  const id=g.exercise.current.id;
  if(id==='sound'&&g.drill.cue.style===3)return '假脚步';
  return titles[id];
}
