import {layout} from './course.js';
import {drillCount} from './drillOptions.js';
import {X,Z,cover,banks,randomStream} from './arena.js';

// Orthographic miniature built from the collision footprints. All preview
// objects are local to this canvas, independent of the live random streams.
const PI=Math.PI;
const corners=b=>b.corners||[[b.x0,b.z0],[b.x0,b.z1],[b.x1,b.z1],[b.x1,b.z0]];
const rect=(x,z)=>[[-x,-z],[-x,z],[x,z],[x,-z]];
const blue=['#85e4ff','#218cff','#0654d5','#063689'];
const red=['#ffb79b','#ff654b','#e03822','#962e28'];
const orange=['#ffefa0','#ffb62c','#ff8300','#c95808'];
const soft=(a,b,f)=>a+(b-a)*f;
function render(canvas,state,rotation,plan){
  const ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height;
  if(!w||!h)return;
  const a=rotation*(1-plan),c=Math.cos(a),s=Math.sin(a);
  const tilt=soft(.617,1,plan),rise=Math.sqrt(1-tilt*tilt);
  const ex=state.balls?16:X,ez=state.balls?10.4:Z;
  const scale=Math.min(w/(2*(ex*Math.abs(c)+ez*Math.abs(s))+4),h/((ex*Math.abs(s)+ez*Math.abs(c))*2*tilt+5.4));
  const px=(x,z)=>c*x+s*z,depth=(x,z)=>c*z-s*x;
  const pt=(x,z,y=0)=>[px(x,z),depth(x,z)*tilt-y*rise];
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
  ctx.setTransform(scale,0,0,scale,w/2,h*.488);
  ctx.lineJoin='round';ctx.lineCap='round';
  function grad(args,stops,round=false){
    const g=round?ctx.createRadialGradient(...args):ctx.createLinearGradient(...args);
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));return g;
  }
  const path=(p,close=true)=>{
    ctx.beginPath();ctx.moveTo(...p[0]);for(let j=1;j<p.length;j++)ctx.lineTo(...p[j]);
    if(close)ctx.closePath();
  };
  function ink(color,stroke,width=.04){
    if(color){ctx.fillStyle=color;ctx.fill()}
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
  }
  const poly=(p,...args)=>{path(p);ink(...args)};
  const line=(p,color,width,dash=[])=>{path(p,false);ctx.setLineDash(dash);ink(null,color,width);ctx.setLineDash([])};
  const oval=(x,y,rx,ry,...args)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*PI);ink(...args)};
  const at=(p,y=0)=>p.map(([x,z])=>pt(x,z,y));
  // Shadow rendering is restricted to menu changes. Offsets and radii
  // are in device pixels, independent of the current camera transform.
  function shade(color,blur,x=0,y=0){
    ctx.shadowColor=color;ctx.shadowBlur=scale*blur;ctx.shadowOffsetX=scale*x;ctx.shadowOffsetY=scale*y;
  }
  function unshade(){ctx.shadowColor='transparent';ctx.shadowBlur=ctx.shadowOffsetX=ctx.shadowOffsetY=0}
  function plate(extra,height,color,radius,stroke,width){
    ctx.save();ctx.transform(c,-s*tilt,s,c*tilt,0,-height*rise);
    ctx.beginPath();ctx.roundRect(-ex-extra,-ez-extra,2*(ex+extra),2*(ez+extra),radius);
    ink(color,stroke,width);ctx.restore();
  }
  // Rounded double skin with a small undercut, like a cast porcelain model.
  shade('#29466b3a',1.65,.46,1.15);plate(.29,-1.16,'#b4c0d0',1.27);unshade();
  shade('#27395131',.52,.2,.38);plate(.29,-1.14,'#b9c4d3',1.24);unshade();
  const lip=grad([-16,0,16,0],['#dde4f0','#f7faff','#bbc9de','#9cabc4','#d0d8e7']);
  for(let j=13;j>0;j--)plate(.39,-j*.079,lip,1.35);
  plate(.39,0,'#fff',1.35,'#ffffff',.055);
  plate(.025,0,grad([-10,-Z,5,Z],['#ced9e8','#e6edf7','#dbe5f1']),1.04,'#b5c3d6',.066);
  plate(-.36,0,null,.76,'#ffffffdc',.10);
  const {kind,half,count}=state;
  if(state.balls){
    // The same cast base, camera and light as the warehouse. A schematic
    // layout makes size changes visible without drawing from the round RNG.
    plate(-.46,0,grad([-9,-10,7,10],['#f6f9ff','#ffffff','#e7eef9']),.72);
    for(const d of [-1,1]){
      for(const t of [-1,1]){
        line(at([[d*14,t*6.4],[d*14,t*8.3],[d*12,t*8.3]]),'#99b6d6',.16);
      }
    }
    for(let j=-9;j<=9;j++)line(at([[j,-8.4],[j,-8.4+(j%3?.37:.75)]]),'#adc1db',.12);
    const home=[0,6.75];
    if(state.stop){
      line(at([[-11,1.2],[11,1.2],[11,9.25],[-11,9.25],[-11,1.2]]),'#5296eb',.13,[.49,.41]);
      for(const d of [-1,1]){
        line(at([[d*8,5.94],[d*9.25,6.75],[d*8,7.56]]),'#1474ed',.27);
      }
    }
    const [u,v]=pt(...home);
    oval(u,v,1.07,tilt*1.07,'#ffffff','#2084ff',.21);
    oval(u,v,.4,tilt*.4,'#2084ff');
    poly(at([[-.54,5.25],[0,4.5],[.54,5.25],[0,5.11]]),'#1676ed');
    const dots=count===1?[[0,-1.5]]:[[-8.3,-4],[1.75,2.2],[9.2,-3.6],[-9.6,3.6],[-.4,-5.7]].slice(0,count);
    const r=[1.12,1.64,2.05][state.size];
    for(const [x,z] of dots){
      const [a,b]=pt(x,z);
      shade('#20477c6a',.9,.38*rise,.50*rise);
      oval(a,b,r*.89,r*.89*tilt,'#c2d8ee');unshade();
      oval(a,b,r*1.32,r*1.32*tilt,null,'#a3c7e7',.078);
    }
    dots.sort(([x,z],[X,Z])=>depth(x,z)-depth(X,Z));
    for(const [x,z] of dots){
      const [cx,cy]=pt(x,z,r+.54);
      oval(cx,cy,r,r,grad([cx-r*.34,cy-r*.48,r*.02,cx,cy,r*1.13],blue,true),'#f5fbff9c',.06);
      oval(cx-r*.28,cy-r*.5,r*.19,r*.09,'#ffffff8c');
    }
    return;
  }
  const pieces=horizon();
  const dots=kind===12?[[3,-10]]:kind===11?[[6,1],[9.65,1.5],[4.8,-7.9],[8,-5],[6.3,5.2]].slice(0,count):kind===10?[[4.7,5],[10,1],[6,3.3],[8.9,-5.8],[7.36,-1.7]].slice(0,count):kind===9?[[4.8,2.7],[9.8,-4],[6.9,-9]].slice(0,count):kind===8?[[6.45,2.2],[4.35,-10],[6,-8],[7.7,-10],[9,-8]].slice(0,count):kind===7?[[4.3,-10]]:kind===6?[[.4,-6.4],[-6.2,2],[7.9,-2],[-5.7,-10.2],[2.9,3.4],[-8.1,-5.5],[4,-11.8],[-2.9,-1.2],[8.6,-10.7],[.1,2.7]].slice(0,count):kind===5?[[5.05*half,-5.78],[6.86*half,-9.12],[9.53*half,-9.1]]
    :kind===4?[[8.7,-7]]:kind===3?[[4.7,-5.4],[9.2,-6.8],[5.25,-10.5],[9.2,-2.5]]
    :state.sample?state.sample:kind?[[6.8,-10.97]]:[[-8,-12],[-5.78,-8.65],[0,-11.5],[5.56,-8.65],[8,-12]].filter((p,i)=>count===5||i%2===0||count===4&&i===3);
  const home=kind===12?[6.6,5.1]:kind>=8?[9.15,14.8]:kind===7?[6.2,9.4]:kind===6?[0,12.2]:kind===5?[5.8*half,11.25]:kind?[kind===2?1.6:kind===1?2.57:6.8,10.9728]:[.2,11.1];
  for(const i of [-1,1]){
    line(at([[6.82*i,-11.8],[6.82*i,11.8]]),'#ffffffde',.18,[.91,.59]);
    for(const j of [-1,1])line(at([[i*4.7,j*10.9],[i*8.3,j*10.9]]),'#ffffffc9',.11);
  }
  if(half){
    poly(at([[0,-Z+.26],[0,Z-.26],[half*(X-.5),Z-.26],[half*(X-.5),-Z+.26]]),'#228dff28');
    line(at([[0,-Z+.32],[0,Z-.32]]),'#2182f5',.12,[.46,.32]);
  }
  const [hx,hz]=home;
  const light=grad([...pt(hx,hz),...pt(hx,hz-10)],['#217dff70','#3291ff32','#3291ff00']);
  poly(at([[hx,hz],[hx-3.65,hz-10],[hx+3.65,hz-10]]),light);
  if(kind===6){
    poly(at([[-2.5,10.8],[2.5,10.8],[2.5,13.6],[-2.5,13.6]]),'#1676ed33','#1676ed',.14);
    for(const r of [10,15,20,25]){
      const a=Math.asin(Math.min(.83,10.45/r));
      line(at(Array.from({length:33},(_,i)=>[r*Math.sin((i/16-1)*a),12.2-r*Math.cos((i/16-1)*a)])),'#5677a571',.1);
    }
  }
  if(kind>=8&&kind!==12)line(at([home,[7.1,14.8]]),'#1586ff',.17,[.36,.22]);
  if(kind===9)for(const pt of dots)line(at([[7.1,14.8],pt]),'#e846466e',.10,[.42,.34]);
  if(kind===7||kind===8)line(at([[2.7,-10],[5.8,-10]]),'#e84646ad',.15,[.4,.28]);
  if(kind===3)line(at([home,...dots]),'#187fffad',.13,[.38,.31]);
  if(kind===2){
    line(at([[0,15],[0,-9.45]]),'#2489ff',.14,[.52,.28]);
    line(at([home,[6,11],[6,-11],[-6,-11],[-6,11]]),'#2280e8',.22,[.45,.31]);
  }
  if(kind===4||kind===1){
    const z=kind===4?-7:10.97;
    line(at([[kind===4?4.9:2.5,z],[kind===4?9.4:6.9,z]]),'#1586ff',.2,[.37,.31]);
  }
  function horizon(){
    const list=(kind===6?banks:[...cover,...banks]).map(b=>({b,d:depth(b.x,b.z)}));return list;
  }
  for(const {b} of pieces){
    const p=at(corners(b));shade('#2b477564',.54,.16,.33);poly(p,'#9eafc6');unshade();
    shade('#46628f42',.48,.55*rise,.53*rise);poly(p,'#97aac6');unshade();
  }
  function block(b){
    const p=corners(b),base=at(p),high=b.type==='bank'?1.16:b.h;
    const upper=at(p,high);
    const bank=b.type==='bank';
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      const dx=base[j][0]-base[i][0];
      if(dx<=0)continue;
      const ratio=(base[i][1]-base[j][1])/Math.hypot(dx,base[i][1]-base[j][1]);
      const side=ratio<0?['#eef3fb','#d4e0f0','#afbdd2']:['#ccd9eb','#afbed6','#8899b3'];
      poly([base[i],base[j],upper[j],upper[i]],grad([...upper[i],...base[i]],side),'#afbed133',.04);
      line([upper[i],upper[j]],'#fbfdffb5',.052);
      if(!bank){
        const mid=n=>[base[n][0],soft(base[n][1],upper[n][1],.51)];
        line([mid(i),mid(j)],'#899cb546',.034);
      }
    }
    poly(upper,grad([...upper[0],...upper[2]],bank?['#eaf0f7','#fdfdff']:['#ffffff','#f4f8ff']),'#ffffff',.095);
    if(!bank){
      const rim=p.map(([x,z])=>pt(soft(b.x,x,.84),soft(b.z,z,.84),high));
      line([...rim,rim[0]],'#b6c5d973',.044);
    }
  }
  function token(x,z,palette,flash,stance){
    const [u,v]=pt(x,z);
    const [hi,lit,mid,dark]=palette,player=palette===blue;
    const k=player?1.08:flash?.86:.94;
    if(player){
      const arrow=at([[x,z-3.14],[x-.56,z-2.29],[x,z-2.45],[x+.56,z-2.29]]);
      poly(arrow,'#076bf6','#ffffffb3',.05);
    }
    ctx.save();ctx.translate(u,v);ctx.scale(k,k);
    shade('#17285260',.43,.14,.29);
    oval(0,0,1.01,tilt*1.01,'#f9fbff');unshade();
    oval(0,0,.91,tilt*.91,lit+'36',lit,.088);
    const r=.705;
    const h=soft(stance==='crouch'?1.02:1.65,.18,plan);
    if(stance==='ad'){
      for(const side of [-1,1]){
        const chevron=[[1.17*side,-h-.36],[1.56*side,-h],[1.17*side,-h+.36]];
        line(chevron,'#ffffffde',.33);
        line(chevron,mid,.18);
      }
    }
    const body=grad([-.73,-1,.7,-.68],[hi,lit,mid,dark]);
    if(!flash){
      ctx.beginPath();ctx.roundRect(-.63,-h,.63*2,h+.12,.55);ink(body,dark+'3d',.04);
      oval(0,-h+.37,.64,.24,dark+'91');
    }
    const top=flash?-h*.9:-h;
    shade('#1b2f5b32',.19,.07,.12);
    oval(0,top,r,r,grad([-.28,top-.34,.035,.015,top,.87],[hi,lit,mid,dark],true),'#ffffff77',.055);unshade();
    oval(-.19,top-.41,.23,.094,'#ffffff77');
    if(flash){
      poly([[-.05,top-.49],[-.36,top+.08],[-.04,top+.08],[-.12,top+.52],[.35,top-.1],[.07,top-.1],[.16,top-.49]],'#fff');
    }else if(!player&&plan<.91){
      ctx.globalAlpha=1-plan;ctx.save();ctx.translate(0,top+.12);
      ctx.rotate(-.10);ctx.beginPath();ctx.roundRect(-.60,-.134,1.03,.318,.15);ink('#28354d','#502c2d32',.047);
      line([[-.45,-.034],[-.16,-.034]],'#afdef7',.064);ctx.restore();
    }
    ctx.restore();
  }
  for(const [x,z,stance] of dots)pieces.push({x,z,stance,d:depth(x,z),palette:half?orange:red});
  if(kind===11)pieces.push({x:7.02,z:14.6,d:depth(7.02,14.6),palette:blue});
  pieces.push({x:hx,z:hz,d:depth(hx,hz),palette:blue});
  pieces.sort((l,r)=>l.d-r.d);
  for(const q of pieces){
    ctx.globalAlpha=half&&q.b&&q.b.x*half<0?.45:1;
    if(q.b)block(q.b);else token(q.x,q.z,q.palette,q.palette===orange,q.stance);
  }
  ctx.globalAlpha=1;
}
export function createModel(){
  const canvas=document.getElementById('tabletop'),group=document.getElementById('angles');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const initial=-.565;
  let rot=initial,plan=0,transition=null,frame=0,last='',state=null,held=null,enabled=false;
  function paint(){
    frame=0;if(!enabled||!state||!canvas.clientWidth)return;
    const ratio=Math.min(2,devicePixelRatio*1.25);
    const w=Math.ceil(canvas.clientWidth*ratio),h=Math.ceil(canvas.clientHeight*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    render(canvas,state,rot,plan);
  }
  const request=()=>{if(!frame&&enabled)frame=requestAnimationFrame(paint)};
  new ResizeObserver(request).observe(canvas);
  function reset(top){
    if(frame)cancelAnimationFrame(frame);
    const start=performance.now(),p=plan,r=rot;
    const goal=rot+Math.atan2(Math.sin(initial-rot),Math.cos(initial-rot));
    held=null;transition={plan:+top,rot:goal};
    group.children[0].setAttribute('aria-pressed',String(!top));
    group.children[1].setAttribute('aria-pressed',String(top));
    const step=t=>{
      if(!enabled){frame=0;return}
      const u=reduced.matches?1:Math.max(0,Math.min(1,(t-start)/350));
      const k=u*u*(3-2*u);plan=soft(p,+top,k);rot=soft(r,goal,k);
      paint();if(u<1)frame=requestAnimationFrame(step);else transition=null;
    };
    frame=requestAnimationFrame(step);
  }
  group.children[0].onclick=()=>reset(false);
  group.children[1].onclick=()=>reset(true);
  canvas.onpointerdown=e=>{
    if(e.button!==0||transition||plan>.01)return;
    held={x:e.clientX,start:rot,pointer:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!held||e.pointerId!==held.pointer)return;
    rot=held.start+(e.clientX-held.x)*3.7/canvas.clientWidth;request();
  };
  canvas.onlostpointercapture=()=>held=null;
  canvas.ondblclick=()=>reset(false);
  return {
    set(p){
      const kind=p.flashMode?5:p.practice>=5?p.practice+1:p.practice||0,half=p.flashMode?p.flashSide:0;
      const balls=p.ballMode,count=balls?p.ballCount:drillCount(p)|| (kind>=11?1:kind>=8?2:kind===7?1:kind===6?p.placementCount:kind===2?p.preaimCount:p.duelType?3:p.count);
      const course=kind===2;
      const key=[kind,half,count,balls,p.ballSize,p.ballStop].join('/');
      if(key===last)return;
      // Use a separate seed. The diagram must never reveal live guards.
      const demo=randomStream(1007);
      const sample=course?[1,-1].flatMap(l=>layout(demo,l,l,count).map(q=>[q.x,q.z,q.stance])):null;
      state={kind,half,count,balls,sample,size:p.ballSize,stop:p.ballStop};last=key;
      document.getElementById('modelOrigin').textContent=balls?(p.ballStop?'移动区':'站位'):'自己';
      if(balls){
        document.getElementById('modelRole').textContent='蓝球';
        canvas.setAttribute('aria-label',(p.ballStop?'急停':'静态')+'点球 · '+count+' 个'+['小','中','大'][p.ballSize]+'球示意图');
        request();return;
      }
      const role=half?'出闪点':kind&&kind<7?'目标':'对手';
      document.getElementById('modelRole').textContent=role;
      canvas.setAttribute('aria-label','01 号仓库 · '+(half?(half>0?'右区':'左区')+'三个出闪点':(kind?kind>=6?count:kind===3?4:kind===2?2*count:1:p.count)+' 名'+role)+'示意图');
      request();
    },
    show(b){
      enabled=b;held=null;
      if(b){request();return}
      if(frame)cancelAnimationFrame(frame);
      frame=0;
      if(transition){plan=transition.plan;rot=transition.rot;transition=null}
    }
  };
}
