import {bindShots} from './shotFiles.js';
import {clamp,angle,wrap,MAX} from './arena.js';
import {turnTip,statRows,modeName,recordCount,shotTip,shotColor,pierceTip,plotReview,reviewText,reviewColor,endNote} from './training.js';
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
const options=['rawInput','airCoach','wheelJump','headOnly','leanMode','review','infinite','tracers','linkCross','coach','autoNext','leftHand','follow','marker','fps'];
const inputLabels={ready:'绕过系统鼠标加速',raw:'上次训练已使用原始输入',system:'使用系统鼠标输入',fallback:'暂不可用，已切回系统输入',unknown:'浏览器未确认原始输入'};
export const defaults={rawInput:true,scope1:1,scope2:1,airCoach:true,wheelJump:false,behavior:0,headOnly:false,leanMode:false,review:true,count:5,primary:'ak',infinite:true,recoil:DEFAULT_RECOIL,tracers:true,viewMode:1,sensitivity:1.20,volume:.52,msaa:4,quality:window.akMetal?2:1,fpsCap:360,cross:5,crossY:5,crossBase:5,linkCross:true,color:0,level:1,coach:true,autoNext:true,marker:true,leftHand:false,follow:false,fps:true};
const key='akRush.warehouse.01';
export function load(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
  const prefs={...defaults};
  for(const k in defaults)if(typeof saved[k]===typeof defaults[k])prefs[k]=saved[k];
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
export const delay=match=>match.win?2.15:1.79;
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
    see('limiter',!!(window.akMetal||winHost));
    this.refresh();
  }
  choose(key,x){
    if(x===this.prefs[key])return;
    this.prefs[key]=x;
    this.match.nativeRestart=true;this.match.configure(this.prefs);this.match.resetSession();this.match.reset();
    this.refresh();
    if(this.mode==='paused'){
      put('pauseData',guns[this.prefs.primary].name+'　·　1 V '+this.prefs.count+'　·　'+difficulties[this.prefs.level].name+'　·　新回合');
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
    see('pb',Number(t)>0);
    if(t)text($('pb').querySelector('span'),'最佳 '+Number(t).toFixed(2)+' s');
  }
  // Show the last capture, not a prediction based on the user's preference.
  inputSource(source){
    const el=$('rawState');
    el.dataset.source=source;
    text(el,inputLabels[source]);
  }
  refresh(){
    const p=this.prefs;
    if(this.rawRequested!==p.rawInput){
      this.rawRequested=p.rawInput;
      this.inputSource(p.rawInput?'ready':'system');
    }
    if(p.linkCross)p.crossBase=p.crossY=p.cross;
    for(const k of options)$(k).checked=p[k];
    $('behavior').value=p.behavior;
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
    put('versusCount',p.count);see('scopeHint',p.primary==='awp');
    for(const key of ['count','primary'])for(const b of document.querySelectorAll('[data-'+key+']')){
      const on=b.dataset[key]===String(p[key]);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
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
    this.record=false;
    $('feed').replaceChildren();
    if($('enemies').childElementCount!==g.count)$('enemies').innerHTML=Array.from({length:g.count},()=>'<span class="botMark">'+svg('bot')+'</span>').join('');
    put('knifeReturn','1　切回 '+guns[g.primary].name);
    this.activeWeapon=null;see('scope',false);
    for(const a of $('enemies').children)a.classList.remove('lost');
    put('rndLabel','第 '+String(g.session.rounds+1).padStart(2,'0')+' 回合');
    put('levelLabel',difficulties[g.level].name+' · '+modeName(g));
    this.lastSpeed=null;this.hp=-1;this.mag=-1;this.reserve=-1;
    see('end',false);see('aimPoint',true);see('flashTip',false);
  }
  drawReview(m){
    const r=m.summary,enabled=this.prefs.review&&!!r;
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
        if(m.win&&(!p.best[m.recordIndex]||m.clock<p.best[m.recordIndex])){p.best[m.recordIndex]=m.clock;this.record=true;save(p)}
        const s=m.stats;
        see('end',true);see('aimPoint',false);this.drawReview(m);
        put('result',a?m.clearTitle:m.lastEnemy&&m.player.hp<=0?'本回合落败':'弹药耗尽');
        $('result').style.color=a?'var(--gold)':'#fff';put('resultTime',m.clock.toFixed(2)+' s');
        $('resultStats').innerHTML='击杀 <b>'+s.kills+'/'+m.count+'</b> 爆头 <b>'+s.hs+'</b> 停稳率 <b>'+ratio(s.good,s.first)+'</b>';
        break;
      }
    }
  }
  render(){
    const g=this.match,el=this.els,p=g.player,now=g.clock+g.after;
    const s=this.prefs;
    if(this.openTab&&Math.floor(now*10)!==this.statAt){this.statAt=Math.floor(now*10);this.updateStats()}
    show(el.ready,g.freeze>0);show(el.timer,!g.freeze);
    if(g.freeze>0){
      text(el.seconds,Math.ceil(g.freeze/1000));
      el.meter.style.transform='scaleX('+g.freeze/3000+')';
    }else text(el.timer,clockText(g.clock));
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
    style(el.confirm,'opacity',s.marker&&ht>=0?String(clamp(((this.isKill?.229:.141)-ht)*12,0,1)):'0');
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
