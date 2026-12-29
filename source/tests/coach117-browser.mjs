import {loseDuel} from './preaim-fixture.mjs';
import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>=4);
const locked=()=>page.waitForFunction(()=>D.owned());
const capture=async key=>{await page.waitForTimeout(280);await shot(key+'117')};
page.setDefaultTimeout(6500);
try{
  await ready();await capture('home');
  await page.click('#openPlan');await capture('plans');
  assert(await page.isDisabled('#adaptive'));
  await page.keyboard.press('Escape');await page.click('[data-drill="2"]');await page.click('[data-kind="2"]');
  await page.click('#settingsBtn');await page.selectOption('#prep','0');
  await page.check('#minimal');await page.check('#noGuide');await page.uncheck('#autoNext');await page.click('#apply');
  await page.click('#start');await locked();
  assert(!await page.isVisible('#routeCard')&&!await page.isVisible('#timer'));
  await page.keyboard.down('Tab');await page.waitForSelector('#stats');await page.keyboard.up('Tab');
  await capture('minimal');
  await page.evaluate(()=>{D.freeze();const g=D.game;g.reset();g.input.jump=true;g.step()});
  await page.evaluate(loseDuel);await page.evaluate(()=>{D.ui.render();D.paint();D.thaw()});
  await page.waitForSelector('#end');
  assert(await page.isVisible('#routeCard'));await capture('fault');
  await page.keyboard.press('k');await page.waitForFunction(()=>D.game.tape.paused);
  await capture('cue');
  await page.keyboard.press('ArrowLeft');assert(await page.evaluate(()=>D.game.tape.at<D.game.tape.duration));
  await page.mouse.down();await page.mouse.move(1,1);await page.mouse.move(123,1);await page.mouse.up();
  assert(await page.evaluate(()=>!D.game.tape.dragging&&D.game.tape.paused));
  await page.keyboard.press('b');await page.waitForFunction(()=>D.game.retrying&&!D.game.ended);
  assert(!await page.isVisible('#routeCard'));
  await page.keyboard.press('y');assert(await page.evaluate(()=>!D.game.retrying));
  await page.keyboard.press('p');await page.click('#toMenu');
  await page.evaluate(()=>{
    const day=new Date();for(let i=0;i<7;i++){
      const date=[day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
      localStorage.setItem('akRush.days.v1.'+date,JSON.stringify({preaim:{course:10,rounds:10,wins:[7,5,6,4,5,3,4][i],gates:54,walkFail:3,preSeen:54,preHits:50,preTime:14300,preFix:166,preX:566,preY:440,direct:8,signedSamples:54,aimHigh:43,aimLow:11,aimLeft:22,aimRight:32,biasX:70,biasY:315}}));
      day.setDate(day.getDate()-1);
    }
    localStorage.setItem('akRush.actions.v1',JSON.stringify(Array(20).fill({preaim:[0,1],stop:[4,6]})));
  });
  await page.click('#openLog');await page.selectOption('#reportMode','preaim');await capture('week');
  assert.match(await page.innerText('#bias'),/偏高/);assert.equal(await page.locator('#week div').count(),7);
  await page.click('#closeLog');await page.click('#openPlan');assert(await page.isChecked('#adaptive'));
  await capture('weak');
  await page.click('#sessions button:first-child');await locked();await page.waitForSelector('#planClock');
  await capture('running');assert(await page.evaluate(()=>D.game.plan.i===0&&D.game.practice===2));
  await page.evaluate(()=>{D.freeze();const g=D.game;g.plan.left=2;g.freeze=0;g.input.jump=true;g.step()});
  await page.evaluate(loseDuel);await page.evaluate(()=>{D.ui.render();D.paint();D.thaw()});
  await page.waitForSelector('#end');
  await page.keyboard.press('t');await page.waitForFunction(()=>D.game.plan.i===1);
  await page.keyboard.press('p');await page.click('#toMenu');assert(await page.evaluate(()=>!D.game.plan&&D.game.practice===2));
  assert.deepEqual(errors,[]);console.log('PASS 10.17 browser plan cold start, compact HUD, no-guide, fault, K B Y Tab, week, recommendation, timed transition, restore');
}finally{await browser.close()}
