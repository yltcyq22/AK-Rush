// A challenge describes the independent round RNG streams and rule switches,
// never a snapshot of the player, mouse settings or names.
import {sizes,drillCount} from './drillOptions.js';
import {beginMixed,advanceMixed,finishMixed} from './mixed.js';
import {isFree,dist,R} from './arena.js';
const b36=n=>n.toString(36).toUpperCase();
export function validLayout(q){
  return Array.isArray(q)&&q.length>=1&&q.length<=5&&q.every((a,i)=>
    a&&[a.x,a.z,a.yaw,a.delay].every(Number.isFinite)&&typeof a.duck==='boolean'&&
    a.yaw>=0&&a.yaw<360&&a.delay>=0&&a.delay<=10&&
    isFree(a.x,a.z,R)&&dist(a,{x:0,z:10.97})>=3&&q.slice(0,i).every(b=>dist(a,b)>R*2+.05));
}
function slot(q){
  return b36((((Math.round(q.x*10)+150)*400+Math.round(q.z*10)+200)*360+Math.round(q.yaw))*202+2*Math.round(q.delay*10)+Number(q.duck));
}
function position(n){
  const duck=!!(n%2),delay=Math.floor(n%202/2)/10;
  n=Math.floor(n/202);
  const yaw=n%360;
  n=Math.floor(n/360);
  return {x:(Math.floor(n/400)-150)/10,z:(n%400-200)/10,yaw,duck,delay};
}
function check(s){let k=13;for(const c of s)k=(k*31+c.charCodeAt(0))%1296;return b36(k).padStart(2,'0')}
export function encode(g){
  if(g.ballMode||g.practice===5||g.loopFlash||g.run===3||g.retrying)return '';
  const p=g.practice||0;
  // The bot count field is unused in stop drills. Zero keeps free R1 drills unrestricted.
  const stopDir=g.stopSide===-1?1:g.stopSide===1?2:0;
  // New high digit preserves all old codes (zero = default team size or
  // legacy one/two-enemy flash). Do not leak menu choices into challenges.
  const rule=sizes[p];
  const extra=rule?(g.count??drillCount(g))-rule.min:
    g.exercise?.current?.opts?.mixedStart&&g.flashMode&&!g.classicFlash?2:+!!g.flashFive;
  const values=[p,g.duelType||0,g.level??1,p===2?g.count-4:p===1?stopDir:!p&&!g.duelType&&!g.flashMode?g.count-3:0,g.behavior||0,
    (g.sideOverride||0)+1,(g.skipStart??-1)+1,+!!g.central,+(g.primary==='awp'),+!!g.headOnly,+!!g.infinite,
    +!!g.burst,+!!g.flashMode,+(g.flashSide===-1),+!!g.flashRandom,+!!g.advanced,+(g.secondary==='usp'),+!!g.startPistol,+(p===2&&!g.exercise?.current?.opts?.classicCourse),+!!g.exercise?.current?.opts?.mixedStart,extra];
  const word=values.reduceRight((v,x,i)=>v*bases[i]+x,0);
  const body=['R1',b36(g.roundSeed>>>0),b36(word),...(p===12?g.layout.map(slot):[])].join('-');
  return body+'-'+check(body);
}
const bases=[13,3,3,3,3,3,7,2,2,2,2,2,2,2,2,2,2,2,2,2,5];
export function decode(raw){
  if(typeof raw!=='string'||raw.length>80)return null;
  const code=raw.trim().toUpperCase(),bits=code.split('-'),sum=bits.pop();
  if(bits.length<3||bits[0]!=='R1'||sum!==check(bits.join('-'))||!bits.every(v=>/^[A-Z0-9]{1,7}$/.test(v)))return null;
  const seed=parseInt(bits[1],36);
  let word=parseInt(bits[2],36);
  const [practice,duelType,level,num,behavior,side,skip,central,awp,head,infinite,burst,flash,half,random,advanced,usp,startPistol,mixedCourse,mixedStart,extra]=bases.map(b=>{const x=word%b;word=Math.floor(word/b);return x});
  const layout=bits.slice(3).map(v=>position(parseInt(v,36)));
  if(word||mixedStart&&!flash&&![6,7,8,11,12].includes(practice)||mixedCourse&&practice!==2||seed>0xffffffff||practice===5||practice&&flash||(practice||flash)&&duelType||
    (practice===12?!validLayout(layout):layout.length))return null;
  const opts={practice,duelType,layout,stopSide:practice===1&&num?(num===1?-1:1):0,level,behavior,count:3+num,preaimCount:4+num,primary:awp?'awp':'ak',secondary:usp?'usp':'deagle',startPistol:!!startPistol,
    headOnly:!!head,infinite:!!infinite,stopBurst:!!burst,flashMode:!!flash,flashSide:half?-1:1,flashRandom:!!random,advancedFlash:!!advanced};
  const rule=sizes[practice];
  if(rule?extra>rule.max-rule.min:extra&&(!flash||extra!==(mixedStart?2:1)))return null;
  if(rule)opts[rule.key]=rule.min+extra;
  if(flash&&!extra)opts.classicFlash=true;
  if(practice===2&&!mixedCourse)opts.classicCourse=true;
  if(mixedStart)opts.mixedStart=true;
  return {opts,start:{roundSeed:seed,skipStart:skip-1,central:!!central,sideOverride:side-1}};
}
export function daily(date=new Date()){
  const day=date.toISOString().slice(0,10);
  const seed=Number(day.replaceAll('-',''));
  return {day,code:encode({practice:2,level:1,count:5,central:true,infinite:true,roundSeed:Math.imul(seed,2654435761)})};
}
export function editorCode(layout,p){
  return encode({practice:12,layout,level:p.level,primary:p.primary,secondary:p.secondary,startPistol:p.startPistol,infinite:p.infinite,headOnly:p.headOnly,central:true,roundSeed:12345});
}
export function exerciseOptions(g,p){
  return {...g.exercise.current.opts,prep:p.prep,frameGraph:p.frameGraph,noGuide:g.exercise.kind==='mixed'||!!g.exercise.variant?.test||p.noGuide,viewMode:p.viewMode};
}
export function startExercise(g,p,task){
  if(task?.kind==='mixed')return beginMixed(g,p,task);
  if(!Array.isArray(task?.codes))return false;
  const codes=[...new Set(task.codes.filter(c=>{
    const item=decode(c);
    return item&&(task.kind!=='book'||item.opts.duelType!==2);
  }).map(c=>c.trim().toUpperCase()))].slice(0,40);
  if(!codes.length)return false;
  const v=task.kind==='variant'?task.variant:null;
  if(task.kind==='variant'&&(!decode(v?.source)||codes.length!==1||codes[0]===v.source))return false;
  g.resetSession();
  g.exercise={kind:task.kind,codes,turn:0,queue:codes.map(code=>({code,due:0})),current:decode(codes[0])};
  if(v)g.exercise.variant={source:v.source,previous:v.previous??null,test:!!v.test};
  g.configure(exerciseOptions(g,p));
  return true;
}
export function advanceExercise(g,repeat){
  const a=g.exercise;
  if(a?.kind==='mixed')return advanceMixed(g,repeat);
  // Restarting after seeing the draw is practice, never a fresh blind retest.
  if(a?.variant){
    if(a.started)a.variant={...a.variant,spent:true};
    a.started=true;
    return;
  }
  if(!a||a.kind!=='book'||!g.ended)return;
  // B and Y deliberately replay the situation. Enter and automatic
  // progression after a B retry must still respect the original due turn.
  // The ungraded retry itself neither adds a turn nor removes a question.
  if(g.retrying&&repeat===true)return;
  // A replay of a cleared question is a fresh attempt. If it fails it
  // must return to the queue, including after clearing the very last one.
  if(a.done||repeat===true){
    if(g.win&&!a.filler&&!g.segment){
      const code=encode(g);
      if(code&&!a.queue.some(q=>q.code===code))a.queue.unshift({code,due:a.turn});
    }
    a.done=false;
    return;
  }
  const i=a.queue.findIndex(q=>q.due<=a.turn);
  g.previousRound=null;
  if(i<0){
    // Two fresh situations between attempts, even with a single saved error.
    const seed=(g.seeds()*4294967296)>>>0;
    // Merely changing the seed of a hand-placed layout repeats every
    // guard. Use a timed hold for the gap, leaving the saved layout intact.
    if(a.current.opts.practice===12||a.current.opts.stopSide){
      const {level,primary,secondary,startPistol,headOnly,infinite}=a.current.opts;
      a.current=decode(encode({practice:6,level,primary,secondary,startPistol,headOnly,infinite,roundSeed:seed,central:true}));
    }else{
      a.current={...a.current,start:{...a.current.start,roundSeed:seed,sideOverride:0}};
    }
    a.filler=true;
  }else{
    const row=a.queue.splice(i,1)[0];
    a.queue.unshift(row);a.current=decode(row.code);a.filler=false;
  }
  g.configure(exerciseOptions(g,{prep:g.prep,viewMode:g.viewMode,noGuide:g.noGuide,frameGraph:g.splitTiming}));
}
export function finishExercise(g,win){
  const a=g.exercise;
  if(!a||g.retrying)return;
  if(a.kind==='mixed')return finishMixed(g,win);
  if(a.kind!=='book'){g.pinned=true;return}
  a.turn++;
  if(!a.filler&&!a.done){
    const index=a.queue.findIndex(q=>q.code===encode(g));
    if(index<0)return;
    const q=a.queue.splice(index,1)[0];
    if(!win)a.queue.push({...q,due:a.turn+2});
  }
  if(!a.queue.length){a.done=true;g.pinned=true}
}
const key='akRush.challenges.v1';
// A full book and retest queue can repeat 120 validated codes at every
// round end. Keep only the two immutable flags used when filtering.
// Never cache a mutable journal, layout or set of exercise options.
const savedCodes=new Map();
function savedRules(code){
  const prior=savedCodes.get(code);
  if(prior)return prior;
  const opts=decode(code)?.opts;
  if(!opts)return null;
  const rules={practice:opts.practice,duelType:opts.duelType};
  if(savedCodes.size>=192)savedCodes.delete(savedCodes.keys().next().value);
  savedCodes.set(code,rules);
  return rules;
}
export function journal(){
  try{
    const data=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(data?.book))return {...data,book:data.book.filter(v=>savedRules(v?.code)).slice(0,40)};
  }catch{}
  return {book:[]};
}
// Store compact codes, not a second copy of the map or any player inputs.
// A cleared question may be practiced immediately, but is tested only on
// a later local date. Same-day drills do not postpone that first retest.
export const studyDate=t=>t.getFullYear()*10000+(t.getMonth()+1)*100+t.getDate();
export function reviewPool(data){
  if(!Array.isArray(data.review))return [];
  return data.review.slice(0,40).filter(r=>{
    const o=savedRules(r?.source);
    return o&&o.duelType!==2&&o.practice!==1&&Number.isSafeInteger(r.day)&&r.day>0&&
      (r.previous==null||savedRules(r.previous));
  });
}
function storeVariant(data,q,m,day){
  const v=q.variant,rows=reviewPool(data);
  const i=rows.findIndex(r=>r.source===v.source);
  if(v.spent||i<0||q.code===v.source||q.code===v.previous)return;
  const row=rows[i];
  if((row.previous??null)!==(v.previous??null)||v.test&&day<=row.day)return;
  const win=!!m.wins;
  rows.splice(i,1);
  // A failed retest is available for targeted practice now and due again
  // tomorrow. Rotate a worked card behind all remaining cards.
  if(!v.test||!win)rows.push({...row,day:v.test?day:row.day,previous:q.code,failed:v.test||!!row.failed});
  data.review=rows;
  const results=Array.isArray(data.reviewResults)?data.reviewResults.slice(-79):[];
  results.push({test:!!v.test,win});
  data.reviewResults=results;
  data.last=q.code;
}
export function remember({scenario:q,mode,m},now=new Date()){
  if(!q||!decode(q.code))return;
  const data=journal(),book=data.book,day=studyDate(now);
  if(q.variant){
    storeVariant(data,q,m,day);
    localStorage.setItem(key,JSON.stringify(data));
    return;
  }
  data.last=q.code;
  if(q.daily){
    if(data.day!==q.daily){data.day=q.daily;data.best=null}
    if(m.wins&&(!data.best||q.ms<data.best))data.best=q.ms;
  }
  if(!q.filler&&mode!=='survival'){
    const i=book.findIndex(r=>r.code===q.code);
    if(i>=0)book.splice(i,1);
    if(i>=0||!m.wins&&data.review?.length){
      const rows=reviewPool(data).filter(r=>r.source!==q.code);
      // The fixed counter-strafe lane has no alternate marks on its
      // prescribed side. Reseeding it would masquerade as a novel layout.
      if(i>=0&&m.wins&&decode(q.code).opts.practice!==1)rows.unshift({source:q.code,day});
      data.review=rows.slice(0,40);
    }
    if(!m.wins)book.unshift({code:q.code,mode});
    book.length=Math.min(book.length,40);
  }
  localStorage.setItem(key,JSON.stringify(data));
}
