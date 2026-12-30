import {radar,insights,levelsFor,recommendCourse,followUp} from './coach.js';
import {sessionLog} from './coachLog.js';
import {readDays} from './diary.js';
import {variantTask,variantProfile} from './variants.js';
import {samples,smartPlan,profile} from './learning.js';
import {slotName} from './plan.js';
const $=id=>document.getElementById(id);
const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node};
const key='akRush.dynamic.v1';
function renderPlot(data){
  const svg=$('radarPlot'),{axes,rounds,days}=data;
  svg.replaceChildren();
  const draw=(name,attrs,text)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const k in attrs)node.setAttribute(k,attrs[k]);
    if(text!=null)node.textContent=text;
    svg.append(node);
  };
  const xy=(i,s=1)=>[170+85*Math.sin(i*Math.PI/3)*s,118-85*Math.cos(i*Math.PI/3)*s];
  const chain=vals=>vals.map((v,i)=>xy(i,v).join(',')).join(' ');
  for(let k=4;k>=1;k--)draw('polygon',{points:chain(axes.map(()=>k/4)),stroke:'#d7e2ef',fill:k%2?'#fbfdff':'#f4f8ff'});
  for(let i=0;i<6;i++){
    const [x2,y2]=xy(i);
    draw('line',{x1:170,y1:118,x2,y2,stroke:'#d7e2ef'});
  }
  for(const best of [true,false]){
    const vals=axes.map(a=>(best?a.best:a)?.x);
    const stroke=best?'#92a8c4':'#0674ee';
    const style={stroke,'stroke-width':best?1.5:2.3,'stroke-dasharray':best?'4 3':'none'};
    if(vals.every(v=>v!=null))draw('polygon',{points:chain(vals.map(v=>v/100)),fill:best?'none':'#0981fa29',...style});
    else for(let i=0;i<6;i++){
      const j=(i+1)%6;
      if(vals[i]==null||vals[j]==null)continue;
      const [x1,y1]=xy(i,vals[i]/100),[x2,y2]=xy(j,vals[j]/100);
      draw('line',{x1,y1,x2,y2,...style});
    }
    vals.forEach((v,i)=>{
      if(v==null)return;
      const [cx,cy]=xy(i,v/100);
      draw('circle',{cx,cy,r:best?2.5:4,fill:stroke,stroke:'white','stroke-width':1.3});
    });
  }
  if(!rounds)draw('text',{x:170,y:122,'text-anchor':'middle',fill:'#74879c'},'等待首局记录');
  const table=$('radarStats');table.replaceChildren();
  axes.forEach((a,i)=>{
    const x=[170,290,290,170,50,50][i],y=[17,73,164,223,164,73][i];
    draw('text',{x,y,'text-anchor':'middle',fill:'#344966'},a.name+'  '+a.text);
    const row=document.createElement('div');
    row.append(el('span',a.desc+' · '+a.n+' 次'),el('b',a.text),el('span','最佳 '+(a.best?.text||'—')));
    if(a.best)row.title=a.best.day;
    table.append(row);
  });
  $('radarTotal').textContent=days+' 天 · '+rounds+' 局';
}
function toggleGroup(id,field,update){
  const buttons=[...$(id).querySelectorAll('button')];
  for(const b of buttons)b.onclick=()=>{
    buttons.forEach(a=>a.setAttribute('aria-pressed',String(a===b)));
    update(+b.dataset[field]);
  };
}
export function bindCoach(prefs,play){
  const hub=$('coachHub'),dynamic=$('coachDynamic');
  let minutes=15,span=7,ranked=[],levels={},days=[],slots=[];
  try{dynamic.checked=localStorage.getItem(key)!=='0'}catch{}
  dynamic.onchange=()=>{try{localStorage.setItem(key,dynamic.checked?'1':'0')}catch{}};
  function options(){return {dynamic:dynamic.checked,levels:{...levels}}}
  function ranking(rows=sessionLog(),review=variantProfile(),history){
    levels=levelsFor(rows,prefs.level,prefs.startPistol?prefs.secondary:prefs.primary);
    return recommendCourse(history||samples(),rows,review);
  }
  function course(){
    slots=smartPlan(minutes,ranked);
    $('coachSlots').replaceChildren(...slots.map((slot,i)=>{
      const name=slotName(slot);
      const li=document.createElement('li');
      li.append(el('em','0'+(i+1)),el('span',name),el('small',slot[1]+' 分钟'));
      return li;
    }));
    $('coachPlay').textContent='开始 '+minutes+' 分钟训练';
  }
  toggleGroup('coachLength','min',m=>{minutes=m;course()});
  toggleGroup('coachSpan','days',d=>{span=d;renderPlot(radar(days,span))});
  const close=()=>{hub.hidden=true;$('front').inert=false;$('openCoach').focus()};
  const launch=selection=>{close();play(selection)};
  $('closeCoach').onclick=close;
  hub.onclick=e=>{if(e.target===hub)close()};
  $('coachPlay').onclick=()=>launch({slots,personal:options()});
  $('coachMixed').onclick=()=>launch({task:{kind:'mixed',level:dynamic.checked?levels.mixed??prefs.level:prefs.level,dynamic:dynamic.checked}});
  $('coachReview').onclick=()=>{
    const task=variantTask();
    if(task)launch({task});
    else $('variantHint').textContent='暂时找不到不同的安全站位，请换一题再试。';
  };
  $('coachAboutBtn').onclick=()=>{
    const box=$('coachAbout');box.hidden=!box.hidden;
    $('coachAboutBtn').setAttribute('aria-expanded',String(!box.hidden));
    if(!box.hidden)box.scrollIntoView({block:'nearest'});
  };
  $('openCoach').onclick=()=>{
    const rows=sessionLog(),history=samples(),record=profile(history),review=variantProfile();
    days=readDays();ranked=ranking(rows,review,history);
    const top=ranked[0],{drift,notes}=insights(rows);
    $('coachStatus').textContent='本机分析 · '+record.groups+' 种模式 · '+record.rounds+' 局';
    $('coachSignal').textContent=top?.retest?'隔天复测未通过':top?top.n<3?'初步建议':'按表现推荐':'基础计划';
    $('coachFocus').textContent=top?'先练'+(top.label==='陌生局复测'?slotName([top.id]):top.label):'从急停开始';
    const reason=top?.retest?'上次换位复测没通过，今天再练这个动作。':top?.n<3?top.label+'的样本还少，先试几局。':top?top.label+'共 '+top.n+' 次，成功 '+top.success+' 次。':'平时练任意模式就能更新建议。';
    $('coachReason').textContent=reason+(notes[0]||(top?'练完可用综合实战检验。':'先练急停和预瞄，再打一组对枪。'));
    const gain=followUp(rows),change=$('coachChange');
    change.hidden=!gain;
    if(gain){
      const show=v=>Math.round(v.rate*100)+'%（'+v.n+' 次）';
      change.textContent='同档同武器 · '+gain.name+'　智能训练前 '+show(gain.before)+' → 之后 '+show(gain.after)+'。仅比较同一模式的自由训练。';
    }
    $('coachAlert').hidden=!drift;$('coachAlert').textContent=drift||'';
    $('variantTitle').textContent=review.due?'陌生局复测 · '+review.due+' 题':'换题练习'+(review.available?' · '+review.available+' 题':'');
    $('coachReview').disabled=!review.available;
    const report=review.retest.total?'复测通过 '+review.retest.wins+'/'+review.retest.total+'　':
      review.practice.total?'换题通过 '+review.practice.wins+'/'+review.practice.total+'　':'';
    $('variantHint').textContent=report+(review.due?'保留考点，换个局面试试':review.available?'今天可换题，明天再复测':review.retest.total?'暂无待复测的错题':'先通过一道可换位的错题');
    renderPlot(radar(days,span));course();
    hub.hidden=false;$('front').inert=true;$('closeCoach').focus();hub.querySelector('article').scrollTop=0;
  };
  return {ranking,options};
}
