// Keep a separate remembered choice for each tactical drill.
export const sizes={
  7:{key:'tradeCount',min:2,max:5},
  8:{key:'angleCount',min:2,max:3},
  9:{key:'sliceCount',min:2,max:5},
  10:{key:'supportCount',min:1,max:5}
};
export function drillCount(o,kind=o.practice){
  const rule=sizes[kind];
  if(!rule)return 0;
  const n=o[rule.key];
  return Number.isInteger(n)&&n>=rule.min&&n<=rule.max?n:rule.min;
}
export const survivalLevel=kills=>Math.min(2,Math.floor(kills/10));
export const survivalName=kills=>['热身','标准','挑战'][survivalLevel(kills)];

const practiceNames=['残局','急停','预瞄','转火','甩狙','站桩定位','架点','防补枪','手撕双架','切割枪线','跟进补枪','听声辨位','自定义布点'];
export const practiceName=(kind,n)=>kind===8&&n===3?'手撕三架':practiceNames[kind];

const descriptions={
  1:'用 A 或 D 从箱边横拉，按反方向键急停。在停稳后 100 ms 内用第一枪命中。命中正常扣血，急停单独评分。',
  2:'站架、蹲架和原地 AD 随机混排。留意箱缝、贴箱位和角箱。清完去绿圈换边，阵亡后按 B 重练本侧。',
  3:'四个目标依次出现。击中当前目标后立即转向下一个，尽量在一组扫射内完成。',
  4:'对手从随机方向横拉，开镜后用 AWP 命中躯干或头部。3 切刀，1 切回，Q 快切，Y 重练同一路线。',
  5:'红方原地不还击。击杀后随机补位，其他目标保持不动。',
  6:'架住远端箱边。对手随机小拉、大拉、蹲拉或骗枪，结算看预留距离与首枪偏差。',
  7:n=>'击杀后回到掩体，再次出角。其余 '+(n-1)+' 人依次从箱后补枪，记录每次回掩体。',
  8:n=>'横拉同时面对'+(n===3?'内、中、外三条':'内外两条')+'枪线。连续定位，尽快清完 '+n+' 人。',
  9:n=>'借角箱逐条切开 '+n+' 条枪线。每次击杀只露给一人，多线暴露累计不超过 60 ms。',
  10:n=>'等蓝方队友先接敌，再跟进清掉 '+n+' 人。队友倒地后尽快补枪。',
  11:'听左右脚步，预架即将出现的对手。小心急停、静步和假回头。',
  12:'按设定的时机逐个清除红方。'
};
export function practiceInfo(kind,n){
  const rule=descriptions[kind];
  return typeof rule==='function'?rule(n):rule;
}
const titles={1:'反向急停首发',2:'走位与预瞄',3:'连续切换目标',4:'横拉跟枪',6:'架点与预留距离',7:'击杀后防补枪'};
export function practiceBrief(p,n,burst){
  const kind=p.practice,name=practiceName(kind,n);
  let count=kind===3?'4 目标':'1 目标';
  if(sizes[kind])count=(kind===10?'2':'1')+' V '+n;
  else if(kind===6||kind===11)count='1 V 1';
  else if(kind===2)count='往返 '+2*p.preaimCount+' 人';
  else if(kind===5)count=(p.placementGoal?p.placementGoal+' 杀':'无限')+' · '+p.placementCount+' 人';
  const title=burst?'急停后连续命中':titles[kind]||name;
  const rule=burst?'用 A/D 横拉急停，停稳后 100 ms 内开火，前六发停稳命中三枪或爆头击杀。命中正常扣血。':practiceInfo(kind,n);
  return {name,count,title,rule};
}
