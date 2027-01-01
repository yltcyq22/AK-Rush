import {drillCount,sizes,survivalName,practiceName,practiceInfo,practiceBrief} from './drillOptions.js';
import {MAX_TARGETS,placementCount,placementGoal,placementLine,placementResult,progress} from './placement.js';
import {autoAdvance,keepReview,seriesLabel,seriesPrefs,seriesMode,runName,runHelp,runKey,allowsEndless} from './series.js';
import {ballOptions,ballIndex,ballStance,showBallMotion,ballValues,ballPoints,pace,ballTip,saveBallScore,sizeNames} from './balls.js';
import {plotTrail,trailKey,plotMarkers,routeGuide,routeLabel,gateVisible,paintGate} from './course.js';
import {planLabel} from './plan.js';
import {replayKeys,paintCoach,coachTip} from './replay.js';
import {initFront} from './front.js';
import {bindDiary} from './diary.js';
import {bindProfiles} from './profiles.js';
import {practiceHint,stopIndicator,needsDrillHUD} from './practice.js';
import {paintOrb,flashOpacity,drillHint} from './flash.js';
import {bindShots} from './shotFiles.js';
import {clamp,angle,wrap} from './arena.js';
import {FEED_LIMIT,gpuLabel,loopScore,resultNotes,resultTitle,roundDelay,turnTip,statRows,modeName,recordCount,transferRecord,transferNames,shotTip,shotColor,pierceTip,plotReview,reviewText,reviewColor,endNote} from './training.js';
import {boltProgress,centerRatio,speed,topSpeed,speedLimit,readyToAim,scopeBlur,stanceLabel,sight,guns} from './physics.js';
import {difficulties} from './match.js';
import {aimScale,horizontalScale,crossShape} from './view.js';
export const $=id=>document.getElementById(id);
export const winHost=location.protocol==='file:'&&window.akWindows;
const text=(el,s)=>{s=String(s);if(el.textContent!==s)el.textContent=s};
const put=(id,s)=>text($(id),s);
const show=(el,b)=>{if(el.hidden===b)el.hidden=!b}
export const see=(id,b)=>show($(id),!!b);
const fmt=(n,d=2)=>('0000'+n).slice(-d);
export const clockText=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+fmt(Math.floor(s)%60)+'.'+Math.floor(s*10)%10;
const ratio=(v,t)=>t?Math.round(v/t*100)+'%':'—';
const svg=(id,cls='')=>'<svg class="ic '+cls+'"><use href="#'+id+'"/></svg>';
const palette=['#78ff79','#72f5ff','#fff','#ffe345','#ff699c'];
const options=['noGuide','minimal','loopFlash','advancedFlash','stopBurst','frameGraph','inputMeter','dimFlash','rawInput','airCoach','wheelJump','headOnly','leanMode','review','infinite','tracers','linkCross','coach','autoNext','leftHand','follow','marker','fps'];
const inputLabels={ready:'开始时尝试绕过系统加速',raw:'上次训练已使用原始输入',system:'使用系统鼠标输入',fallback:'暂不可用，已切回系统输入',standard:'已锁定 · 系统输入',compat:'已锁定 · 原始输入不可用，使用系统输入',unknown:'已锁定 · 浏览器未确认原始输入',unlocked:'未锁定 · 继续训练时重试'};
export const defaults={...seriesPrefs,...ballOptions({}),tradeCount:2,angleCount:2,sliceCount:2,supportCount:1,preaimCount:4,placementCount:5,placementGoal:0,noGuide:false,minimal:false,loopFlash:false,advancedFlash:false,stopBurst:false,prep:3,dpi:800,frameGraph:false,duelType:0,practice:0,lastPractice:1,flashMode:false,flashSide:1,flashRandom:false,dimFlash:false,inputMeter:false,rawInput:true,scope1:1,scope2:1,airCoach:true,wheelJump:false,behavior:0,headOnly:false,leanMode:false,review:true,count:5,primary:'ak',secondary:'deagle',startPistol:false,infinite:true,tracers:true,viewMode:1,sensitivity:1.20,volume:.52,msaa:4,quality:window.akMetal?2:1,fpsCap:360,cross:5,crossY:5,crossBase:5,linkCross:true,color:0,level:1,coach:true,autoNext:true,marker:true,leftHand:false,follow:false,fps:true};
const key='akRush.warehouse.01';
export function load(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
  return normalized(saved);
}
function normalized(saved){
  const prefs={...defaults};
  for(const k in defaults)if(typeof saved[k]===typeof defaults[k])prefs[k]=saved[k];
  Object.assign(prefs,ballOptions(prefs));
  for(const [kind,{key}] of Object.entries(sizes))prefs[key]=drillCount(prefs,kind);
  prefs.placementCount=placementCount(prefs.placementCount);prefs.placementGoal=placementGoal(prefs.placementGoal);
  for(const key in seriesPrefs)prefs[key]=seriesMode(prefs,key);
  if(prefs.ballMode){prefs.flashMode=false;prefs.practice=0}
  if(![0,1,2,3].includes(prefs.prep))prefs.prep=3;
  if(prefs.loopFlash)prefs.advancedFlash=false;
  prefs.dpi=clamp(Math.round(prefs.dpi),50,100000);
  if(prefs.flashMode||![0,1,2,3,4,5,6,7,8,9,10,11].includes(prefs.practice))prefs.practice=0;
  if(![1,2,3,4,5,6,7,8,9,10,11].includes(prefs.lastPractice))prefs.lastPractice=1;
  prefs.flashSide=prefs.flashSide===-1?-1:1;
  prefs.viewMode=prefs.viewMode===0?0:1;
  for(const k of ['scope1','scope2'])prefs[k]=clamp(prefs[k],.01,3);
  prefs.sensitivity=clamp(prefs.sensitivity,.01,15);prefs.level=clamp(Math.round(prefs.level),0,2);
  if(![0,180,240,360].includes(prefs.fpsCap))prefs.fpsCap=360;
  if(![0,2,4].includes(prefs.msaa))prefs.msaa=4;
  prefs.quality=clamp(Math.round(prefs.quality),0,2);prefs.volume=clamp(prefs.volume,0,1);
  prefs.cross=clamp(prefs.cross,2,12);
  prefs.crossY=clamp(prefs.crossY,2,12);
  prefs.crossBase=clamp(prefs.crossBase,2,12);
  prefs.color=clamp(Math.round(prefs.color),0,palette.length-1);
  prefs.primary=prefs.primary==='awp'?'awp':'ak';
  prefs.secondary=prefs.secondary==='usp'?'usp':'deagle';
  if(![0,1,2].includes(prefs.duelType))prefs.duelType=0;
  if(![0,1,2].includes(prefs.behavior))prefs.behavior=0;
  if(![4,5,6].includes(prefs.preaimCount))prefs.preaimCount=4;
  if(![3,4,5].includes(prefs.count))prefs.count=5;
  prefs.best=Array.from({length:recordCount},(_,i)=>Number(saved.best?.[i])||0);
  return prefs;
}
export const save=prefs=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}};
export const delay=roundDelay;
const style=(el,k,n)=>{if(el.style[k]!==n)el.style[k]=n};
let noticeTimer=0;
export function notice(s,time=2200){
  put('info',s);see('info',true);clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>see('info',false),time);
}
const getHint=p=>p.volume>0?'静音':'开启声音';
export class UI{
  constructor(prefs,match,display,sound){
    this.prefs=prefs;this.match=match;this.display=display;this.sound=sound;
    this.hitAt=-5;this.hurtAt=-5;this.lastVol=prefs.volume||.52;this.hitAngle=0;this.record=false;
    this.openTab=false;this.mode='menu';
    for(const key of ['ak','usp','deagle','awp']){
      const gun=guns[key],row=$('gunRows').insertRow();
      const limit=v=>+(v*.34).toFixed(1);
      for(const value of [gun.name,gun.size+' + '+gun.size*gun.spares,Math.round(gun.interval*1000)+' ms',
        +gun.reload.toFixed(3)+' s',limit(gun.speed)+(key==='awp'?' / '+limit(100):'')+' u/s']){
        row.insertCell().textContent=value;
      }
    }
    this.els=Object.fromEntries([...document.querySelectorAll('[id]')].map(x=>[x.id,x]));

    const names=['绿','青','白','黄','粉'];
    $('colors').innerHTML=palette.map((c,i)=>'<button style="--c:'+c+'" title="'+names[i]+'色" aria-label="'+names[i]+'色"></button>').join('');
    for(const [idx,b] of [...$('colors').children].entries()){
      b.onclick=()=>{prefs.color=idx;this.refresh()};
    }
    for(const [id,attr,key] of [['drills','drill','flashMode'],['triggers','timing','flashRandom'],['halves','half','flashSide']]){
      for(const b of $(id).children)b.onclick=()=>this.choose(attr==='drill'?'mode':key,attr==='timing'?!!+b.dataset[attr]:+b.dataset[attr]);
    }
    this.defaultLegend=$('sessionLegend').textContent;
    for(const key of ['ballStop','ballSize','ballCount']){
      for(const b of $(key).children)b.onclick=()=>this.choose(key,key==='ballStop'?!!+b.value:+b.value);
    }
    for(const key of ['preaimCount','placementGoal'])for(const b of $(key).children)b.onclick=()=>this.choose(key,+b.value);
    const size=$('placementCount');
    for(let n=1;n<=MAX_TARGETS;n++)size.add(new Option(n+' 人',n));
    size.onchange=()=>this.choose('placementCount',+size.value);
    for(const [id,step] of [['placementLess',-1],['placementMore',1]]){
      $(id).onclick=()=>this.choose('placementCount',clamp(prefs.placementCount+step,1,MAX_TARGETS));
    }
    for(const b of $('duelTypes').children)b.onclick=()=>this.choose('duelType',+b.value);
    for(const b of $('tacticCount').children)b.onclick=()=>{
      const rule=sizes[prefs.practice];
      if(rule&&+b.value>=rule.min&&+b.value<=rule.max)this.choose(rule.key,+b.value);
    };
    for(const b of $('practiceKinds').children)if(b.dataset.kind)b.onclick=()=>this.choose('practice',+b.dataset.kind);
    for(const b of $('difficulty').children)b.onclick=()=>this.choose('level',Number(b.dataset.level));
    for(const b of $('loadout').children)b.onclick=()=>this.choose('primary',b.dataset.primary);
    for(const b of $('sidearms').children)b.onclick=()=>this.choose('secondary',b.dataset.secondary);
    $('startPistol').onclick=()=>this.choose('startPistol',!prefs.startPistol);
    for(const b of $('opponents').children)b.onclick=()=>this.choose('count',Number(b.dataset.count));
    this.closeShots=bindShots(sound);
    $('settingsBtn').onclick=()=>this.settings(true);
    $('lastInput').onclick=()=>{
      this.settings(true);
      const find=$('findSetting');find.value='原始输入';find.dispatchEvent(new Event('input'));
      $('rawInput').focus({preventScroll:true});
    };
    $('dismiss').onclick=$('apply').onclick=()=>this.settings(false);
    $('prefs').addEventListener('click',e=>{if(e.target===$('prefs'))this.settings(false)});
    $('restore').onclick=()=>{
      const {level,count,primary,secondary,startPistol}=prefs;Object.assign(prefs,defaults,{level,count,primary,secondary,startPistol});
      if(this.match.configure(prefs)||this.match.plan){this.match.nativeRestart=true;this.match.resetSession();this.match.reset()}
      this.refresh();notice('已恢复默认设置',1100);
    };
    $('sensNumber').oninput=e=>{if(+e.target.value>0){prefs.sensitivity=clamp(+e.target.value,.01,15);$('sensitivity').value=prefs.sensitivity;save(prefs)}};
    $('sensNumber').onchange=e=>{prefs.sensitivity=clamp(+e.target.value||prefs.sensitivity,.01,15);this.refresh()};
    for(const k of ['sensitivity','volume','cross','crossY','quality','msaa','fpsCap','viewMode'])$(k).oninput=e=>{prefs[k]=Number(e.target.value);if(k==='crossY'&&prefs.linkCross)prefs.cross=prefs.crossY;this.refresh()};
    for(const k of options)$(k).onchange=e=>{prefs[k]=e.target.checked;this.refresh()};
    for(const key of ['scope1','scope2']){
      $(key).onchange=()=>{
        const v=$(key).valueAsNumber;
        if(Number.isFinite(v))prefs[key]=clamp(v,.01,3);
        this.refresh();
      };
    }
    $('scopeMatch').onclick=()=>{prefs.scope1=centerRatio(40);prefs.scope2=centerRatio(10);this.refresh()};
    $('scopeDefault').onclick=()=>{prefs.scope1=prefs.scope2=1;this.refresh()};
    $('behavior').onchange=e=>this.choose('behavior',+e.target.value);
    $('headOnly').onchange=e=>this.choose('headOnly',e.target.checked);
    $('soundBtn').onclick=()=>{
      if(prefs.volume>0){this.lastVol=prefs.volume;prefs.volume=0}else prefs.volume=this.lastVol;
      this.refresh();
    };
    bindDiary(this.prefs);
    this.front=initFront();
    $('prep').onchange=()=>{prefs.prep=+$('prep').value;this.match.prep=prefs.prep;
      if(this.match.freeze&&this.mode==='menu')this.match.freeze=this.match.freezeMax=prefs.prep*1000;
      this.refresh()};
    for(const k of ['loopFlash','advancedFlash','stopBurst'])$(k).onchange=()=>{
      if($(k).checked&&k!=='stopBurst')prefs[k==='advancedFlash'?'loopFlash':'advancedFlash']=false;
      if(k!=='stopBurst'?prefs.flashMode:prefs.practice===1)this.choose(k,$(k).checked);
      else{prefs[k]=$(k).checked;this.refresh()}
    };
    $('series').onchange=e=>{
      this.choose(runKey(prefs),+e.target.value);
      e.target.blur();
      notice(runHelp(this.match.run,prefs.ballMode),2600);
    };
    $('loopBtn').onclick=()=>$('loopFlash').click();
    $('variant').onclick=()=>$(prefs.flashMode?'advancedFlash':'stopBurst').click();
    this.refreshProfile=bindProfiles(this,defaults,normalized,notice);
    see('limiter',!!(window.akMetal||winHost));
    this.refresh();
  }
  choose(key,x){
    if(x===this.prefs[key])return;
    if(key==='placementCount'&&this.mode==='paused'&&this.match.practice===5&&!this.match.ended){
      this.prefs.placementCount=placementCount(x);
      this.refresh();
      return;
    }
    if(key==='mode'){
      const p=this.prefs;
      if((p.ballMode?3:p.flashMode?1:p.practice?2:0)===x)return;
      p.ballMode=x===3;p.flashMode=x===1;p.practice=x===2?p.lastPractice:0;
    }else{
      this.prefs[key]=x;
      if(key==='practice')this.prefs.lastPractice=x;
    }
    this.match.nativeRestart=true;this.match.configure(this.prefs);this.match.resetSession();this.match.reset();
    this.refresh();
    if(this.mode==='paused'){
      put('pauseData',this.match.practice===5?'站桩定位 · 新回合':this.match.practice===2?'预瞄训练 · 新回合':this.match.ballMode?modeName(this.match)+' · 新回合':this.match.loopFlash?'连续回拉  ·  新回合':guns[this.match.openingGun].name+'　·　'+(this.match.practice===10?'2':'1')+' V '+this.match.count+'　·　'+difficulties[this.match.level].name+'　·　新回合');
      put('startText','开始训练');
    }
  }
  settings(open){
    if(open!==$('prefs').hidden)return;
    if(open){this.focus=document.activeElement;this.refresh()}
    this.front.findReset();see('prefs',open);$('front').inert=open;
    if(open)$('dismiss').focus({preventScroll:true});else{this.closeShots();save(this.prefs);this.focus?.focus({preventScroll:true})}
  }
  best(){
    const m=this.match,p=this.prefs;
    if(p.ballMode){
      const score=p.best[ballIndex(p)];
      put('ballBest',p.ballRun===3?'Enter 结算':score?'最高 '+score+' 分':'最高分 —');
      see('pb',false);return;
    }
    if(p.practice===3){
      const times=Object.entries(transferNames).map(([gun,name])=>{
        const t=p.best[transferRecord(this.match,gun)];return t?name+' '+t.toFixed(3)+' s':null;
      }).filter(Boolean);
      put('drillRule','按实际开火武器计分，混用单列。'+(times.length?'最佳 '+times.join('，'):practiceInfo(3)));
    }
    if(p.practice===4){
      const index=this.match.scopeIndex;
      const best=i=>p.best[i]?p.best[i].toFixed(3)+' s':'—';
      put('drillRule','露头计时。3 切刀，1 切回，Q 快切。开镜最佳 '+best(index)+'，盲狙最佳 '+best(index+6)+'。');
    }
    const t=this.prefs.best[m.practice===3?transferRecord(m,m.openingGun):m.recordIndex];
    see('pb',this.match.ranked&&this.match.practice!==4&&Number(t)>0);
    if(t)text($('pb').querySelector('span'),(m.flashMode?'爆后最佳 ':m.practice===3?transferNames[m.openingGun]+' 最佳 ':'最佳 ')+Number(t).toFixed(m.practice===3?3:2)+' s');
  }
  // Show the last capture, not a prediction based on the user's preference.
  inputSource(source,actual=true){
    if(actual){
      const labels={raw:'原始输入',system:'系统输入',standard:'系统输入',fallback:'系统输入 · 回退',compat:'系统输入 · 回退',unknown:'原始输入待确认',unlocked:'未锁定'};
      const button=$('lastInput');
      button.dataset.source=source;
      text(button,labels[source]);button.hidden=false;
    }
    const el=$('rawState');
    el.dataset.source=source;
    text(el,inputLabels[source]);
  }
  plotFrames(meter){
    put('frameDetail',(meter.detail||'0.1% LOW —')+'  /  '+gpuLabel(this.display.gpu));put('costs',meter.costs||'');
    const c=$('frames').getContext('2d');c.clearRect(0,0,480,82);
    c.fillStyle='#ae784b';c.fillRect(0,26,480,1);
    c.lineWidth=2;
    meter.chart((j,a,b,spike)=>{
      c.strokeStyle=spike?'#ff986b':'#74e3af';c.beginPath();c.moveTo(j*4,76-2*a);c.lineTo(j*4+4,76-2*b);c.stroke();
    });
  }
  refresh(){
    const p=this.prefs;
    this.refreshProfile?.();
    const series=$('series'),key=runKey(p),run=seriesMode(p);
    series.options[3].hidden=series.options[3].disabled=!allowsEndless(key);
    text(series.options[3],runName(3,p.ballMode));series.value=String(run);
    $('seriesPick').classList.toggle('selected',!!run);
    $('seriesPick').title=runHelp(run,p.ballMode);
    put('seriesHelp',$('seriesPick').title);
    this.match.noGuide=this.match.exercise?.kind==='mixed'||!!this.match.exercise?.variant?.test||p.noGuide;
    document.body.classList.toggle('minimal',p.minimal);
    if(p.minimal&&$('feed').firstChild)$('feed').replaceChildren();
    if(this.rawRequested!==p.rawInput){
      this.rawRequested=p.rawInput;
      this.inputSource(p.rawInput?'ready':'system',false);
    }
    if(p.linkCross)p.crossBase=p.crossY=p.cross;
    for(const k of options)$(k).checked=p[k];
    $('behavior').value=p.behavior;
    const custom=!!p.practice||p.flashMode||p.ballMode;
    see('ballOpts',p.ballMode);see('ballKeys',p.ballMode);see('strafeKeys',p.ballStop);
    if(p.ballMode){
      for(const key of ['ballStop','ballSize','ballCount']){
        for(const button of $(key).children){
          const on=+button.value===+p[key];
          button.classList.toggle('on',on);button.setAttribute('aria-pressed',String(on));
        }
      }
      put('briefTitle',p.ballStop?'自由移动，停稳点球':'点中一个，补上一个');
      put('drillRule',p.ballStop?'WASD 在 21.6 × 12 米蓝线内移动。松键或反向急停，显示「可点击」时就能得分。停稳后可连续点球。':'单击任意蓝球，其他球保持原位。命中 +100 分，失误 −25 分。');
    }
    const special=!custom&&p.duelType;
    $('behavior').closest('.setrow').hidden=!!(custom||special);
    see('duelTypes',!custom);see('specialInfo',!!special);
    $('headOnly').disabled=!!special;$('infinite').disabled=special===1;
    if(special)$('headOnly').checked=false;
    if(special===1)$('infinite').checked=false;
    for(const b of $('duelTypes').children){
      b.classList.toggle('on',+b.value===p.duelType);b.setAttribute('aria-pressed',String(+b.value===p.duelType));
    }
    put('specialInfo',special===1?'35–40 HP · 随机弹量 · 1–3 名敌人。主武器仅一份备用弹匣。':'场上 3 人，击杀回复 12 HP。热身起步，10 杀升标准，20 杀升挑战并封顶。');
    see('countLabel',!custom&&!special);see('opponents',!custom&&!special);see('drillOpts',p.flashMode);see('briefing',custom);
    see('guardRow',p.practice===2);
    const rule=sizes[p.practice],n=drillCount(p);
    see('tacticRow',!!rule);
    text($('practiceKinds').querySelector('[data-kind="8"]'),practiceName(8,p.angleCount));
    put('tacticLabel',p.practice===8?'架枪人数':'敌方人数');
    if(rule){
      $('tacticCount').style.setProperty('--choices',rule.max-rule.min+1);
      for(const b of $('tacticCount').children){
        const value=+b.value;
        b.hidden=value<rule.min||value>rule.max;
        b.textContent=p.practice===8?(value===2?'双架':'三架'):value+' 人';
        b.classList.toggle('on',value===n);b.setAttribute('aria-pressed',String(value===n));
      }
    }
    put('mapCaption',p.ballMode&&p.ballStop?'急停点球 · 开放地板':p.practice===5||p.ballMode?'01 号仓库 · 开阔靶场':'01 号仓库 · 1.5 白箱');
    see('placementOpts',p.practice===5);
    $('placementCount').value=p.placementCount;
    this.rangeTick=-1;
    $('placementLess').disabled=p.placementCount<=1;
    $('placementMore').disabled=p.placementCount>=MAX_TARGETS;
    see('seriesPick',special!==2&&(p.practice!==5||p.placementGoal>0));
    for(const key of ['preaimCount','placementGoal'])for(const b of $(key).children){
      const on=+b.value===p[key];
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    }
    see('practiceOpts',!!p.practice);see('framePlot',p.frameGraph);
    const loop=this.match.loopFlash;
    $('front').classList.toggle('loop',loop);
    see('loopBtn',loop||p.flashMode);
    $('loopBtn').setAttribute('aria-pressed',String(!!loop));
    put('opponentInfo',p.ballMode?(run===3?'不限时':'30 秒')+'  /  '+p.ballCount+' 个'+sizeNames[p.ballSize]+'球':p.practice===2?'每侧 '+p.preaimCount+' 人 · 三种架法':loop?'每组五闪':p.practice&&p.practice<6?'目标不还击':'对手持 AK');
    $('prep').value=p.prep;this.match.splitTiming=p.frameGraph;
    const fixed=p.practice===4||this.match.burst;
    see('variant',p.flashMode||p.practice===1);
    $('variant').setAttribute('aria-pressed',String(p.flashMode?p.advancedFlash:p.stopBurst));
    put('variant',p.flashMode?'进阶背闪':'急停连射');
    document.querySelector('.sidegun').hidden=fixed||loop||p.ballMode;
    $('startPistol').setAttribute('aria-pressed',String(this.match.startPistol));
    $('pistolHint').parentNode.hidden=fixed||loop||p.ballMode;
    put('pistolHint',guns[this.match.secondary].name);
    for(const b of $('loadout').children)b.disabled=fixed&&b.dataset.primary!==this.match.primary;
    for(const b of $('practiceKinds').children){
      const on=+b.dataset.kind===p.practice;
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    }
    $('difficulty').parentNode.classList.toggle('fixedDrill',special===2||loop||p.practice===1||p.practice===5);
    if(p.practice){
      const brief=practiceBrief(p,n,this.match.burst);
      put('briefSide','专项训练  /  '+brief.name);
      put('briefCount',brief.count);
      put('briefTitle',brief.title);
      put('drillRule',brief.rule);
    }
    for(const [id,attr,key] of [['drills','drill','flashMode'],['triggers','timing','flashRandom'],['halves','half','flashSide']]){
      for(const b of $(id).children){
        const on=+b.dataset[attr]===(attr==='drill'?(p.ballMode?3:p.flashMode?1:p.practice?2:0):+p[key]);
        b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
      }
    }
    if(p.flashMode){
      put('briefTitle',loop?'回拉热身':p.advancedFlash?'辨别真假闪':'背闪后回拉击杀');put('briefCount',loop?'5 次':'1 V 5 · 逐个出场');

      put('briefSide',(p.flashSide>0?'右':'左')+'半区  /  三个出口');
      put('drillRule',(p.flashRandom?'开局随机出闪。':'进走廊后出闪。')+(loop?'五次随机曲线闪，转开 70°，1.2 秒内回正。无需射击。':p.advancedFlash?'五人依次出场。左右长短闪混合假闪、干拉、延迟和双闪。':'左右抛、远近随机。转开 70° 再回拉击杀，清掉五人。'));
    }
    if(run===3){
      if(p.ballMode)put('drillRule',(p.ballStop?'WASD 移动，停稳后点击。':'命中 +100 分，失误 −25 分。')+'不限时，Enter 结算。');
      else if(p.practice===2)put('drillRule','清完两侧再换布局。击杀回复 25 HP，剩余血量带入下一波。');
      else put('opponentInfo','击杀回复 25 HP');
    }
    if(p.practice===5){
      put('drillRule','击杀后随机补位。转身射击背墙的 − / +，可调至 1–10 人。'+(p.placementGoal?'最后一组清完结算。':'按 Enter 结算。'));
      put('opponentInfo',p.placementGoal?p.placementGoal+' 杀':'无限 · Enter 结算');
    }
    if(p.practice===2){
      put('briefTitle','全场随机预瞄');
      put('drillRule','全场随机站架、蹲架和原地 AD，出生点受保护。'+(run===2?'同组循环保留站位，T 换组。':run===3?'击杀回复 25 HP，清完两侧换组。':p.noGuide?'无提示清点，B 重练，T 换组。':'清完本侧换边，B 重练，T 换组。'));
    }
    $('tracers').disabled=p.leanMode;
    $('tracers').closest('label').classList.toggle('inactive',p.leanMode);
    put('practiceLabel',modeName(this.match));
    this.display.fx.setLean(p.leanMode);
    document.body.classList.toggle('leanMode',p.leanMode);
    for(const k of ['sensitivity','volume','cross','crossY','quality','msaa','fpsCap','viewMode'])$(k).value=p[k];
    $('sensNumber').value=p.sensitivity.toFixed(2);
    for(const k of ['scope1','scope2'])$(k).value=p[k].toFixed(3);
    put('scopeValues','一档 '+p.scope1.toFixed(3)+' · 二档 '+p.scope2.toFixed(3));
    if(!this.match.exercise)this.match.setInfinite(p.infinite);
    if(this.match.ended)this.drawReview(this.match);
    put('volText',Math.round(p.volume*100)+'%');
    $('soundBtn').querySelector('use').setAttribute('href',p.volume?'#sound':'#muted');
    $('soundBtn').title=getHint(p);$('soundBtn').setAttribute('aria-label',getHint(p));
    put('allies',p.practice===10?2:1);put('versusCount',this.match.exercise?.kind==='mixed'?'?':special===1?'1–3':this.match.count);see('scopeHint',this.match.primary==='awp');
    for(const key of ['count','primary','secondary'])for(const b of document.querySelectorAll('[data-'+key+']')){
      const on=b.dataset[key]===String(key==='count'&&this.match.exercise?.kind==='mixed'?p.count:this.match[key]);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    }
    for(const b of $('difficulty').children){
      const on=Number(b.dataset.level)===p.level;
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    }
    for(const [i,c] of [...$('colors').children].entries()){
      c.classList.toggle('on',i===p.color);c.setAttribute('aria-pressed',String(i===p.color));
    }
    const s=document.documentElement.style;s.setProperty('--cross',palette[p.color]);
    const shape=crossShape(p);
    put('armX',shape.x);put('armY',shape.y);
    s.setProperty('--length',shape.x+'px');s.setProperty('--vertical',shape.y+'px');
    s.setProperty('--gap',shape.gap+'px');s.setProperty('--weight',shape.weight+'px');
    see('stop',p.coach);see('fpsValue',p.fps);
    this.sound.setVolume(p.volume);
    const d=this.display;
    if(d.quality!==p.quality||d.msaa!==p.msaa)d.setQuality(p.quality,p.msaa);
    if(!window.akMetal){
      for(const opt of $('msaa').options)opt.disabled=+opt.value>0&&!d.supported.includes(+opt.value);
      $('msaa').value=d.samples;
    }
    this.best();this.front.update(this.match,p);save(p);
  }
  screen(mode){
    this.mode=mode;this.reviewing=false;see('replayBar',false);see('openPlan',mode==='menu');see('openLab',mode==='menu');
    document.body.dataset.mode=mode;
    const front=mode==='menu'||mode==='paused';
    see('boot',false);see('front',front);see('hud',!front);
    see('pauseTitle',mode==='paused');see('pauseButtons',mode==='paused');see('homeTitle',mode==='menu');
    this.front.show(front);
    if(front){
      if(mode==='paused'&&this.match.practice===5){
        this.prefs.placementCount=this.match.count;
        this.refresh();
      }
      this.tab(false);
      put('startText',mode==='menu'?'开始训练':keepReview(this.match)?'继续复盘':this.match.ended?'下一回合':'继续训练');
      if(mode==='paused'){
        const g=this.match;
        put('pauseData',g.plan?planLabel(g.plan)+' · 换模式退出计划':g.practice===5?'站桩定位  ·  '+progress(g)+'  ·  '+clockText(g.clock):g.ballMode?modeName(g)+' · 命中 '+g.stats.hits+' · '+ballPoints(g)+' 分':g.exercise?seriesLabel(g)+' · 换模式退出挑战':g.duelType===2?seriesLabel(g):g.practice===2?'往返预瞄  ·  已清 '+g.drill.rounds.length+' / '+g.drill.total:g.loopFlash?'连续回拉  ·  '+g.loopResults.length+' / 5':'第 '+(g.session.rounds+(g.ended?0:1))+' 回合　·　击杀 '+g.stats.kills+' / '+g.count+'　·　'+clockText(g.clock));
      }
      this.best();
    }
  }
  tab(on){
    this.openTab=on;see('stats',on);
    if(on)this.updateStats();
  }
  updateStats(){
    const m=this.match,rows=statRows(m);
    const html=rows.map(([l,n])=>'<span><b>'+n+'</b>'+l+'</span>').join('');
    if(this.statHtml!==html){this.statHtml=html;$('sessionData').innerHTML=html}
    put('sessionLegend',m.practice===5?'每分钟击杀按本轮用时折算，爆头率按爆头击杀数计算。':m.run===3?runHelp(3,m.ballMode):m.ballMode?'命中 +100 分，失误 −25 分。'+(m.ballStop?'移动后地速回到稳定区即可得分，保持停稳可连续点击。':'每分钟命中数按本局已用时间折算。'):this.defaultLegend);
    put('statDifficulty',m.duelType===2?'极限生存  /  '+survivalName(m.stats.kills):m.exercise?.kind==='mixed'?'综合实战 · '+difficulties[m.level].name:m.practice===5?'站桩定位  /  '+m.count+' 人':m.ballMode?modeName(m)+(m.run===3?'  /  不限时':'  /  30 秒'):m.practice===2?difficulties[m.level].name+' · 预瞄  /  自由清点':m.loopFlash?'连续回拉  /  每组五闪':difficulties[m.level].name+'　/　'+(m.practice===10?2:1)+' V '+m.count+'　/　'+(m.practice===3?transferNames[m.transferGun]:guns[m.primary].name));
  }
  round(){
    const g=this.match;
    // Pointer capture can expose the HUD before the first new frame.
    this.hadDrill=false;
    see('drillHint',false);see('blind',false);see('fireOrb',false);
    this.pierced=false;see('pierce',false);see('pierceDetail',false);see('analysis',false);see('wallResult',false);
    this.record=false;this.hitAt=this.hurtAt=this.feedbackAt=-100;
    $('feed').replaceChildren();
    if($('enemies').childElementCount!==g.count)$('enemies').innerHTML=Array.from({length:g.count},()=>'<span class="botMark">'+svg('bot')+'</span>').join('');
    see('enemies',g.exercise?.kind!=='mixed'&&g.duelType!==2&&!g.ballMode&&!g.advanced&&!g.loopFlash&&g.practice!==2&&g.practice!==5);
    see('placementScore',g.practice===5);this.rangeTick=-1;
    put('knifeReturn','1　切回 '+guns[g.primary].name);
    this.activeWeapon=null;see('scope',false);
    for(const [i,a] of [...$('enemies').children].entries())a.classList.toggle('lost',g.bots[i].hp<=0);
    put('rndLabel',seriesLabel(g)||'第 '+String(g.session.rounds+1).padStart(2,'0')+' 回合');
    put('levelLabel',g.duelType===2||g.practice===5||g.ballMode||g.loopFlash?modeName(g):difficulties[g.level].name+' · '+modeName(g));
    $('stop').classList.toggle('stopDrill',g.practice===1);
    this.lastSpeed=null;this.hp=-1;this.mag=-1;this.reserve=-1;
    this.routeView=null;see('routeCard',g.practice===2&&!g.noGuide);
    $('hud').classList.toggle('balls',!!g.ballMode);
    see('ballHud',g.ballMode);see('ballBar',g.ballMode&&g.run!==3);
    put('ballCaption',g.run===3?'最高连中':'最高分');
    $('game').setAttribute('aria-label',g.ballMode?modeName(g)+(g.ballStop?'，开放地板蓝球':'，开阔靶场蓝球'):'01 号仓库，第一人称急停对枪训练');
    this.ballView=null;
    if(g.ballMode)$('aimPoint').style.translate='';
    $('hud').classList.toggle('loop',!!g.loopFlash);
    see('end',false);see('aimPoint',true);see('flashTip',false);
  }
  drawReview(m){
    const tip=m.ballMode?null:coachTip(m);
    see('focusTip',tip);put('focusTip',tip?'下次 · '+tip:'');
    const notes=resultNotes(m);
    see('duelResult',notes.length);put('duelResult',notes.join('\n'));
    if(m.drill?.fault){
      see('focusTip',false);
      $('duelResult').replaceChildren(...notes.map(s=>{
        const row=document.createElement('div');row.textContent=s;
        if(s.startsWith('下次'))row.className='focusLine';
        return row;
      }));
    }
    const r=m.ghostPage?m.ghost:m.flick?.path?{flick:m.flick}:m.summary,enabled=!!(r&&(r.ghost||r.flick||this.prefs.review));
    see('analysis',enabled);
    const last=m.lastBrake;
    see('brakeResult',this.prefs.coach&&(last?.offset!=null||!!last?.stopError));
    if(last?.offset!=null||last?.stopError){
      put('brakeResult','末次'+shotTip(last));
      $('brakeResult').style.color='#'+shotColor(last).toString(16);
    }
    see('wallResult',this.prefs.marker&&!!m.pierce);
    if(m.pierce)put('wallResult','末次穿射 · '+pierceTip(m.pierce));
    if(!enabled)return;
    const ctx=$('plot').getContext('2d');
    const color=n=>'#'+n.toString(16).padStart(6,'0');
    ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,220,220);
    plotReview(r,220,(x,y,u,v,w,c)=>{
      ctx.strokeStyle=color(c);ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    },(x,y,w,c)=>{ctx.fillStyle=color(c);ctx.fillRect(x-w/2,y-w/2,w,w)});
    $('plotKey').classList.toggle('split',!!r.cut);
    $('plotKey').replaceChildren(...reviewText(r).map((s,i)=>{
      const row=document.createElement('div');row.style.color=color(reviewColor(r,i));row.textContent=s;return row;
    }));
  }
  event(type,a,b,c,d,passes,detail){
    const m=this.match;
    switch(type){
      case 'reset':this.round();break;
      case 'placementCount':
        this.prefs.placementCount=a;this.rangeTick=-1;
        save(this.prefs);break;
      case 'review':this.drawReview(m);break;
      case 'equip':this.feedbackAt=-6;break;
      case 'accuracy':
        if(a.stopError||a.offset!=null||a.recover||a.moved||!a.ok||a.bullet>1){
          this.feedbackAt=m.clock;
          put('feedback',shotTip(a));$('feedback').style.color='#'+shotColor(a).toString(16);
        }
        break;
      case 'hit':
        if(detail?.secondary)break;
        if(!a.id){
          this.hitAt=m.clock;
          this.isKill=b.hp<=0;
          this.pierced=passes>0;
          if(this.pierced){put('pierce','穿射 · '+d);put('pierceDetail',pierceTip(detail))}
          $('confirm').style.color=c==='head'?'#ffd248':this.isKill?'#ff7252':'#fff';
        }else{this.hurtAt=m.clock;this.hitAngle=angle(m.player,a)}
        break;
      case 'kill':{
        if((m.run===3||m.duelType===2)&&!m.retrying)put('rndLabel',seriesLabel(m));
        if(b.id&&!b.friend&&m.duelType!==2&&m.practice!==5)$('enemies').children[b.id-1].classList.add('lost');
        if(this.prefs.minimal)break;
        const item=document.createElement('div');
        item.className='kill'+(!b.id||b.friend?' died':'');
        const name=x=>x.friend?'<b>ACE</b>':x.id?'<em>'+x.name+'</em>':'<b>你</b>';
        item.innerHTML=name(a)+svg(c==='knife'?'blade':a.weapon,'ak')+(d>0?'<span class="pierceTag">穿射</span>':'')+(c==='head'?svg('hs','hs'):'')+name(b);
        $('feed').appendChild(item);item.addEventListener('animationend',()=>item.remove());
        if($('feed').childElementCount>FEED_LIMIT)$('feed').firstElementChild.remove();
        break;
      }
      case 'end':{
        const p=this.prefs;
        if(m.ballMode&&saveBallScore(m,p)){this.record=true;save(p)}
        if(m.win&&m.ranked&&(!p.best[m.recordIndex]||m.scoredSeconds<p.best[m.recordIndex])){p.best[m.recordIndex]=m.scoredSeconds;this.record=true;save(p)}
        const s=m.stats;
        see('progress',autoAdvance(m,p));put('nextLabel',endNote(m,p,this.record));
        see('end',true);see('aimPoint',false);this.drawReview(m);
        put('result',resultTitle(m));
        $('result').style.color=a?'#97cdff':'#fff';put('resultTime',m.ballMode?ballPoints(m)+' 分':m.run===3&&!m.retrying?(m.priorKills+s.kills)+' 杀':m.scoredSeconds.toFixed(m.practice>=3?3:2)+' s');
        $('resultStats').innerHTML=m.practice===1?'击杀 <b>'+s.kills+'</b> 伤害 <b>'+s.dmg+'</b> 急停成功 <b>'+s.braked+'/'+s.moving+'</b>':m.practice===5?placementResult(m):m.ballMode?'命中 <b>'+s.hits+'/'+s.shots+'</b> 命中率 <b>'+ratio(s.hits,s.shots)+'</b> 每分钟 <b>'+pace(m)+'</b>':m.loopFlash?loopScore(m):m.drill?.single?'本侧重练 · 不计战绩':m.practice===2?'清点 <b>'+m.drill.rounds.length+'/'+m.drill.total+'</b> 击杀 <b>'+s.kills+'</b> 命中率 <b>'+ratio(s.hits,s.shots)+'</b>':'击杀 <b>'+s.kills+(m.duelType===2?'':'/'+m.count)+'</b> 爆头 <b>'+s.hs+'</b> 停稳率 <b>'+ratio(s.good,s.first)+'</b>';
        break;
      }
    }
  }
  routeFrame(g,cv){
    const d=g.drill,p=g.player,key=trailKey(d),v=this.routeView??={};
    const base=this.trailCanvas??=document.createElement('canvas');
    const dirty=v.trail!==key||v.turn!==d.turn||base.width!==cv.width||base.height!==cv.height;
    // Shots and changeovers can share a tick. Do not key the map by time.
    if(!dirty&&v.x===p.x&&v.z===p.z&&v.yaw===p.yaw&&v.left===d.left&&v.leg===d.leg&&
       v.exit===d.exit&&v.cleared===d.rounds.length&&v.total===d.total&&v.single===d.single&&
       v.death===g.death&&v.win===g.win&&v.end===g.ended)return;
    v.x=p.x;v.z=p.z;v.yaw=p.yaw;v.left=d.left;v.leg=d.leg;v.exit=d.exit;
    v.cleared=d.rounds.length;v.total=d.total;v.single=d.single;
    v.death=g.death;v.win=g.win;v.end=g.ended;
    put('routeLabel',routeLabel(d));put('routeGuide',routeGuide(g));
    const ctx=cv.getContext('2d');
    const stroke=c=>(x,y,u,v,w,col)=>{
      c.strokeStyle='#'+col.toString(16);c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    if(dirty){
      if(base.width!==cv.width)base.width=cv.width;
      if(base.height!==cv.height)base.height=cv.height;
      const bg=base.getContext('2d');
      bg.setTransform(2,0,0,2,0,0);bg.clearRect(0,0,152,184);bg.lineCap='round';
      plotTrail(d,stroke(bg));
      v.trail=key;v.turn=d.turn;
    }
    ctx.resetTransform();ctx.clearRect(0,0,cv.width,cv.height);ctx.drawImage(base,0,0);
    ctx.setTransform(2,0,0,2,0,0);ctx.lineCap='round';
    plotMarkers(g,stroke(ctx),(x,y,r,c)=>{ctx.fillStyle='#'+c.toString(16);ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()});
  }
  flashFrame(g,s){
    const d=g.duel,flight=d?.phase==='flight'&&!g.ended;
    const active=needsDrillHUD(g);
    if(!active&&!this.hadDrill)return;
    this.hadDrill=active;
    const veil=$('blind'),canvas=$('fireOrb');
    const alpha=d&&!g.ended?flashOpacity(d,g.clock):0;
    show(veil,alpha>0);
    if(alpha>0){style(veil,'opacity',String(alpha));veil.classList.toggle('dim',s.dimFlash)}
    const hint=g.exercise?.kind==='mixed'||g.exercise?.variant?.test?'':practiceHint(g)||drillHint(g);
    see('drillHint',hint);if(hint)put('drillHint',hint);
    const gate=gateVisible(g);
    show(canvas,flight||gate);
    if(!flight&&!gate)return;
    const w=innerWidth,h=innerHeight;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    const c=canvas.getContext('2d');c.clearRect(0,0,w,h);
    const ink=col=>'#'+col.toString(16).padStart(6,'0');
    const paint=gate?paintGate:paintOrb;
    paint(g,this.display.fx.world,w,h,(x,y,u,v,r,col,a)=>{
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=r;c.lineCap='round';
      c.strokeStyle=ink(col);c.globalAlpha=a;c.stroke();
    },(x,y,r,col,a)=>{
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=ink(col);c.globalAlpha=a;c.fill();
    });
  }
  velocity(g,el){
    const p=g.player;
    const raw=speed(p),v=Math.round(raw),ready=readyToAim(p);
    const drill=g.practice===1?stopIndicator(g,ready):null;
    const state=g.ballMode?ballStance(g):drill?.label||stanceLabel(p);
    const max=topSpeed(p);
    if(v!==this.lastSpeed||state!==this.lastState||max!==this.lastMax){
      if(max!==this.lastMax){
        this.lastMax=max;
        el.speedBase.querySelector('i').style.left=100*speedLimit(p)/max+'%';
      }
      this.lastSpeed=v;this.lastState=state;
      text(el.v,v);text(el.speedState,state);
      el.speedBar.style.transform='scaleX('+Math.min(1,raw/max)+')';
      el.stop.style.setProperty('--speed',g.ballMode?(state==='可点击'?'#86efbc':'#b9dcff'):drill?'#'+drill.color.toString(16):ready?'var(--good)':'var(--bad)');
    }
    el.keyA.classList.toggle('on',g.input.s<0);el.keyD.classList.toggle('on',g.input.s>0);
    if(g.ballMode){
      el.keyW.classList.toggle('on',g.input.f>0);el.keyS.classList.toggle('on',g.input.f<0);
    }
  }
  roundTimer(g,el,seconds){
    show(el.ready,g.freeze>0);show(el.timer,!g.freeze);
    if(g.freeze>0){
      text(el.seconds,Math.ceil(g.freeze/1000));
      el.meter.style.transform='scaleX('+g.freeze/(g.freezeMax||3000)+')';
    }else text(el.timer,clockText(seconds));
  }
  render(){
    const g=this.match,el=this.els,p=g.player,now=g.clock+g.after;
    const s=this.prefs;
    see('planClock',g.plan);if(g.plan)put('planClock',planLabel(g.plan));
    if(g.ballMode){
      const v=ballValues(g,s,this.ballView);
      if(v!==this.ballView){
        this.ballView=v;
        text(el.ballRate,v.rate);text(el.ballHits,v.hits);text(el.ballShots,v.shots);
        text(el.ballScore,v.score);text(el.ballHigh,v.high||'—');text(el.ballAccuracy,v.accuracy);
        el.accuracyBar.style.transform='scaleX('+v.ratio+')';
        el.recordBar.style.transform='scaleX('+v.progress+')';
        el.ballBar.style.transform='scaleX('+v.remaining+')';
        if(this.openTab)this.updateStats();
      }
      this.roundTimer(g,el,v.time);
      const moving=showBallMotion(g,s);
      show(el.stop,!!moving);show(el.feedback,false);show(el.airGuide,false);
      if(moving)this.velocity(g,el);
      const tip=ballTip(g);
      text(el.ballHint,tip);show(el.ballHint,!!tip);
      el.ballHint.classList.toggle('higher',!!moving);
      el.ballHint.classList.toggle('miss',!!tip&&tip===p.balls.message);
      if(g.ended){
        show(el.progress,autoAdvance(g,s));
        el.progress.style.transform='scaleX('+clamp(1-g.after/delay(g),0,1)+')';
        text(el.nextLabel,endNote(g,s,this.record));
      }
      return;
    }
    const tape=g.tape;
    if(this.reviewing!==tape.playing){
      this.reviewing=tape.playing;see('replayBar',this.reviewing);see('hud',!this.reviewing);
      if(this.reviewing){put('replayKeys',replayKeys(g));put('replayLead',tape.lead)}
    }
    if(tape.playing){
      put('replayView',tape.label);el.replayView.style.color=tape.id?'#ff8181':'#69baff';
      el.replayBar.classList.toggle('zoomed',!!tape.view.camera.zoom);
      el.replayFill.style.transform='scaleX('+tape.fraction+')';
      el.cue.style.left=100*tape.mark/tape.duration+'%';
      put('cueMap',tape.legend);put('cueNote',tape.event+'  /  '+tape.tip);
      // Coach lines are only visible on a held frame. Keep the full-size
      // canvas out of playback, then redraw it at the current viewport.
      show(el.guideOverlay,!!tape.paused);
      if(!tape.paused)return;
      const cv=el.guideOverlay,w=innerWidth,h=innerHeight;
      if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
      const c=cv.getContext('2d');c.clearRect(0,0,w,h);
      paintCoach(g,this.display.fx.world,w,h,(x,y,u,v,r,col,opacity=1)=>{
        c.globalAlpha=opacity;
        c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=r;
        c.strokeStyle='#'+col.toString(16).padStart(6,'0');c.stroke();
      });
      return;
    }
    const route=g.practice===2&&(!g.noGuide||g.ended);see('routeCard',route);
    if(route)this.routeFrame(g,el.coursePlot);
    this.flashFrame(g,s);
    if(this.openTab&&Math.floor(now*10)!==this.statAt){this.statAt=Math.floor(now*10);this.updateStats()}
    if(g.practice===5){
      const tick=Math.floor(g.clock*10);
      if(this.rangeTick!==tick||this.rangeKills!==g.stats.kills){
        this.rangeTick=tick;this.rangeKills=g.stats.kills;put('placementScore',placementLine(g));
      }
    }
    this.roundTimer(g,el,g.practice===4?g.scoredSeconds:g.clock);
    if(this.hp!==p.hp){
      this.hp=p.hp;text(el.health,p.hp);el.med.parentElement.classList.toggle('low',p.hp<=30);
      el.hpBar.style.transform='scaleX('+p.hp/100+')';
    }
    const knife=p.weapon==='knife',gun=guns[p.weapon];
    const scoped=!!p.zoom&&!g.ended;
    show(el.scope,scoped);
    if(scoped){
      const blur=scopeBlur(p);
      if(blur!==this.scopeBlur){this.scopeBlur=blur;el.scope.style.setProperty('--soft',blur)}
    }
    show(el.aimPoint,!g.ended&&p.weapon!=='awp');
    if(this.activeWeapon!==p.weapon){
      this.activeWeapon=p.weapon;this.mag=-1;
      if(!knife){
        el.magTrack.style.setProperty('--roundWidth',(100/gun.size)+'%');
        text(el.gunLabel,gun.name);el.weapon.querySelector('use').setAttribute('href','#'+p.weapon)
      }
    }
    if(this.knife!==knife){
      this.knife=knife;
      show(el.knifePanel,knife);
      show(el.weapon,!knife);show(el.count,!knife);show(el.magTrack,!knife);
    }
    if(!knife&&(this.mag!==p.mag||this.reserve!==p.reserve||this.infinite!==p.infinite)){
      this.infinite=p.infinite;this.mag=p.mag;this.reserve=p.reserve;
      text(el.ammo,p.mag);text(el.storage,p.infinite?'∞':p.reserve);
      el.count.classList.toggle('unlimited',p.infinite);
      show(el.count.querySelector('em'),!p.infinite);
      el.count.parentElement.classList.toggle('low',p.mag<=Math.ceil(gun.size*.2));
      el.bullets.style.transform='scaleX('+p.mag/gun.size+')';
      [...el.count.querySelectorAll('u')].forEach((u,i)=>u.classList.toggle('spent',i>=p.reserve));
    }
    const bolt=g.ended?-1:boltProgress(p);
    show(el.boltTrack,bolt>=0);
    if(bolt>=0)el.boltBar.style.transform='scaleX('+bolt+')';
    const turn=s.airCoach&&!g.ended&&turnTip(p);
    const coach=s.coach&&!knife;
    show(el.stop,coach||!!turn);show(el.airGuide,!!turn);
    if(turn)text(el.airGuide,turn);
    show(el.feedback,coach&&now<this.feedbackAt+.89);
    if(coach||turn){
      this.velocity(g,el);
      const alpha=clamp((.89-now+this.feedbackAt)*5,0,1);
      style(el.feedback,'opacity',String(alpha));
    }
    const hurt=clamp((.48-now+this.hurtAt)*2.95,0,1);
    if(hurt>0)el.hurtAngle.style.transform='rotate('+wrap(this.hitAngle-p.yaw)+'rad)';
    style(el.damageEdge,'opacity',String(hurt*.91));style(el.hurtAngle,'opacity',String(hurt));
    const ht=now-this.hitAt;
    const wallbang=s.marker&&this.pierced&&ht>=0&&ht<.60&&!g.ended;
    show(el.pierce,!!wallbang);show(el.pierceDetail,!!wallbang);
    if(wallbang)for(const e of [el.pierce,el.pierceDetail])style(e,'opacity',String(clamp((.60-ht)*6,0,1)));
    style(el.confirm,'opacity',s.marker&&!g.ended&&ht>=0?String(clamp(((this.isKill?.229:.141)-ht)*12,0,1)):'0');
    if(ht<.29)el.confirm.style.transform='rotate(45deg) scale('+(1+clamp(1-ht*7,0,1)*.34)+')';
    if(s.follow&&!knife&&p.weapon!=='awp'){
      const [x,y]=sight(p,aimScale(innerWidth,innerHeight,s.viewMode));
      // Stretch the follow offset, keeping both arms in display pixels.
      const at=Math.round(x*horizontalScale(s.viewMode))+'px '+Math.round(y)+'px';
      style(el.aimPoint,'translate',at);
      style(el.confirm,'translate',at);
    }else{
      style(el.aimPoint,'translate','');style(el.confirm,'translate','');
    }
    show(el.reloading,p.reload>0&&!g.ended);
    if(p.reload>0)el.rBar.style.transform='scaleX('+(1-p.reload/gun.reload)+')';
    if(g.ended){
      const rest=clamp(1-g.after/delay(g),0,1);
      show(el.progress,autoAdvance(g,s));el.progress.style.transform='scaleX('+rest+')';
      text(el.nextLabel,endNote(g,s,this.record));
    }
  }
}
