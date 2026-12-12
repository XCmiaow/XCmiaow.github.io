// FLUXIAN-LAB Phase Shift — independent procedural GPU environment pass.
// A small advected field supplies coherent motion; this is not a physical combustion solver.
// The real DOM and persistent gravity renderer remain live throughout.
const root = document.documentElement;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 720px)');
const layer = document.createElement('div');
layer.className = 'phase-shift-layer';
layer.setAttribute('aria-hidden', 'true');
layer.hidden = true;
const canvas = document.createElement('canvas');
layer.append(canvas);
const vertex = `
attribute vec2 a;
varying vec2 uv;
void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}
`;
const noise = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.85453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
float fb(vec2 p){float s=0.,w=.5;for(int i=0;i<4;i++){s+=w*n(p);p=mat2(1.6,-1.2,1.2,1.6)*p+7.1;w*=.5;}return s;}
`;
const advect = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv;
uniform sampler2D field;
uniform vec2 center;
uniform float time, cold, dt, progress;
`+noise+`
void main(){
  vec2 d=uv-center;
  vec2 tangent=vec2(-d.y,d.x);
  vec2 v=normalize(d+vec2(.0001))*.18+tangent*.85;
  v+=vec2(n(uv*7.+time),n(uv*7.-time+20.))*.12-.06;
  if(cold>.5)v+=vec2(-.22,-.07);
  vec2 prev=clamp(uv-v*dt,0.,1.);
  float old=texture2D(field,prev).b*.97;
  float edge=(length(d)-progress*1.35)*12.;
  float pulse=exp(-edge*edge);
  float dye=max(old,pulse*fb(uv*12.+time*2.));
  gl_FragColor=vec4(clamp(v*.45+.5,0.,1.),dye,1.);
}
`;
const render = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv;
uniform sampler2D field;
uniform vec2 center, aspect;
uniform float time, progress, cold, energy, radius, seed;
`+noise+`
float flake(vec2 p,float scale,float speed){
  p=p*scale+vec2(time*speed,time*speed*.31);
  vec2 cell=floor(p), f=fract(p)-.5;
  vec2 shift=vec2(hash(cell+seed),hash(cell+31.+seed))-.5;
  f-=shift*.6;
  f.x*=.65;
  float r=.025+hash(cell+9.)*.075;
  float angle=hash(cell+4.)*6.283;
  f=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*f;
  float facet=max(abs(f.y)*.85,abs(f.x)*.85+abs(f.y)*.46);
  return (1.-smoothstep(r*.48,r,facet))*step(.48,hash(cell+15.));
}
void main(){
  vec2 d=(uv-center)*aspect;
  float r=length(d),a=atan(d.y,d.x);
  vec2 flow=texture2D(field,uv).rg-.5;
  float density=texture2D(field,uv).b;
  vec2 q=d*5.+flow*2.;
  float t=time*2.8;
  float turbulence=fb(q+vec2(cos(a+t),sin(a-t))*.65);
  float edge=r-radius*progress+(turbulence-.5)*.16+.025*sin(a*7.+t);
  float band=exp(-abs(edge)*18.);
  float wake=exp(-abs(edge+.10)*8.)*.45;
  float tongue=fb(vec2(a*5.+t*.6,r*4.-t*.8)+flow*2.);
  float filament=fb(vec2(a*14.+r*8.,r*3.-t)+flow*2.5);
  float detail=fb(q*2.8-vec2(t*.2,t*.4));
  float lobes=exp(-abs(edge-(tongue-.5)*.23)*12.)*smoothstep(.32,.75,tongue);
  float plume=clamp((band*.72+wake+lobes*.72)*(.28+detail*.76+filament*.38)+density*.24,0.,1.);
  vec3 color;
  float alpha;
  if(cold<.5){
    float heat=clamp(plume*1.25+(turbulence-.5)*.5,0.,1.);
    color=mix(vec3(.31,.19,.07),vec3(.94,.60,.24),smoothstep(.12,.68,heat));
    color=mix(color,vec3(1.,.88,.58),smoothstep(.66,1.,heat));
    float sparks=flake(uv+flow*.03,48.,-3.2)*band;
    color=mix(color,vec3(1.,.86,.57),sparks);
    alpha=min(.52,plume*.56+sparks*.42);
  }else{
    float mist=plume*(.45+.55*fb(q*.8+time*.9));
    float far=flake(uv+flow*.04,90.,24.);
    float mid=flake(uv+flow*.035,47.,29.);
    float near=flake(uv,17.,23.);
    float ice=clamp(far*.35+mid*.75+near*.8,0.,1.)*max(band,wake);
    color=mix(vec3(.30,.51,.69),vec3(.88,.97,1.),clamp(mist+ice,0.,1.));
    alpha=min(.48,mist*.34+ice*.55);
  }
  gl_FragColor=vec4(color,alpha*energy);
}
`;
let gpu=null, gpuFailed=false, raf=0, active=null, last=0, seed=0, scale=.65, slow=0;
let generation=0, deadline=0;
function program(gl, source) {
  const compile=(type,code)=>{
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error('phase shader');}
    return shader;
  };
  const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,source);
  const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){gl.deleteProgram(p);throw Error('phase link');}
  return p;
}
function init(){
  if(gpu || gpuFailed || motion.matches || document.hidden || !document.body?.dataset.siteGravity) return gpu;
  let gl;
  try{gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false,depth:false,stencil:false});}catch{gpuFailed=true;return null;}
  if(!gl){gpuFailed=true;return null;}
  const resources={programs:[],buffers:[],textures:[],framebuffers:[]};
  try{
    const sim=program(gl,advect);resources.programs.push(sim);
    const draw=program(gl,render);resources.programs.push(draw);
    const buf=gl.createBuffer();resources.buffers.push(buf);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const targets=Array.from({length:2},()=>{
      const tex=gl.createTexture(),fbo=gl.createFramebuffer();
      resources.textures.push(tex);resources.framebuffers.push(fbo);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,128,128,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('phase field');
      gl.clearColor(.5,.5,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
      return {tex,fbo};
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gpu={gl,sim,draw,buf,targets,index:0};
  }catch{
    for(const p of resources.programs)gl.deleteProgram(p);
    for(const b of resources.buffers)gl.deleteBuffer(b);
    for(const t of resources.textures)gl.deleteTexture(t);
    for(const f of resources.framebuffers)gl.deleteFramebuffer(f);
    gpu=null;gpuFailed=true;
  }
  return gpu;
}
function resize(){
  const dpr=Math.min(devicePixelRatio||1,1.5);
  const w=Math.max(1,Math.round(innerWidth*dpr*scale)),h=Math.max(1,Math.round(innerHeight*dpr*scale));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
}
function bind(p,texture){
  const {gl,buf}=gpu;
  gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.uniform1i(gl.getUniformLocation(p,'field'),0);
}
function set(p,name,value){
  const {gl}=gpu,loc=gl.getUniformLocation(p,name);
  if(loc===null)return;
  if(Array.isArray(value))gl.uniform2f(loc,value[0],value[1]);else gl.uniform1f(loc,value);
}
function finish(){
  generation++;
  cancelAnimationFrame(raf);raf=0;
  clearTimeout(deadline);deadline=0;
  layer.hidden=true;layer.remove();
  layer.style.removeProperty('opacity');
  active=null;last=0;
  delete root.dataset.phaseActive;
  delete window.__fluxianPhaseField;
  document.querySelector('.gravity-background')?.style.removeProperty('--phase-energy');
}
function origin(){
  const rect=document.querySelector('.event-horizon')?.getBoundingClientRect();
  if(rect&&rect.width>0&&rect.height>0&&rect.right>0&&rect.left<innerWidth&&rect.bottom>0&&rect.top<innerHeight){
    return [Math.max(0,Math.min(1,(rect.x+rect.width/2)/Math.max(1,innerWidth))),1-Math.max(0,Math.min(1,(rect.y+rect.height/2)/Math.max(1,innerHeight)))];
  }
  const b=document.querySelector('[data-theme-toggle]')?.getBoundingClientRect();
  return b?[Math.max(0,Math.min(1,(b.x+b.width/2)/Math.max(1,innerWidth))),1-Math.max(0,Math.min(1,(b.y+b.height/2)/Math.max(1,innerHeight)))]:[.5,.5];
}
function canAnimate(){
  return !motion.matches&&!document.hidden&&root.dataset.motion!=='off'&&root.dataset.gravity!=='off'&&
    root.dataset.gravitySuspended!=='true'&&Boolean(document.body?.dataset.siteGravity)&&
    Boolean(document.querySelector('.gravity-background'));
}
function advance(now,state){
  const t=Math.max(0,Math.min(1,(now-state.start)/state.duration));
  const eased=t*t*(3-2*t);
  state.progress=state.from+(state.to-state.from)*eased;
  const peak=Math.min(1,t/.12);
  state.energy=Math.max(0,(state.initialEnergy+(1-state.initialEnergy)*peak)*Math.pow(Math.max(0,1-t),.7));
  state.elapsed=state.timeOffset+Math.max(0,now-state.start)/1000;
  state.aspect=Math.max(1,innerWidth)/Math.max(1,innerHeight);
  state.radius=Math.max(...[[0,0],[0,1],[1,0],[1,1]].map(([x,y])=>Math.hypot((x-state.center[0])*state.aspect,y-state.center[1])))+.24;
  document.querySelector('.gravity-background')?.style.setProperty('--phase-energy',String(state.energy));
  return t;
}
function fallback(state){
  layer.dataset.phaseMode='fallback';canvas.hidden=true;
  layer.style.setProperty('--phase-x',state.center[0]*100+'%');
  layer.style.setProperty('--phase-y',(1-state.center[1])*100+'%');
  layer.style.setProperty('--phase-color',state.cold?'rgba(151,201,231,.42)':'rgba(205,159,91,.44)');
  layer.style.setProperty('--phase-width',Math.max(48,innerHeight*.12)+'px');
  paintFallback(state);
}
function paintFallback(state){
  layer.style.setProperty('--phase-radius',Math.max(0,state.radius*state.progress*innerHeight)+'px');
  layer.style.opacity=String(state.energy);
}
function drawFrame(now,state){
  if(!gpu||gpu.gl.isContextLost()){gpu=null;gpuFailed=true;fallback(state);return;}
  const dt=last?Math.max(0,Math.min(.05,(now-last)/1000)):.016;
  if(last&&dt>.025)slow++;else slow=Math.max(0,slow-1);
  if(slow>5&&scale>.38){scale=Math.max(.38,scale-.1);resize();slow=0;}
  last=now;
  const {gl,sim,draw,targets}=gpu;
  const prev=targets[gpu.index],next=targets[1-gpu.index];
  gl.bindFramebuffer(gl.FRAMEBUFFER,next.fbo);gl.viewport(0,0,128,128);
  bind(sim,prev.tex);set(sim,'center',state.center);set(sim,'time',state.elapsed);set(sim,'dt',dt);set(sim,'cold',state.cold);set(sim,'progress',state.progress);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gpu.index=1-gpu.index;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
  bind(draw,next.tex);set(draw,'center',state.center);set(draw,'aspect',[state.aspect,1]);set(draw,'time',state.elapsed);set(draw,'progress',state.progress);set(draw,'cold',state.cold);set(draw,'energy',state.energy);set(draw,'radius',state.radius);set(draw,'seed',seed);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
function frame(now,ticket){
  if(ticket!==generation)return;
  if(!active||!canAnimate()||(root.dataset.theme==='dark'?'dark':'light')!==active.target){finish();return;}
  const state=active,t=advance(now,state);
  if(t>=1){finish();return;}
  try{
    if(layer.dataset.phaseMode==='gpu')drawFrame(now,state);
    else paintFallback(state);
  }catch{
    // A failed effect must never keep a stale theme or stop the site.
    gpuFailed=true;gpu=null;fallback(state);
  }
  raf=requestAnimationFrame(time=>frame(time,ticket));
}
function start(target){
  if(!canAnimate()||!['dark','light'].includes(target)){finish();return;}
  if(active?.target===target)return;
  const cold=target==='light'?1:0,now=performance.now();
  const previous=active;
  const reverse=Boolean(previous&&previous.target!==target);
  if(reverse)advance(now,previous);
  const from=reverse?previous.progress:0;
  const to=reverse?(previous.to===1?0:1):1;
  const insideDark=reverse?previous.insideDark:!cold;
  const duration=mobile.matches?1200:1600;
  // Reverse from the current radius and keep a single layer and field.
  // A short reverse still receives enough time for a readable decay.
  const effectiveDuration=reverse?Math.max(280,duration*Math.abs(to-from)):duration;
  const initialEnergy=reverse?previous.energy:0;
  const timeOffset=reverse?previous.elapsed:0;
  const center=reverse?previous.center:origin();
  const previousMode=layer.dataset.phaseMode;
  finish();
  active={target,start:now,duration:effectiveDuration,center,cold,from,to,progress:from,insideDark,energy:initialEnergy,initialEnergy,timeOffset,elapsed:timeOffset,aspect:1,radius:0};
  window.__fluxianPhaseField=active;
  root.dataset.phaseActive=target;
  advance(now,active);
  document.body.insertBefore(layer,document.querySelector('.gravity-background')?.nextSibling??document.body.firstChild);
  layer.hidden=false;
  const ticket=generation;
  // Absolute cleanup even if a frame callback is delayed or the GPU stalls.
  deadline=setTimeout(()=>{if(ticket===generation)finish();},effectiveDuration+200);
  if(!reverse)seed=Math.random()*100;
  if(!init()||(reverse&&previousMode==='fallback'))fallback(active);
  else{
    scale=mobile.matches ? .50 : .65;slow=0;resize();
    canvas.hidden=false;layer.dataset.phaseMode='gpu';
    if(!reverse){
      const {gl,targets}=gpu;
      for(const target of targets){gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.clearColor(.5,.5,0,1);gl.clear(gl.COLOR_BUFFER_BIT);}
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
  }
  raf=requestAnimationFrame(time=>frame(time,ticket));
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();gpu=null;gpuFailed=true;
  if(active)fallback(active);
});
canvas.addEventListener('webglcontextrestored',()=>{gpu=null;gpuFailed=false;});
window.addEventListener('fluxian:phase-shift',e=>{
  try{start(e.detail);}catch{finish();}
});
window.addEventListener('fluxian:phase-cancel',finish);
window.addEventListener('fluxian:gravity-visibility',()=>{if(active&&!canAnimate())finish();});
document.addEventListener('astro:before-swap',finish);
document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();});
motion.addEventListener('change',()=>{if(motion.matches)finish();});
window.addEventListener('resize',()=>{if(active)finish();},{passive:true});
window.addEventListener('pagehide',finish);
// Compile once when idle, but never delay the initial page for a decorative effect.
if('requestIdleCallback' in window)requestIdleCallback(()=>init(),{timeout:2000});
else setTimeout(()=>init(),1200);
