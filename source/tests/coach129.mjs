import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Match} from '../src/match.js';
import {trainingRecord} from '../src/analysis.js';
import {saveRound,readDays} from '../src/diary.js';
import {sessionLog,fatigue} from '../src/coachLog.js';
import {recommendCourse,score,levelsFor,radar,insights} from '../src/coach.js';
import {weights} from '../src/coachWeights.js';
import {smartPlan,profile} from '../src/learning.js';
import {beginPlan,planRecap} from '../src/plan.js';
import {attachCoach} from '../src/adaptive.js';
const map=new Map();
globalThis.localStorage={get length(){return map.size},getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),key:i=>[...map.keys()][i]};
assert.equal(weights.flat().length,961);
const weak=Array(12).fill(0);
for(const k of [0,1,2,3,4,5,8,9,10,11]){
  const x=weak.slice();x[k]=1;
  assert(Number.isFinite(score(x))&&score(x)>=0&&score(x)<=1);
}
assert(score([.8,...weak.slice(1)])-score([.2,...weak.slice(1)])>.45);
const now=new Date(2026,11,30,13),stamp=now.getTime();
map.set('akRush.form.v1','null');assert.equal(sessionLog().length,0);
assert.deepEqual(recommendCourse(),[]);assert.equal(radar([],1,now).axes.filter(a=>a.n).length,0);
for(const days of [11,4,0]){
  for(let i=0;i<12;i++){
    const m={rounds:1,wins:i<9?1:0,left:3,leftReady:3,right:3,rightReady:i%2,stops:6,stopsReady:3+i%2,
      first:2,openHits:days||i<6?2:0,responses:2,responseSum:days||i<6?400:760,rightEarly:1,rightLead:42};
    const context={level:1,gun:'ak',seconds:25};
    assert(saveRound({mode:'duel',m,context},new Date(stamp-days*86400000-(11-i)*26000)));
  }
}
const rows=sessionLog(),history=readDays();
assert.equal(rows.length,36);
assert.equal(profile().rounds,36);
assert.equal(recommendCourse()[0].side,1);
assert.equal(levelsFor(rows,1,'ak').duel,0);
assert.equal(levelsFor(rows,1,'awp').duel,undefined);
assert.match(fatigue(rows,stamp),/反应慢了/);assert(!fatigue(rows,stamp+301000));
assert(!fatigue(rows.map((r,i)=>({...r,gun:i%2?'usp':'ak'})),stamp));
assert.match(insights(rows,stamp).notes[0],/42 ms/);
for(const [d,n] of [[1,12],[7,24],[30,36]]){
  const q=radar(history,d,now);
  assert.equal(q.rounds,n);assert.equal(q.axes[0].best.x,100);assert.equal(q.axes[4].x,null);
}
assert.equal(radar(history,1,now).axes[3].text,'290 ms');
for(const minutes of [5,15,30]){
  const slots=smartPlan(minutes,recommendCourse());
  assert.equal(slots[0][2],1);assert.equal(slots.reduce((n,q)=>n+q[1],0),minutes);
}
for(const [win,level] of [[true,2],[false,0]]){
  const g=new Match(undefined,27);
  beginPlan(g,{level:1,prep:1},[['duel',8],['preaim',4],['stop',3]]);
  attachCoach(g,{dynamic:true});g.reset();
  let r;
  const close=()=>{
    g.stats.first=2;g.stats.openHits=0;
    g.finish(win);r=trainingRecord(g);assert(r);assert.equal(trainingRecord(g),null);
  };
  for(let j=0;j<8;j++){
    assert.equal(g.level,1);g.freeze=0;close();
    const last=g.roundSeed;
    g.reset('auto');
    if(j===7){
      assert.equal(g.level,level);g.reset(true);assert.equal(g.roundSeed,last);
      assert.equal(g.level,1);assert.equal(g.plan.coach.current,1);close();assert.equal(g.plan.coach.count,0);g.reset(false);
      assert.equal(g.level,level);
    }
  }
  g.plan.left=0;close();
  assert.deepEqual(g.plan.slots.map(q=>q[1]),[9,4,2]);assert.equal(g.plan.left,60000);
  g.reset();g.plan.left=0;close();g.reset();
  assert.equal(g.plan.i,1);assert.equal(g.level,1);
  g.plan.left=0;close();g.reset();g.plan.left=0;close();
  assert(planRecap({...r.planSummary,day:'2026-12-30'}));
  g.reset();assert.equal(g.plan,null);assert.equal(g.level,1);assert(g.ranked);
}
{
  const ctx=vm.createContext({});vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
  const core=ctx.core,read=()=>JSON.parse(core.state());
  const base={level:1,prep:1,volume:0,best:[],sensitivity:1};
  const slots=[['stop',2,1],['preaim',2],['duel',1]];
  core.start(JSON.stringify({...base,slots,personal:{dynamic:true,levels:{stop:2}}}),true,true,0);
  assert.equal(read().level,2);assert.equal(read().plan.coach.dynamic,true);
  core.state(true);core.start(JSON.stringify(base),false,false,1);
  assert.equal(read().level,2);assert.equal(read().plan.slots[0][2],1);
  core.start(JSON.stringify({...base,task:{kind:'mixed',level:0,dynamic:true}}),true,true,2);
  const id=read().exercise.current.id;assert.equal(read().level,0);
  core.state(true);core.start(JSON.stringify(base),false,false,2.1);
  assert.equal(read().exercise.current.id,id);
  core.input('key','KeyT',1,2.2);assert.notEqual(read().exercise.current.id,id);
}
console.log('PASS local policy, coverage and fatigue, day ranges, ranked isolation, adaptive tier changes, 15-minute plan, B/Y boundaries and native resume');
{
 const {followUp}=await import('../src/coach.js');
 const a=rows[0],b={...a,coached:true,block:'stop',side:1};
 assert.equal(followUp([a,b,a]),null);
 const before=[a,a,a],after=before.map(q=>({...q,a:{right:[3,3]}}));
 const change=followUp([...before,b,...after]);
 assert.equal(change.name,'右拉急停');assert.equal(change.after.rate,1);assert.equal(change.before.rate,0);
 assert.equal(followUp([...before,b,...after.map(r=>({...r,gun:'usp'}))]),null);
}
console.log('PASS follow-up separates weapon, direction and matched free practice samples');
