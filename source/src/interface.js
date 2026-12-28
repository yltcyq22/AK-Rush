import {bindDiary} from './diary.js';
import {bindProfiles} from './profiles.js';
import {practiceNames,practiceInfo,practiceHint} from './practice.js';
import {DODGE_ANGLE,paintOrb,flashOpacity,drillHint} from './flash.js';
import {bindShots} from './shotFiles.js';
import {clamp,angle,wrap,MAX,cover} from './arena.js';
import {resultNotes,resultTitle,roundDelay,turnTip,statRows,modeName,recordCount,shotTip,shotColor,pierceTip,plotReview,reviewText,reviewColor,endNote} from './training.js';
import {boltProgress,centerRatio,speed,speedLimit,readyToAim,scopeBlur,stanceLabel,sight,guns,DEFAULT_RECOIL} from './physics.js';
import {difficulties} from './match.js';
import {aimScale,horizontalScale,crossShape} from './view.js';
export const $=id=>document.getElementById(id);
export const winHost=location.protocol==='file:'&&window.akWindows;
const text=(el,s)=>{s=String(s);if(el.textContent!==s)el.textContent=s};
const put=(id,s)=>text($(id),s);
const show=(el,b)=>{if(el.hidden===b)el.hidden=!b}
export const see=(id,b)=>show($(id),!!b);
const fmt=(n,d=2)=>('0000'+n).slice(-d);
export const clockText=s=>fmt(Math.floor(s/60))+':'+fmt(Math.floor(s)%60)+'.'+Math.floor(s*10)%10;
const ratio=(v,t)=>t?Math.round(v/t*100)+'%':'—';
const svg=(id,cls='')=>'<svg class="ic '+cls+'"><use href="#'+id+'"/></svg>';
const palette=['#78ff79','#72f5ff','#fff','#ffe345','#ff699c'];
const options=['advancedFlash','stopBurst','frameGraph','inputMeter','dimFlash','rawInput','airCoach','wheelJump','headOnly','leanMode','review','infinite','tracers','linkCross','coach','autoNext','leftHand','follow','marker','fps'];
const inputLabels={ready:'绕过系统鼠标加速',raw:'上次训练已使用原始输入',system:'使用系统鼠标输入',fallback:'暂不可用，已切回系统输入',unknown:'浏览器未确认原始输入'};
export const defaults={advancedFlash:false,stopBurst:false,prep:3,dpi:800,frameGraph:false,practice:0,lastPractice:1,flashMode:false,flashSide:1,flashRandom:false,dimFlash:false,inputMeter:false,rawInput:true,scope1:1,scope2:1,airCoach:true,wheelJump:false,behavior:0,headOnly:false,leanMode:false,review:true,count:5,primary:'ak',infinite:true,recoil:DEFAULT_RECOIL,tracers:true,viewMode:1,sensitivity:1.20,volume:.52,msaa:4,quality:window.akMetal?2:1,fpsCap:360,cross:5,crossY:5,crossBase:5,linkCross:true,color:0,level:1,coach:true,autoNext:true,marker:true,leftHand:false,follow:false,fps:true};
const key='akRush.warehouse.01';
export function load(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
  return normalized(saved);
}
function normalized(saved){
  const prefs={...defaults};
  for(const k in defaults)if(typeof saved[k]===typeof defaults[k])prefs[k]=saved[k];
  if(![0,1,2,3].includes(prefs.prep))prefs.prep=3;
  prefs.dpi=clamp(Math.round(prefs.dpi),50,100000);
  if(prefs.flashMode||![0,1,2,3,4].includes(prefs.practice))prefs.practice=0;
  if(![1,2,3,4].includes(prefs.lastPractice))prefs.lastPractice=1;
  prefs.flashSide=prefs.flashSide===-1?-1:1;
  prefs.viewMode=prefs.viewMode===0?0:1;
  prefs.recoil=clamp(Math.round(prefs.recoil*20)/20,.25,1);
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
  if(![0,1,2].includes(prefs.behavior))prefs.behavior=0;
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
    this.els=Object.fromEntries([...document.querySelectorAll('[id]')].map(x=>[x.id,x]));

    const names=['绿','青','白','黄','粉'];
    $('colors').innerHTML=palette.map((c,i)=>'<button style="--c:'+c+'" title="'+names[i]+'色" aria-label="'+names[i]+'色"></button>').join('');
    for(const [idx,b] of [...$('colors').children].entries()){
      b.onclick=()=>{prefs.color=idx;this.refresh()};
    }
    for(const [id,attr,key] of [['drills','drill','flashMode'],['triggers','timing','flashRandom'],['halves','half','flashSide']]){
      for(const b of $(id).children)b.onclick=()=>this.choose(attr==='drill'?'mode':key,attr==='timing'?!!+b.dataset[attr]:+b.dataset[attr]);
    }
    for(const b of $('practiceKinds').children)b.onclick=()=>this.choose('practice',+b.dataset.kind);
    for(const b of $('difficulty').children)b.onclick=()=>this.choose('level',Number(b.dataset.level));
    for(const b of $('loadout').children)b.onclick=()=>this.choose('primary',b.dataset.primary);
    for(const b of $('opponents').children)b.onclick=()=>this.choose('count',Number(b.dataset.count));
    this.closeShots=bindShots(sound);
    $('settingsBtn').onclick=()=>this.settings(true);
    $('dismiss').onclick=$('apply').onclick=()=>this.settings(false);
    $('prefs').addEventListener('click',e=>{if(e.target===$('prefs'))this.settings(false)});
    $('restore').onclick=()=>{
      const {level,count,primary}=prefs;Object.assign(prefs,defaults,{level,count,primary});
      if(this.match.configure(prefs)){this.match.nativeRestart=true;this.match.resetSession();this.match.reset()}
      this.refresh();notice('已恢复默认设置',1100);
    };
    $('sensNumber').oninput=e=>{if(+e.target.value>0){prefs.sensitivity=clamp(+e.target.value,.01,15);$('sensitivity').value=prefs.sensitivity;save(prefs)}};
    $('sensNumber').onchange=e=>{prefs.sensitivity=clamp(+e.target.value||prefs.sensitivity,.01,15);this.refresh()};
    for(const k of ['sensitivity','recoil','volume','cross','crossY','quality','msaa','fpsCap','viewMode'])$(k).oninput=e=>{prefs[k]=Number(e.target.value);if(k==='crossY'&&prefs.linkCross)prefs.cross=prefs.crossY;this.refresh()};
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
    bindDiary();
    $('prep').onchange=()=>{prefs.prep=+$('prep').value;this.match.prep=prefs.prep;
      if(this.match.freeze&&this.mode==='menu')this.match.freeze=this.match.freezeMax=prefs.prep*1000;
      this.refresh()};
    for(const k of ['advancedFlash','stopBurst'])$(k).onchange=()=>{
      if(k==='advancedFlash'?prefs.flashMode:prefs.practice===1)this.choose(k,$(k).checked);
      else{prefs[k]=$(k).checked;this.refresh()}
    };
    $('variant').onclick=()=>$(prefs.flashMode?'advancedFlash':'stopBurst').click();
    this.refreshProfile=bindProfiles(this,defaults,normalized,notice);
    see('limiter',!!(window.akMetal||winHost));
    this.refresh();
  }
  choose(key,x){
    if(x===this.prefs[key])return;
    if(key==='mode'){
      const p=this.prefs;
      if((p.flashMode?1:p.practice?2:0)===x)return;
      p.flashMode=x===1;p.practice=x===2?p.lastPractice:0;
    }else{
      this.prefs[key]=x;
      if(key==='practice')this.prefs.lastPractice=x;
    }
    this.match.nativeRestart=true;this.match.configure(this.prefs);this.match.resetSession();this.match.reset();
    this.refresh();
    if(this.mode==='paused'){
      put('pauseData',guns[this.match.primary].name+'　·　1 V '+this.match.count+'　·　'+difficulties[this.prefs.level].name+'　·　新回合');
      put('startText','开始训练');
    }
  }
  settings(open){
    if(open!==$('prefs').hidden)return;
    if(open){this.focus=document.activeElement;this.refresh()}
    see('prefs',open);$('front').inert=open;
    if(open)$('dismiss').focus({preventScroll:true});else{this.closeShots();save(this.prefs);this.focus?.focus({preventScroll:true})}
  }
  best(){
    const t=this.prefs.best[this.match.recordIndex];
    see('pb',!this.match.advanced&&this.match.practice!==4&&Number(t)>0);
    if(t)text($('pb').querySelector('span'),(this.match.flashMode?'爆后最佳 ':'最佳 ')+Number(t).toFixed(2)+' s');
  }
  // Show the last capture, not a prediction based on the user's preference.
  inputSource(source){
    const el=$('rawState');
    el.dataset.source=source;
    text(el,inputLabels[source]);
  }
  trainingDiagram(kind){
    let svg='<rect x="4" y="8" width="262" height="176" rx="5" fill="#0e1924" stroke="#465665"/>';
    for(let k=1;k<10;k++)svg+='<path d="M'+(5+26*k)+' 9v174" stroke="#1e2c39"/>';
    for(let k=1;k<7;k++)svg+='<path d="M5 '+(8+25*k)+'H265" stroke="#1e2c39"/>';
    const line=(d,c='#ffbc47',extra='')=>svg+='<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="2.5" stroke-linejoin="round" '+extra+'/>';
    const target=(x,y,r=18)=>{
      svg+='<g transform="translate('+x+' '+y+')"><circle r="'+r+'" stroke="#65e4d6" fill="#17363c" stroke-width="2"/><circle r="4" fill="#65e4d6"/></g>';
    };
    if(kind===1){
      line('M25 49H94L155 142H242');
      line('M25 112H244','#8196a6','stroke-dasharray="4 5"');target(136,113,10);
      svg+='<g fill="#f0f4f6" font-size="18" font-weight="bold"><text x="48" y="38">A</text><text x="109" y="57">D</text><text x="153" y="102" font-size="14">100 ms</text></g>';
    }else if(kind===2){
      target(134,99,35);line('M130 153L130 94 121 63 95 40 129 46 190 52 176 37 99 43','#ffbd4d','stroke-dasharray="3 5" stroke-linecap="round"');
      for(let i=0;i<17;i++)svg+='<circle cx="'+(134+Math.sin(i*4)*14)+'" cy="'+(100+Math.sin(i*7)*12)+'" r="2.4" fill="#79e8d5"/>';
    }else if(kind===3){
      line('M40 132L93 48 169 125 224 60','#ffbd4d','stroke-dasharray="5 5"');
      for(const [x,y] of [[40,132],[93,48],[169,125],[224,60]])target(x,y);
    }else{
      line('M135 20V172 M59 96H211','#7c94a7');
      svg+='<circle cx="135" cy="96" r="69" fill="none" stroke="#7c94a7" stroke-width="2"/>';
      line('M38 69H167 M155 61L167 69 155 77');target(194,69,16);
    }
    $('laneMap').innerHTML=svg;
  }
  plotFrames(meter){
    put('frameDetail',meter.detail||'0.1% LOW —');put('costs',meter.costs||'');
    const c=$('frames').getContext('2d');c.clearRect(0,0,480,82);
    c.fillStyle='#ae784b';c.fillRect(0,26,480,1);
    c.lineWidth=2;
    meter.chart((j,a,b,spike)=>{
      c.strokeStyle=spike?'#ff986b':'#74e3af';c.beginPath();c.moveTo(j*4,76-2*a);c.lineTo(j*4+4,76-2*b);c.stroke();
    });
  }
  map(){
    const side=this.prefs.flashSide;
    const x=v=>135+v*9.5,z=v=>96+v*5.42;
    let map='<rect x="13" y="8" width="244" height="176" rx="3" fill="#0e1924" stroke="#536373"/>';
    map+='<rect x="'+(side>0?135:13)+'" y="8" width="122" height="176" fill="#ffbf3c" opacity=".105"/>';
    for(const c of cover){
      const corners=c.corners||[[c.x0,c.z0],[c.x0,c.z1],[c.x1,c.z1],[c.x1,c.z0]];
      map+='<polygon points="'+corners.map(([u,v])=>x(u)+','+z(v)).join(' ')+'" fill="'+(c.x*side>0?'#aebac1':'#364453')+'"/>';
    }
    map+='<path d="M135 8V184" stroke="#e4b457" stroke-width="1.5" stroke-dasharray="4 4"/>';
    map+='<g transform="translate(135 0) scale('+side+' 1)"><path d="M29 43Q49 45 49 67 M77 28Q64 32 64 51 M108 29Q114 40 93 52" fill="none" stroke="#ffb145" stroke-width="2.3" stroke-linecap="round"/>';
    for(const [u,v] of [[49,67],[64,51],[93,52]])map+='<circle cx="'+u+'" cy="'+v+'" r="7.4" fill="#ff851b" opacity=".2"/><circle cx="'+u+'" cy="'+v+'" r="3.6" fill="#ffc053"/>';
    map+='<path d="M61 150V86" stroke="#6ae2ce" stroke-dasharray="4 4"/><path d="M61 132l-7 15 7-3 7 3z" fill="#6ae2ce"/></g>';
    $('laneMap').innerHTML=map;
  }
  refresh(){
    const p=this.prefs;
    this.refreshProfile?.();
    if(this.rawRequested!==p.rawInput){
      this.rawRequested=p.rawInput;
      this.inputSource(p.rawInput?'ready':'system');
    }
    if(p.linkCross)p.crossBase=p.crossY=p.cross;
    for(const k of options)$(k).checked=p[k];
    $('behavior').value=p.behavior;
    const custom=!!p.practice||p.flashMode;
    $('behavior').closest('.setrow').hidden=custom;
    see('countLabel',!custom);see('opponents',!custom);see('drillOpts',p.flashMode);see('briefing',custom);
    see('practiceOpts',!!p.practice);see('framePlot',p.frameGraph);
    put('opponentInfo',p.practice?'目标不还击':'对手持 AK');
    $('prep').value=p.prep;this.match.splitTiming=p.frameGraph;
    const fixed=p.practice===2||p.practice===4||this.match.burst;
    see('variant',p.flashMode||p.practice===1);
    $('variant').setAttribute('aria-pressed',String(p.flashMode?p.advancedFlash:p.stopBurst));
    put('variant',p.flashMode?(p.advancedFlash?'进阶背闪  ·  已开启':'进阶背闪  ·  关闭'):(p.stopBurst?'急停连射  ·  已开启':'急停连射  ·  关闭'));
    document.querySelector('.sidegun').hidden=fixed;
    for(const b of $('loadout').children)b.disabled=fixed&&b.dataset.primary!==this.match.primary;
    for(const b of $('practiceKinds').children){
      const on=+b.dataset.kind===p.practice;
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
    }
    $('difficulty').parentNode.classList.toggle('fixedDrill',!!p.practice&&p.practice<=2);
    if(p.practice){
      this.drawnSide=null;
      put('briefSide','专项训练  /  '+practiceNames[p.practice]);
      put('briefCount',p.practice===2?'30 发':p.practice===3?'4 目标':'1 目标');
      put('briefTitle',['','反向急停首发','控制三段弹道','连续切换目标','横拉跟枪'][p.practice]);
      put('drillRule',this.match.burst?'反向停稳后 100 ms 内开火。保持连射，前六发内停稳命中三枪。':practiceInfo[p.practice]);
      if(this.match.burst)put('briefTitle','急停后连续命中');
      if(p.practice===4){
        const index=this.match.scopeIndex;
        const best=i=>p.best[i]?p.best[i].toFixed(3)+' s':'—';
        put('drillRule','露头开始计时。对手会急停和变向。开镜最佳 '+best(index)+'，盲狙最佳 '+best(index+6)+'。');
      }
      if(this.figure!==p.practice){this.figure=p.practice;this.trainingDiagram(p.practice)}
    }
    for(const [id,attr,key] of [['drills','drill','flashMode'],['triggers','timing','flashRandom'],['halves','half','flashSide']]){
      for(const b of $(id).children){
        const on=+b.dataset[attr]===(attr==='drill'?(p.flashMode?1:p.practice?2:0):+p[key]);
        b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
      }
    }
    if(p.flashMode){
      this.figure=0;put('briefTitle',p.advancedFlash?'辨别真假闪':'背闪后回拉击杀');put('briefCount',p.advancedFlash?'随机组合':'1 V 1');
      if(this.drawnSide!==p.flashSide){this.drawnSide=p.flashSide;this.map()}
      put('briefSide',(p.flashSide>0?'右':'左')+'半区  /  三个出口');
      put('drillRule',(p.flashRandom?'准备结束后随机出闪。':'拉进走廊后随机出闪。')+(p.advancedFlash?'真闪需转开 70°，另有假闪、干拉、延迟和不同出口连续两闪。':'视线与爆点相差 '+DODGE_ANGLE+'° 即可背闪，角度越大，余闪越弱。'));
    }
    $('tracers').disabled=p.leanMode;
    $('tracers').closest('label').classList.toggle('inactive',p.leanMode);
    put('practiceLabel',modeName(this.match));
    this.display.fx.setLean(p.leanMode);
    document.body.classList.toggle('leanMode',p.leanMode);
    for(const k of ['sensitivity','recoil','volume','cross','crossY','quality','msaa','fpsCap','viewMode'])$(k).value=p[k];
    $('sensNumber').value=p.sensitivity.toFixed(2);
    for(const k of ['scope1','scope2'])$(k).value=p[k].toFixed(3);
    put('scopeValues','一档 '+p.scope1.toFixed(3)+' · 二档 '+p.scope2.toFixed(3));
    put('recoilText',p.recoil.toFixed(2)+'×');
    this.match.setRecoil(p.recoil);
    this.match.setInfinite(p.infinite);
    if(this.match.ended)this.drawReview(this.match);
    put('volText',Math.round(p.volume*100)+'%');
    $('soundBtn').querySelector('use').setAttribute('href',p.volume?'#sound':'#muted');
    $('soundBtn').title=getHint(p);$('soundBtn').setAttribute('aria-label',getHint(p));
    put('versusCount',this.match.advanced?1:this.match.count);see('scopeHint',this.match.primary==='awp');
    for(const key of ['count','primary'])for(const b of document.querySelectorAll('[data-'+key+']')){
      const on=b.dataset[key]===String(this.match[key]);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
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
    this.best();save(p);
  }
  screen(mode){
    this.mode=mode;
    document.body.dataset.mode=mode;
    const front=mode==='menu'||mode==='paused';
    see('boot',false);see('front',front);see('hud',!front);
    see('pauseTitle',mode==='paused');see('pauseButtons',mode==='paused');see('homeTitle',mode==='menu');
    if(front){
      this.tab(false);
      put('startText',mode==='menu'?'开始训练':this.match.ended?'下一回合':'继续训练');
      if(mode==='paused'){
        const g=this.match;
        put('pauseData','第 '+(g.session.rounds+(g.ended?0:1))+' 回合　·　击杀 '+g.stats.kills+' / '+g.count+'　·　'+clockText(g.clock));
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
    put('statDifficulty',difficulties[m.level].name+'　/　1 V '+m.count+'　/　'+guns[m.primary].name);
  }
  round(){
    const g=this.match;
    this.hitAt=this.hurtAt=this.feedbackAt=-6;
    this.pierced=false;see('pierce',false);see('pierceDetail',false);see('analysis',false);see('wallResult',false);
    this.record=false;this.hitAt=this.hurtAt=this.feedbackAt=-100;
    $('feed').replaceChildren();
    if($('enemies').childElementCount!==g.count)$('enemies').innerHTML=Array.from({length:g.count},()=>'<span class="botMark">'+svg('bot')+'</span>').join('');
    see('enemies',!g.advanced);
    put('knifeReturn','1　切回 '+guns[g.primary].name);
    this.activeWeapon=null;see('scope',false);
    for(const [i,a] of [...$('enemies').children].entries())a.classList.toggle('lost',g.bots[i].hp<=0);
    put('rndLabel','第 '+String(g.session.rounds+1).padStart(2,'0')+' 回合');
    put('levelLabel',difficulties[g.level].name+' · '+modeName(g));
    this.lastSpeed=null;this.hp=-1;this.mag=-1;this.reserve=-1;
    see('end',false);see('aimPoint',true);see('flashTip',false);
  }
  drawReview(m){
    const notes=resultNotes(m);
    see('duelResult',notes.length);put('duelResult',notes.join('\n'));
    const r=m.flick?.path?{flick:m.flick}:m.summary,enabled=!!(r&&(r.flick||this.prefs.review));
    see('analysis',enabled);
    const last=m.lastBrake;
    see('brakeResult',this.prefs.coach&&last?.offset!=null);
    if(last?.offset!=null){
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
      case 'review':this.drawReview(m);break;
      case 'equip':this.feedbackAt=-6;break;
      case 'accuracy':
        if(a.offset!=null||a.recover||a.moved||!a.ok||a.bullet>1){
          this.feedbackAt=m.clock;
          put('feedback',shotTip(a));$('feedback').style.color='#'+shotColor(a).toString(16);
        }
        break;
      case 'hit':
        if(!a.id){
          this.hitAt=m.clock;
          this.isKill=b.hp<=0;
          this.pierced=passes>0;
          if(this.pierced){put('pierce','穿射 · '+d);put('pierceDetail',pierceTip(detail))}
          $('confirm').style.color=c==='head'?'#ffd248':this.isKill?'#ff7252':'#fff';
        }else{this.hurtAt=m.clock;this.hitAngle=angle(m.player,a)}
        break;
      case 'kill':{
        if(b.id)$('enemies').children[b.id-1].classList.add('lost');
        const item=document.createElement('div');
        item.className='kill'+(!b.id?' died':'');
        const name=x=>x.id?'<em>'+x.name+'</em>':'<b>你</b>';
        item.innerHTML=name(a)+svg(c==='knife'?'blade':a.weapon,'ak')+(d>0?'<span class="pierceTag">穿射</span>':'')+(c==='head'?svg('hs','hs'):'')+name(b);
        $('feed').appendChild(item);item.addEventListener('animationend',()=>item.remove());
        if($('feed').childElementCount>5)$('feed').firstElementChild.remove();
        break;
      }
      case 'end':{
        const p=this.prefs;
        if(m.win&&m.ranked&&(!p.best[m.recordIndex]||m.scoredSeconds<p.best[m.recordIndex])){p.best[m.recordIndex]=m.scoredSeconds;this.record=true;save(p)}
        const s=m.stats;
        see('end',true);see('aimPoint',false);this.drawReview(m);
        put('result',resultTitle(m));
        $('result').style.color=a?'var(--gold)':'#fff';put('resultTime',m.scoredSeconds.toFixed(m.practice===4?3:2)+' s');
        $('resultStats').innerHTML=m.practice===2?'弹数 <b>'+s.shots+'</b> 命中 <b>'+s.hits+'</b> 停稳率 <b>'+ratio(s.good,s.first)+'</b>':'击杀 <b>'+s.kills+'/'+m.count+'</b> 爆头 <b>'+s.hs+'</b> 停稳率 <b>'+ratio(s.good,s.first)+'</b>';
        break;
      }
    }
  }
  flashFrame(g,s){
    const d=g.duel,flight=d?.phase==='flight'&&!g.ended;
    const active=d||g.drill||g.retrying||g.checkpoint;
    if(!active&&!this.hadDrill&&!g.stopFeedback)return;
    this.hadDrill=!!active;
    const veil=$('blind'),canvas=$('fireOrb');
    const alpha=d&&!g.ended?flashOpacity(d,g.clock):0;
    show(veil,alpha>0);
    if(alpha>0){style(veil,'opacity',String(alpha));veil.classList.toggle('dim',s.dimFlash)}
    const hint=practiceHint(g)||drillHint(g);
    see('drillHint',hint);if(hint)put('drillHint',hint);
    show(canvas,flight);
    if(!flight)return;
    const w=innerWidth,h=innerHeight;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    const c=canvas.getContext('2d');c.clearRect(0,0,w,h);
    const ink=col=>'#'+col.toString(16).padStart(6,'0');
    paintOrb(g,this.display.fx.world,w,h,(x,y,u,v,r,col,a)=>{
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=r;c.lineCap='round';
      c.strokeStyle=ink(col);c.globalAlpha=a;c.stroke();
    },(x,y,r,col,a)=>{
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=ink(col);c.globalAlpha=a;c.fill();
    });
  }
  render(){
    const g=this.match,el=this.els,p=g.player,now=g.clock+g.after;
    const s=this.prefs;
    this.flashFrame(g,s);
    if(this.openTab&&Math.floor(now*10)!==this.statAt){this.statAt=Math.floor(now*10);this.updateStats()}
    show(el.ready,g.freeze>0);show(el.timer,!g.freeze);
    if(g.freeze>0){
      text(el.seconds,Math.ceil(g.freeze/1000));
      el.meter.style.transform='scaleX('+g.freeze/(g.freezeMax||3000)+')';
    }else text(el.timer,clockText(g.practice===4?g.scoredSeconds:g.clock));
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
      const raw=speed(p),v=Math.round(raw),ready=readyToAim(p),state=stanceLabel(p);
      const limit=speedLimit(p);
      if(this.limit!==limit){this.limit=limit;el.speedBase.querySelector('i').style.left=100*limit/MAX+'%'}
      if(v!==this.lastSpeed||state!==this.lastState){
        this.lastSpeed=v;this.lastState=state;
        text(el.v,v);text(el.speedState,state);
        el.speedBar.style.transform='scaleX('+Math.min(1,raw/MAX)+')';
        el.stop.style.setProperty('--speed',ready?'var(--good)':'var(--bad)');
      }
      el.keyA.classList.toggle('on',g.input.s<0);el.keyD.classList.toggle('on',g.input.s>0);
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
      show(el.progress,s.autoNext);el.progress.style.transform='scaleX('+rest+')';
      text(el.nextLabel,endNote(g,s,this.record));
    }
  }
}
