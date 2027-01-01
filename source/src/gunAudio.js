// User-supplied gunshots are decoded once into 44.1 kHz planar buffers.
// Keep the mechanical bolt separate so a weapon switch can cancel it.
const sr=44100;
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
