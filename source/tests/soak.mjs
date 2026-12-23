import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1512,945,false,{deviceScaleFactor:2});
try{
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.waitForFunction(()=>window.D?.t>5,null,{timeout:15000});
 await page.click('#difficulty [data-level="1"]');await page.click('#start');
 await page.waitForFunction(()=>D.owned(),null,{timeout:6500});
 const report=await page.evaluate(async()=>{
   const {game,display}=D;
   const samples=[],times=[],first=performance.now();
   let prev=first,shifts=0,swaps=0,rounds=0,overall=0,vis=0,held=false;
   const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,cancelable:true,bubbles:true}));
   const fire=(x)=>document.querySelector('canvas').dispatchEvent(new MouseEvent(x?'mousedown':'mouseup',{button:0,bubbles:true,cancelable:true}));
   while(performance.now()-first<102000){
     const now=await new Promise(requestAnimationFrame);const t=now-first;
     if(!D.owned()||!D.running)throw new Error('lost input');
     if(now-prev>0)times.push(now-prev);prev=now;
     const g=game;
     if(!g.ended){
       g.player.yaw=Math.cos(t/2105)*.42;
       if(g.clock>.18&&Math.floor(t/440)!==shifts){
         const right=shifts%2===0;
         key('keyup',right?'KeyA':'KeyD');key('keydown',right?'KeyD':'KeyA');
         shifts=Math.floor(t/440);
       }
       const shouldFire=t%975>230;
       if(shouldFire!==held){fire(shouldFire);held=shouldFire}
       if(t>15000&&t<15620){key('keydown','KeyR');key('keyup','KeyR')}
     }else{
       if(held){fire(false);held=false}
       if(g.after>.39&&rounds%3!==2){rounds++;key('keydown','KeyT');key('keyup','KeyT')}
       else if(g.after>1.76)rounds++;
     }
     if(t>=samples.length*10000+2600){
       samples.push({sec:Math.round(t/1000),frames:times.length,complete:g.session.rounds,shots:g.session.shots+g.stats.shots,...display.renderer.info.memory,
         shaders:display.renderer.info.programs.length,live:D.sound.live.size,nodes:document.querySelectorAll('*').length,heapMB:Math.round((performance.memory?.usedJSHeapSize||0)/1e6),
         gl:display.renderer.getContext().getError()});
     }
   }
   const mean=times.reduce((a,b)=>a+b,0)/times.length;
   times.sort((a,b)=>a-b);
   return {samples,stalls:times.filter(t=>t>50).length,frames:times.length,meanFps:1000/mean,p99:times[Math.floor(times.length*.99)],p50:times[Math.floor(times.length/2)],max:times.at(-1),session:game.session};
 });
 console.log(JSON.stringify(report,null,2));
 assert.deepEqual(errors,[]);
 assert(report.samples.every(v=>!v.gl));
 assert(report.session.rounds>=6);
 assert(report.samples.at(-1).geometries-report.samples[1].geometries<=10);
 assert(report.samples.at(-1).textures-report.samples[1].textures<=3);
}finally{await browser.close()}
