import {chromium} from 'playwright-core';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export async function visit(width=1440,height=900,prod=false,opts={}){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-background-timer-throttling']});
 const page=await browser.newPage({viewport:{width,height},...opts});
 page.on('console',msg=>{if(!['debug'].includes(msg.type()))console.log(msg.type(),msg.text().slice(0,3800))});
 page.on('pageerror',e=>console.error('pageerror',e.message,e.stack));
 await page.goto(pathToFileURL(path.resolve(prod?'../outputs/AK Rush.html':'test.html')).href);
 return {page,browser,shot:async id=>page.screenshot({path:'shots/'+id+'.jpg',quality:92})};
}
