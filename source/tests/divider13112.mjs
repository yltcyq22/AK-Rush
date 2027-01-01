import assert from 'node:assert/strict';
import {R,hulls,polygonContact,randomStream} from '../src/arena.js';
import {constrain} from '../src/physics.js';

// Reference the full four-edge projection on each pass, with the divider
// applied in the same order as the warehouse solver.
function reference(p,b){
  function push(){
    const h=polygonContact(p.x,p.z,R,b);
    if(!h)return false;
    p.x+=h.x*h.push;p.z+=h.z*h.push;
    const d=Math.min(0,p.vx*h.x+p.vz*h.z);
    p.vx-=d*h.x;p.vz-=d*h.z;
    return true;
  }
  if(!push())return;
  for(let n=0;n<64;n++){
    const x=p.x,z=p.z;
    push();
    if(p.half*p.x<R){
      p.x=p.half*R;
      if(p.half*p.vx<0)p.vx=0;
    }
    if(Math.abs(p.x-x)+Math.abs(p.z-z)<1e-9)break;
  }
}
const rng=randomStream(13312);
let cases=0,faces=0;
for(const b of hulls)for(const e of b.edges||[]){
  if(Math.abs(e.nx)<.9||Math.abs(e.nz)<.1)continue;
  const half=-Math.sign(e.nx),x=half*R,z=(e.k+R-e.nx*x)/e.nz;
  const f=((x-e.x)*e.dx+(z-e.z)*e.dz)*e.inv;
  if(f<.1||f>.9)continue;
  assert(hulls.every(a=>a===b||Math.abs(x-a.x)>a.extX+R+.1||Math.abs(z-a.z)>a.extZ+R+.1));
  faces++;
  for(const bias of [-.04,0,.04])for(let i=0;i<320;i++){
    const jitter=(rng()-.5)*(i%2?.068:1e-11);
    const p={x,y:0,z:z+bias+jitter,vx:i%13?rng()*600-300:-0,vz:i%17?rng()*600-300:0,half};
    const expected={...p};
    reference(expected,b);
    constrain(p);
    assert.deepEqual(p,expected);
    cases++;
  }
}
assert.equal(faces,4);
console.log('PASS',cases,'divider contacts, including tangencies and signed zero');
