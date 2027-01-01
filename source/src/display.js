import {vertices,indexScene,SLOTS,FlatScene,HORIZON} from './flat.js';
import {person} from './physics.js';
function shader(gl,type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  return s;
}
export class Display{
  constructor(canvas){
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:true,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:false,desynchronized:true});
    if(!gl)throw new Error('WebGL 2');
    this.samples=0;this.msaa=0;this.frameCount=0;this.fx=new FlatScene();
    this.renderer={domElement:canvas,getContext:()=>gl,info:{memory:{textures:0,geometries:1},programs:[],render:{calls:1}}};
    canvas.addEventListener('webglcontextrestored',()=>{this.create();this.resize()});
  }
  create(){
    // Sync objects belong to one WebGL context. A restored device starts empty.
    this.fences=[];this.syncFailed=false;
    this.timerExt=undefined;this.query=null;this.gpu=0;this.nextSample=0;
    const gl=this.gl;
    const program=this.program=gl.createProgram();
    const vs=shader(gl,gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec3 xyz;
      layout(location=1) in vec3 color;
      layout(location=2) in float idx;
      layout(std140) uniform Matrices {mat4 m[${SLOTS}];};
      out vec3 rgb;
      void main(){
        gl_Position=m[int(idx)]*vec4(xyz,1.);
        rgb=color;
        if(color.g<0.0){
          vec4 own=m[20][0];
          rgb=idx>=own.x && idx<own.y || idx>=own.z && idx<own.w ? vec3(color.b,-color.g*1.95,color.r) : abs(color);
        }
      }`);
    const fs=shader(gl,gl.FRAGMENT_SHADER,`#version 300 es
      precision mediump float;
      in vec3 rgb;
      out vec4 frag;
      void main(){frag=vec4(rgb,1.);}`);
    gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.deleteShader(vs);gl.deleteShader(fs);gl.useProgram(program);
    const {mesh,indices,batches,groups,leanCount}=indexScene(vertices(true),true);
    this.groups=groups;this.bytesPerIndex=indices.BYTES_PER_ELEMENT;
    this.indexType=this.bytesPerIndex===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT;
    this.count=indices.length;this.leanCount=leanCount;this.batches=batches;
    this.renderer.info.programs=[program];this.renderer.info.render.triangles=this.count/3;
    this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,28,i*12)}
    const elements=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    const ix=gl.getUniformBlockIndex(program,'Matrices');
    gl.uniformBlockBinding(program,ix,0);
    this.bones=gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER,this.bones);gl.bufferData(gl.UNIFORM_BUFFER,this.fx.data.byteLength,gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,this.bones);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.disable(gl.BLEND);gl.disable(gl.DITHER);
    gl.clearColor(...HORIZON);
    // Request only counts supported by both attachments. The default
    // drawing buffer stays single-sampled, so AA can change without reload.
    this.target=null;this.samples=0;
    const counts=fmt=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,fmt,gl.SAMPLES)||[]);
    const rgb=counts(gl.RGBA8),z=counts(gl.DEPTH_COMPONENT24);
    this.supported=[4,2].filter(n=>rgb.includes(n)&&z.includes(n));
    this.maxSize=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  }
  async prepare(){
    this.create();await Promise.all(['Display','Figures'].map(f=>document.fonts.load('42px '+f)));
    this.still=person(0,'preview',-6.42,14.22,.015);
    this.preview=[[-4.38,7.89,-2.81],[-6.46,2.24,3.09],[-4.61,-1.79,-2.85],[-8.44,-6.72,2.98],[-5.12,-10.9,-2.98]].map(
      ([x,z,yaw],i)=>person(i+1,'',x,z,yaw));
    this.solo=[person(1,'RIFT',6.94,1.3,Math.PI)];
    this.previewGroups=[this.preview.slice(0,3),this.preview.slice(0,4),this.preview];
    // The first UI refresh applies both saved settings before painting.
    this.quality=-1;
  }
  setQuality(q,msaa=this.msaa){
    this.quality=Number(q);this.msaa=msaa;this.resize();
  }
  releaseTarget(){
    const gl=this.gl,t=this.target;
    if(t){
      gl.deleteFramebuffer(t.frame);
      gl.deleteRenderbuffer(t.color);gl.deleteRenderbuffer(t.depth);
    }
    this.target=null;this.samples=0;
  }
  allocate(w,h){
    const gl=this.gl,t=this.target;
    if(t&&t.w===w&&t.h===h&&t.request===this.msaa)return;
    this.releaseTarget();
    if(!this.msaa||Math.max(w,h)>this.maxSize||gl.isContextLost())return;
    for(const n of [this.msaa,...this.supported.filter(v=>v!==this.msaa)]){
      if(!this.supported.includes(n))continue;
      const frame=gl.createFramebuffer(),color=gl.createRenderbuffer(),depth=gl.createRenderbuffer();
      this.target={frame,color,depth,w,h,request:this.msaa};
      if(!frame||!color||!depth){this.releaseTarget();continue}
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      for(const [obj,fmt,slot] of [[color,gl.RGBA8,gl.COLOR_ATTACHMENT0],[depth,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
        gl.bindRenderbuffer(gl.RENDERBUFFER,obj);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,fmt,w,h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,obj);
      }
      const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if(ok){this.samples=n;return}
      this.releaseTarget();
    }
  }
  resize(){
    const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
    this.aspect=w/h;
    const ceiling=[1280*720,1920*1080,Infinity][this.quality];
    const ratio=Math.min(devicePixelRatio,Math.sqrt(ceiling/(w*h)));
    const cw=Math.max(1,Math.round(w*ratio)),ch=Math.max(1,Math.round(h*ratio));
    if(this.canvas.width!==cw)this.canvas.width=cw;
    if(this.canvas.height!==ch)this.canvas.height=ch;
    const gl=this.gl;
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    this.allocate(gl.drawingBufferWidth,gl.drawingBufferHeight);
    this.onResize?.();
  }
  reset(){this.fx.clear()}
  sway(x,y){this.fx.sway(x,y)}
  // The Windows compositor can acknowledge draws much faster than the GPU.
  // Keep at most two outstanding frames, without blocking the input thread.
  frameBusy(){
    if(this.fences.length<2)return false;
    const gl=this.gl,state=gl.clientWaitSync(this.fences[0],0,0);
    if(state===gl.TIMEOUT_EXPIRED)return true;
    if(state===gl.WAIT_FAILED)this.syncFailed=true;
    gl.deleteSync(this.fences.shift());
    return false;
  }
  trackFrame(){
    const gl=this.gl,fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(fence){this.fences.push(fence);gl.flush()}
    else this.syncFailed=true;
  }
  clearFrames(){
    while(this.fences.length)this.gl.deleteSync(this.fences.pop());
  }
  sampleGPU(active,t){
    const gl=this.gl;
    if(!active){
      if(this.query){gl.deleteQuery(this.query);this.query=null}
      this.gpu=0;return false;
    }
    if(this.timerExt===undefined)this.timerExt=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const ext=this.timerExt;
    if(!ext||t<this.nextSample)return false;
    // Poll asynchronously, never wait on the command queue.
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
      if(this.query)gl.deleteQuery(this.query);
      this.query=null;this.gpu=0;this.nextSample=t+.25;return false;
    }
    if(this.query){
      if(!gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)){this.nextSample=t+.05;return false}
      this.gpu=gl.getQueryParameter(this.query,gl.QUERY_RESULT)*1e-6;
      gl.deleteQuery(this.query);this.query=null;
    }
    this.nextSample=t+.25;
    this.query=gl.createQuery();
    if(!this.query)return false;
    gl.beginQuery(ext.TIME_ELAPSED_EXT,this.query);return true;
  }
  render(g,mode,dt,t,prefs,remaining=0){
    const menu=mode==='menu';
    const replay=!menu&&g.tape?.frame();
    const p=menu?this.still:replay?.camera||g.player,bots=menu?(prefs.flashMode||prefs.practice?this.solo:this.previewGroups[(prefs.count||5)-3]):replay?.others||g.field||g.bots;
    if(menu){
      p.weapon=g.primary||'ak';
      p.x=-6.42+.051*Math.sin(t*.207);p.z=15.05+Math.cos(t*.19)*.097;
      p.yaw=.066+Math.sin(t*.19)*.013;p.pitch=.013;
      if(prefs.flashMode||prefs.practice){
        const side=prefs.flashMode?prefs.flashSide||1:1;
        p.x=side*6.75;p.yaw=-.045+Math.sin(t*.21)*.011;p.pitch=-.024;
        this.solo[0].x=side*6.6;
      }
      for(const b of bots){b.bob=t*1.14+b.id*1.2;b.stride=.122;b.pitch=.017*Math.sin(t*1.12+b.id)-.034}
    }
    this.fx.setLean(prefs.leanMode);
    const data=this.fx.update(p,bots,this.aspect,dt,t,prefs.leftHand,menu,prefs.viewMode,!!replay,g.ended||g.freeze?0:remaining);
    const gl=this.gl;
    const timed=this.sampleGPU(prefs.frameGraph&&!menu&&!g.ended,t);
    const target=this.target;
    if(target)gl.bindFramebuffer(gl.FRAMEBUFFER,target.frame);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.bufferSubData(gl.UNIFORM_BUFFER,0,data,0,this.fx.uploadFloats);
    this.batches=this.groups(this.fx.mask,this.fx.held);
    const calls=this.batches[this.fx.mask];
    let count=0;
    for(let j=0;j<calls[0];j++){
      const n=calls[2*j+2];gl.drawElements(gl.TRIANGLES,n,this.indexType,calls[2*j+1]*this.bytesPerIndex);count+=n;
    }
    this.renderer.info.render.triangles=count/3;
    if(target){
      const {w,h}=target;
      gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
    }
    if(timed)gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
    this.frameCount++;
  }
}
