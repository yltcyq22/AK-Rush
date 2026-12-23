import {X,Z,R,GROUP,cover,spawn,MID_EDGE} from './src/arena.js';
import {Match} from './src/match.js';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const pg=await browser.newPage({viewport:{width:810,height:1164},deviceScaleFactor:1.6});
  await pg.setContent('<style>*{margin:0}</style><canvas width="1620" height="2328" style="width:810px;height:1164px"></canvas>');
  const bots=new Match(()=>{},9182).bots.map(b=>[b.x,b.z]);
  await pg.evaluate(({X,Z,R,GROUP,cover,spawn,bots,MID_EDGE})=>{
    const c=document.querySelector('canvas').getContext('2d'),s=22.4;
    c.scale(2,2);
    const accent='#5ce3ce',warm='#ffc260',light='#e3e9ea',ink='#101921';
    c.fillStyle=ink;c.fillRect(0,0,810,1164);
    const tx=x=>405+x*s,tz=z=>592+z*s;
    const path=(points,fill,stroke,w=1,dash=[])=>{
      c.beginPath();c.setLineDash(dash);
      points.forEach(([x,z],i)=>i?c.lineTo(tx(x),tz(z)):c.moveTo(tx(x),tz(z)));
      if(fill){c.closePath();c.fillStyle=fill;c.fill()}
      if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
    };
    const label=(t,x,y,size,color=light,align='left',weight=600)=>{
      c.fillStyle=color;c.font=weight+' '+size+'px "Helvetica Neue","PingFang SC",sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
    };
    const dot=(x,z,r,color,line,stroke=1.5)=>{
      c.beginPath();c.setLineDash([]);c.arc(tx(x),tz(z),s*r,0,Math.PI*2);
      if(color){c.fillStyle=color;c.fill()}
      if(line){c.strokeStyle=line;c.lineWidth=stroke;c.stroke()}
    };
    label('AK RUSH    /    10.4',76,48,18,warm,'left',700);
    label('1.5  对称白箱',75,87,34,'#f0f5f8');
    label('25.1 × 41.75 米    /    俯视图',734,85,16,'#b1c4cc','right',500);
    const rect=[[-X,-Z],[X,-Z],[X,Z],[-X,Z]];
    path(rect,'#26333e','#6d8392',3);
    for(let j=-11;j<=11;j++)path([[j,-Z],[j,Z]],null,'#32414b',.75);
    for(let j=-20;j<=20;j++)path([[-X,j],[X,j]],null,'#32414b',.75);
    const mid=MID_EDGE;
    path([[-X,-mid],[X,-mid],[X,mid],[-X,mid]],'#5ce3ce0b');
    for(const sign of [-1,1]){
      path([[sign*6.68,-Z],[sign*6.68,Z]],null,'#81919b',2,[16,13]);
      path([[-X,mid*sign],[X,mid*sign]],null,'#5d817e',1.5,[6,6]);
    }
    path([[0,-spawn.z],[0,spawn.z]],null,'#e8faff99',1,[4,6]);
    for(const b of cover){
      const poly=b.corners||[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]];
      path(poly.map(([x,z])=>[x,z+.095]),'#0e1c23');
      path(poly,'#e2e4de','#ffffff',1.5);
    }
    const arrow=(x,z,dx,dz,col)=>{
      const end=(u,v)=>[x+dx*u-dz*v,z+dz*u+dx*v];
      path([end(-1.55,0),end(-.18,0)],null,col,3);
      path([end(0,0),end(-.35,.2),end(-.35,-.2)],col);
    };
    for(const sign of [-1,1]){
      arrow(sign*3.26,GROUP-.07,-sign,0,accent);
      arrow(0,GROUP+sign*2.38,0,-sign,accent);
    }
    for(const end of [-1,1])for(const side of [-1,1]){
      path([[side*7,end*12.43],[side*7,end*18.35],[side*11.83,end*18.35],[side*11.83,end*12.43]],null,accent,2,[5,3]);
      arrow(side*7,end*12.43,0,-end,accent);arrow(side*11.83,end*12.43,0,-end,accent);
    }
    for(const [x,z] of bots)dot(x,z,R,warm,'#714732');
    dot(0,spawn.z,R,accent,'#123339');
    dot(0,spawn.z,.57,null,accent);
    label('出生点',tx(.95),tz(spawn.z),18,accent);
    path([[-.16,GROUP+.98],[.16,GROUP+.98]],null,warm,4);
    path([[.22,GROUP+.98],[1.13,GROUP+2.2],[1.53,GROUP+2.2]],null,'#b87c24',1.7);
    label('0.34 m',tx(1.55),tz(GROUP+2.2),15,'#784607');
    const m=tx(8.96);
    path([[8.96,-mid],[8.96,mid]],null,accent,2);
    for(const d of [-1,1])path([[8.96,d*mid],[8.76,d*(mid-.4)],[9.16,d*(mid-.4)]],accent);
    c.fillStyle='#283a43';c.fillRect(m-42,573,84,38);
    label((2*mid).toFixed(2)+' m',m,593,19,accent,'center',700);
    label('中央通道',tx(-9.13),tz(0),19,'#b2dad5','center',500);
    for(const [x,color,name] of [[90,accent,'玩家'],[204,warm,'机器人'],[344,accent,'可进入的方向']]){
      if(x===344){c.fillStyle=color;c.fillRect(x-12,1104,18,3);c.beginPath();c.moveTo(x+13,1105.5);c.lineTo(x+4,1100);c.lineTo(x+4,1111);c.fill()}
      else{c.fillStyle=color;c.beginPath();c.arc(x,1105,8,0,Math.PI*2);c.fill()}
      label(name,x+23,1106,17,light,'left',500);
    }
    label('窄口可对枪，人物不能穿过',734,1106,16,'#acbdc7','right',400);
  },{X,Z,R,GROUP,cover,spawn,bots,MID_EDGE});
  await pg.screenshot({path:'../outputs/箱位俯视.png'});
  await pg.screenshot({path:'shots/mapQA.png',scale:'css'});
}finally{await browser.close()}
