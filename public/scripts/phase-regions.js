// Live region-level reveal: never clone, screenshot or replace the interactive DOM.
// Each unreached region retains a complete foreground/background palette until the front arrives.
const tokens=['--bg','--paper','--ink','--muted','--primary','--secondary','--accent','--accent-soft','--line','--border','--surface','--surface-strong','--primary-ink','--brand-glass','--brand-glass-strong','--brand-card','--brand-modal','--brand-header-bg','--brand-secondary-bg','--ember','--ember-strong','--coal','--coal-2','--rule-fine'];
const selectors=[
  '.sa-nav','.fx-masthead','.editorial-identity','.editorial-content .fx-anchor',
  '.project-row','.timeline-entry','.editorial-entry','.archive-label','.editorial-content .text-link',
  '.study-head','.study-search','.study-filters','.study-file','.study-results','.study-note',
  '.article-page > h1','.article-meta','.article-page .prose > *','.course-prose > *',
  '.project-detail-content > *','.case-sections > section','.work-card','.portfolio-head',
  '.profile-card','.riverbound > header','.riverbound-prose > *','.riverbound figure',
  '.sa-footer','.fx-footer'
].join(',');
const readPalette=el=>{
  const style=getComputedStyle(el);
  return Object.fromEntries(tokens.map(key=>[key,style.getPropertyValue(key).trim()]).filter(([,value])=>value));
};
let prepared=[],regions=[],oldBackdrop=null,currentTheme='dark';
const root=document.documentElement;
function clearRegion(r){
  if(!r.applied)return;
  for(const key of [...tokens,'--phase-region-bg','color']){
    const previous=r.inline.get(key);
    if(previous?.value)r.el.style.setProperty(key,previous.value,previous.priority);
    else r.el.style.removeProperty(key);
  }
  r.el.removeAttribute('data-phase-region');
  r.applied=false;
}
function clear(){
  for(const r of regions)clearRegion(r);
  regions=[];
  oldBackdrop?.remove();oldBackdrop=null;
}
function regionPalette(r,dark){
  const palette=dark?r.dark:r.light;
  if(!palette)return;
  if(!r.applied){
    r.inline=new Map([...tokens,'--phase-region-bg','color'].map(key=>[key,{value:r.el.style.getPropertyValue(key),priority:r.el.style.getPropertyPriority(key)}]));
    r.applied=true;
  }
  for(const [key,value] of Object.entries(palette))r.el.style.setProperty(key,value);
  r.el.style.setProperty('--phase-region-bg',palette['--bg']||(dark?'#100c0a':'#e1edf6'));
  r.el.style.setProperty('color',palette['--ink']||(dark?'#fff0d5':'#1c354c'));
  r.el.dataset.phaseRegion=dark?'dark':'light';
}
export function prepareRegions(){
  // Reversal preserves both palettes and the previous spatial assignment.
  if(regions.length){prepared=regions.slice();return;}
  const oldTheme=root.dataset.theme==='dark'?'dark':'light';
  const nodes=[...new Set(document.querySelectorAll(selectors))];
  const visible=nodes.filter(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight;
  });
  prepared=visible.filter(el=>!visible.some(other=>other!==el&&other.contains(el))).slice(0,64).map(el=>{
    const r=el.getBoundingClientRect();
    return {el,x:(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2/innerWidth,y:1-(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2/innerHeight,[oldTheme]:readPalette(el),applied:false,inline:new Map()};
  });
}
export function beginRegions(target,state){
  currentTheme=target;
  // finish() clears previous overrides before the new root palette is captured.
  regions=prepared.filter(r=>r.el.isConnected);
  prepared=[];
  for(const r of regions)if(!r[target])r[target]=readPalette(r.el);
  // A live, noninteractive old-theme background outside the swept front.
  // The gravity canvas remains above it and is never frozen.
  oldBackdrop=document.createElement('div');
  oldBackdrop.className='phase-old-backdrop';
  oldBackdrop.setAttribute('aria-hidden','true');
  document.body.prepend(oldBackdrop);
  updateRegions(state);
}
export function updateRegions(state){
  if(!state)return;
  const targetDark=currentTheme==='dark';
  for(const r of regions){
    const dx=(r.x-state.center[0])*state.aspect,dy=r.y-state.center[1];
    const distance=Math.hypot(dx,dy);
    const angle=Math.atan2(dy,dx);
    const inside=distance+0.04*Math.sin(angle*7+state.elapsed*2.8)<state.radius*state.progress;
    const dark=inside?state.insideDark:!state.insideDark;
    if(dark===targetDark)clearRegion(r);
    else if(!r.applied||r.el.dataset.phaseRegion!==(dark?'dark':'light'))regionPalette(r,dark);
  }
  if(oldBackdrop){
    // The outer polygon follows the same approximate radius as the material wave.
    const points=Array.from({length:64},(_,i)=>{
      const a=i*Math.PI*2/64;
      const radius=Math.max(0,state.radius*state.progress-0.04*Math.sin(a*7+state.elapsed*2.8));
      return ((state.center[0]+Math.cos(a)*radius/state.aspect)*100).toFixed(2)+'% '+((1-state.center[1]-Math.sin(a)*radius)*100).toFixed(2)+'%';
    });
    const insideOld=state.insideDark!==targetDark;
    oldBackdrop.dataset.oldTheme=targetDark?'light':'dark';
    // An even-odd polygon with an inner ring exposes the new background without page duplication.
    oldBackdrop.style.clipPath=insideOld?'polygon('+points.join(',')+')':'polygon(evenodd, 0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,'+points[0]+','+points.join(',')+','+points[0]+',0% 0%)';
  }
}
export function settleRegions({ preservePrepared=false }={}){clear();if(!preservePrepared)prepared=[];}
// Scrolling or resize settles the UI immediately; the environment may continue its own wave.
// This avoids using obsolete viewport coordinates and never prevents interaction.
window.addEventListener('scroll',()=>{if(regions.length||oldBackdrop)settleRegions();},{passive:true});
window.addEventListener('resize',()=>{if(regions.length)clear();},{passive:true});
