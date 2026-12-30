import {learn} from './learning.js';
import {remember} from './scenarios.js';
import {ballGroup,ballSpec,counts,sizeNames} from './balls.js';
// One compact aggregate per local calendar day and drill. No input paths,
// imported settings, sounds or user identifiers are persisted here.
const prefix='akRush.days.v1.';
export const modes={wounded:'残血残局',survival:'极限生存',slice:'切割枪线',support:'跟进补枪',sound:'听声辨位',custom:'自定义布点',hold:'架点',antiTrade:'防补枪',double:'手撕双架',placement:'站桩定位',duel:'对枪',preaim:'往返预瞄',stop:'急停首发',burst:'急停连射',transfer:'转火',transfer_ak:'转火 AK',transfer_awp:'转火 AWP',transfer_deagle:'转火沙鹰',transfer_mixed:'转火混用',scope:'开镜甩狙',blind:'盲狙',return:'连续回拉',flash:'经典背闪',mixed:'进阶背闪'};
const ballModes={staticBall:'静态点球',brakeBall:'急停点球'};
const specs=counts.flatMap(n=>sizeNames.map((s,i)=>[n+'_'+i,n+' 个'+s+'球']));
const drills=new Set(Object.keys(modes));
for(const id of Object.keys(ballModes))for(const [spec] of specs)drills.add(id+'_'+spec);
const $=id=>document.getElementById(id);
const day=t=>t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
const ago=(t,n)=>day(new Date(t.getFullYear(),t.getMonth(),t.getDate()-n));
function add(dest,m){
  // In earlier records each accepted click was also a first click.
  if(m?.brakeValid&&m.brakeTimed==null)m={...m,brakeTimed:m.brakeValid};
  if(dest.brakeValid&&dest.brakeTimed==null)dest.brakeTimed=dest.brakeValid;
  for(const k in m){
    if(!Number.isFinite(m[k])||!/^[a-zA-Z][a-zA-Z0-9]*$/.test(k))continue;
    const old=Number(dest[k])||0;
    dest[k]=k==='ballPeak'?Math.max(old,m[k]):old+m[k];
  }
  return dest;
}
const recentKey='akRush.actions.v1';
export function recent(){
  try{const a=JSON.parse(localStorage.getItem(recentKey)||'[]');if(Array.isArray(a))return a.slice(-20)}catch{}
  return [];
}
export function actions({m,mode}){
  const row={};
  if(m.stops)row.stop=[m.stopsReady||0,m.stops];
  if(m.flashes)row.flash=[m.dodges||0,m.flashes];
  if(m.loopTries)row.return=[m.loopDone||0,m.loopTries];
  if(m.course){
    // Do not treat the untouched remainder of a failed run as attempts.
    // Two-value rows from prior versions describe whole runs only.
    const n=m.gates,total=m.guards||8;
    if(m.rounds===1&&Number.isInteger(n)&&n>=0&&n<=total&&!!m.wins===(n===total)){
      const issue=m.skipFail?'skip':m.stanceFail?'stance':m.runFail?'run':
        m.crossFail?'cross':m.jumpFail?'jump':m.pathFail?'path':m.ammoFail?'ammo':m.duelFail?'fight':'';
      if(n===total||issue){
        row.preaim=[n,Math.min(n+1,total),n===total?'':issue];
        if(m.guards)row.preaim.push(total,m.guardArea);
      }
    }else row.preaim=[m.wins,m.rounds];
  }
  if(mode.startsWith('transfer'))row.transfer=[m.openHits||0,m.first||0];
  if(mode==='scope'||mode==='blind')row.scope=[m.openHits||0,m.first||0];
  if(mode==='duel')row.duel=[m.openHits||0,m.first||0];
  return row;
}
import {planRecap} from './plan.js';
const lastPlanKey='akRush.lastPlan.v1';
export function lastPlan(){
  try{return planRecap(JSON.parse(localStorage.getItem(lastPlanKey)))}catch{return null}
}
let failed=false;
export function saveRound(record,now=new Date()){
  if(!record||!drills.has(record.mode))return;
  try{
    const key=prefix+day(now),data=JSON.parse(localStorage.getItem(key)||'{}');
    add(data[record.mode]??={},record.m);
    localStorage.setItem(key,JSON.stringify(data));
    remember(record);learn(record);
    if(record.planSummary){
      const summary={...record.planSummary,day:day(now)};
      if(planRecap(summary))localStorage.setItem(lastPlanKey,JSON.stringify(summary));
    }
    // Ball drills must never evict a combat sample from the recent 20.
    if(!['placement','hold','antiTrade','double','wounded','survival','slice','support','sound','custom'].includes(record.mode)&&Object.hasOwn(modes,record.mode))localStorage.setItem(recentKey,JSON.stringify([...recent().slice(-19),actions(record)]));
    return true;
  }catch{failed=true;return false}
}
export function readDays(){
  const days=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;
      try{days.push([k.slice(prefix.length),JSON.parse(localStorage.getItem(k))])}catch{failed=true}
    }
  }catch{failed=true}
  return days.sort(([a],[b])=>a.localeCompare(b));
}
export function summarize(days,span,mode,now=new Date()){
  const curr={},prev={},trend=[];
  const today=day(now),start=span?ago(now,span-1):'',past=span?ago(now,span*2-1):'';
  for(const [date,groups] of days){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!groups)continue;
    if(date>today||date<past)continue;
    const m={};
    for(const id of Object.keys(groups)){
      if(!drills.has(id))continue;
      if(mode&&id!==mode&&!((mode==='transfer'||Object.hasOwn(ballModes,mode))&&id.startsWith(mode+'_')))continue;
      add(m,groups[id]);
      if(id==='survival'){
        m.survivalRounds=groups[id].rounds||0;
        m.survivalKills=groups[id].kills||0;
      }
    }
    if(!m.rounds)continue;
    // Count every completed drill in the overview but only combat has wins.
    m.combatRounds=m.rounds-(m.ballRounds||0)-(m.rangeRounds||0)-(m.survivalRounds||0);
    if(date<start)add(prev,m);else{add(curr,m);trend.push([date,m])}
  }
  return {curr,prev,trend};
}
const ballRows=[
  ['场均得分','ballPoints','ballRounds','分'],['点球命中率','ballHits','ballClicks','%'],
  ['每分钟命中','ballPace','ballRounds','个'],['场均脱靶','ballMisses','ballRounds','次',true],
  ['停稳点击率','brakeValid','brakeClicks','%'],['停稳至首点','brakeDelay','brakeTimed','ms'],
  ['停稳命中率','brakeHits','brakeValid','%'],['场均急停失误','brakeErrors','brakeRounds','次',true],
  ['移动中点击','brakeEarly','brakeClicks','%',true],['未完成急停','brakeMissing','brakeClicks','%',true]
];
const rows=[
  ['生存场均击杀','survivalKills','survivalRounds','人'],
  ['切割成功','isolated','slices','%'],['切割双线暴露','sliceMS','slices','ms',true],
  ['跟进成功','assists','supports','%'],['平均跟进距离','spacing','spacings','cm'],['倒地至补枪','tradeMS','trades','ms',true],
  ['听声预架正确','predictions','cues','%'],['近点首枪命中','nearHits','near','%'],['远点首枪命中','farHits','far','%'],
  ['过瞄','overAim','aimTurns','%',true],['欠瞄','underAim','aimTurns','%',true],['水平到位','onAim','aimTurns','%'],
  ['接敌首发命中','duelOpenHits','duelOpen','%'],['平均视野落后','visionLate','visionCount','ms',true],
  ['首杀回掩体','tradeCovered','tradeFirst','%'],['补枪出现至命中','tradeTime','tradeHits','ms',true],
  ['一枪双杀占比','pairCollateral','collateralJudged','%'],['转火首枪命中','switchHits','switchShots','%'],['双架同时暴露','bothTime','pairRounds','ms',true],['首杀至转火命中','pairTime','pairTransfers','ms',true],
  ['定位每分钟击杀','rangeKills','rangeMinutes','人'],['定位命中率','rangeHits','rangeShots','%'],
  ['定位首发命中率','rangeOpen','rangeFirst','%'],['定位爆头率','rangeHeads','rangeKills','%'],
  ['场均清点','gates','course','处'],['阵亡伴走位失误','walkFail','course','%',true],['漏停占比','skipFail','walkFail','%',true],
  ['站蹲错误占比','stanceFail','walkFail','%',true],['跑打占比','runFail','walkFail','%',true],['其他走位错误','pathFail','walkFail','%',true],
  ['跳起失误占比','jumpFail','airJudged','%',true],['多线暴露占比','crossFail','walkFail','%',true],['多人命中占比','multiFire','guardDeaths','%',true],
  ['阵亡时平均暴露','exposedSum','guardDeaths','人',true],
  ['预瞄直接命中','direct','preSeen','%'],['水平偏差','preX','preSeen','cm',true],['高度偏差','preY','preSeen','cm',true],
  ['初见偏左','aimLeft','signedSamples','%'],['初见偏右','aimRight','signedSamples','%'],
  ['初见偏高','aimHigh','signedSamples','%'],['初见偏低','aimLow','signedSamples','%'],
  ['回正 ≤ 5°','accurate','graded','%'],['回正偏差','returnError','graded','°',true],
  ['预瞄至命中','preTime','preHits','ms',true],['视角修正','preFix','preHits','°',true],
  ['胜率','wins','combatRounds','%'],['首发命中率','openHits','first','%'],['爆头率','hs','kills','%'],['首枪反应','responseSum','responses','ms',true],
  ['预开枪占比','prefires','contactsScored','%',true],['出场到入镜','entrySum','entries','ms',true],['入镜到首枪','entryShotSum','entryShots','ms',true],
  ['左拉急停','leftReady','left','%'],['右拉急停','rightReady','right','%'],['小身位','shortReady','short','%'],['大身位','wideReady','wide','%'],
  ['连续 AD','chainReady','chain','%'],['停稳命中','stopsHit','stops','%'],['甩狙首中','flickMS','flicks','ms',true],['开镜至开火','scopeMS','scopedShots','ms',true],
  ['横向过甩','overSum','flicks','°',true],['平均回拉','corrections','flicks','次',true],['背闪成功率','dodges','flashes','%'],
  ['假闪受骗率','fooled','fakes','%',true],['转身反应','turnMS','turns','ms',true],['超出 90°','extraAngle','turnSamples','°',true],
  ['左区背闪','leftDodge','leftFlash','%'],['右区背闪','rightDodge','rightFlash','%'],['回拉完成率','loopDone','loopTries','%'],
  ['背闪角度','angleSum','flashes','°'],['平均余闪','blindSum','flashes','ms',true],['背闪回正','returnSum','returns','ms',true],
  ['露头至锁定','lockSum','locks','ms',true],['出闪后击杀','flashKillMS','flashKills','ms',true]
];
function ratio(m,a,b,u){return m[b]?+( ((m[a]||0)/m[b])*(u==='%'?100:1)).toFixed(u==='ms'?0:1):null}
export function bindDiary(prefs){
  const modal=$('archive'),select=$('reportMode');
  for(const [id,label] of Object.entries(modes))select.add(new Option(label,id));
  const filter=$('ballFilter');
  for(const [id,label] of Object.entries(ballModes))select.add(new Option(label,id));
  for(const [spec,label] of specs)filter.add(new Option(label,spec));
  let span=7;
  function render(){
    const now=new Date(),days=readDays(),balls=Object.hasOwn(ballModes,select.value);
    filter.hidden=!balls;
    const mode=select.value+(balls&&filter.value?'_'+filter.value:'');
    const {curr:m,prev,trend}=summarize(days,span,mode,now);
    const ballsOnly=!!m.ballRounds&&!m.combatRounds&&!m.rangeRounds&&!m.survivalRounds;
    const rangeOnly=!!m.rangeRounds&&!m.combatRounds&&!m.ballRounds&&!m.survivalRounds;
    $('logCharts').parentElement.scrollTop=0;
    for(const b of $('ranges').children)b.setAttribute('aria-pressed',String(+b.dataset.span===span));
    const volume=ballsOnly?'命中 '+(m.ballHits||0)+' / '+m.ballClicks:((m.kills||0)+(m.rangeKills||0))+' 击杀'+(m.ballRounds?' · 点球 '+m.ballRounds+' 局':'');
    $('reportTotal').textContent=(m.rounds||0)+' 局 · '+volume+' · '+trend.length+' 天';
    $('compare').textContent=span?'与此前 '+span+' 天对比，比例变化用百分点表示':'全部本地训练记录';
    $('emptyLog').hidden=!!m.rounds;
    $('logCharts').hidden=!m.rounds;
    $('archiveInfo').textContent=failed?'本机存储不可用或已满，部分记录未保存。':'按本地日期汇总已结束的回合，死亡重练除外。';
    if(!m.rounds)return;
    if(!failed&&m.rangeRounds)$('archiveInfo').textContent='站桩定位单独计分，不影响对枪胜率和训练建议。每分钟击杀按总用时折算。';
    if(!failed&&ballsOnly)$('archiveInfo').textContent='最高连中 '+m.ballPeak+' 个 · 仅统计完成的 30 秒回合。'+(m.brakeClicks?'10.21 起停稳可连续点球，延迟只看每次停稳后的首点。旧分数保留。':'');
    if(!failed&&m.ballRounds&&m.combatRounds)$('archiveInfo').textContent='点球独立计分，胜率与首发数据不含点球。';
    if(m.survivalRounds&&!failed)$('archiveInfo').textContent+=' 极限生存不计入胜率。';
    if(m.contactsScored)$('archiveInfo').textContent+=' 预开枪 '+(m.prefires||0)+' 次，同刻开火 '+(m.sameTick||0)+' 次，计入反应 '+(m.responses||0)+' 次。';
    if(m.reactions>(m.responses||0))$('archiveInfo').textContent+=' 旧版未区分预开枪，首枪反应仅计新版样本。';
    const heat=$('aimHeat');
    const heightBins=Array.from({length:7},(_,i)=>Number(m['height'+i])||0),peak=Math.max(...heightBins);
    heat.hidden=!peak&&!m.aimTurns;
    const tags=['高 >35','高 20–35','高 10–20','头线 ±10','低 10–20','低 20–35','低 >35'];
    heat.replaceChildren();
    if(peak){
      const title=document.createElement('strong');title.textContent='初见准星高度 · 厘米';heat.append(title);
      heightBins.forEach((n,i)=>{
        const row=document.createElement('div'),bar=document.createElement('i');
        bar.style.setProperty('--weight',n/peak);
        row.append(tags[i],bar,String(n));heat.append(row);
      });
    }
    if(m.aimTurns){
      const note=document.createElement('p');
      note.textContent='水平甩枪 '+m.aimTurns+' 次 · 过瞄 '+(m.overAim||0)+' · 欠瞄 '+(m.underAim||0)+' · 到位 '+(m.onAim||0)+'。'+((m.overAim||0)>(m.underAim||0)?'先减速，再微调到头线。':(m.underAim||0)>(m.overAim||0)?'多送一点，确认准星到位再开火。':'');
      heat.append(note);
    }
    const metrics=m.ballRounds?[...rows,...ballRows]:rows;
    $('logCells').innerHTML=metrics.filter(([,a,b])=>m[b]).map(([label,a,b,unit,lower])=>{
      const n=ratio(m,a,b,unit),before=ratio(prev,a,b,unit);
      const diff=before==null?null:+(n-before).toFixed(1);
      const change=diff==null?'':(diff>0?'+':'')+diff+(unit==='%'?' pp':unit);
      return '<div><span>'+label+'</span><strong>'+n+'<small>'+unit+'</small></strong><em class="'+(!diff||a==='brakeDelay'?'':(diff<0)===!!lower?'up':'down')+'">'+change+'</em></div>';
    }).join('');
    const history=span?summarize(days,0,mode,now).trend:trend;
    const [title,num,den]=rangeOnly?['定位首发命中率','rangeOpen','rangeFirst']:ballsOnly?['点球命中率','ballHits','ballClicks']:mode==='preaim'?['通关率','wins','course']:mode==='return'?['回拉完成率','loopDone','loopTries']:
      ['flash','mixed'].includes(mode)?['背闪成功率','dodges','flashes']:['stop','burst'].includes(mode)?['急停成功率','stopsReady','stops']:['首发命中率','openHits','first'];
    const week=Array.from({length:7},(_,j)=>ago(now,6-j)),values=new Map();
    let best=null,weekly=null;
    for(const [date,d] of history){
      const n=ratio(d,num,den,'%');
      if(n===null)continue;
      if(best===null||n>best)best=n;
      if(date>=week[0]){
        values.set(date,n);
        if(weekly===null||n>weekly)weekly=n;
      }
    }
    $('weekHeading').textContent='近七天 · '+title;
    $('weekBest').textContent='七天最佳 '+(weekly==null?'—':weekly+'%')+'  /  历史单日最佳 '+(best==null?'—':best+'%');
    $('week').innerHTML=week.map(key=>{
      const v=values.get(key);
      return '<div><b>'+(v==null?'—':v+'%')+'</b><i><u style="height:'+(v||0)+'%"></u></i>'+key.slice(5).replace('-','/')+'</div>';
    }).join('');
    $('bias').hidden=!m.signedSamples;
    const bias=(v,a,b)=>Math.abs(v/m.signedSamples)<.05?'居中':(v<0?a:b)+Math.abs(v/m.signedSamples).toFixed(1)+' cm';
    if(m.signedSamples)$('bias').textContent='初见平均偏移  ·  '+bias(m.biasX||0,'偏左 ','偏右 ')+'  /  '+bias(m.biasY||0,'偏低 ','偏高 ')+'  ·  '+m.signedSamples+' 次';
    const series=trend.slice(-30),max=Math.max(...series.map(([,d])=>d.rounds));
    $('byDate').innerHTML=series.map(([date,d])=>'<div title="'+date+' · '+d.rounds+' 局"><i style="height:'+Math.max(3,Math.round(100*d.rounds/max))+'%"></i></div>').join('');
    $('dateRange').textContent=series[0][0]+' — '+series.at(-1)[0]+' · 单日最高 '+max+' 局';
    $('stopDist').hidden=!m.stops;
    const bins=[['提前 >30','early30'],['提前 1–30','early'],['0–30','perfect'],['31–100','ready'],['晚于 100','late'],['未停稳','unsettled']];
    $('byTiming').innerHTML=bins.map(([l,k])=>'<div><b>'+(m[k]||0)+'</b><i style="width:'+100*(m[k]||0)/m.stops+'%"></i><span>'+l+'</span></div>').join('');
    $('misreads').textContent='停稳但瞄偏 '+(m.aimMiss||0)+' 次 · 瞄准但时机不对 '+(m.stopMiss||0)+' 次 · 停稳瞄准仍未中 '+(m.centerMiss||0)+' 次';
  }
  select.onchange=()=>{filter.value='';render()};
  filter.onchange=render;
  for(const b of $('ranges').children)b.onclick=()=>{span=+b.dataset.span;render()};
  $('openLog').onclick=()=>{
    if(prefs.ballMode){select.value=ballGroup(prefs);filter.value=ballSpec(prefs)}
    else if(prefs.practice===5)select.value='placement';
    else if(select.value==='placement'||Object.hasOwn(ballModes,select.value)){select.value='';filter.value=''}
    render();modal.hidden=false;$('front').inert=true;$('closeLog').focus({preventScroll:true});
  };
  $('closeLog').onclick=()=>{modal.hidden=true;$('front').inert=false;$('openLog').focus({preventScroll:true})};
  modal.onclick=e=>{if(e.target===modal)$('closeLog').click()};
}
