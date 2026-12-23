import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1440,810);
async function ready(){await page.waitForFunction(()=>window.D?.t>3)}
const rendered=async()=>page.evaluate(()=>({
   mode:D.prefs.viewMode,fx:D.display.fx.projection[0],fy:D.display.fx.projection[5],
   width:document.querySelector('#aimPoint i').getBoundingClientRect().width,
   height:document.querySelector('#aimPoint i:nth-child(3)').getBoundingClientRect().height,
   x:document.querySelector('#aimPoint').getBoundingClientRect().x,
   y:document.querySelector('#aimPoint').getBoundingClientRect().y,
   hp:D.user.hp,ammo:D.user.mag
}));
const checkFollow=()=>page.evaluate(()=>{
   const p=D.user,c=D.display.fx.world,yaw=p.yaw+p.rx,pitch=p.pitch+p.ry;
   const wx=p.x+Math.sin(yaw)*Math.cos(pitch)*9;
   const wy=p.y+64*.0254-.46*p.duck+Math.sin(pitch)*9;
   const wz=p.z-Math.cos(yaw)*Math.cos(pitch)*9;
   const row=i=>c[i]*wx+c[4+i]*wy+c[8+i]*wz+c[12+i];
   const aim=document.querySelector('#aimPoint').getBoundingClientRect();
   const hit=document.querySelector('#confirm').getBoundingClientRect();
   const x=(1+row(0)/row(3))*innerWidth/2,y=(1-row(1)/row(3))*innerHeight/2;
   return {dx:x-aim.x,dy:y-aim.y,hx:hit.x-aim.x,hy:hit.y-aim.y};
});
try{
  await ready();
  assert.equal(await page.evaluate(()=>D.prefs.viewMode),1);
  await shot('menu6');
  await page.click('#settingsBtn');await shot('settings6');
  await page.selectOption('#viewMode','0');await page.check('#follow');await page.click('#apply');
  await page.reload();await ready();
  assert.equal(await page.evaluate(()=>D.prefs.viewMode),0);
  await page.click('#start');await page.waitForFunction(()=>D.owned()&&D.game.freeze<2800);
  const original=await rendered();
  console.log('original',original);
  assert(Math.abs(original.fx-.75)<1e-6&&original.width===5);await shot('normal6');
  await page.keyboard.press('KeyP');await page.click('#settingsBtn');await page.selectOption('#viewMode','1');
  await page.click('#apply');await page.click('#start');
  await page.waitForFunction(()=>D.owned()&&D.display.fx.projection[0]===1);
  const stretched=await rendered();console.log('stretched',stretched);
  assert(stretched.width===5&&stretched.height===5&&stretched.fy===original.fy&&stretched.x===720&&stretched.y===405);
  await shot('stretch6');
  await page.waitForFunction(()=>!D.game.freeze);await page.mouse.down();await page.waitForTimeout(940);
  await page.evaluate(()=>D.freeze());await page.waitForTimeout(50);
  const err=await checkFollow();console.log('tracking error CSS px',err);
  assert(Math.max(...Object.values(err).map(Math.abs))<.51);
  await page.mouse.up();await page.evaluate(()=>D.thaw());
  await page.keyboard.press('KeyP');await page.click('#settingsBtn');await page.selectOption('#viewMode','0');
  await page.selectOption('#viewMode','1');
  const lengths=()=>page.evaluate(()=>[D.prefs.cross,D.prefs.crossY,D.prefs.linkCross]);
  const setLength=async (name,v)=>page.locator('#'+name).evaluate((el,v)=>{
    el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));
  },v);
  await setLength('crossY',6.5);assert.deepEqual(await lengths(),[6.5,6.5,true]);
  await page.uncheck('#linkCross');
  await setLength('cross',8);await setLength('crossY',3.5);
  assert.deepEqual(await lengths(),[8,3.5,false]);
  const preview=await page.evaluate(()=>Array.from(document.querySelectorAll('#crossSample i')).map(a=>[a.offsetWidth,a.getBoundingClientRect().height]));
  assert.deepEqual(preview,[[8,2],[8,2],[2,3.5],[2,3.5]]);
  await page.waitForTimeout(200);await shot('split6');
  await page.click('#apply');await page.reload();await ready();
  assert.deepEqual(await lengths(),[8,3.5,false]);
  await page.click('#start');await page.waitForFunction(()=>D.owned()&&D.game.freeze<2800);
  const custom=await rendered();
  assert(custom.width===8&&custom.height===3.5&&custom.mode===1);
  await page.keyboard.press('KeyP');await page.click('#settingsBtn');
  await page.check('#linkCross');assert.deepEqual(await lengths(),[8,8,true]);
  await page.click('#restore');assert.deepEqual(await lengths(),[5,5,true]);assert.equal(await page.inputValue('#viewMode'),'1');
  await page.click('#apply');await page.reload();await ready();
  assert.equal(await page.evaluate(()=>D.prefs.viewMode),1);
  console.log('PASS web mode, persistence, reticle and settings');
}finally{await browser.close()}
