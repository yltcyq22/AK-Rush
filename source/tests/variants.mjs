import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {startExercise,journal,reviewPool,remember,decode,encode,editorCode} from '../src/scenarios.js';
import {variantTask,variantProfile} from '../src/variants.js';
import {roundData} from '../src/analysis.js';
import {saveRound} from '../src/diary.js';
import {dist} from '../src/arena.js';

const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},configurable:true});
const practiceDay=new Date(2026,11,31,23,58),retestDay=new Date(2027,0,1,0,1),later=new Date(2027,0,2,0,1);
const record=(code,wins,mode='preaim')=>remember({scenario:{code},mode,m:{wins}},practiceDay);
function start(task){
  const g=new Match(undefined,12);
  assert(startExercise(g,{prep:0},JSON.parse(JSON.stringify(task))));
  g.reset();return g;
}
const original=code=>start({kind:'friend',codes:[code]});
const layout=[{x:6.2,z:2,delay:.1,yaw:180,duck:false},{x:-6.2,z:2,delay:0,yaw:180,duck:true}];
const modes=[{},{practice:2},{practice:3},{practice:4},{practice:6},{practice:7},{practice:8},
  {practice:9},{practice:10},{practice:11},{practice:12,layout},{flashMode:true},{duelType:1}];
let probed=0;
for(const mode of modes)for(let i=0;i<12;i++){
  storage.clear();
  const g=new Match(undefined,2031+i);
  g.configure({...mode,level:i%3,preaimCount:4+i%3,count:3+i%3,primary:i%2?'awp':'ak',secondary:'usp',
    startPistol:i%2===1,flashSide:i%2?-1:1,flashRandom:!!(i%2),advancedFlash:!!(i%3)});
  g.reset(i%3===0?'manual':false);
  const code=encode(g);
  record(code,0);assert.equal(variantTask(practiceDay),null);
  record(code,1);assert.equal(journal().book.length,0);
  const profile=variantProfile(practiceDay);
  assert.equal(profile.available,1);assert.equal(profile.due,0);
  const task=variantTask(practiceDay,7231+i);
  assert(task,JSON.stringify({mode,i,code}));
  assert.equal(task.variant.test,false);assert.notEqual(task.codes[0],code);
  const test=start(task);
  assert.equal(encode(test),task.codes[0]);
  for(const key of ['practice','duelType','primary','secondary','startPistol','count','level','flashSide','headOnly','infinite'])
    assert.equal(test[key],g[key],key);
  assert.equal(test.drill?.side,g.drill?.side);
  if(g.practice===11)assert.notEqual(test.drill.cue.style,g.drill.cue.style);
  else if(g.practice===6&&test.drill.runner.style!==g.drill.runner.style){}
  else assert(g.bots.some((b,j)=>dist(test.bots[j],b)>.17));
  if(g.practice===12)assert.deepEqual(original(code).layout,layout);
  probed++;
}

storage.clear();
const g=new Match(undefined,1872);
g.configure({practice:2,preaimCount:5,level:2});g.reset();
const code=encode(g);
const other=editorCode(layout,{primary:'ak',level:1});
record(other,0);
record(code,0);record(code,1);
const save=(game,win,t)=>{
  game.finish(win);
  const r=roundData(game);assert(r.scenario.variant);
  assert(saveRound(r,t));
};
const p=start(variantTask(practiceDay,1));save(p,true,practiceDay);
assert.deepEqual(variantProfile(practiceDay).practice,{total:1,wins:1});
assert.equal(variantProfile(retestDay).due,1);
const task=variantTask(retestDay,1);
assert(task.variant.test);assert.notEqual(task.codes[0],encode(p));
const t=start(task);save(t,false,retestDay);
assert.deepEqual(variantProfile(retestDay),{available:1,due:0,practice:{total:1,wins:1},retest:{total:1,wins:0},focus:'preaim'});
t.reset(true);save(t,true,retestDay);
assert.deepEqual(variantProfile(retestDay).retest,{total:1,wins:0});
const attempt=start(variantTask(later,98));attempt.reset(true);save(attempt,true,later);
assert.equal(variantProfile(later).due,1);
const actual=start(variantTask(later,99));save(actual,true,later);
assert.deepEqual(variantProfile(later),{available:0,due:0,practice:{total:1,wins:1},retest:{total:2,wins:1},focus:null});
assert.deepEqual(journal().book.map(q=>q.code),[other]);
assert.equal(variantTask(later),null);
const stop=encode({practice:1,stopSide:-1,roundSeed:4});
record(stop,0);record(stop,1);assert.equal(variantProfile(later).available,0);
for(const mode of [{practice:6},{practice:7},{practice:8},{practice:11},{practice:12,layout},{flashMode:true}]){
  const h=new Match(undefined,42);h.configure(mode);h.reset();
  const mixed=encode({...h,exercise:{current:{opts:{mixedStart:true}}}});
  assert(decode(mixed)?.opts.mixedStart);
}
// Reading a full book repeatedly must return independent entries. Only
// the validity and fixed-lane flags of a code can survive between reads.
{
  const k='akRush.challenges.v1';
  const codes=Array.from({length:430},(_,i)=>encode({roundSeed:i+1,practice:2,count:5,level:1}));
  const fixed=encode({roundSeed:351,practice:1});
  const survival=encode({roundSeed:352,duelType:2});
  const invalid=codes[0]+'#';
  const review=[{source:fixed,day:1},{source:survival,day:2},{source:codes[1],previous:invalid,day:2}];
  for(let i=0;i<280;i++){
    const book=codes.slice(i,i+40).map(code=>({code,mode:'preaim'}));
    const rows=codes.slice(i+40,i+77).map((source,j)=>({source,day:2,previous:codes[i+80+j]}));
    storage.set(k,JSON.stringify({book:[{code:invalid},...book],review:review.concat(rows)}));
    const a=journal();
    assert.deepEqual(a.book,book);
    assert.deepEqual(reviewPool(a),rows);
    a.book[0].code='';a.review[3].day=0;
    const opts=decode(rows[0].source).opts;opts.practice=1;
    assert.deepEqual(journal().book,book);
    assert.deepEqual(reviewPool(journal()),rows);
  }
  storage.set(k,'{');
  assert.deepEqual(journal(),{book:[]});
  storage.clear();
  assert.deepEqual(journal(),{book:[]});
}
console.log('PASS',probed,'changed drills incl. preaim and authored positions, date rollover, retry isolation, followup, failed and mastered retests');
