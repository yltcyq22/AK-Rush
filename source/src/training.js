import {wrap} from './arena.js';
import {DEG} from './physics.js';

export const styles=['正常拉枪','主动前压','原地架点'];
export const recordCount=18*styles.length*2;
export const modeName=g=>styles[g.behavior]+(g.headOnly?' · 仅爆头':'');
const rate=(a,n)=>n?Math.round(100*a/n)+'%':'—';
export function statRows(g){
  const t=g.session,k=g.ended?null:g.stats;
  const sum=key=>t[key]+(k?.[key]||0);
  return [
    ['完成回合',t.rounds],['胜场',t.wins],['最快清场',isFinite(t.best)?t.best.toFixed(2)+'s':'—'],
    ['击杀',sum('kills')],['爆头率',rate(sum('hs'),sum('kills'))],['停稳率',rate(sum('good'),sum('first'))],
    ['开火',sum('shots')],['命中率',rate(sum('hits'),sum('shots'))],['最高连胜',t.top],
    ['首发命中率',rate(sum('openHits'),sum('first'))],['急停成功率',rate(sum('braked'),sum('moving'))],
    ['场均击杀',t.rounds?(t.kills/t.rounds).toFixed(2):'—'],
    ['穿射命中',sum('wallHits')],['穿射击杀',sum('wallKills')],
    ['平均击杀用时',sum('kills')?(sum('killTime')/sum('kills')).toFixed(2)+'s':'—']
  ];
}

export function turnTip(p){
  const a=p.airTurn;
  if(!a||Math.abs(a.angle)<10*DEG||a.start<30)return '';
  const gain=Math.round(a.gain);
  return (a.angle<0?'左旋 ':'右旋 ')+Math.round(Math.abs(a.angle)/DEG)+'° · '+(gain>=0?'+':'')+gain+' u/s';
}
export function shotTip(a){
  if(!a.ground)return '空中开火';
  if(a.recover)return a.recover+' · '+a.remaining+' ms';
  const suffix=' · '+(a.bullet>1?'第 '+a.bullet+' 发':Math.round(a.v)+' u/s');
  if(a.offset!=null){
    const dt=a.offset;
    return (a.opposite?'急停':'停稳')+' · 开火'+(dt<0?'早 '+(-dt)+' ms':dt===0?'正好':'晚 '+dt+' ms')+suffix;
  }
  return (!a.ok?'移动开火':a.crouched?'蹲姿稳定':'已停稳')+suffix;
}
export const shotColor=a=>!a.ok||a.recover?0xff7659:a.opposite&&a.offset>100?0xffbe40:0x74e3af;
export function pierceTip(hit){
  if(!hit?.passes)return '';
  const path=hit.coverDepth>0?(hit.coverDepth*100).toFixed(1)+' cm':'穿人';
  return path+' · 损失 '+hit.lost+' · 伤害 '+hit.dealt;
}
export class FrameMeter {
  constructor(){this.samples=new Float32Array(1024);this.reset()}
  reset(){this.last=this.since=this.index=this.size=0;this.text=''}
  tick(ms){
    if(this.last&&ms>this.last){
      this.samples[this.index]=(ms-this.last);
      this.index=(this.index+1)%this.samples.length;
      this.size=Math.min(this.samples.length,this.size+1);
    }
    this.last=ms;
    if(!this.since)this.since=ms;
    if(ms-this.since<500||!this.size)return this.text;
    this.since=ms;
    // Pooled recent intervals, average the slowest 1% (not a single percentile).
    const sorted=this.samples.slice(0,this.size).sort();
    let slow=0,total=0,count=0;
    const worst=Math.ceil(this.size*.01);
    for(let i=0;i<worst;i++)slow+=sorted[sorted.length-i-1];
    for(let i=0;i<this.size&&total<500;i++){
      total+=this.samples[(this.index-1-i+this.samples.length)%this.samples.length];count++;
    }
    this.text=Math.round(1000*count/total)+' FPS  /  '+(total/count).toFixed(1)+' ms  /  1% LOW '+Math.round(worst*1000/slow);
    return this.text;
  }
}

// Use a fixed angular reference at the first shot, independent of aspect,
// display frame rate and the recoil animation of the camera.
export class SprayReview {
  constructor(){
    this.pages=[];this.series=0;this.index=-1;
  }
  add(p,ray,hit){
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
      x:wrap(Math.atan2(ray.dx,-ray.dz)-this.yaw)/DEG,y:(Math.asin(ray.dy)-this.pitch)/DEG,hit
    });
    burst.shots++;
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
    const {points,burst,first}=this.pages[this.index];
    let err=0,hits=0,extent=.25;
    for(const p of points){
      err+=Math.hypot(p.cx,p.cy);hits+=Number(p.hit);
      extent=Math.max(extent,Math.abs(p.tx),Math.abs(p.ty),Math.abs(p.cx),Math.abs(p.cy),Math.abs(p.x),Math.abs(p.y));
    }
    return {points,hits,mean:(err/points.length).toFixed(2),range:Math.ceil(extent*4.28)/4,
      group:burst.group,first,last:first+points.length-1,page:this.index+1,total};
  }
}
// Shared chart primitives for the HTML canvas and Metal HUD.
export function plotReview(review,size,line,point){
  const mid=size/2,scale=(mid-6)/review.range;
  for(let n=-3;n<=3;n++){
    const t=mid*(1+n/4),color=n?0x30404b:0x657685;
    line(t,0,t,size,1,color);line(0,t,size,t,1,color);
  }
  let last;
  for(const p of review.points){
    const a=mid+p.tx*scale,b=mid-p.ty*scale,c=mid+p.cx*scale,d=mid-p.cy*scale;
    if(last){
      line(last.a,last.b,a,b,1.6,0xffbe40);
      line(last.c,last.d,c,d,1.6,0x67ebde);
    }
    last={a,b,c,d};
  }
  for(const p of review.points)point(mid+p.x*scale,mid-p.y*scale,4,p.hit?0x83ff93:0xffffff);
}
export const reviewText=r=>[
  r.total===1?'AK 压枪复盘':'← 复盘 '+r.page+' / '+r.total+' →',
  '第 '+r.group+' 组 · '+(r.first===r.last?r.first:r.first+'–'+r.last)+' 发',
  '命中 '+r.hits+' · 偏差 '+r.mean+'°','理论弹道','压枪后指向','弹着点 · 绿色命中'
];
export const reviewColors=[0xffffff,0xffbe40,0xffffff,0xffbe40,0x67ebde,0xd6e0eb];
export function endNote(g,prefs,record){
  const prefix=record?'新纪录 · ':'';
  return prefix+'Y 同点重练 · T 下一局'+(prefs.autoNext?(g.pinned?' · H 继续计时':' · H 暂停计时'):'');
}
