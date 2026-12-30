import {survivalName} from './drillOptions.js';
// The selector is independent of infinite ammo and of the five-flash drill.
// Store a choice per family so changing modes cannot silently enable healing.
export const seriesPrefs={specialRun:0,placementRun:0,duelRun:0,courseRun:0,ballRun:0,practiceRun:0,flashRun:0};
export const runKey=p=>p.ballMode?'ballRun':p.flashMode?'flashRun':p.practice===5?'placementRun':p.practice===2?'courseRun':p.practice?'practiceRun':p.duelType?'specialRun':'duelRun';
export const allowsEndless=k=>k==='duelRun'||k==='courseRun'||k==='ballRun';
export function seriesMode(p,k=runKey(p)){
  if(k==='placementRun'&&!p.placementGoal)return 0;
  const v=p[k];
  return Number.isInteger(v)&&v>=0&&v<=(allowsEndless(k)?3:2)?v:0;
}
export const runName=(run,balls)=>['常规回合','快速循环','同组循环',balls?'无限点球':'无限闯关'][run];
export const runHelp=(run,balls)=>[
  '按设置的准备时间和自动下一局选项训练',
  '每局自动换组，首局后跳过准备倒计时',
  '重复相同开局，按 T 换组，按 H 暂停结算',
  balls?'不限时，按 Enter 结算。单独计分，不计入 30 秒纪录':'击杀回复 25 HP，清场后带着剩余血量进入下一波。阵亡后重新挑战'
][run];
export function autoAdvance(g,s){
  const e=g.exercise;
  if(e)return s.autoNext&&(e.kind==='mixed'||e.kind==='book'&&!e.done);
  if(g.practice===5&&!g.goal&&!g.plan)return false;
  if(g.ballMode&&g.run===3)return false;
  return !!g.run||s.autoNext;
}
// A pinned result or an active replay must survive loss of pointer lock.
// Native pause snapshots carry the active tape flag at the top level.
export const keepReview=g=>!!(g.ended&&g.pinned&&(!g.plan?.done||g.tape?.playing||g.playing));
export function seriesLabel(g){
  if(g.duelType===2)return '生存  '+g.stats.kills+' 杀  ·  '+survivalName(g.stats.kills);
  if(g.exercise?.variant)return g.exercise.variant.test?'陌生局复测':'换题练习';
  if(g.exercise?.kind==='mixed')return '综合实战 · '+(g.session.rounds+(g.ended?0:1));
  if(g.exercise)return g.exercise.kind==='book'?(g.exercise.done?'已掌握':(g.exercise.filler?'间隔练习':'错题本')+' · '+g.exercise.queue.length):g.exercise.kind==='daily'?'每日挑战':'好友挑战';
  if(!g.run||g.retrying)return '';
  if(g.run<3)return runName(g.run,g.ballMode)+' '+(g.session.rounds+(g.ended?0:1));
  return g.ballMode?'无限 · Enter 结算':'第 '+g.wave+' 波 · '+(g.priorKills+g.stats.kills)+' 杀';
}
