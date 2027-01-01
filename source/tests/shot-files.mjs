import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1366,768);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const row=id=>page.locator('[data-shot="'+id+'"]');
const open=async()=>{
  await page.waitForFunction(()=>window.D?.t>2);
  await page.click('#settingsBtn');await page.click('#shotOptions summary');
};
try{
 page.setDefaultTimeout(7500);
 await open();
 const buf=Buffer.alloc(44+44100);
 buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(44100,24);buf.writeUInt32LE(88200,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(buf.length-44,40);
 for(let i=4500;i<22050;i++)buf.writeInt16LE(Math.round(12000*Math.sin(i*.14)*Math.exp((4500-i)/2421)),44+2*i);
 const awp=row('awp');
 await awp.locator('button').first().click();
 await page.waitForFunction(()=>D.sound.initialized);
 assert.deepEqual(await page.evaluate(()=>[D.sound.live.size,D.sound.buffers.awp!==D.sound.buffers.rifle]),[2,true]);
 const lengths=await page.evaluate(()=>['awp','rifle','deagle','distant','usp'].map(id=>{
    const buf=D.sound.buffers[id];return [buf.numberOfChannels,buf.length,buf.sampleRate];
 }));
 assert.deepEqual(lengths,[[2,182091,44100],[2,125639,44100],[2,135838,44100],[1,30870,44100],[2,71146,44100]]);
 console.log('PASS recorded channels and lengths',lengths);
 await shot('102-sounds');
 for(const id of ['awp','rifle','deagle','usp']){
   const r=row(id),name=id+' 单发.wav';
   await r.locator('input').setInputFiles({name,mimeType:'audio/wav',buffer:buf});
   await page.waitForFunction(id=>!!D.sound.custom[id],id);
   assert.equal(await r.locator('span').innerText(),name);
 }
 await awp.locator('button').first().click();
 const [n,duration,payload]=await page.evaluate(()=>[D.sound.live.size,D.sound.buffers.awp.duration,Object.keys(D.sound.clipPayload())]);
 assert(n===1&&duration>.397&&duration<.402);
 assert.deepEqual(payload,['0','14','15','18']);
 await awp.locator('input').setInputFiles({name:'empty.wav',mimeType:'audio/wav',buffer:Buffer.from('empty')});
 await page.waitForFunction(()=>document.querySelector('#shotNote').innerText.includes('无法读取'));
 assert.equal(await awp.locator('span').innerText(),'awp 单发.wav');
 await page.reload();await open();await awp.locator('button').first().click();
 await page.waitForFunction(()=>D.sound.initialized);
 assert.equal(await page.evaluate(()=>D.sound.buffers.awp.duration),duration);
 await shot('102-custom');
 for(const id of ['awp','rifle','deagle','usp'])await row(id).locator('button').last().click();
 assert(await page.evaluate(()=>D.sound.buffers.awp===D.sound.defaults.awp&&!Object.keys(D.sound.custom).length));
 await page.click('#apply');await page.reload();
 await page.waitForFunction(()=>window.D?.t>2);
 assert.equal(await page.evaluate(()=>Object.keys(D.sound.custom).length),0);
 assert.deepEqual(errors,[]);
 console.log('PASS AWP/AK/Deagle/USP-S previews, PCM decoding, leading silence trim, persistence, failure recovery, restore and native handoff');
}finally{await browser.close()}
