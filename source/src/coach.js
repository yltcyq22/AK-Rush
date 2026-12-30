import {dimensions,samples,weaknesses,priorities} from './learning.js';
import {weights} from './coachWeights.js';
import {sessionLog,total,fatigue} from './coachLog.js';
import {summarize} from './diary.js';

const unit=n=>Math.min(1,Math.max(0,n));
const ratio=(a,b)=>b?unit(a/b):0;
// Same bias-first layout and leaky ReLU as the reproducible offline trainer.
// No training data or network calls are needed by the game.
export function score(features){
  let v=features;
  for(const w of weights){
    const out=new Float32Array(w.length/(1+v.length));
    let k=0;
    for(let i=0;i<out.length;i++){
      let z=w[k++];
      for(let j=0;j<v.length;j++)z+=v[j]*w[k++];
      out[i]=out.length===1||z>=0?z:z*.1;
    }
    v=out;
  }
  return unit(v[0]);
}
const covers={burst:'stop',blind:'scope',mixed:'flash',survival:'duel'};
const skill=r=>r.block||covers[r.mode]||r.mode.split('_')[0];
const field=Object.fromEntries(dimensions.map(([name,,den])=>[name,den]));
function tally(rows,den){
  let hit=0,n=0;
  for(const r of rows){
    const pair=r.a[den];
    if(Array.isArray(pair)&&Number.isSafeInteger(pair[0])&&Number.isSafeInteger(pair[1])&&pair[0]>=0&&pair[1]>=pair[0]){
      hit+=pair[0];n+=pair[1];
    }
  }
  return {n,rate:ratio(hit,n)};
}
export function recommendCourse(history=samples(),rows=sessionLog(),review={}){
  const recent=rows.slice(-40),prior=rows.slice(-80,-40);
  const list=weaknesses(history,1);
  // A retest can fail without any first shot (for example, a lethal peek).
  if(review.focus&&!list.some(q=>q.id===review.focus)){
    const lesson=dimensions.find(row=>row[3]===review.focus);
    if(lesson)list.push({id:review.focus,label:'陌生局复测',success:0,n:1,score:.25,side:0});
  }
  for(const q of list){
    const den=field[q.label]||'unrated',now=tally(recent,den),last=tally(prior,den);
    const other=q.side?tally(recent,q.side<0?'right':'left'):null;
    const gap=last.n>=6&&now.n>=6?last.rate-now.rate:0;
    const relevant=recent.filter(r=>skill(r)===q.id);
    const reactions=total(relevant,'responses');
    const lag=reactions>=6?unit((total(relevant,'responseSum')/reactions-275)/325):0;
    const side=q.side<0?'left':q.side>0?'right':'wide';
    const early=total(recent,side+'Early');
    const lead=q.id==='stop'&&early>=3?unit(total(recent,side+'Lead')/early/80):0;
    const repeat=review.focus===q.id;
    const features=[q.score,now.n?1-now.rate:q.score,unit(now.n/20),unit(gap*3),
      now.n>=6?unit((q.success/q.n-now.rate)*3):0,+repeat,
      unit(relevant.length/25),unit(-gap*3),other?.n>=6&&now.n>=6?unit((other.rate-now.rate)*2):0,
      lag,lead,q.id==='preaim'?ratio(total(relevant,'multiFire'),total(relevant,'guardDeaths')):0];
    q.priority=score(features);
    q.retest=repeat;
  }
  // With no new context, keep the exact historical ordering. Protect a small
  // sample from outranking a measured shortcoming, including migrated saves.
  if(rows.length||review.focus)list.sort((a,b)=>b.priority-a.priority||b.score-a.score);
  return priorities([...list.filter(q=>q.n>=3),...list.filter(q=>q.n<3)]);
}
export function levelsFor(rows,level,gun){
  const result={},groups=new Map();
  for(const r of rows){
    if(r.gun!==gun||r.level!==level)continue;
    const id=r.mixed?'mixed':skill(r);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(r);
  }
  for(const [id,group] of groups)if(group.length>=8){
    const n=group.slice(-8).filter(r=>r.win===1).length;
    result[id]=Math.max(0,Math.min(2,level+(n>=7?1:n<=5?-1:0)));
  }
  return result;
}
// One explicit denominator per skill. Missing observations stay unknown.
function metrics(m){
  const fraction=(name,a,b,desc)=>{
    const n=Number.isSafeInteger(b)&&b>0?b:0;
    const x=n?Math.round(100*ratio(a||0,n)):null;
    return {name,n,x,desc,text:n?x+'%':'—'};
  };
  const v=(...k)=>k.reduce((s,key)=>s+(m[key]||0),0);
  const ms=m.responses?Math.round(m.responseSum/m.responses):null;
  return [
    fraction('定位',v('openHits','rangeOpen','ballHits'),v('first','rangeFirst','ballClicks','brakeValid')-v('brakeClicks'),'首发与有效点球命中'),
    fraction('急停',v('stopsReady','brakeValid'),v('stops','brakeClicks'),'按时停稳'),
    fraction('预瞄',m.height3,m.preSeen,'初见头线 ±10 cm'),
    {name:'反应',n:m.responses||0,x:ms==null?null:Math.round(unit((600-ms)/450)*100),text:ms==null?'—':ms+' ms',ms,desc:'首枪反应时间'},
    fraction('身法',v('course')-v('walkFail'),m.course,'预瞄走位通过'),
    fraction('决策',v('isolated','assists','predictions','tradeCovered'),v('slices','supports','cues','tradeFirst'),'清线、补枪、听声与回掩体')
  ];
}
export function radar(days,span=7,now=new Date()){
  const {curr,trend}=summarize(days,span,'',now),all=summarize(days,0,'',now);
  const axes=metrics(curr),daily=all.trend.map(([date,m])=>[date,metrics(m)]);
  axes.forEach((a,i)=>{
    let best=null;
    for(const [day,values] of daily){
      const val=values[i];
      if(val.n<8)continue;
      if(!best||(i===3?val.ms<best.ms:val.x>best.x))best={...val,day};
    }
    a.best=best;
  });
  return {axes,rounds:curr.rounds||0,days:trend.length};
}
export function insights(rows,now=Date.now()){
  const last=rows.slice(-40),notes=[];
  const drift=fatigue(rows,now);
  for(const [k,label] of [['left','左拉'],['right','右拉'],['wide','大身位']]){
    const n=total(last,k+'Early');
    if(n>=3)notes.push(label+'有 '+n+' 枪抢早，平均早 '+Math.round(total(last,k+'Lead')/n)+' ms。等横移停稳再开枪。');
  }
  const n=total(last,'crouchSeen'),bias=Math.round(total(last,'crouchBias')/n);
  if(n>=5&&Math.abs(bias)>=5)notes.push('初见蹲架时，准星平均偏'+(bias>0?'高':'低')+' '+Math.abs(bias)+' cm。先看姿态再微调头线。');
  const threat=total(last,'multiFire'),dead=total(last,'guardDeaths');
  if(dead>=4&&threat/dead>=.4)notes.push('预瞄阵亡 '+dead+' 次，其中 '+threat+' 次同时受到多人射击。贴箱边分段清点。');
  const ad=total(last,'adSeen'),stand=total(last,'standSeen');
  if(ad>=5&&stand>=5&&total(last,'standAligned')/stand-total(last,'adAligned')/ad>.2)
    notes.push('遇到 AD 架枪时更容易丢头线。先保持准星高度，再跟横移。');
  return {drift,notes};
}
// Compare like free drills on either side of a coached block. Do not present
// a score on the coached drill itself as evidence of transfer to a fresh round.
export function followUp(rows){
  let end=rows.findLastIndex(r=>r.coached);
  while(end>=0){
    const target=rows[end],id=target.block;
    let start=end;
    while(start>0&&rows[start-1].coached&&rows[start-1].block===id)start--;
    const free=r=>!r.coached&&!r.block&&!r.mixed&&r.gun===target.gun&&r.level===target.level;
    const pre=rows.slice(0,start).filter(free),post=rows.slice(end+1).filter(free);
    for(const [name,,den,lesson,side] of dimensions){
      if(lesson!==id||side&&target.side&&side!==target.side)continue;
      const mode=post.findLast(r=>r.a[den])?.mode;
      if(!mode)continue;
      const same=r=>r.mode===mode&&r.a[den];
      const a=tally(pre.filter(same).slice(-12),den),b=tally(post.filter(same).slice(0,12),den);
      if(a.n>=8&&b.n>=8)return {name,before:a,after:b};
    }
    end=rows.slice(0,start).findLastIndex(r=>r.coached);
  }
  return null;
}
