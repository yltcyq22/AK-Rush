import {ballValues,ballTip,ballResult,saveBallScore,ballPoints,ballColumns,ROUND_MS} from './balls.js';
import {angle,wrap,clamp,MAX} from './arena.js';
import {plotRoute,routeGuide,paintGate} from './course.js';
import {planLabel} from './plan.js';
import {replayKeys,coachTip,paintCoach} from './replay.js';
import {practiceHint} from './practice.js';
import {flashOpacity,drillHint,paintOrb} from './flash.js';
import {gpuLabel,loopScore,resultNotes,resultTitle,roundDelay,turnTip,statRows,modeName,transferNames,shotTip,shotColor,pierceTip,plotReview,reviewText,reviewColor,endNote} from './training.js';
import {boltProgress,speed,speedLimit,readyToAim,scopeBlur,stanceLabel,sight,guns} from './physics.js';
import {difficulties} from './match.js';
import {aimScale,horizontalScale} from './view.js';
import glyphs from '../mac/glyphs.json';
const selfBlue=0x69baff,foeRed=0xff8181;
const white=0xfbfcff,dim=0xdde2ea,gold=0xffbe40,ink=0x101923,good=0x74e3af,bad=0xff7659;
const palette=[0x78ff79,0x72f5ff,0xffffff,0xffe345,0xff699c];
const rate=(n,total)=>total?Math.round(100*n/total)+'%':'—';
const pad=n=>n<10?'0'+n:''+n;
const clock=t=>pad(t/60|0)+':'+pad(t%60|0)+'.'+((t*10|0)%10);
const dot='  ·  ';
const clip=t=>Math.max(0,Math.min(1,t));
const textScale=1/44;
export class HUD{
  constructor(){
    this.data=new Float32Array(16384*8);
    this.tab=false;this.clear();
  }
  clear(){
    this.flash=this.hurt=this.tipAt=-100;
    this.tip='';this.deadMask=0;this.feed=[];this.record=false;this.top='';
  }
  event(g,prefs,type,a,b,c,d,passes,detail){
    if(type==='accuracy'&&(a.offset!=null||a.recover||a.moved||!a.ok||a.bullet>1)){
      this.tipAt=g.clock;this.tipColor=shotColor(a);
      this.tip=shotTip(a);
    }
    if(type==='equip')this.tipAt=-100;
    if(type==='hit'){
      if(!a.id){this.flash=g.clock;this.kill=b.hp<=0;this.head=c==='head';this.pierce=passes>0?pierceTip(detail):''}
      else{this.hurt=g.clock;this.from=angle(g.player,a)}
    }
    if(type==='kill'){
      if(b.id)this.deadMask|=1<<(b.id-1);
      this.feed.push({t:g.clock,from:a.id?a.name:'你',to:b.id?b.name:'你',head:c==='head',gun:a.weapon,user:b.id>0,pierced:d>0});
    }
    if(type==='end'){
      if(g.ballMode){this.record=saveBallScore(g,prefs);return}
      this.record=g.win&&g.ranked&&(!prefs.best[g.recordIndex]||g.scoredSeconds<prefs.best[g.recordIndex]);
      if(this.record)prefs.best[g.recordIndex]=g.scoredSeconds;
    }
  }
  pt(x,y,u,v,color,opacity){
    const d=this.data,i=this.i;
    d[i]=x*this.sx-1;d[i+1]=1-y*this.sy;d[i+2]=u;d[i+3]=v;
    d[i+4]=((color>>16)&255)/255;d[i+5]=((color>>8)&255)/255;d[i+6]=(color&255)/255;d[i+7]=opacity;
    this.i+=8;
  }
  rect(x,y,w,h,col,a=1,u=-1,v=-1,s=-1,t=-1,btm=a){
    if(w<=0||h<=0)return;
    this.pt(x,y,u,v,col,a);this.pt(x+w,y,s,v,col,a);this.pt(x,y+h,u,t,col,btm);
    this.pt(x,y+h,u,t,col,btm);this.pt(x+w,y,s,v,col,a);this.pt(x+w,y+h,s,t,col,btm);
  }
  poly(x1,y1,x2,y2,x3,y3,x4,y4,col,a){
    this.pt(x1,y1,-1,-1,col,a);this.pt(x2,y2,-1,-1,col,a);this.pt(x3,y3,-1,-1,col,a);
    this.pt(x3,y3,-1,-1,col,a);this.pt(x4,y4,-1,-1,col,a);this.pt(x1,y1,-1,-1,col,a);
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
        if(ch!==' ')this.rect(p,top+(pass?0:1.42),g[2]*k,g[3]*k,color,alpha,g[0]/1024,g[1]/2048,(g[0]+g[2])/1024,(g[1]+g[3])/2048);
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
    this.rect(0,0,x-r,2*y,c);this.rect(x+r,0,x-r,2*y,c);
    for(let j=0;j<96;j++){
      const a=Math.PI*j/96,b=Math.PI*(j+1)/96;
      const u=x-r*Math.cos(a),v=x-r*Math.cos(b),h=r*Math.sin(a),k=r*Math.sin(b);
      this.poly(u,0,v,0,v,y-k,u,y-h,c,1);this.poly(u,y+h,v,y+k,v,2*y,u,2*y,c,1);
    }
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
    const step=Math.PI/8;
    let u=x+r,v=y;
    for(let k=1;k<16;k+=2){
      const a=x+r*Math.cos((k+1)*step),b=y+r*Math.sin((k+1)*step);
      this.poly(x,y,u,v,x+r*Math.cos(k*step),y+r*Math.sin(k*step),a,b,col,alpha);
      u=a;v=b;
    }
  }
  paint(g,s,pw,ph,fps,world,timing,meter){
    const scale=Math.min(ph/870,pw/1210),w=pw/scale,h=ph/scale,x=w*.5,y=h*.5;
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
    const p=g.player,now=g.clock+g.after,st=g.stats,ss=g.session;
    const knife=p.weapon==='knife',gun=guns[p.weapon];
    if(g.ballMode){
      const b=p.balls,values=ballValues(g,s);
      this.rect(0,0,w,61,0xffffff);
      this.rect(0,61,w,2.4,0xe4ebf4);
      this.rect(0,61,w*b.ticks/ROUND_MS,2.4,0x1178f8);
      for(let i=0;i<6;i++){
        const col=x+(i-2.5)*112;
        this.label(ballColumns[i],col,18,12,0x59677d,.5);
        this.label(values[i],col,41,21,i===4?0x0666dd:0x192a41,.5);
      }
      if(g.freeze)this.label(Math.ceil(g.freeze/1000),x,y-105,61,0x116de6,.5);
      const tip=ballTip(g);
      if(tip)this.label(tip,x,h-58,17,!b.hit&&g.clock-b.last<.26?0xb73a29:0x125abb,.5);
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
      this.label(g.drill.single?'单段重练':'清点  '+g.drill.rounds.length+' / 8',106,y-105,16,white,.5);
      plotRoute(g,(u,v,a,b,l,c)=>this.line(30+u,y-92+v,30+a,y-92+b,l,c),
        (u,v,r,c)=>this.disc(30+u,y-92+v,r,c,1));
      this.label(routeGuide(g),106,y+104,14,0x9bd0ff,.5);
    }
    if(g.plan)this.label(planLabel(g.plan),w-34,h-192,17,white,1,1,true);
    if(!s.minimal){
    const rnd=ss.rounds+(g.ended?0:1);
    this.line(43,47,53,30,5,gold);this.line(53,47,63,30,5,gold);
    this.label('第 '+pad(rnd)+' 回合   /   '+(g.loopFlash||g.practice===2?'':difficulties[g.level].name+dot)+modeName(g),77,39,15,white,0,1,true);
    for(let j=0;!g.advanced&&g.practice!==2&&j<g.count;j++){
      const q=x+(j-(g.count-1)/2)*41,dead=g.bots[j].hp<=0||this.deadMask&(1<<j);
      this.poly(q-15,21,q+19,21,q+15,55,q-19,55,ink,dead?.52:.83);
      if(!dead){this.helmet(q,38,0xff6868);this.rect(q-19,54,34,2.3,0xff6868)}
      else{this.line(q-6,32,q+6,44,2.2,0xb7bec3);this.line(q-6,44,q+6,32,2.2,0xb7bec3)}
    }
    }
    if(g.freeze>0){
      const sec=Math.ceil(g.freeze/1000);
      this.rect(x-76,70,152,50,ink,.89);
      this.label('准备',x-21,94,18,white,.5);
      this.label(sec,x+26,94,32,gold,.5);
      this.rect(x-76,117,152,3,white,.18);
      this.rect(x-76,117,152*g.freeze/(g.freezeMax||3000),3,gold);
    }else if(!s.minimal)this.label(clock(g.practice===4?g.scoredSeconds:g.clock),x,76,20,white,.5,1,true);
    let feedY=43;
    if(!s.minimal)for(const mark of this.feed){
      const a=clip((mark.t+3.15-now)*3.5);
      if(!a)continue;
      const q=w-125,extra=mark.pierced?42:0;
      this.rect(q-93-extra,feedY-16,186+extra,32,ink,.86*a);
      this.rect(q+90,feedY-16,3,32,mark.user?selfBlue:foeRed,a);
      this.label(mark.from,q-37-extra,feedY,14,mark.user?selfBlue:foeRed,1,a);
      this.silhouette(mark.gun,q-3-extra,feedY,white);
      if(mark.pierced)this.label('穿射',q+2,feedY,13,gold,.5,a);
      if(mark.head)this.label('×',q+30,feedY,19,gold,.5,a);
      this.label(mark.to,q+40,feedY,14,mark.user?foeRed:selfBlue,0,a);
      feedY+=36;
    }
    const health=p.hp<=30?bad:selfBlue,ammo=p.mag<=Math.ceil(gun.size*.2)?bad:white;

    if(!g.loopFlash){
    this.rect(47,h-90,9,27,health);this.rect(38,h-81,27,9,health);
    this.label(p.hp,73,h-75,42,p.hp<=30?bad:white,0,1,true);
    for(let i=0;i<10;i++){
      const q=38+i*15;
      this.rect(q,h-42,13.7,5.1,white,.24);
      this.rect(q,h-42,13.7*clip((p.hp-i*10)/10),5.1,health);
    }
    if(!s.minimal){
    if(knife){
      this.knife(w-130,h-83,gold);
      this.label('匕首',w-38,h-83,26,white,1,1,true);
      this.label('1  切回 '+guns[g.primary].name,w-38,h-45,15,white,1,1,true);
    }else{
    this.silhouette(p.weapon,w-130,h-116,white);this.label(gun.name,w-39,h-116,16,white,1,1,true);
    this.label(p.mag,w-107,h-75,42,ammo,1,1,true);
    this.label('/',w-100,h-73,23,white,0,1,true);
    if(p.infinite)this.label('∞',w-71,h-74,34,gold,.5,1,true);
    else this.label(p.reserve,w-86,h-73,23,white,0,1,true);
    if(!p.infinite)for(let j=0;j<3;j++){
      const q=w-62+7.7*j;this.line(q,h-64,q+4,h-81,4,white,j<p.reserve?1:.2)
    }
    for(let i=0;i<gun.size;i++)this.rect(w-187+i*150/gun.size,h-42,150/gun.size-1,5.1,gold,i<p.mag?1:.17);
    const bolt=g.ended?-1:boltProgress(p);
    if(bolt>=0){
      this.rect(w-187,h-33,150,3,ink,.65);
      this.rect(w-187,h-33,150*bolt,3,0x83e4d8);
    }
    }
    const turn=s.airCoach&&!g.ended&&turnTip(p);
    if(turn||s.coach&&!knife){
      const ok=readyToAim(p),col=ok?good:bad,v=speed(p);
      this.rect(x-74,h-66,148,38,ink,.32);
      this.label(Math.round(v)+' u/s',x-67,h-51,15,white,0,1,true);
      this.label(stanceLabel(p),x+67,h-51,13,col,1,1,true);
      this.rect(x-67,h-37,134,4,white,.26);this.rect(x-67,h-37,134*clip(v/MAX),4,col);
      this.rect(x-67+134*speedLimit(p)/MAX,h-39,2,8,white);
      for(const d of [-1,1]){
        const q=x+d*95,on=d===g.input.s;
        this.rect(q-13,h-61,26,26,on?gold:ink,on?1:.64);
        this.label(d<0?'A':'D',q,h-48,14,on?ink:white,.5);
      }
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
        this.label(this.tip,x,h-89,14,this.tipColor,.5,alpha);
      }
    }
    }
    }
    }
    if(!s.minimal&&s.frameGraph&&meter&&!g.ended){
      this.rect(24,70,355,94,ink,.8);
      if(meter.costs)this.label(meter.costs,35,151,11,good);
      this.label((meter.detail||'0.1% LOW —')+'  /  '+gpuLabel(meter.gpu),35,86,11,dim);
      this.rect(35,113,330,1,0xff925f,.48);
      meter.chart((j,a,b,badFrame)=>this.line(35+j*2.77,138-a,35+(j+1)*2.77,138-b,1.45,badFrame?bad:good));
    }
    if(!s.minimal&&s.inputMeter&&timing)this.label(timing,11,h-28,12,g.ballMode?0x506379:0xa1f49a,0,1,!g.ballMode);
    if(!s.minimal&&s.fps&&fps)this.label(fps,11,h-14,12,g.ballMode?0x506379:0xa1f49a,0,1,!g.ballMode);
    if(p.reload>0&&!g.ended){
      this.label('换弹中',x,y+69,15,white,.5,1,true);
      this.rect(x-58,y+85,116,4,ink,.61);this.rect(x-58,y+85,116*(1-p.reload/gun.reload),4,gold);
    }
    if(!g.ended){
      const sx=horizontalScale(s.viewMode);
      const offset=s.follow&&!knife&&p.weapon!=='awp'?sight(p,aimScale(w,h,s.viewMode)):null;
      const q=x+(offset?sx*offset[0]:0),r=y+(offset?offset[1]:0);
      const {x:lenX,y:lenY,gap,weight:size}=s.reticle;
      if(p.weapon!=='awp')for(let j=0;j<2;j++){
        const c=j?palette[s.color]:0x0b1519,e=j?0:g.ballMode?1:.85;
        for(const d of [-1,1]){
          const ax=d>0?gap:-gap-lenX,ay=d>0?gap:-gap-lenY;
          this.rect(q+ax-e,r-size/2-e,lenX+2*e,size+2*e,c);
          this.rect(q-size/2-e,r+ay-e,size+2*e,lenY+2*e,c);
        }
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
      if(g.duel||g.drill||g.retrying||g.checkpoint||g.stopFeedback){
        const opacity=flashOpacity(g.duel,g.clock);
        if(opacity>0)this.rect(0,0,w,h,s.dimFlash?0x131c27:0xffe5c1,opacity);
        const tip=practiceHint(g)||drillHint(g);
        if(tip){
          this.rect(x-171,140,342,32,ink,.85);
          this.label(tip,x,156,16,0xa6d4ff,.5);
        }
      }
    }else{
      const r=g.flick?.path?{flick:g.flick}:s.review&&g.summary,wall=s.marker&&g.pierce,notes=resultNotes(g);
      const tip=g.ballMode?null:coachTip(g);
      if(tip&&!g.drill?.fault)notes.unshift('下次 · '+tip);
      const brake=s.coach&&g.lastBrake?.offset!=null;
      const height=149+notes.length*24+(r?226:0)+(wall?30:0)+(brake?28:0),top=y-height*.5-20;
      this.rect(x-222,top,444,height,ink,.96);
      this.rect(x-222,top,444,3,g.win?0x50adff:bad);
      this.label(resultTitle(g),x-192,top+34,26,g.win?0x97cdff:white);
      this.label(g.ballMode?ballPoints(g)+' 分':g.scoredSeconds.toFixed(g.practice>=3?3:2)+' s',x+192,top+34,20,white,1);
      this.rect(x-192,top+61,384,1,white,.18);
      this.label(g.ballMode?ballResult(g)[0]:g.loopFlash?loopScore(g):g.drill?.single?'单段重练 · 不计战绩':g.practice===2?'清点  '+g.drill.rounds.length+'/8       击杀  '+st.kills+'       命中率  '+rate(st.hits,st.shots):'击杀  '+st.kills+'/'+g.count+'      爆头  '+st.hs+'      停稳率  '+rate(st.good,st.first),x,top+83,16,white,.5);
      if(r){
        const X=x-192,Y=top+110;
        this.rect(X,Y,208,208,0x0b131c);
        plotReview(r,208,(a,b,u,v,l,c)=>this.line(X+a,Y+b,X+u,Y+v,l,c),
          (a,b,w,c)=>this.rect(X+a-w/2,Y+b-w/2,w,w,c));
        reviewText(r).forEach((s,i)=>this.label(s,x+38,Y+16+i*24+(i>=3?10:0),i===7?11:i?14:17,reviewColor(r,i)));
      }
      notes.forEach((str,i)=>this.label(str,x,top+height-57-(wall?30:0)-(brake?28:0)-(notes.length-1-i)*24,15,str.startsWith('下次')?gold:0xc3dfff,.5));
      if(brake)this.label('末次'+shotTip(g.lastBrake),x,top+height-57-(wall?30:0),14,shotColor(g.lastBrake),.5);
      if(wall)this.label('末次穿射'+dot+pierceTip(wall),x,top+height-57,14,gold,.5);
      this.label(endNote(g,s,this.record),x,top+height-25,g.canRetry?13:14,dim,.5);
      if(s.autoNext)this.rect(x-222,top+height-3,444*clip(1-g.after/roundDelay(g)),3,0x50adff);
    }
    if(this.tab){
      this.rect(x-262,y-235,524,470,ink,.975);
      this.label(g.ballMode?modeName(g)+'  /  30 秒':g.practice===2?'预瞄  /  往返八点':g.loopFlash?'连续回拉   /   每组五闪':difficulties[g.level].name+'   /   1 V '+g.count+'   /   '+(g.practice===3?transferNames[g.transferGun]:guns[g.primary].name),x-225,y-205,19,gold);
      this.rect(x-224,y-178,448,1,white,.23);
      const rows=statRows(g);
      rows.forEach(([k,n],i)=>{
        const X=x+((i%3)-1)*158,Y=y-141+74*(i/3|0);
        this.label(n,X,Y,25,white,.5);this.label(k,X,Y+29,14,dim,.5);
      });
    }
    if(this.i>this.data.length)throw Error('HUD capacity');
    return this.i/8;
  }
}
