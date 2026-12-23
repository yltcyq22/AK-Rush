// User-supplied gunshots are decoded once into 44.1 kHz planar buffers.
// Keep the mechanical bolt separate so a weapon switch can cancel it.
import {randomStream} from './arena.js';
const sr=44100,pi=Math.PI,sec=t=>Math.round(t*sr);
export function report(ctx,planes){
  const raw=planes.map(text=>atob(text));
  const buf=ctx.createBuffer(raw.length,raw[0].length/2,sr);
  raw.forEach((plane,ch)=>{
    const samples=buf.getChannelData(ch);
    for(let i=0;i<samples.length;i++){
      samples[i]=((plane.charCodeAt(i*2)|(plane.charCodeAt(i*2+1)<<8))<<16>>16)/32768;
    }
  });
  return buf;
}
// Damped mechanical contacts. Each clack includes its own short metal decay.
function contact(data,noise,at,amount,pitch,length){
  const start=sec(at);
  const modes=[331,792,1430,2842,4172,6125].map((v,i)=>({
    w:2*pi*v*pitch*(1+.08*noise())/sr,level:[.22,.18,.13,.16,.09,.04][i],
    decay:1/((i===0?.57:1)*length*sr)
  }));
  let memory=0;
  for(let i=0;i<length*sr*6&&i+start<data.length;i++){
    const n=noise();memory+=.42*(n-memory);
    let y=(.52*n+.85*memory)*Math.exp(-i/(sr*.004));
    for(const m of modes)y+=m.level*Math.sin(m.w*i)*Math.exp(-m.decay*i);
    data[i+start]+=y*amount;
  }
}
export function bolt(ctx){
  const buf=ctx.createBuffer(1,sec(1.14),sr),y=buf.getChannelData(0);
  const rand=randomStream(8023),noise=()=>rand()*2-1;
  // The bolt lifts, pulls to its stop, slides forward and locks.
  for(const [t,k,p,d] of [[0,.25,.72,.008],[.09,.3,1.1,.012],[.14,.16,.8,.008],
    [.315,.64,.58,.013],[.326,.42,.9,.011],[.344,.33,1.15,.014],
    [.575,.14,1.65,.01],[.85,.55,.5,.012],[.874,.249,.91,.011],
    [.964,.69,.65,.012],[.976,.25,1,.012]])contact(y,noise,t,k,p,d);
  let a=0,b=0;
  for(let i=0;i<y.length;i++){
    const t=i/sr,friction=Math.exp(-(((t-.237)/.074)**2))+.84*Math.exp(-(((t-.785)/.091)**2));
    a+=.48*(noise()-a);b+=.13*(a-b);
    y[i]=Math.tanh((y[i]+(a-b)*friction*(.097+.064*noise()))*1.53);
  }
  return buf;
}
