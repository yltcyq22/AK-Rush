import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const mode=n=>page.click('[data-drill="'+n+'"]');
const pause=async()=>{
  await page.waitForFunction(()=>window.D?.owned());
  await page.keyboard.press('p');await page.waitForSelector('#pauseTitle');
};
const save=async id=>{await page.waitForTimeout(650);await shot(id)};
const fit=async()=>{
  const outside=await page.evaluate(()=>{
    const out=[];
    for(const el of document.querySelectorAll('#front button,.intro,header .brand,#briefing,footer,.modelStage')){
      const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
      if(r.top<-.5||r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)out.push([el.id||el.className,r.toJSON()]);
    }
    const b=q=>document.querySelector(q).getBoundingClientRect();
    const box=b('.intro'),head=b('#drills'),foot=b('#front footer');
    if(box.top<head.bottom-1||box.bottom>foot.top+1)out.push(['overlap',head.bottom,box.top,box.bottom,foot.top]);
    return out;
  });
  assert.deepEqual(outside,[],JSON.stringify([page.viewportSize(),outside]));
};
const rail=async id=>{
  const ok=await page.evaluate(id=>{
    const b=q=>document.querySelector(id+' '+q).getBoundingClientRect();
    const a=b('.puck'),c=b('[aria-pressed=true]');
    return Math.abs((a.left+a.right-c.left-c.right)*.5)<2&&Math.abs(a.width-c.width)<3;
  },id);
  assert(ok,id+' selection marker');
};
const remember=()=>page.evaluate(()=>{window.savedCanvas=document.querySelector('#tabletop').toDataURL()});
const changed=()=>page.waitForFunction(()=>window.savedCanvas!==document.querySelector('#tabletop').toDataURL(),null,{timeout:2400});
try{
  await page.waitForFunction(()=>window.D?.t>=6);
  const frame=await page.evaluate(()=>D.t);
  await save('home115');await fit();
  assert.equal(frame,await page.evaluate(()=>D.t),'hidden WebGL scene was redrawn');
  await remember();await page.click('[data-count="3"]');await changed();
  assert.match(await page.getAttribute('#tabletop','aria-label'),/3 名/);
  await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>D.game.count),4);
  await page.keyboard.press('End');assert.equal(await page.evaluate(()=>D.game.count),5);
  await remember();
  const r=await page.locator('#tabletop').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+100,y,{steps:5});await page.mouse.up();await changed();
  await remember();await page.click('#angles button:last-child');await changed();await save('plan115');
  await rail('#angles');await rail('#opponents');
  await page.click('#angles button:first-child');await mode(2);await mode(0);await mode(1);
  await page.click('#variant');await page.waitForTimeout(620);
  await rail('#drills');await fit();
  assert(await page.locator('#variant').evaluate(el=>{
    const thumb=getComputedStyle(el,'::after'),track=getComputedStyle(el,'::before');
    return Number(thumb.zIndex)>0&&Number(thumb.order)>Number(track.order);
  }),'switch thumb must paint above the track');
  await page.click('#settingsBtn');await save('prefs115');
  await page.fill('#findSetting','鼠标');await save('search115');
  assert(await page.isVisible('#rawInput')&&await page.isVisible('#sensitivity')&&!await page.isVisible('#prep'));
  await page.fill('#findSetting','FPS');assert(await page.isVisible('#fps')&&await page.isVisible('#frameGraph'));
  await page.fill('#findSetting','xyzxyzyx');assert(await page.isVisible('#noMatch'));
  await page.click('#resetFind');assert(await page.isVisible('#prep'));
  await page.fill('#findSetting','准星');await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#findSetting'),'');assert(await page.isVisible('#prefs'));
  await page.keyboard.press('Escape');assert(!await page.isVisible('#prefs'));
  await page.click('#openLog');await page.waitForSelector('#reportMode');
  const colors=await page.locator('#reportMode').evaluate(el=>{
    const s=getComputedStyle(el);
    return [s.color,s.backgroundColor];
  });
  assert.notEqual(colors[0],colors[1],'archive filter must be readable');
  await page.keyboard.press('Escape');
  await mode(0);await page.waitForTimeout(590);
  await page.click('#angles button:last-child');await page.click('#start');await pause();await save('pause115');
  await rail('#angles');await fit();
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const [width,height] of [[1920,1080],[1280,720],[1024,640],[800,500],[720,460],[390,780]]){
    await page.setViewportSize({width,height});
    for(const n of [0,2,1]){
      await mode(n);await page.waitForTimeout(80);await fit();await rail('#drills');
      assert(!await page.evaluate(()=>document.querySelector('#front').getAnimations({subtree:true}).some(a=>a.playState==='running')));
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 10.15 selection, keyboard, idle rendering, model, search, pause, reduced motion and 7 sizes');
}finally{await browser.close()}
