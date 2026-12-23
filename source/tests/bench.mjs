import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1512,982,false,{deviceScaleFactor:2});
try{
 await page.waitForFunction(()=>window.D?.t>4,null,{timeout:15000});
 await page.click('#start');await page.waitForTimeout(650);
 console.log(await page.evaluate(async()=>{
   const {game,display,ui,prefs,menu}=D;
   const stats={};
   for(const q of [1,0,2]){
     prefs.quality=q;ui.refresh();
     const fps=[];
     for(let j=0;j<176;j++){
       const ts=await new Promise(requestAnimationFrame);if(j>=6)fps.push(ts);
       if(!game.ended)game.player.yaw+=.006;
     }
     const diff=fps.slice(1).map((t,i)=>t-fps[i]).sort((x,y)=>x-y);
     stats[q]=[display.renderer.domElement.width,display.renderer.domElement.height,Math.round(1000*(fps.length-1)/(fps.at(-1)-fps[0])),diff[85],diff[158],diff.at(-1),{...display.renderer.info.memory},game.session.rounds,D.owned()];
   }
   return stats;
 }));
}finally{await browser.close()}
