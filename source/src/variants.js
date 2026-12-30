// Only the menu opens this module. Candidate maps are instantiated on an
// isolated Match so probing a later retest never advances the player's RNG.
import {mixedSpawn} from './mixed.js';
import {Match} from './match.js';
import {dist,pathFree,canSee,R,randomStream} from './arena.js';
import {decode,encode,startExercise,journal,reviewPool,studyDate,validLayout} from './scenarios.js';

function lesson(code){
  const {opts:o,start}=decode(code);
  if(o.flashMode)return 'flash';
  if(o.duelType===1)return 'wounded';
  if(o.practice===12){
    const p=o.mixedStart?mixedSpawn(start.sideOverride):{x:0,z:10.97};
    return o.layout.every(q=>dist(q,p)<15)?'near':o.layout.every(q=>dist(q,p)>=15)?'far':'placement';
  }
  return ['duel','stop','preaim','transfer','scope','placement','hold','antiTrade','double','slice','support','sound'][o.practice];
}
export function variantProfile(now=new Date()){
  const data=journal(),rows=reviewPool(data),day=studyDate(now);
  const problems=rows.filter(r=>r.failed);
  const result={
    available:rows.length,due:rows.filter(r=>day>r.day).length,
    practice:{wins:0,total:0},retest:{wins:0,total:0},
    focus:problems.length?lesson(problems[problems.length-1].source):null
  };
  if(Array.isArray(data.reviewResults))for(const v of data.reviewResults.slice(-80)){
    if(typeof v?.win!=='boolean'||typeof v?.test!=='boolean')continue;
    const group=v.test?result.retest:result.practice;
    group.total++;group.wins+=+v.win;
  }
  return result;
}

// Hand-authored drills do not read the seed for guard positions. Shift a
// mark along a clear segment while preserving its range band and visibility.
function shift(layout,p,rng){
  const i=Math.floor(rng()*layout.length),q=layout[i];
  const a=rng()*Math.PI*2,r=.6+rng()*.65;
  const moved={...q,x:Math.round((q.x+r*Math.cos(a))*10)/10,z:Math.round((q.z+r*Math.sin(a))*10)/10};
  const view=b=>canSee(p,1.63,b,b.duck?1.17:1.63);
  const next=layout.slice();next[i]=moved;
  return validLayout(next)&&pathFree(q,moved,R)&&view(q)===view(moved)&&
    (dist(q,p)<15)===(dist(moved,p)<15)?next:null;
}
function load(g,code){
  if(!startExercise(g,{prep:0},{kind:'friend',codes:[code]}))return false;
  g.reset();return true;
}
function changed(a,b){
  const kind=a.practice;
  if(a.flashMode)return a.duel.idx!==b.duel.idx&&a.duel.type===b.duel.type;
  if(kind===11)return a.drill.where===b.drill.where&&a.drill.cue.style!==b.drill.cue.style;
  if(kind===4&&a.drill.dir!==b.drill.dir)return false;
  if(kind===6&&a.drill.runner.style!==b.drill.runner.style)return true;
  if(kind===2){
    // Both lanes must change, including the return half after a late death.
    return a.guards.every((line,i)=>line.some(x=>b.guards[i].every(y=>dist(x,y)>.45)));
  }
  if(!kind&&(a.startIndex!==b.startIndex||a.count!==b.count))return false;
  return a.bots.some((x,i)=>dist(x,b.bots[i])>(kind===3?1:kind===6?.18:.4));
}
function draw(row,day,rng){
  const base=new Match(undefined,1),probe=new Match(undefined,2);
  if(!load(base,row.source))return null;
  const prior=row.previous&&new Match(undefined,3);
  if(prior&&(!load(prior,row.previous)||base.practice!==prior.practice||base.flashMode!==prior.flashMode||
    base.duelType!==prior.duelType||base.count!==prior.count))return null;
  const layout=base.layout;
  if(base.drill?.side)base.sideOverride=base.drill.side;
  // Wounded rounds also draw spawn and enemy count, so matching the
  // original conditions can require extra candidates on a noncentral start.
  const budget=base.duelType===1&&!base.central?512:128;
  for(let i=0;i<budget;i++){
    base.roundSeed=Math.floor(rng()*4294967296);
    if(layout){
      base.layout=shift(layout,base.player,rng);
      if(!base.layout)continue;
    }
    const code=encode(base);
    if(code===row.source||code===row.previous||!load(probe,code))continue;
    if(!changed(base,probe)||prior&&!changed(prior,probe))continue;
    return {kind:'variant',codes:[code],variant:{source:row.source,previous:row.previous??null,test:day>row.day}};
  }
  return null;
}
export function variantTask(now=new Date(),seed=Math.random()*4294967296){
  const rows=reviewPool(journal()),day=studyDate(now),rng=randomStream(seed);
  const due=rows.filter(row=>day>row.day);
  // Do not silently downgrade a promised next-day test into a same-day drill.
  for(const row of due.length?due:rows){
    const task=draw(row,day,rng);
    if(task)return task;
  }
  return null;
}
