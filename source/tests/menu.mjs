import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1440,900);
try{
 await page.waitForFunction(()=>window.D?.t>4,null,{timeout:12000});
 await shot('menu');console.log('render',await page.evaluate(()=>({...D.display.renderer.info.render,...D.display.renderer.info.memory,frame:D.t})));
 await page.click('#settingsBtn');await shot('prefs');
 await page.click('#dismiss');await page.click('#difficulty [data-level="0"]');
 await page.click('#start');await page.waitForTimeout(315);
 console.log('runtime',await page.evaluate(()=>({mode:D.mode,lock:D.owned(),run:D.running,t:D.game.clock,audio:D.sound.ctx?.state,bots:D.game.bots.length})));
 await shot('countdown');await page.waitForFunction(()=>!D.game.freeze);await shot('spawn');
 await page.keyboard.down('a');await page.waitForTimeout(480);await shot('strafe');
 await page.keyboard.up('a');await page.keyboard.down('d');await page.waitForTimeout(81);await page.mouse.down();await page.keyboard.up('d');await page.waitForTimeout(215);await page.mouse.up();
 await shot('fight');await page.keyboard.press('r');await page.waitForTimeout(450);await shot('reload');
 await page.keyboard.down('Tab');await shot('stats');await page.keyboard.up('Tab');
 await page.keyboard.press('Escape');await page.waitForTimeout(230);await shot('pause');
 console.log('paused',await page.evaluate(()=>({mode:D.mode,lock:D.owned(),run:D.running,t:D.game.clock,audio:D.sound.ctx?.state,hp:D.user.hp,stats:D.game.stats,shot:D.game.lastShot})));
}finally{await browser.close()}
