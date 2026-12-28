// One compact aggregate per local calendar day and drill. No input paths,
// imported settings, sounds or user identifiers are persisted here.
const prefix='akRush.days.v1.';
const modes={duel:'对枪',preaim:'往返预瞄',stop:'急停首发',burst:'急停连射',transfer:'转火',transfer_ak:'转火 AK',transfer_awp:'转火 AWP',transfer_deagle:'转火沙鹰',transfer_mixed:'转火混用',scope:'开镜甩狙',blind:'盲狙',return:'连续回拉',flash:'经典背闪',mixed:'进阶背闪'};
const $=id=>document.getElementById(id);
const day=t=>t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
const ago=(t,n)=>day(new Date(t.getFullYear(),t.getMonth(),t.getDate()-n));
function add(dest,m){
  for(const k in m)if(Number.isFinite(m[k])&&/^[a-zA-Z][a-zA-Z0-9]*$/.test(k))dest[k]=(Number(dest[k])||0)+m[k];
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
    const n=m.gates;
    if(m.rounds===1&&Number.isInteger(n)&&n>=0&&n<=8&&!!m.wins===(n===8)){
      const issue=m.skipFail?'skip':m.stanceFail?'stance':m.runFail?'run':
        m.pathFail?'path':m.ammoFail?'ammo':'';
      if(n===8||issue)row.preaim=[n,Math.min(n+1,8),n===8?'':issue];
    }else row.preaim=[m.wins,m.rounds];
  }
  if(mode.startsWith('transfer'))row.transfer=[m.openHits||0,m.first||0];
  if(mode==='scope'||mode==='blind')row.scope=[m.openHits||0,m.first||0];
  if(mode==='duel')row.duel=[m.openHits||0,m.first||0];
  return row;
}
let failed=false;
export function saveRound(record,now=new Date()){
  if(!record||!Object.hasOwn(modes,record.mode))return;
  try{
    const key=prefix+day(now),data=JSON.parse(localStorage.getItem(key)||'{}');
    add(data[record.mode]??={},record.m);
    localStorage.setItem(key,JSON.stringify(data));
    localStorage.setItem(recentKey,JSON.stringify([...recent().slice(-19),actions(record)]));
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
    for(const id in modes)if(!mode||id===mode||(mode==='transfer'&&id.startsWith('transfer_')))add(m,groups[id]||{});
    if(!m.rounds)continue;
    if(date<start)add(prev,m);else{add(curr,m);trend.push([date,m])}
  }
  return {curr,prev,trend};
}
const rows=[
  ['场均清点','gates','course','处'],['走位失误率','walkFail','course','%',true],['漏停占比','skipFail','walkFail','%',true],
  ['站蹲错误占比','stanceFail','walkFail','%',true],['跑打占比','runFail','walkFail','%',true],['其他走位错误','pathFail','walkFail','%',true],
  ['预瞄直接命中','direct','preSeen','%'],['水平偏差','preX','preSeen','cm',true],['高度偏差','preY','preSeen','cm',true],
  ['初见偏左','aimLeft','signedSamples','%'],['初见偏右','aimRight','signedSamples','%'],
  ['初见偏高','aimHigh','signedSamples','%'],['初见偏低','aimLow','signedSamples','%'],
  ['回正 ≤ 5°','accurate','graded','%'],['回正偏差','returnError','graded','°',true],
  ['预瞄至命中','preTime','preHits','ms',true],['视角修正','preFix','preHits','°',true],
  ['胜率','wins','rounds','%'],['首发命中率','openHits','first','%'],['爆头率','hs','kills','%'],['首枪反应','responseSum','responses','ms',true],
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
export function bindDiary(){
  const modal=$('archive'),select=$('reportMode');
  for(const [id,label] of Object.entries(modes))select.add(new Option(label,id));
  let span=7;
  function render(){
    const days=readDays(),mode=select.value;
    const {curr:m,prev,trend}=summarize(days,span,mode);
    for(const b of $('ranges').children)b.setAttribute('aria-pressed',String(+b.dataset.span===span));
    $('reportTotal').textContent=(m.rounds||0)+' 局   /   '+(m.kills||0)+' 击杀   /   '+trend.length+' 天';
    $('compare').textContent=span?'与此前 '+span+' 天对比，比例变化用百分点表示':'全部本地训练记录';
    $('emptyLog').hidden=!!m.rounds;
    $('logCharts').hidden=!m.rounds;
    $('archiveInfo').textContent=failed?'本机存储不可用或已满，部分记录未保存。':'按本地日期汇总已结束的回合，死亡重练除外。';
    if(!m.rounds)return;
    if(m.contactsScored)$('archiveInfo').textContent+=' 预开枪 '+(m.prefires||0)+' 次，同刻开火 '+(m.sameTick||0)+' 次，计入反应 '+(m.responses||0)+' 次。';
    if(m.reactions>(m.responses||0))$('archiveInfo').textContent+=' 旧版未区分预开枪，首枪反应仅计新版样本。';
    $('logCells').innerHTML=rows.filter(([,a,b])=>m[b]).map(([label,a,b,unit,lower])=>{
      const n=ratio(m,a,b,unit),before=ratio(prev,a,b,unit);
      const diff=before==null?null:+(n-before).toFixed(1);
      const change=diff==null?'':(diff>0?'+':'')+diff+(unit==='%'?' pp':unit);
      return '<div><span>'+label+'</span><strong>'+n+'<small>'+unit+'</small></strong><em class="'+(!diff?'':(diff<0)===!!lower?'up':'down')+'">'+change+'</em></div>';
    }).join('');
    const now=new Date(),history=summarize(days,0,mode,now).trend;
    const [title,num,den]=mode==='preaim'?['通关率','wins','course']:mode==='return'?['回拉完成率','loopDone','loopTries']:
      ['flash','mixed'].includes(mode)?['背闪成功率','dodges','flashes']:['stop','burst'].includes(mode)?['急停成功率','stopsReady','stops']:['首发命中率','openHits','first'];
    const values=new Map(history.filter(([,d])=>d[den]).map(([k,d])=>[k,ratio(d,num,den,'%')]));
    const best=values.size?Math.max(...values.values()):null;
    $('weekHeading').textContent='近七天 · '+title;
    $('weekBest').textContent='单日最佳 '+(best==null?'—':best+'%');
    $('week').innerHTML=Array.from({length:7},(_,j)=>{
      const key=ago(now,6-j),v=values.get(key);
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
  select.onchange=render;
  for(const b of $('ranges').children)b.onclick=()=>{span=+b.dataset.span;render()};
  $('openLog').onclick=()=>{render();modal.hidden=false;$('front').inert=true;$('closeLog').focus({preventScroll:true})};
  $('closeLog').onclick=()=>{modal.hidden=true;$('front').inert=false;$('openLog').focus({preventScroll:true})};
  modal.onclick=e=>{if(e.target===modal)$('closeLog').click()};
}
