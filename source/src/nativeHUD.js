import {survivalName} from './drillOptions.js';
import {placementLine,placementResult} from './placement.js';
import {autoAdvance,seriesLabel} from './series.js';
import {ballValues,ballTip,ballResult,saveBallScore,ballPoints,ballStance,showBallMotion} from './balls.js';
import {angle} from './arena.js';
import {plotTrail,trailKey,plotMarkers,routeGuide,routeLabel,paintGate} from './course.js';
import {planLabel} from './plan.js';
import {replayKeys,coachTip,paintCoach} from './replay.js';
import {practiceHint,stopIndicator,needsDrillHUD} from './practice.js';
import {flashOpacity,drillHint,paintOrb} from './flash.js';
import {FEED_LIMIT,gpuLabel,loopScore,resultNotes,resultTitle,roundDelay,turnTip,statRows,modeName,transferNames,shotTip,shotColor,pierceTip,plotReview,reviewText,reviewColor,endNote} from './training.js';
import {boltProgress,speed,topSpeed,speedLimit,readyToAim,scopeBlur,stanceLabel,sight,guns} from './physics.js';
import {difficulties} from './match.js';
import {aimScale,horizontalScale} from './view.js';
import glyphs from '../mac/glyphs.json';
const selfBlue=0x69baff,foeRed=0xff8181;
const white=0xfbfcff,dim=0xdde2ea,gold=0xffbe40,ink=0x101923,good=0x74e3af,bad=0xff7659;
const palette=[0x78ff79,0x72f5ff,0xffffff,0xffe345,0xff699c];
const rate=(n,total)=>total?Math.round(100*n/total)+'%':'—';
const pad=n=>n<10?'0'+n:''+n;
const clock=t=>pad(t/60|0)+':'+pad(t%60|0)+'.'+((t*10|0)%10);
const dot='  ·  ',feedSeconds=3.15;
const feedSlots=Array.from({length:FEED_LIMIT},(_,i)=>'kill'+i);
const clip=t=>Math.max(0,Math.min(1,t));
const discX=Array.from({length:17},(_,i)=>Math.cos(i*(Math.PI/8)));
const discY=Array.from({length:17},(_,i)=>Math.sin(i*(Math.PI/8)));
const textScale=1/44;
export class HUD{
  constructor(){
    this.data=new Float32Array(16384*8);
    this.tab=false;this.clear();
  }
  clear(){
    this.layers={};
    this.ballView=null;
    this.flash=this.hurt=this.tipAt=-100;
    this.tip='';this.deadMask=0;this.feed=[];this.record=false;this.top='';
  }
  event(g,prefs,type,a,b,c,d,passes,detail){
    if(type==='accuracy'&&(a.stopError||a.offset!=null||a.recover||a.moved||!a.ok||a.bullet>1)){
      this.tipAt=g.clock;this.tipColor=shotColor(a);
      this.tip=shotTip(a);
    }
    if(type==='equip')this.tipAt=-100;
    if(type==='hit'&&!detail?.secondary){
      if(!a.id){this.flash=g.clock;this.kill=b.hp<=0;this.head=c==='head';this.pierce=passes>0?pierceTip(detail):''}
      else{this.hurt=g.clock;this.from=angle(g.player,a)}
    }
    if(type==='kill'){
      if(b.id&&!b.friend&&g.duelType!==2)this.deadMask|=1<<(b.id-1);
      if(prefs.minimal)return;
      if(this.feed.length>=FEED_LIMIT)this.feed.shift();
      this.feed.push({t:g.clock,from:a.id?a.name:'你',to:b.id?b.name:'你',head:c==='head',gun:a.weapon,user:b.id>0&&!b.friend,pierced:d>0});
    }
    if(type==='end'){
      if(g.ballMode){this.record=saveBallScore(g,prefs);return}
      this.record=g.win&&g.ranked&&(!prefs.best[g.recordIndex]||g.scoredSeconds<prefs.best[g.recordIndex]);
      if(this.record)prefs.best[g.recordIndex]=g.scoredSeconds;
    }
  }
  // One reusable vertex block per stable HUD element. A different layout
  // invalidates the whole set. Never retain a history of text or ammo values.
  layer(name,key,paint,variant=0){
    const block=this.layers[name],start=this.i;
    if(block&&block.key===key&&block.variant===variant){
      this.data.set(block.vertices,start);
      this.i+=block.vertices.length;
      return;
    }
    paint();
    const count=this.i-start;
    if(block&&block.vertices.length===count){
      block.key=key;block.variant=variant;
      block.vertices.set(this.data.subarray(start,this.i));
    }else this.layers[name]={key,variant,vertices:this.data.slice(start,this.i)};
  }
  rect(x,y,w,h,col,a=1,u=-1,v=-1,s=-1,t=-1,btm=a){
    if(w<=0||h<=0)return;
    const x0=x*this.sx-1,x1=(x+w)*this.sx-1,y0=1-y*this.sy,y1=1-(y+h)*this.sy;
    const d=this.data,i=this.i;
    d[i]=d[i+16]=d[i+24]=x0;d[i+8]=d[i+32]=d[i+40]=x1;
    d[i+1]=d[i+9]=d[i+33]=y0;d[i+17]=d[i+25]=d[i+41]=y1;
    d[i+2]=d[i+18]=d[i+26]=u;d[i+10]=d[i+34]=d[i+42]=s;
    d[i+3]=d[i+11]=d[i+35]=v;d[i+19]=d[i+27]=d[i+43]=t;
    this.tint(d,i,col,a,btm);
  }
  // Both triangles share a colour. Split it once per quad, keeping the
  // exact vertex layout, depth order and top-to-bottom gradient.
  tint(d,i,col,a,b){
    d[i+4]=d[i+12]=d[i+20]=d[i+28]=d[i+36]=d[i+44]=((col>>16)&255)/255;
    d[i+5]=d[i+13]=d[i+21]=d[i+29]=d[i+37]=d[i+45]=((col>>8)&255)/255;
    d[i+6]=d[i+14]=d[i+22]=d[i+30]=d[i+38]=d[i+46]=(col&255)/255;
    d[i+7]=d[i+15]=d[i+39]=a;d[i+23]=d[i+31]=d[i+47]=b;
    this.i+=48;
  }
  poly(x1,y1,x2,y2,x3,y3,x4,y4,col,a){
    const d=this.data,i=this.i;
    d[i]=d[i+40]=x1*this.sx-1;d[i+1]=d[i+41]=1-y1*this.sy;
    d[i+8]=x2*this.sx-1;d[i+9]=1-y2*this.sy;
    d[i+16]=d[i+24]=x3*this.sx-1;d[i+17]=d[i+25]=1-y3*this.sy;
    d[i+32]=x4*this.sx-1;d[i+33]=1-y4*this.sy;
    for(let j=i;j<i+48;j+=8)d[j+2]=d[j+3]=-1;
    this.tint(d,i,col,a,a);
  }
  line(x,y,X,Y,w,col,a=1){
    if(x===X&&y===Y)return;
    const f=w*.5/Math.sqrt((x-X)**2+(y-Y)**2);
    const dx=(y-Y)*f,dy=(X-x)*f;
    this.poly(x+dx,y+dy,X+dx,Y+dy,X-dx,Y-dy,x-dx,y-dy,col,a);
  }
  label(txt,x,y,h,c=white,align=0,a=1,shadow=false){
    if(a<=0)return;
    const str=String(txt),k=h*textScale;
    let w=0;
    for(let j=0;j<str.length;j++)w+=(glyphs[str[j]]||glyphs['?'])[4]*k;
    const left=Math.round(x-w*align-6*k),top=Math.round(y-h*.72);
    for(let pass=shadow?0:1;pass<=1;pass++){
      const color=pass?c:0x000610,alpha=pass?a:a*.66;
      let p=left;
      for(let j=0;j<str.length;j++){
        const ch=str[j],g=glyphs[ch]||glyphs['?'];
        if(ch!==' ')this.rect(p,top+(pass?0:1.42),g[2]*k,g[3]*k,color,alpha,g[0]/1024,g[1]/4096,(g[0]+g[2])/1024,(g[1]+g[3])/4096);
        p+=g[4]*k;
      }
    }
    return w;
  }
  helmet(x,y,c){
    this.poly(x-9,y-1,x-6,y-8,x+6,y-8,x+9,y-1,c,1);
    this.rect(x-10,y-2.3,20,3,c);
    this.rect(x-8.2,y+.7,2.8,4,c);
    this.rect(x+5.4,y+.7,2.8,4,c);
    this.poly(x-5.5,y+2.2,x+5.5,y+2.2,x+3,y+7.7,x-3,y+7.7,c,1);
  }
  knife(x,y,c){
    this.rect(x-22,y-2,15,5,c);this.rect(x-8,y-6,2.8,13,c);
    this.poly(x-6,y-3,x+24,y-3,x+12,y+3,x-6,y+4,c,1);
  }
  rifle(x,y,c){
    this.rect(x-9,y-3,21,5.4,c);
    this.rect(x+8,y-2,16,1.8,c);
    this.rect(x+15,y-5,2,3,c);
    this.poly(x-7,y-1,x-22,y-1,x-23,y+5,x-7,y+1,c,1);
    this.line(x-4,y,x-7,y+6,3.2,c);
    this.line(x+2,y+1,x+4,y+5,5,c);this.line(x+4,y+5,x+8,y+8,5,c);
  }
  silhouette(name,x,y,c){
    if(name==='knife'){this.knife(x,y,c);return}
    if(name==='ak'){this.rifle(x,y,c);return}
    if(name==='usp'){
      this.rect(x-25,y-4,21,5,c);this.rect(x-5,y-3,4,2,c);
      this.rect(x-2,y-5,23,6,c);this.rect(x+15,y-7,4,3,c);
      this.line(x+3,y,x+6,y+5,1.4,c);this.rect(x+6,y+4,9,1.3,c);
      this.line(x+14,y,x+17,y+10,7,c);return;
    }
    if(name==='deagle'){
      this.rect(x-15,y-5,29,6,c);this.rect(x-13,y+1,17,1.4,c);
      this.line(x-1,y,x+2,y+5,1.1,c);this.rect(x+2,y+4,7,1.3,c);
      this.line(x+8,y,x+11,y+10,7,c);this.rect(x+7,y-7,4,3,c);
    }else{
      this.rect(x-7,y-2,25,5,c);this.rect(x-26,y-1.5,22,1.7,c);
      this.rect(x-27,y-2.5,4,3,c);this.rect(x-5,y-7,15,3,c);this.rect(x-6,y-8,4,5,c);
      this.rect(x+1,y-5,4,3,c);this.rect(x,y+2,4,5,c);
      this.line(x+9,y+1,x+7,y+8,3,c);this.rect(x+16,y-1,8,6,c);
    }
  }
  scope(x,y,scale,blur){
    const r=Math.min(x,y)*.93,c=0x040509;
    this.layer('scope',0,()=>{
      this.rect(0,0,x-r,2*y,c);this.rect(x+r,0,x-r,2*y,c);
      for(let j=0;j<96;j++){
        const a=Math.PI*j/96,b=Math.PI*(j+1)/96;
        const u=x-r*Math.cos(a),v=x-r*Math.cos(b),h=r*Math.sin(a),k=r*Math.sin(b);
        this.poly(u,0,v,0,v,y-k,u,y-h,c,1);this.poly(u,y+h,v,y+k,v,2*y,u,2*y,c,1);
      }
    });
    // In an even-sized framebuffer the optical axis falls between pixels.
    // Keep a full pixel on either side even at the lowest render quality.
    const half=Math.max(1,Math.round(Math.min(x,y)*2*scale/1080))/scale;
    if(blur>0){
      for(let j=1;j<=3;j++){
        const h=half+j*blur;
        this.rect(x-r,y-h,2*r,2*h,c,.14*blur);this.rect(x-h,y-r,2*h,2*r,c,.14*blur);
      }
    }
    this.rect(x-r,y-half,2*r,2*half,c,1-.48*blur);
    this.rect(x-half,y-r,2*half,2*r,c,1-.48*blur);
  }
  disc(x,y,r,col,alpha){
    let u=x+r,v=y;
    for(let k=1;k<16;k+=2){
      const a=x+r*discX[k+1],b=y+r*discY[k+1];
      this.poly(x,y,u,v,x+r*discX[k],y+r*discY[k],a,b,col,alpha);
      u=a;v=b;
    }
  }
  headshot(x,y,a){
    this.disc(x-1,y-1,6.7,gold,a);
    this.rect(x-5,y+2,8,6,gold,a);
    for(const d of [-1,1]){
      this.line(x-1+1.4*d,y+1,x-1+4.5*d,y-.3,2.5,ink,a);
      this.line(x+5,y-5,x+9,y-5+4*d,1.5,gold,a);
      this.rect(x-1.5+d*1.6,y+5,1,3,ink,a);
    }
    this.line(x+6,y-5,x+11,y-5,1.6,gold,a);
  }
  roundHeader(g){
    const balls=g.ballMode,rnd=g.session.rounds+(g.ended?0:1);
    const color=balls?0x0875ed:gold;
    const level=g.duelType===2||balls||g.loopFlash||g.practice===5?'':difficulties[g.level].name+dot;
    const title=(seriesLabel(g)||'第 '+pad(rnd)+' 回合')+'   /   '+level+modeName(g);
    this.layer('header',color+'|'+title,()=>{
      this.line(43,47,53,30,5,color);this.line(53,47,63,30,5,color);
      this.label(title,77,39,15,white,0,1,true);
    });
  }
  preparation(g,x){
    const top=g.ballMode?24:70,col=g.ballMode?0x97cdff:gold;
    this.rect(x-76,top,152,50,ink,.93);
    const remaining=Math.ceil(g.freeze/1000);
    this.layer('prep',remaining,()=>{
      this.label('准备',x-21,top+24,18,white,.5);
      this.label(remaining,x+26,top+24,32,col,.5);
    },top);
    this.rect(x-76,top+47,152,3,white,.18);
    this.rect(x-76,top+47,152*g.freeze/(g.freezeMax||3000),3,col);
  }
  velocity(g,x,h){
    const p=g.player,balls=g.ballMode,v=speed(p),max=topSpeed(p);
    const ready=readyToAim(p),drill=g.practice===1?stopIndicator(g,ready):null;
    const state=balls?ballStance(g):drill?.label||stanceLabel(p);
    const col=balls?(state==='可点击'?good:0xb9dcff):drill?.color??(ready?good:bad);
    const limit=speedLimit(p);
    // Keep the raw speed in the cache key. The bar can move even while
    // the rounded speed label stays the same.
    const pressed=balls?'floor|'+g.input.f+'|'+g.input.s:g.input.s;
    const key=state+'|'+col+'|'+pressed+'|'+max+'|'+limit;
    this.layer('velocity',key,()=>{
      if(balls)this.rect(x-151,h-70,302,43,ink,.95);
      else this.rect(x-74,h-66,148,38,ink,.32);
      const velocity=Math.round(v);
      this.layer('speed',balls?-1-velocity:velocity,()=>this.label(velocity+' u/s',x-67,h-51,15,white,0,1,!balls));
      this.layer('stance',state+'|'+col+'|'+balls,()=>this.label(state,x+67,h-51,13,col,1,1,!balls));
      this.rect(x-67,h-37,134,4,white,.26);this.rect(x-67,h-37,134*clip(v/max),4,col);
      this.rect(x-67+134*limit/max,h-39,2,8,white);
      for(let d=balls?-2:-1;d<=(balls?2:1);d++){
        if(!d)continue;
        const depth=Math.abs(d)===2;
        const q=x+d*(depth?64:95),on=depth?-d===2*g.input.f:d===g.input.s;
        this.rect(q-13,h-61,26,26,on?(balls?0x8ecbff:gold):balls?0x3b4c60:ink,on?1:.64);
        this.label(depth?(d<0?'W':'S'):(d<0?'A':'D'),q,h-48,14,on?ink:white,.5);
      }
    },v);
  }
  ballHUD(g,s,w,h){
    const v=this.ballView=ballValues(g,s,this.ballView),x=w/2;
    const blue=0x73baff,muted=0xe2edf9,rule=0xa3b5cc;
    if(!s.minimal){
      this.rect(24,h-138,181,117,ink,.48);
      this.rect(w-205,h-138,181,117,ink,.48);
      this.rect(w-226,17,202,44,ink,.5);
    }
    if(g.plan)this.label(planLabel(g.plan),w-38,84,17,0x155195,1);
    if(g.freeze)this.preparation(g,x);
    else if(!g.ended){
      this.label(clock(v.time),x,39,30,white,.5,1,true);
      this.rect(x-58,63,116*v.remaining,3,blue);
    }
    if(!s.minimal){
      this.roundHeader(g);
      const paceWidth=this.label(v.rate,w-38,39,21,white,1);
      this.label('每分钟命中',w-48-paceWidth,39,15,muted,1);
      const u=w-139-paceWidth;
      this.disc(u,39,8,blue,1);this.disc(u,39,6,0xffffff,1);
      this.line(u,39,u+3,35,1.8,blue);this.rect(u-3,27,6,2,blue);
      this.label('命中率  '+v.accuracy,38,h-115,16,muted);
      this.disc(52,h-75,11,blue,1);this.disc(52,h-75,8.6,0xffffff,1);
      this.disc(52,h-75,2.5,blue,1);
      for(const d of [-1,1]){
        this.line(52+d*6,h-75,52+d*15,h-75,2.6,blue);
        this.line(52,h-75+d*6,52,h-75+d*15,2.6,blue);
      }
      const end=75+this.label(v.hits,75,h-75,42,white);
      this.label('/ '+v.shots,end+7,h-70,25,muted);
      this.label((g.run===3?'最高连中  ':'最高分  ')+(v.high||'—'),w-38,h-115,16,muted,1);
      this.label(v.score,w-64,h-75,42,white,1);
      this.label('分',w-38,h-69,18,blue,1);
      for(let i=0;i<10;i++){
        const q=38+i*15;
        this.rect(q,h-42,13.7,5,rule);
        this.rect(q,h-42,13.7*clip(10*v.ratio-i),5,blue);
      }
      for(let i=0;i<20;i++){
        const q=w-187+i*7.5;
        this.rect(q,h-42,6.5,5,rule);
        this.rect(q,h-42,6.5*clip(20*v.progress-i),5,blue);
      }
    }
    const moving=showBallMotion(g,s);
    if(moving)this.velocity(g,x,h);
    const tip=ballTip(g);
    if(tip){
      const y=h-(moving?97:49);
      this.rect(x-139,y-17,278,34,ink,.91);
      this.label(tip,x,y,17,tip===g.player.balls.message?0xff9f86:0xa6d4ff,.5);
    }
    if(g.ended)this.rect(0,0,w,h,0x061426,.35);
  }
  killRow(mark,w,feedY,a){
    const q=w-125,extra=mark.pierced?42:0;
    this.rect(q-93-extra,feedY-16,186+extra,32,ink,.86*a);
    this.rect(q+90,feedY-16,3,32,mark.user?selfBlue:foeRed,a);
    this.label(mark.from,q-37-extra,feedY,14,mark.user?selfBlue:foeRed,1,a);
    this.silhouette(mark.gun,q-3-extra,feedY,white);
    if(mark.pierced)this.label('穿射',q+2,feedY,13,gold,.5,a);
    if(mark.head)this.headshot(q+29,feedY,a);
    this.label(mark.to,q+40,feedY,14,mark.user?foeRed:selfBlue,0,a);
  }
  prepareGraph(meter){
    // This runs after Metal has copied and submitted the frame. Build into
    // scratch space so even the most recent HUD buffer remains readable.
    const dst=this.data,end=this.i;
    this.data=this.plotBuffer??=new Float32Array(16384);
    this.i=0;
    this.graph(meter,meter.last);
    this.data=dst;this.i=end;
  }
  graph(meter,stamp){
    this.plottedHitches=meter.hitches;
    this.layer('graph',stamp,()=>{
      this.rect(24,70,355,94,ink,.8);
      if(meter.costs)this.label(meter.costs,35,151,11,good);
      this.label((meter.detail||'0.1% LOW —')+'  /  '+gpuLabel(meter.gpu),35,86,11,dim);
      this.rect(35,113,330,1,0xff925f,.48);
      meter.chart((j,a,b,badFrame)=>this.line(35+j*2.77,138-a,35+(j+1)*2.77,138-b,1.45,badFrame?bad:good));
    });
  }
  result(g,s,page,x,y){
    const st=g.stats;
    const wall=s.marker&&g.pierce,notes=resultNotes(g);
    const tip=g.ballMode?null:coachTip(g);
    if(tip&&!g.drill?.fault)notes.unshift('下次 · '+tip);
    const brake=s.coach&&(g.lastBrake?.offset!=null||!!g.lastBrake?.stopError);
    const height=149+notes.length*24+(page?226:0)+(wall?30:0)+(brake?28:0),top=y-height*.5-20;
    this.rect(x-222,top,444,height,ink,.96);
    this.rect(x-222,top,444,3,g.win?0x50adff:bad);
    this.label(resultTitle(g),x-192,top+34,26,g.win?0x97cdff:white);
    this.label(g.ballMode?ballPoints(g)+' 分':g.run===3&&!g.retrying?(g.priorKills+st.kills)+' 杀':g.scoredSeconds.toFixed(g.practice>=3?3:2)+' s',x+192,top+34,20,white,1);
    this.rect(x-192,top+61,384,1,white,.18);
    this.label(g.practice===1?'击杀  '+st.kills+'       伤害  '+st.dmg+'       急停成功  '+st.braked+'/'+st.moving:g.practice===5?placementResult(g):g.ballMode?ballResult(g)[0]:g.loopFlash?loopScore(g):g.drill?.single?'本侧重练 · 不计战绩':g.practice===2?'清点  '+g.drill.rounds.length+'/'+g.drill.total+'       击杀  '+st.kills+'       命中率  '+rate(st.hits,st.shots):'击杀  '+st.kills+(g.duelType===2?'':'/'+g.count)+'      爆头  '+st.hs+'      停稳率  '+rate(st.good,st.first),x,top+83,16,white,.5);
    if(page){
      const r=page===g.flick?{flick:page}:page;
      const X=x-192,Y=top+110;
      this.rect(X,Y,208,208,0x0b131c);
      plotReview(r,208,(a,b,u,v,l,c)=>this.line(X+a,Y+b,X+u,Y+v,l,c),
        (a,b,w,c)=>this.rect(X+a-w/2,Y+b-w/2,w,w,c));
      reviewText(r).forEach((s,i)=>this.label(s,x+38,Y+16+i*24+(i>=3?10:0),i===7?11:i?14:17,reviewColor(r,i)));
    }
    notes.forEach((str,i)=>this.label(str,x,top+height-57-(wall?30:0)-(brake?28:0)-(notes.length-1-i)*24,15,str.startsWith('下次')?gold:0xc3dfff,.5));
    if(brake)this.label('末次'+shotTip(g.lastBrake),x,top+height-57-(wall?30:0),14,shotColor(g.lastBrake),.5);
    if(wall)this.label('末次穿射'+dot+pierceTip(wall),x,top+height-57,14,gold,.5);
    this.resultBottom=top+height;
  }
  paint(g,s,pw,ph,fps,world,timing,meter){
    const scale=Math.min(ph/870,pw/1210),w=pw/scale,h=ph/scale,x=w*.5,y=h*.5;
    if(this.width!==pw||this.height!==ph){
      this.layers={};this.width=pw;this.height=ph;
    }
    this.sx=2/w;this.sy=2/h;this.i=0;
    if(g.tape?.playing){
      const tape=g.tape;
      if(tape.view.camera.zoom)this.scope(x,y,scale,0);
      else{this.rect(x-6,y-1,12,2,0x74ffad);this.rect(x-1,y-6,2,12,0x74ffad)}
      paintCoach(g,world,w,h,(...args)=>this.line(...args));
      this.rect(x-285,h-167,570,132,ink,.95);
      if(tape.paused)this.label(tape.legend,x,h-186,14,white,.5,1,true);
      this.label(tape.event+' / '+tape.tip,x,h-142,16,gold,.5);
      this.label(tape.label,x-240,h-106,16,tape.id?foeRed:selfBlue);this.label(tape.lead,x+240,h-106,15,0x84c6ff,1);
      this.rect(x-240,h-86,480,3,white,.18);this.rect(x-240,h-86,480*tape.fraction,3,0x5cafff);
      this.rect(x-241+480*tape.mark/tape.duration,h-90,3,11,gold);
      this.label(replayKeys(g),x,h-62,14,dim,.5);
      return this.i/8;
    }
    const p=g.player,now=g.clock+g.after,st=g.stats;
    const knife=p.weapon==='knife',gun=guns[p.weapon];
    if(g.ballMode){
      this.ballHUD(g,s,w,h);
    }else{
    if(world&&g.duel?.phase==='flight'&&!g.ended)
      paintOrb(g,world,w,h,(...v)=>this.line(...v),(...v)=>this.disc(...v));
    if(p.zoom&&!g.ended)this.scope(x,y,scale,scopeBlur(p));
    const grd=(y,h,c,a,b)=>this.rect(0,y,w,h,c,a,-1,-1,-1,-1,b);
    grd(h-163,163,0x09131e,0,.57);grd(0,104,0x0f1824,.33,0);
    const hurt=s.minimal?0:clip((.48-now+this.hurt)*2.95);
    if(hurt){
      grd(0,168,0xda3927,.49*hurt,0);grd(h-184,184,0xda3927,0,.49*hurt);
      for(let i=0;i<18;i++){
        const a=this.from-p.yaw+(i-9)*.042;
        this.line(x+Math.sin(a)*81,y-Math.cos(a)*81,x+Math.sin(a+.044)*81,y-Math.cos(a+.044)*81,4,0xff4934,hurt*(1-Math.abs(i-8.5)/10));
      }
    }
    if(g.practice===2&&(!g.noGuide||g.ended)){
      paintGate(g,world,w,h,(...v)=>this.line(...v));
      this.rect(26,y-124,160,248,ink,.92);
      const title=routeLabel(g.drill),guide=routeGuide(g);
      this.layer('routeTitle',title,()=>this.label(title,106,y-105,16,white,.5));
      const line=(u,v,a,b,l,c)=>this.line(30+u,y-92+v,30+a,y-92+b,l,c);
      this.layer(g.drill.turn?'turnMap':'laneMap',trailKey(g.drill),()=>plotTrail(g.drill,line));
      plotMarkers(g,line,(u,v,r,c)=>this.disc(30+u,y-92+v,r,c,1));
      this.layer('routeGuide',guide,()=>this.label(guide,106,y+104,14,0x9bd0ff,.5));
    }
    if(g.plan){
      const plan=planLabel(g.plan);
      this.layer('plan',plan,()=>this.label(plan,w-34,h-192,17,white,1,1,true));
    }
    if(!s.minimal){
    this.roundHeader(g);
    if(g.practice===5){
      this.rect(x-183,20,366,34,ink,.91);
      this.rect(x-183,54,366,2,0x439dff);
      const title=placementLine(g);
      this.layer('placement',title,()=>this.label(title,x,37,16,white,.5));
    }
    if(g.exercise?.kind!=='mixed'&&!g.advanced&&g.duelType!==2&&g.practice!==2&&g.practice!==5){
      let mask=this.deadMask;
      for(let j=0;j<g.count;j++)if(g.bots[j].hp<=0)mask|=1<<j;
      this.layer('roster',g.count*1024+mask,()=>{
        for(let j=0;j<g.count;j++){
          const q=x+(j-(g.count-1)/2)*41,dead=mask&(1<<j);
          this.poly(q-15,21,q+19,21,q+15,55,q-19,55,ink,dead?.52:.83);
          if(!dead){this.helmet(q,38,0xff6868);this.rect(q-19,54,34,2.3,0xff6868)}
          else{this.line(q-6,32,q+6,44,2.2,0xb7bec3);this.line(q-6,44,q+6,32,2.2,0xb7bec3)}
        }
      });
    }
    }
    if(g.freeze>0)this.preparation(g,x);
    else if(!s.minimal){
      const text=clock(g.practice===4?g.scoredSeconds:g.clock);
      this.layer('clock',text,()=>this.label(text,x,76,20,white,.5,1,true));
    }
    if(s.minimal)this.feed.length=0;
    while(this.feed.length&&this.feed[0].t+feedSeconds<=now)this.feed.shift();
    // Entries are immutable. Key each row by the entry now occupying it
    // so that removing the oldest kill also moves the surviving rows.
    for(let i=0;i<this.feed.length;i++){
      const mark=this.feed[i],a=clip((mark.t+feedSeconds-now)*3.5);
      if(a===1)this.layer(feedSlots[i],mark,()=>this.killRow(mark,w,43+i*36,1));
      else if(a>0)this.killRow(mark,w,43+i*36,a);
    }
    const health=p.hp<=30?bad:selfBlue,ammo=p.mag<=Math.ceil(gun.size*.2)?bad:white;

    if(!g.loopFlash){
    this.layer('health',p.hp,()=>{
      this.rect(47,h-90,9,27,health);this.rect(38,h-81,27,9,health);
      this.label(p.hp,73,h-75,42,p.hp<=30?bad:white,0,1,true);
      for(let i=0;i<10;i++){
        const q=38+i*15;
        this.rect(q,h-42,13.7,5.1,white,.24);
        this.rect(q,h-42,13.7*clip((p.hp-i*10)/10),5.1,health);
      }
    });
    if(!s.minimal){
    if(knife){
      this.layer('knife',g.primary,()=>{
        this.knife(w-130,h-83,gold);
        this.label('匕首',w-38,h-83,26,white,1,1,true);
        this.label('1  切回 '+guns[g.primary].name,w-38,h-45,15,white,1,1,true);
      });
    }else{
    this.layer('ammo',p.weapon+'|'+p.mag+'|'+(p.infinite?'inf':p.reserve),()=>{
      this.silhouette(p.weapon,w-130,h-116,white);this.label(gun.name,w-39,h-116,16,white,1,1,true);
      this.label(p.mag,w-107,h-75,42,ammo,1,1,true);
      this.label('/',w-100,h-73,23,white,0,1,true);
      if(p.infinite)this.label('∞',w-71,h-74,34,gold,.5,1,true);
      else this.label(p.reserve,w-86,h-73,23,white,0,1,true);
      if(!p.infinite)for(let j=0;j<3;j++){
        const q=w-62+7.7*j;this.line(q,h-64,q+4,h-81,4,white,j<p.reserve?1:.2)
      }
      for(let i=0;i<gun.size;i++)this.rect(w-187+i*150/gun.size,h-42,150/gun.size-1,5.1,gold,i<p.mag?1:.17);
    });
    const bolt=g.ended?-1:boltProgress(p);
    if(bolt>=0){
      this.rect(w-187,h-33,150,3,ink,.65);
      this.rect(w-187,h-33,150*bolt,3,0x83e4d8);
    }
    }
    const turn=s.airCoach&&!g.ended&&turnTip(p);
    if(turn||s.coach&&!knife){
      this.velocity(g,x,h);
      const alpha=clip((this.tipAt+.89-now)*5);
      const feedback=s.coach&&!knife&&alpha>0;
      if(turn){
        const top=h-(feedback?139:104);
        const width=p.airTurn.previous?262:222;
        this.rect(x-width/2,top,width,30,ink,.83);
        this.label(turn,x,top+15,p.airTurn.previous?14:15,gold,.5);
      }
      if(feedback){
        this.rect(x-138,h-104,276,30,ink,.83*alpha);
        if(alpha===1)this.layer('tip',this.tip+'|'+this.tipColor,()=>this.label(this.tip,x,h-89,14,this.tipColor,.5));
        else this.label(this.tip,x,h-89,14,this.tipColor,.5,alpha);
      }
    }
    }
    }
    }
    if(!s.minimal&&s.frameGraph&&meter&&!g.ended){
      const stamp=this.layers.graph?.key;
      // Layout changes and spikes invalidate the graph immediately. Without
      // a post-submit callback (e.g. tests), refresh it here at least at 10 Hz.
      const fresh=stamp<=meter.last&&meter.last-stamp<100&&this.plottedHitches===meter.hitches;
      this.graph(meter,fresh?stamp:meter.last);
    }
    if(!s.minimal&&s.inputMeter&&timing)this.layer('timing',timing,()=>this.label(timing,11,h-28,12,0xa1f49a,0,1,true));
    if(!s.minimal&&s.fps&&fps)this.layer('fps',fps,()=>this.label(fps,11,h-14,12,0xa1f49a,0,1,true));
    if(p.reload>0&&!g.ended){
      this.layer('reload',0,()=>this.label('换弹中',x,y+69,15,white,.5,1,true));
      this.rect(x-58,y+85,116,4,ink,.61);this.rect(x-58,y+85,116*(1-p.reload/gun.reload),4,gold);
    }
    if(!g.ended){
      const sx=horizontalScale(s.viewMode);
      const offset=s.follow&&!knife&&p.weapon!=='awp'?sight(p,aimScale(w,h,s.viewMode)):null;
      const q=x+(offset?sx*offset[0]:0),r=y+(offset?offset[1]:0);
      const {x:lenX,y:lenY,gap,weight:size}=s.reticle;
      if(p.weapon!=='awp'){
        const paint=()=>{
          for(let j=0;j<2;j++){
            const c=j?palette[s.color]:0x0b1519,e=j?0:g.ballMode?1:.85;
            for(const d of [-1,1]){
              const ax=d>0?gap:-gap-lenX,ay=d>0?gap:-gap-lenY;
              this.rect(q+ax-e,r-size/2-e,lenX+2*e,size+2*e,c);
              this.rect(q-size/2-e,r+ay-e,size+2*e,lenY+2*e,c);
            }
          }
        };
        if(q===x&&r===y)this.layer('cross',lenX+'|'+lenY+'|'+gap+'|'+size+'|'+s.color,paint,!!g.ballMode);
        else paint();
      }
      const ht=now-this.flash,alpha=!s.minimal&&s.marker?clip(((this.kill?.229:.141)-ht)*12):0;
      if(!s.minimal&&s.marker&&this.pierce&&ht>=0&&ht<.60){
        const a=clip((.60-ht)*6);
        this.rect(x-147,y+36,294,26,ink,.80*a);
        this.label('穿射 · '+this.pierce,x,y+49,14,gold,.5,a);
      }
      if(alpha)for(const i of [-1,1])for(const j of [-1,1]){
        const b=10+3*clip(1-ht*7);
        this.line(q+i*b,r+j*b,q+i*(b+5),r+j*(b+5),2,this.head?gold:this.kill?bad:white,alpha);
      }
      if(needsDrillHUD(g)){
        const opacity=flashOpacity(g.duel,g.clock);
        if(opacity>0)this.rect(0,0,w,h,s.dimFlash?0x131c27:0xffe5c1,opacity);
        const tip=g.exercise?.kind==='mixed'||g.exercise?.variant?.test?'':practiceHint(g)||drillHint(g);
        if(tip){
          this.rect(x-171,140,342,32,ink,.85);
          this.layer('hint',tip,()=>this.label(tip,x,156,16,0xa6d4ff,.5));
        }
      }
    }else{
      // The selected page is replaced on split, browse and retry. Paint
      // the changing countdown, pause hint and tab separately.
      const page=g.ghostPage?g.ghost:g.flick?.path?g.flick:s.review&&g.summary;
      const style=(s.coach?1:0)|(s.marker?2:0);
      this.layer('result',page||st,()=>this.result(g,s,page,x,y),style);
      const bottom=this.resultBottom;
      const note=endNote(g,s,this.record),size=g.canRetry?13:14;
      this.layer('note',size+'|'+note,()=>this.label(note,x,bottom-25,size,dim,.5),bottom);
      if(autoAdvance(g,s))this.rect(x-222,bottom-3,444*clip(1-g.after/roundDelay(g)),3,0x50adff);
    }
    if(this.tab){
      const title=g.duelType===2?'极限生存  /  '+survivalName(g.stats.kills):g.exercise?.kind==='mixed'?'综合实战 · '+difficulties[g.level].name:g.practice===5?'站桩定位  /  '+g.count+' 人':g.ballMode?modeName(g)+(g.run===3?'  /  不限时':'  /  30 秒'):g.practice===2?difficulties[g.level].name+' · 预瞄  /  自由清点':g.loopFlash?'连续回拉   /   每组五闪':difficulties[g.level].name+'   /   '+(g.practice===10?2:1)+' V '+g.count+'   /   '+(g.practice===3?transferNames[g.transferGun]:guns[g.primary].name),rows=statRows(g);
      let key=title;
      for(const [label,n] of rows)key+='|'+label+'|'+n;
      this.layer('tab',key,()=>{
        this.rect(x-262,y-235,524,470,ink,.975);
        this.label(title,x-225,y-205,19,gold);
        this.rect(x-224,y-178,448,1,white,.23);
        rows.forEach(([k,n],i)=>{
          const X=x+((i%3)-1)*158,Y=y-141+74*(i/3|0);
          this.label(n,X,Y,25,white,.5);this.label(k,X,Y+29,14,dim,.5);
        });
      });
    }
    if(this.i>this.data.length)throw Error('HUD capacity');
    return this.i/8;
  }
}
