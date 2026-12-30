// Keep a separate remembered choice for each tactical drill.
export const sizes={
  7:{key:'tradeCount',min:2,max:5},8:{key:'angleCount',min:2,max:3},
  9:{key:'sliceCount',min:2,max:5},10:{key:'supportCount',min:1,max:5}
};
export function drillCount(o,kind=o.practice){
  const rule=sizes[kind];
  if(!rule)return 0;
  const n=o[rule.key];
  return Number.isInteger(n)&&n>=rule.min&&n<=rule.max?n:rule.min;
}
export const survivalLevel=kills=>Math.min(2,Math.floor(kills/10));
export const survivalName=kills=>['热身','标准','挑战'][survivalLevel(kills)];
