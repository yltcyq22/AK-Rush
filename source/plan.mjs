// Plot the same footprint, centres and clearances that gameplay uses.
import {X,Z,R,cover,banks,starts,opponents,MID_HOME,MID_AWAY,GAP} from './src/arena.js';
import {chromium} from 'playwright-core';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const pg=await browser.newPage({viewport:{width:900,height:1210},deviceScaleFactor:2});
  await pg.setContent('<style>*{margin:0}</style><canvas width="1800" height="2420" style="width:900px;height:1210px"></canvas>');
  await pg.evaluate(({X,Z,R,cover,banks,starts,opponents,MID_HOME,MID_AWAY,GAP})=>{
    const c=document.querySelector('canvas').getContext('2d'),s=26,tx=x=>449+x*s,tz=z=>575+z*s;
    c.scale(2,2);
    const accent='#6cf4d5',warm='#ffc563',light='#ecf1f3',muted='#b1c3ce',ink='#0d1720';
    c.fillStyle=ink;c.fillRect(0,0,900,1210);
    const path=(points,fill,stroke,w=1,dash=[])=>{
      c.beginPath();c.setLineDash(dash);
      points.forEach(([x,z],i)=>i?c.lineTo(tx(x),tz(z)):c.moveTo(tx(x),tz(z)));
      if(fill){c.closePath();c.fillStyle=fill;c.fill()}
      if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
    };
    const label=(t,x,y,size,color=light,align='left',weight=600)=>{
      c.fillStyle=color;c.font=weight+' '+size+'px "Helvetica Neue","PingFang SC",sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
    };
    const dot=({x,z},col)=>{
      c.setLineDash([]);c.beginPath();c.arc(tx(x),tz(z),R*s*.82,0,Math.PI*2);
      c.fillStyle=col;c.fill();c.strokeStyle=ink;c.lineWidth=2;c.stroke();
    };
    const rect=b=>[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]];
    const dist=(x,a,b,col,text)=>{
      path([[x,a],[x,b]],null,col,1.4);
      for(const z of [a,b])path([[x-.19,z],[x+.19,z]],null,col,1.8);
      const y=tz((a+b)/2);
      c.fillStyle='#20303c';c.fillRect(tx(x)-40,y-14,80,28);
      label(text,tx(x),y,16,col,'center',700);
    };
    label('AK RUSH    /    10.31.10',60,43,18,warm,'left',700);
    label('1.5  白箱场地',58,87,34);
    label('场地外框   '+(X*2).toFixed(2)+' × '+(Z*2).toFixed(2)+' 米',838,60,18,light,'right');
    label('俯视图  ·  每格 1 米',838,90,16,muted,'right',500);
    path([[-X,-Z],[X,-Z],[X,Z],[-X,Z]],'#23333f');
    for(let j=-12;j<=12;j++)path([[j,-Z],[j,Z]],null,'#30434f',.8);
    for(let j=-16;j<=16;j++)path([[-X,j],[X,j]],null,'#30434f',.8);
    for(const sign of [-1,1])path([[sign*6.68,-Z],[sign*6.68,Z]],null,'#6a7d85',2,[17,13]);
    for(const b of banks){
      path(rect(b),'#445563','#82919b',1.5);
      for(let i=1;i<(b.axis==='x'?6:4);i++){
        const z=b.z0+b.d*i/6,x=b.x0+b.w*i/4;
        path(b.axis==='x'?[[b.x0,z],[b.x1,z]]:[[x,b.z0],[x,b.z1]],null,'#2b3c49');
      }
    }
    const bounds=rect({x0:-X,x1:X,z0:-Z,z1:Z});
    path([...bounds,bounds[0]],null,'#98aab2',2);
    path([[-10.76,MID_AWAY],[10.76,MID_AWAY],[10.76,MID_HOME],[-10.76,MID_HOME]],'#35645f46');
    for(const z of [MID_AWAY,MID_HOME])path([[-10.76,z],[10.76,z]],null,'#80cbc292',1,[6,6]);
    const mid=starts[0],ct=opponents[2][0];
    path([[mid.x,mid.z],[ct.x,ct.z]],null,'#dbfef9af',1.3,[5,4]);
    for(const b of cover){
      const poly=b.corners||rect(b);
      path(poly.map(([x,z])=>[x+.07,z+.12]),'#11242d');
      path(poly,'#e3e4df','#feffff',1.5);
    }
    for(const p of opponents.flat())dot(p,warm);
    for(const p of starts)dot(p,accent);
    c.beginPath();c.arc(tx(mid.x),tz(mid.z),14,0,Math.PI*2);c.lineWidth=1.6;c.strokeStyle=accent;c.stroke();
    label('首局',tx(mid.x),tz(mid.z)+31,14,accent,'center');
    dist(8.5,MID_AWAY,MID_HOME,accent,(MID_HOME-MID_AWAY).toFixed(2)+' m');
    path([[-4.1,ct.z],[-5.44,ct.z]],null,'#81949f',1,[4,3]);
    path([[-4.1,mid.z],[-5.44,mid.z]],null,'#81949f',1,[4,3]);
    dist(-5.44,ct.z,mid.z,light,(mid.z-ct.z).toFixed(2)+' m');
    label('中场',tx(-8.15),tz((MID_AWAY+MID_HOME)/2),18,accent,'center');
    label('机器人',tx(0),tz(-15.24),17,warm,'center');
    label('玩家',tx(0),tz(15.24),17,accent,'center');
    label('中路窄口  '+GAP.toFixed(2)+' m',tx(.1),tz(4.39),14,light,'center');
    label('中场小箱',tx(5.68),tz(2.56),16,muted,'center');
    label('出生侧大箱',tx(5.71),tz(6.6),16,muted,'center');
    label('边箱',tx(9.55),tz(13),17,'#21323a','center');
    label('●  玩家出生点  6',67,1047,17,accent);
    label('●  机器人出生点  9',287,1047,17,warm);
    label('圆点表示可选位置',832,1047,16,muted,'right',500);
    c.fillStyle='#394a54';c.fillRect(66,1080,768,1);
    for(const [x,k,v] of [[66,'大箱底面','2.77 × 2.78 m'],[277,'小箱底面','2.13 × 2.12 m'],[487,'边箱底面','2.44 × 2.44 m'],[695,'边箱后方净距','2.03 m']]){
      label(k,x,1113,15,muted);label(v,x,1150,21,light);
    }
  },{X,Z,R,cover,banks,starts,opponents,MID_HOME,MID_AWAY,GAP});
  fs.mkdirSync('shots',{recursive:true});fs.mkdirSync('../outputs',{recursive:true});
  await pg.screenshot({path:'../outputs/箱位俯视.png'});
  await pg.screenshot({path:'shots/mapQA.png',scale:'css'});
}finally{await browser.close()}
