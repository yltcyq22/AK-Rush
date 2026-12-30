import {counts,sizeNames} from './balls.js';
// One compact aggregate per local calendar day and drill. No input paths,
// imported settings, sounds or user identifiers are persisted here.
export const prefix='akRush.days.v1.';
export const modes={wounded:'残血残局',survival:'极限生存',slice:'切割枪线',support:'跟进补枪',sound:'听声辨位',custom:'自定义布点',hold:'架点',antiTrade:'防补枪',double:'手撕双架',placement:'站桩定位',duel:'对枪',preaim:'往返预瞄',stop:'急停首发',burst:'急停连射',transfer:'转火',transfer_ak:'转火 AK',transfer_awp:'转火 AWP',transfer_deagle:'转火沙鹰',transfer_usp:'转火 USP-S',transfer_mixed:'转火混用',scope:'开镜甩狙',blind:'盲狙',return:'连续回拉',flash:'经典背闪',mixed:'进阶背闪'};
export const ballModes={staticBall:'静态点球',brakeBall:'急停点球'};
export const specs=counts.flatMap(n=>sizeNames.map((s,i)=>[n+'_'+i,n+' 个'+s+'球']));
export const drills=new Set(Object.keys(modes));
for(const id of Object.keys(ballModes))for(const [spec] of specs)drills.add(id+'_'+spec);
export function readDays(fail=()=>{}){
  const days=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;
      try{days.push([k.slice(prefix.length),JSON.parse(localStorage.getItem(k))])}catch{fail()}
    }
  }catch{fail()}
  return days.sort(([a],[b])=>a.localeCompare(b));
}
