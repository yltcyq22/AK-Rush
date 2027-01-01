import {ghostColors,plotGhost} from './ghost.js';
import {rangeTitle} from './plan.js';
import {placementPace,progress} from './placement.js';
import {autoAdvance} from './series.js';
import {drawFlick,flickText,stopNotes} from './analysis.js';
import {engagementNotes} from './engagement.js';
import {wrap} from './arena.js';
import {drillReview} from './flash.js';
import {DEG,TURN_THRESHOLD} from './physics.js';

// The most recent mouse movement represented by a frame, up to CPU submission.
// This does not sample the OS device path, GPU queue or display scanout.
export class InputMeter{
  constructor(){this.window=new Float32Array(256);this.sorted=new Float32Array(256);this.reset()}
  reset(){this.n=this.wait=this.submit=this.next=this.count=0;this.label=''}
  add(wait,submit,t){
    if(!Number.isFinite(wait+submit)||wait<0||submit<wait||submit>500)return this.label;
    this.window[this.count++%256]=submit;
    this.n++;this.wait+=wait;this.submit+=submit;
    if(t>=this.next){
      this.label='输入等待 '+(this.wait/this.n).toFixed(1)+' ms  ·  提交 '+(this.submit/this.n).toFixed(1)+' ms';
      const n=Math.min(256,this.count),samples=this.sorted.subarray(0,n);
      samples.set(this.window.subarray(0,n));samples.sort();
      const pct=q=>n>=Math.ceil(100/(100-q))?samples[Math.ceil(n*q/100)-1].toFixed(1):'—';
      this.label+='  ·  P95 '+pct(95)+' / P99 '+pct(99)+' ms';
      this.next=t+250;this.n=this.wait=this.submit=0;
    }
    return this.label;
  }
}
export const styles=['正常拉枪','主动前压','原地架点'];
// Keep 222..233 intact. Older transfer records did not store the gun.
export const transferNames={ak:'AK-47',awp:'AWP',deagle:'沙鹰',usp:'USP-S',mixed:'混用'};
// Never renumber existing transfer times or ball scores when adding a weapon.
const transferBase={ak:234,awp:240,deagle:246,mixed:252,usp:276};
export const transferRecord=(g,gun)=>transferBase[gun]+g.level+3*+g.headOnly;
import {BALL_BASE,BALL_RECORDS,ballLabel,ballResult,ballPoints,accuracy,pace} from './balls.js';
export const recordCount=transferBase.usp+6+48;
// Smaller times win in warehouse drills, higher points win for balls.
export function mergeBest(best,index,value){
  if(!Number.isInteger(index)||index<0||index>=recordCount||!Number.isFinite(value)||value<=0)return false;
  if(best[index]&&(index>=BALL_BASE&&index<BALL_BASE+BALL_RECORDS?value<=best[index]:value>=best[index]))return false;
  best[index]=value;
  return true;
}
import {survivalName,practiceName} from './drillOptions.js';
import {mixedTitle} from './mixed.js';
const practiceTitle=g=>g.practice===12?rangeTitle(g):practiceName(g.practice,g.count);
export function modeName(g){
  const suffix=g.headOnly?' · 仅爆头':'';
  if(g.exercise?.kind==='mixed')return (g.exercise.dynamic?'动态难度':'随机应变')+suffix;
  if(g.duelType===1)return '残血残局';
  if(g.duelType===2)return '极限生存';
  if(g.ballMode)return ballLabel(g);
  if(g.loopFlash)return '连续回拉';
  if(g.drill?.single)return '本侧重练';
  if(g.retrying)return '死亡重练'+suffix;
  if(g.burst)return '急停连射'+suffix;
  if(g.advanced)return '进阶背闪'+suffix;
  if(g.practice)return practiceTitle(g)+'训练'+suffix;
  if(g.flashMode)return (g.flashSide>0?'背闪 · 右区':'背闪 · 左区')+suffix;
  return styles[g.behavior]+suffix;
}
const rate=(a,n)=>n?Math.round(100*a/n)+'%':'—';
export const gpuLabel=ms=>'GPU '+(Number.isFinite(ms)&&ms>0?ms.toFixed(2)+' ms':'—');
export function statRows(g){
  const t=g.session,k=g.ended||g.retrying?null:g.stats;
  const sum=key=>t[key]+(k?.[key]||0);
  if(g.duelType===2)return [
    ['本轮击杀',g.stats.kills],['当前难度',survivalName(g.stats.kills)],['剩余血量',g.player.hp],
    ['本轮爆头',g.stats.hs],['命中率',rate(g.stats.hits,g.stats.shots)],['首发命中率',rate(g.stats.openHits,g.stats.first)],
    ['累计击杀',sum('kills')],['累计命中',sum('hits')],['累计开火',sum('shots')]];
  if(g.practice>=6||g.exercise?.kind==='mixed')return [
    ['完成回合',t.rounds],['胜场',t.wins],['最高连胜',t.top],
    ['本轮击杀',g.exercise?.kind==='mixed'?g.stats.kills:g.stats.kills+' / '+g.bots.length],['本轮爆头',g.stats.hs],['剩余血量',g.player.hp],
    ['累计击杀',sum('kills')],['命中率',rate(sum('hits'),sum('shots'))],['首发命中率',rate(sum('openHits'),sum('first'))]];
  if(g.practice===5)return [
    ['本轮击杀',g.stats.kills],['本轮爆头',g.stats.hs],['每分钟击杀',placementPace(g)],
    ['命中率',rate(g.stats.hits,g.stats.shots)],['爆头率',rate(g.stats.hs,g.stats.kills)],['首发命中率',rate(g.stats.openHits,g.stats.first)],
    ['累计击杀',sum('kills')],['累计命中',sum('hits')],['累计开火',sum('shots')]];
  if(g.run===3&&!g.ballMode&&!g.retrying)return [
    ['当前波次',g.wave],['本次击杀',g.priorKills+g.stats.kills],['最高击杀',Math.max(t.bestRun,g.priorKills+g.stats.kills)],
    ['最高波次',Math.max(t.bestWave,g.wave)],['本波击杀',g.stats.kills],['剩余血量',g.player.hp],
    ['累计击杀',sum('kills')],['命中率',rate(sum('hits'),sum('shots'))],['爆头率',rate(sum('hs'),sum('kills'))]];
  if(g.ballMode)return [['得分',ballPoints(g)],['命中',g.stats.hits],['命中率',accuracy(g)],['点击',g.stats.shots],['每分钟',pace(g)],['最高连中',g.player.balls.longest],['完成回合',t.rounds],['累计命中',sum('hits')],['累计命中率',rate(sum('hits'),sum('shots'))]];
  if(g.practice===2)return [['完成回合',t.rounds],['完成往返',t.wins],['最高连胜',t.top],['本局清点',g.drill.rounds.length+' / '+g.drill.total],['击杀',sum('kills')],['爆头率',rate(sum('hs'),sum('kills'))],['开火',sum('shots')],['命中率',rate(sum('hits'),sum('shots'))],['首发命中率',rate(sum('openHits'),sum('first'))]];
  if(g.loopFlash){
    const n=g.loopResults.filter(d=>d.returnMS!=null);
    return [['完成回合',t.rounds],['全中回合',t.wins],['最高连胜',t.top],['出闪',sum('flashes')],['背闪成功率',rate(sum('dodges'),sum('flashes'))],['挡闪',sum('covered')],['本局回正',n.length+' / 5'],['最快回正',n.length?Math.min(...n.map(d=>d.returnMS))+' ms':'—'],['平均回正',n.length?Math.round(n.reduce((s,d)=>s+d.returnMS,0)/n.length)+' ms':'—']];
  }
  const flickBest=n=>n==null?'—':n.toFixed(3)+'s';

  return [
    ['完成回合',t.rounds],['胜场',t.wins],g.practice===4?['开镜最佳',flickBest(t.scopedBest)]:g.practice===3?[transferNames[g.transferGun]+' 最佳',flickBest(t.transferBest?.[g.transferGun])]:[g.duel?'爆后最佳':'最快清场',isFinite(t.best)?t.best.toFixed(2)+'s':'—'],
    ['击杀',sum('kills')],['爆头率',rate(sum('hs'),sum('kills'))],['停稳率',rate(sum('good'),sum('first'))],
    ['开火',sum('shots')],['命中率',rate(sum('hits'),sum('shots'))],['最高连胜',t.top],
    ['首发命中率',rate(sum('openHits'),sum('first'))],['急停成功率',rate(sum('braked'),sum('moving'))],
    ['场均击杀',t.rounds?(t.kills/t.rounds).toFixed(2):'—'],
    ...(g.practice===4?[['盲狙最佳',flickBest(t.blindBest)],['首发命中',sum('openHits')]]:g.duel?[['背闪成功率',rate(sum('dodges'),sum('flashes'))],[g.advanced?'进阶胜场':'背闪击杀',t.wins]]:[['穿射命中',sum('wallHits')],['穿射击杀',sum('wallKills')]]),
    [g.duel?'爆后平均击杀用时':'平均击杀用时',sum('kills')?(sum('killTime')/sum('kills')).toFixed(2)+'s':'—']
  ];
}

export function turnTip(p){
  const a=p.airTurn;
  if(!a||a.start<30||(!a.previous&&Math.abs(a.angle)<TURN_THRESHOLD))return '';
  const gain=Math.round(a.gain);
  const motion=a.previous?turnLeg(a.previous)+' → '+turnLeg(a.peak)
    :(a.angle<0?'左旋 ':'右旋 ')+Math.round(Math.abs(a.angle)/DEG)+'°';
  return motion+' · '+(gain>=0?'+':'')+gain+' u/s';
}
const turnLeg=angle=>(angle<0?'左 ':'右 ')+Math.round(Math.abs(angle)/DEG)+'°';
export function shotTip(a){
  if(a.stopError){
    const dt=a.followUp?a.openingOffset:a.offset;
    const why=a.stopError==='开火过晚'&&dt>100?'停稳后 '+dt+' ms':
      a.stopError==='开火过早'&&dt<0?'提前 '+(-dt)+' ms':a.stopError;
    return '急停失败 · '+why;
  }
  if(a.stopHit!=null)return '急停成功 · '+a.offset+' ms · '+(a.stopHit?'首发命中':'首发未中');
  if(a.followUp&&a.ok&&!a.recover)return '补枪 · '+Math.round(a.v)+' u/s';
  if(!a.ground)return '空中开火';
  if(a.recover)return a.recover+' · '+a.remaining+' ms';
  const suffix=' · '+(a.bullet>1?'第 '+a.bullet+' 发':Math.round(a.v)+' u/s');
  if(a.offset!=null){
    const dt=a.offset;
    return (a.opposite?'急停':'停稳')+' · 开火'+(dt<0?'早 '+(-dt)+' ms':dt===0?'正好':'晚 '+dt+' ms')+suffix;
  }
  return (!a.ok?'移动开火':a.crouched?'蹲姿稳定':'已停稳')+suffix;
}
export const shotColor=a=>a.stopError||!a.ok||a.recover?0xff7659:a.followUp?0xa6d4ff:a.opposite&&a.offset>100?0xffbe40:0x74e3af;
export function pierceTip(hit){
  if(!hit?.passes)return '';
  const path=hit.coverDepth>0?(hit.coverDepth*100).toFixed(1)+' cm':'穿人';
  return path+' · 损失 '+hit.lost+' · 伤害 '+hit.dealt;
}
// Keep both renderers bounded during unlimited target practice.
export const FEED_LIMIT=5;
export class FrameMeter {
  constructor(compact=false){
    this.samples=new Float32Array(4096);
    this.sortBuffer=new Float32Array(compact?Math.ceil(this.samples.length*.01):this.samples.length);
    this.spikes=new Float32Array(3);this.reset();
  }
  cost(physics,ai,render,input=0){
    this.input+=Math.max(0,input);
    this.physics+=Math.max(0,physics-ai);this.ai+=ai;this.render+=Math.max(0,render);this.frames++;
    if(this.frames>=30){
      this.costs='物理 '+(this.physics/this.frames).toFixed(2)+' · AI '+(this.ai/this.frames).toFixed(2)+' · 渲染 '+(this.render/this.frames).toFixed(2)+' · 输入 '+(this.input/this.frames).toFixed(2)+' ms';
      this.frames=this.ai=this.physics=this.render=this.input=0;
    }
  }
  reset(){this.costs='';this.frames=this.ai=this.physics=this.render=this.input=0;this.last=this.since=this.index=this.size=this.hitches=this.nextPlot=0;this.text=this.detail='';this.spikes.fill(0)}
  tick(ms){
    if(this.last&&ms>this.last){
      const dt=ms-this.last;
      this.samples[this.index]=dt;
      if(dt>=25){
        this.spikes[this.hitches%3]=dt;
        this.hitches++;
      }
      this.index=(this.index+1)%this.samples.length;
      this.size=Math.min(this.samples.length,this.size+1);
    }
    this.last=ms;
    if(!this.since)this.since=ms;
    if(ms-this.since<500||!this.size)return this.text;
    this.since=ms;
    // Pooled recent intervals, average the slowest 1% (not a single percentile).
    const worst=Math.ceil(this.size*.01);
    const sorted=this.slowest(worst);
    let slow=0,total=0,count=0;
    for(let i=0;i<worst;i++)slow+=sorted[sorted.length-i-1];
    for(let i=0;i<this.size&&total<500;i++){
      total+=this.samples[(this.index-1-i+this.samples.length)%this.samples.length];count++;
    }
    this.text=Math.round(1000*count/total)+' FPS  /  '+(total/count).toFixed(1)+' ms  /  1% LOW '+Math.round(worst*1000/slow);
    const n=Math.ceil(this.size*.001);
    let tail=0;for(let j=0;j<n;j++)tail+=sorted[sorted.length-1-j];
    const low=this.size<1000?'—':Math.round(n*1000/tail);
    this.detail='0.1% LOW '+low+'  /  卡顿 '+this.hitches;
    for(let j=0;j<Math.min(this.hitches,3);j++)this.detail+='  '+Math.round(this.spikes[(this.hitches-1-j)%3])+' ms';
    return this.text;
  }
  slowest(worst){
    // Native JavaScriptCore is faster sorting all 4096 samples. On the
    // Windows V8 renderer the compact path avoids the periodic full sort.
    if(this.sortBuffer.length===this.samples.length){
      this.sortBuffer.set(this.samples);
      return this.sortBuffer.subarray(0,this.size).sort();
    }
    // Retain the longest 1% in a min-heap. At most 41 intervals
    // survive, enough for both low-FPS averages including ties.
    const heap=this.sortBuffer;
    heap.fill(0,0,worst);
    for(let i=0;i<this.size;i++){
      const dt=this.samples[i];
      if(dt<=heap[0])continue;
      let j=0;
      for(let k=1;k<worst;k=2*j+1){
        if(k+1<worst&&heap[k+1]<heap[k])k++;
        if(heap[k]>=dt)break;
        heap[j]=heap[k];j=k;
      }
      heap[j]=dt;
    }
    return heap.subarray(0,worst).sort();
  }
  chart(line){
    const n=Math.min(this.size,120),len=this.samples.length;
    let prev=0;
    for(let j=0;j<n;j++){
      const value=this.samples[(this.index-n+j+len)%len],v=Math.min(36,value);
      if(j)line(120-n+j-1,prev,v,value>=25);
      prev=v;
    }
  }
}

// Use a fixed angular reference at the first shot, independent of aspect,
// display frame rate and the recoil animation of the camera.
export class SprayReview {
  constructor(){
    this.pages=[];this.series=0;this.index=-1;
  }
  add(p,ray,hit,target=0){
    if(p.weapon!=='ak')return;
    if(p.seq===1||!this.current){
      this.yaw=p.yaw;this.pitch=p.pitch;this.series++;
      this.current={group:this.series,shots:0};
    }
    const burst=this.current;
    if(burst.shots%30===0){
      // Keep the latest 120 pages for an unlimited-ammo session, without
      // copying prior shots on every frame or losing the original aim axis.
      if(this.pages.length>=120)this.pages.shift();
      this.pages.push({burst,first:burst.shots+1,points:[]});
    }
    const x=wrap(p.yaw-this.yaw)/DEG,y=(p.pitch-this.pitch)/DEG;
    this.pages[this.pages.length-1].points.push({
      tx:p.rx/DEG,ty:p.ry/DEG,cx:x+p.rx/DEG,cy:y+p.ry/DEG,
      x:wrap(Math.atan2(ray.dx,-ray.dz)-this.yaw)/DEG,y:(Math.asin(ray.dy)-this.pitch)/DEG,hit,target
    });
    burst.shots++;
  }
  changeSplit(delta){
    const page=this.pages[this.index];
    if(!page||page.points.length<4)return false;
    if(!delta){
      if(!page.cut)return false;
      page.cut=0;
    }else if(page.cut){
      page.cut=Math.max(2,Math.min(page.points.length-2,page.cut+delta));
    }else{
      // Offer a target change as the initial cut. A miss alone never
      // creates a segment. The player can always adjust or remove it.
      const first=page.points.find(p=>p.target)?.target;
      const swap=page.points.findIndex(p=>p.target&&p.target!==first);
      page.cut=swap>=2&&swap<=page.points.length-2?swap:Math.floor(page.points.length/2);
    }
    return true;
  }
  result(direction=0){
    const total=this.pages.length;
    if(!total)return null;
    if(this.index<0){
      this.index=0;
      // Open on the first retained page of the longest burst. Prefer the
      // most recent group in case of a tie.
      for(let i=1;i<total;i++){
        const a=this.pages[i].burst,b=this.pages[this.index].burst;
        if(a.shots>b.shots||a.shots===b.shots&&a.group>b.group)this.index=i;
      }
    }
    this.index=(this.index+direction+total)%total;
    const {points:raw,burst,first,cut=0}=this.pages[this.index];
    // Project from each leg's compensated bore. Keep random spread visible
    // on its first shot and leave the original review data unchanged.
    const points=cut?raw.map((p,i)=>{
      const anchor=raw[i<cut?0:cut];
      return {...p,tx:p.tx-anchor.tx,ty:p.ty-anchor.ty,
        cx:wrap((p.cx-anchor.cx)*DEG)/DEG,cy:p.cy-anchor.cy,
        x:wrap((p.x-anchor.cx)*DEG)/DEG,y:p.y-anchor.cy};
    }):raw;
    let err=0,hits=0,extent=.25,front=0;
    for(let i=0;i<points.length;i++){
      const p=points[i];
      err+=Math.hypot(p.cx,p.cy);hits+=Number(p.hit);
      if(i+1===cut)front=err;
      extent=Math.max(extent,Math.abs(p.tx),Math.abs(p.ty),Math.abs(p.cx),Math.abs(p.cy),Math.abs(p.x),Math.abs(p.y));
    }
    const groups=[];
    for(let n=0;n<points.length;n+=10){
      const part=points.slice(n,n+10);
      groups.push((part.reduce((sum,p)=>sum+Math.hypot(p.cx,p.cy),0)/part.length).toFixed(2));
    }
    return {points,hits,groups,mean:(err/points.length).toFixed(2),range:Math.ceil(extent*4.28)/4,
      cut,means:cut?[(front/cut).toFixed(2),((err-front)/(points.length-cut)).toFixed(2)]:null,
      group:burst.group,first,last:first+points.length-1,page:this.index+1,total};
  }
}
// Shared chart primitives for the HTML canvas and Metal HUD.
export function plotReview(review,size,line,point){
  if(review.ghost)return plotGhost(review,size,line,point);
  if(review.flick)return drawFlick(review.flick,size,line,point);
  const mid=size/2,scale=(mid-6)/review.range;
  for(let n=-3;n<=3;n++){
    const t=mid*(1+n/4),color=n?0x30404b:0x657685;
    line(t,0,t,size,1,color);line(0,t,size,t,1,color);
  }
  let last;
  for(let i=0;i<review.points.length;i++){
    if(i===review.cut)last=null;
    const p=review.points[i];
    const a=mid+p.tx*scale,b=mid-p.ty*scale,c=mid+p.cx*scale,d=mid-p.cy*scale;
    if(last){
      line(last.a,last.b,a,b,1.6,0xffbe40);
      line(last.c,last.d,c,d,1.6,review.cut&&i>=review.cut?0xb7a7ff:0x67ebde);
    }
    last={a,b,c,d};
  }
  for(const p of review.points)point(mid+p.x*scale,mid-p.y*scale,4,p.hit?0x83ff93:0xffffff);
}
export function reviewText(r){
  if(r.ghost)return r.rows;
  if(r.flick)return flickText(r.flick);
  const rows=[
    r.total===1?(r.cut?'AK 分段复盘':'AK 弹着复盘'):'← 复盘 '+r.page+' / '+r.total+' →',
    r.cut?'第 '+(r.first+r.cut)+' 发起转火':'第 '+r.group+' 组 · '+(r.first===r.last?r.first:r.first+'–'+r.last)+' 发',
    '命中 '+r.hits+' · 偏差 '+r.mean+'°','理论弹道',
    r.cut?'前段偏差 '+r.means[0]+'°':'实际瞄准方向',
    r.cut?'后段偏差 '+r.means[1]+'°':'弹着点 · 绿色命中'
  ];
  if(r.points.length>=4)rows.push(r.cut?'↑↓ 调整 · R 还原':'↑↓ 转火分段');
  if(r.groups?.length>1)rows.push('每十发 '+r.groups.join(' / ')+'°');
  return rows;
}
export function loopScore(g){
  const done=g.loopResults.filter(d=>d.returnMS!=null);
  return '背闪 '+g.stats.dodges+' / 5     回正 '+done.length+' / 5     平均 '+(done.length?Math.round(done.reduce((s,d)=>s+d.returnMS,0)/done.length)+' ms':'—');
}
import {courseReview} from './course.js';
export function resultTitle(g){
  if(g.practice===1&&g.stats.kills){
    if(g.drill.opener?.stopError)return '已击杀 · 急停失败';
    if(!g.win)return g.burst?'已击杀 · 连射未达标':'已击杀 · 首发未中';
    return g.burst?'已击杀 · 连射达标':'已击杀 · 急停成功';
  }
  if(g.exercise?.kind==='mixed')return mixedTitle(g)+(g.win?' · 完成':' · 复盘');
  if(g.exercise?.done)return '错题全部通过';
  if(g.duelType===2)return '极限生存  ·  '+g.stats.kills+' 杀';
  if(g.duelType===1)return g.win?'残局获胜':'残局复盘';
  if(g.practice>=6)return practiceTitle(g)+(g.win?'完成':'复盘');
  if(g.practice===5&&g.win)return g.goal?'定位挑战完成':'站桩定位结算';
  if(g.run===3&&!g.retrying){
    if(g.ballMode)return '无限点球结算';
    return '第 '+g.wave+' 波'+(g.win?'完成':g.death?'阵亡复盘':'结束');
  }
  if(g.ballMode)return ballLabel(g)+'完成';
  if(g.practice===2&&g.death)return '预瞄阵亡复盘';
  if(g.flashFive)return g.win?'五人背闪完成':g.stats.kills===5?'五杀 · 背闪未全过':'背闪 · '+g.stats.kills+' / 5 杀';
  if(g.win)return g.clearTitle;
  if(g.loopFlash)return '回拉复盘';
  if(g.player.hp<=0)return g.duel?.previous?'第二个出口阵亡':g.duel?.next?'第一个出口阵亡':'本回合落败';
  if(g.duel&&g.duel.killMS!=null)return g.duel.previous?'双闪未全部躲过':'击杀未背闪';
  return '弹药耗尽';
}
export function resultNotes(g){
  if(g.ghostPage)return [g.ghost.feedback];
  if(g.practice>=6)return engagementNotes(g);
  if(g.practice===5)return [progress(g)+'   ·   首发命中 '+rate(g.stats.openHits,g.stats.first)+'   ·   爆头 '+g.stats.hs];
  if(g.ballMode){
    const b=g.player.balls,lines=[ballResult(g)[1]];
    if(g.ballStop&&b.badStop)lines.push('移动中点击 '+b.early+'  /  未完成急停 '+b.noBrake);
    return lines;
  }
  if(g.practice===2)return courseReview(g).concat(g.win&&g.lastLead?[g.lastLead]:[]);
  const lines=g.duel?drillReview(g):stopNotes(g);
  if(g.woundStart)lines.unshift('开局 '+g.woundStart.hp+' HP  ·  '+(g.startPistol?'主武器 ':'')+g.woundStart.mag+' 发  ·  1 V '+g.woundStart.count);
  if(g.duelType===2)lines.unshift(survivalName(g.stats.kills)+'  ·  '+g.stats.hs+' 次爆头');
  if(g.win&&g.lastLead)lines.push(g.lastLead);
  if(g.practice===3&&g.drill.used)lines.push('转火计分 · '+transferNames[g.transferGun]);
  if(g.flick?.entryMS!=null){
    const f=g.flick;
    lines.push('出场到入镜 '+f.entryMS+' ms  /  入镜到首枪 '+(f.entryShotMS==null?'—':f.entryShotMS+' ms'));
  }
  if(g.metrics?.prefires&&!g.death?.prefire)lines.push('预开枪 '+g.metrics.prefires+' 次 · 不计首枪反应');
  if(g.death){
    const d=g.death;
    const ms=t=>t==null?'—':t+' ms';
    const cm=(v,left,right)=>v===0?'0 cm':(v<0?left:right)+' '+Math.abs(v).toFixed(1)+' cm';
    lines.push(d.enemy+'  ·  '+d.meters+' m  ·  造成伤害 '+d.damage+' / 100');
    lines.push((d.repeat?'本次可见 ':'首次可见 ')+ms(d.seen)+'  /  '+(d.prefire?'预开枪 · 不计首枪反应':d.sameTick?'同刻开火 · 不计首枪反应':'首发反应 '+ms(d.reaction)));
    if(d.lead)lines.push(d.lead);
    if(d.error)lines.push('首发距头  '+cm(d.error.x,'左','右')+'  /  '+cm(d.error.y,'下','上'));
    lines.push((d.offset==null?'':d.offset===0?'开火正好  ·  ':('开火'+(d.offset<0?'早 ':'晚 ')+ms(Math.abs(d.offset))+'  ·  '))+d.reason);
  }
  return lines;
}
// Keep a readable death review in every preaim variant.
export const roundDelay=g=>g.ghost?8:g.practice>=6?(g.run?(g.win?1.2:2.4):5.5):g.run?(g.practice===2&&g.death?8:g.retrying?3:g.run===3?(g.win?1.1:4.6):g.ballMode?1.2:.75):g.ballMode?5:g.practice===2?8:g.loopFlash?5:g.death?4.6:g.duel?3.3:g.win?2.15:1.79;
export const reviewColors=[0xffffff,0xffbe40,0xffffff,0xffbe40,0x67ebde,0xd6e0eb,0xffcf70,0xc4d2dc];
export const reviewColor=(r,i)=>r.ghost?ghostColors[i]:r.cut&&i===5?0xb7a7ff:reviewColors[i];
export function endNote(g,prefs,record){
  if(g.restHint&&g.after<1.8)return '连续表现下降 · 建议休息 2 分钟';
  if(g.ghostPage)return '红色阵亡 · 蓝色重练 · 不计战绩 · Enter 继续';
  if(g.plan?.done)return '计划完成 · '+(g.tape?.ready?'K 回放 · ':'')+'T 自由训练 · Esc 暂停';
  if(g.exercise?.kind==='mixed')return (g.tape?.ready?'K 回放 · ':'')+'Y 重练 · Enter 下一题'+(autoAdvance(g,prefs)?(g.pinned?' · H 继续':' · H 暂停'):'');
  if(g.exercise)return (g.tape?.ready?'K 回放 · ':'')+(g.exercise.kind==='book'&&!g.exercise.done?'Enter 下一题':'Enter 重练')+' · Esc 暂停';
  if(g.practice>=6)return (g.tape?.ready?'K 回放 · ':'')+'Y 同组重练 · T 换边'+(autoAdvance(g,prefs)?(g.pinned?' · H 继续':' · H 暂停'):'');
  if(g.practice===5&&!g.goal)return 'Enter 再练 · Y 同组 · T 换组';
  if(g.run===3&&g.ballMode)return '本次练习不计入 30 秒纪录 · Enter 再练';
  if(g.run===3&&!g.retrying&&g.win)return '下一波保留 '+g.player.hp+' HP · Enter 继续 · H '+(g.pinned?'恢复':'暂停');
  if(g.run===1||g.run===2){
    const controls=(g.canRetry?'B 重练 · ':'')+(g.tape?.ready?'K 回放 · ':'');
    const action=g.run===2?'同组再练':'自动换组';
    return controls+(g.pinned?'已暂停 · H 继续':action+' '+(Math.ceil(Math.max(0,roundDelay(g)-g.after)*10)/10).toFixed(1)+' s · H 暂停')+' · T 换组';
  }
  if(g.practice===2)return (g.canRetrySegment?'B 本侧 · ':'')+(g.tape?.ready?'K 回放 · ':'')+'Y 原路重练 · T 换点'+(autoAdvance(g,prefs)?(g.pinned?' · H 继续':' · H 暂停'):'');
  if(g.tape?.ready)return 'K 回放 · B 重练 · Y 同点 · T 下一局'+(autoAdvance(g,prefs)?(g.pinned?' · H 继续':' · H 暂停'):'');
  const prefix=g.retrying?'B 再练 · 不计战绩 · ':g.canRetry?'B 死亡重练 · ':record?'新纪录 · ':'';
  return prefix+'Y 同点重练 · T 下一局'+(autoAdvance(g,prefs)?(g.pinned?' · H 继续计时':' · H 暂停计时'):'');
}
