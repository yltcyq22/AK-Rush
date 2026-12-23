import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
import {canSee,angle,wrap,dist} from '../src/arena.js';
import {eye,pose,DEG} from '../src/physics.js';
const {page,browser,shot}=await visit(1536,864);
const status=()=>page.evaluate(()=>{const g=D.game;return {p:g.player,bots:g.bots,t:g.clock,ended:g.ended,won:g.win,stats:g.stats,session:g.session,level:g.level,progress:g.after}});
try{
 await page.waitForFunction(()=>window.D?.t>4,null,{timeout:13000});
 await page.click('#difficulty button:first-child');
 const rect=await page.locator('#start').boundingBox();
 await page.click('#start');await page.waitForFunction(()=>D.owned());
 let x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
 let first=false;
 for(let it=0;it<3;it++){
   await page.waitForFunction(()=>!D.game.freeze);
   let last=-10,began=Date.now();
   // At a stationary spawn the reserves only leave once both guards fall.
   // The two approach legs are now longer and run at 68% speed.
   while(Date.now()-began<30600){
     const {p,bots,t,ended,stats}=await status();
     if(ended)break;
     const targets=bots.filter(b=>b.hp>0&&canSee(p,eye(p),b,eye(b)));
     targets.sort((a,b)=>dist(a,p)-dist(b,p));
     const b=targets[0];if(!b||t-last<.381){await page.waitForTimeout(22);continue}
     const [lx,ly,lz]=pose(b).head;
     const target={x:b.x+lx*Math.cos(b.yaw)-lz*Math.sin(b.yaw)+b.vx*.0254*.016,z:b.z+lx*Math.sin(b.yaw)+lz*Math.cos(b.yaw)+b.vz*.0254*.016};
     const wantYaw=angle(p,target),wantPitch=Math.atan2(b.y+ly-eye(p),dist(p,target));
     const dx=Math.round(wrap(wantYaw-p.yaw)/(1.2*.022*DEG)),dy=Math.round((p.pitch-wantPitch)/(1.2*.022*DEG));
     x+=dx;y+=dy;
     await page.mouse.move(x,y);await page.mouse.down();await page.mouse.up();
     last=t;await page.waitForTimeout(67);
     const after=await status();
     if(after.stats.kills>=1&&!first){first=true;await shot('kill')}
     console.log(t.toFixed(2),b.name,'aim error',wrap(wantYaw-after.p.yaw).toFixed(4),'K',after.stats.kills,'HS',after.stats.hs,'rounds',after.p.mag);
   }
   const outcome=await status();
   if(outcome.won){
     console.log('won',outcome.t,outcome.stats);await page.waitForTimeout(254);await shot('win');break;
   }
   console.log('try #',it,outcome.stats);
   if(it===2)throw new Error('did not finish a round');
   await page.keyboard.press('KeyT');
 }
 await page.waitForFunction(()=>D.game.session.wins>0&&!D.game.ended,null,{timeout:4500});
 assert.equal(await page.evaluate(()=>D.user.mag),30);
 await page.keyboard.press('KeyP');await page.click('#difficulty button:last-child');await page.click('#start');await page.waitForFunction(()=>D.owned());
 await page.waitForFunction(()=>D.game.ended,null,{timeout:31500});await page.waitForTimeout(330);await shot('defeat');
 console.log('died',await page.evaluate(()=>[D.user.hp,D.game.stats,D.game.clock,D.game.level,D.sound.live.size]));
 await page.keyboard.press('KeyT');assert.equal(await page.evaluate(()=>D.user.hp),100);
 await page.keyboard.press('KeyP');await page.click('#settingsBtn');await page.locator('#autoNext').uncheck();await page.click('#apply');await page.click('#start');
 await page.waitForFunction(()=>D.game.ended,null,{timeout:31500});await page.waitForTimeout(2164);
 assert(await page.evaluate(()=>D.game.ended));
 await page.keyboard.press('Enter');assert(!await page.evaluate(()=>D.game.ended));
 console.log('PASS');
}finally{await browser.close()}
