'use strict';
const $ = id => document.getElementById(id);
const stage = $('stage'), art = $('art'), light = $('light');
const ctx = art.getContext('2d',{alpha:false}), fx = light.getContext('2d');
const seek = $('seek'), timeline = seek.parentElement;
const lengthSec = Number(seek.max);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let time = reduce.matches ? 6 : 0, running = !reduce.matches, clock = 0;
let width, height, density, ready = false, prev = 0, tick = 0, dirty = true;
let zoom = 1, aim = 1, dx = 0, dy = 0, lastPose, suspended = false;
const clamp = (x,l=0,h=1) => Math.min(h,Math.max(l,x));

const scene = createPortrait(ctx, fx, (w,h) => {
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  return layer;
}, Path2D);

function resize(){
  width=stage.clientWidth;height=stage.clientHeight;
  density=Math.min(Math.max(1,devicePixelRatio || 1),2.5,Math.sqrt(6500000/(height*width)));
  for(const c of [art,light]){c.width=Math.round(width*density);c.height=Math.round(height*density)}
  dirty=true;request();
}
function request(){if(ready && !tick && !document.hidden)tick=requestAnimationFrame(frame)}
function frame(stamp){
  tick=0;
  const elapsed=prev?Math.min(.4,(stamp-prev)/1000):0;
  if(running && !suspended && elapsed<.029 && elapsed>0 && !dirty){request();return}
  prev=stamp;
  if(running&&!suspended){
    time=Math.min(lengthSec,time+elapsed);clock+=elapsed;
    if(time>=lengthSec){running=false;sync()}
  }
  if(aim!==zoom){
    const next=zoom+(aim-zoom)*(1-Math.exp(-elapsed*13));
    zoom=reduce.matches||Math.abs(aim-next)<.002?aim:next;
    if(aim===1){const f=clamp((zoom-1)/Math.max(.00001,(lastPose?.zoom||1)-1));dx*=f;dy*=f}
    dirty=true;
  }
  lastPose = scene.draw({width, height, density, time, clock, zoom, dx, dy, dirty});
  ({dx, dy} = lastPose);
  dirty = false;
  seek.value=time;
  timeline.style.setProperty('--p',(100*time/lengthSec)+'%');
  seek.setAttribute('aria-valuetext',time.toFixed(1).replace('.',',')+' de 14 segundos');
  if((running&&!suspended)||aim!==zoom)request();
}
function label(el,name,key){el.setAttribute('aria-label',name);el.title=name+' ('+key+')'}
function sync(){
  stage.classList.toggle('paused',!running);
  stage.classList.toggle('magnified',aim>1);
  art.classList.toggle('drag',aim>1);
  label($('play'),running?'Pausar':time===lengthSec?'Reproduzir do início':'Continuar','espaço');
  label($('zoom'),aim>1?'Repor escala':'Ampliar','Z');
  dirty=true;request();
}
function replay(){time=clock=prev=0;running=true;zoom=aim=1;dx=dy=0;sync()}
function toggle(){if(!running && time===lengthSec)return replay();running=!running;prev=0;sync()}
function magnify(){aim=aim>1?1:2.1;prev=0;sync()}
let hide, immersive=false;
function wake(){
  stage.classList.remove('quiet');clearTimeout(hide);
  if(immersive)hide=setTimeout(()=>stage.classList.add('quiet'),2200);
}
function setMode(on){
  immersive=on;
  stage.classList.toggle('full',on);
  label($('expand'),on?'Sair do modo imersivo':'Modo imersivo','F');
  $('expand').blur();wake();resize();
}
async function fullscreen(){
  if(document.fullscreenElement){await document.exitFullscreen().catch(()=>{});return}
  if(immersive){setMode(false);return}
  if(document.fullscreenEnabled){
    try{await stage.requestFullscreen();return}catch{}
  }
  setMode(true);
}
document.addEventListener('fullscreenchange',()=>setMode(!!document.fullscreenElement));
document.addEventListener('focusin',wake);
$('play').onclick=toggle;$('again').onclick=replay;$('zoom').onclick=magnify;$('expand').onclick=fullscreen;
seek.addEventListener('pointerdown',()=>{suspended=true});
function release(){if(suspended){suspended=false;prev=0;request()}}
window.addEventListener('pointerup',release);
window.addEventListener('pointercancel',release);
seek.addEventListener('input',()=>{
  time=clock=Number(seek.value);prev=0;
  if(time>=lengthSec&&!suspended)running=false;
  sync();
});
const pointers=new Map();
let shift=false;
const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
art.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  art.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  shift=pointers.size>1;
});
art.addEventListener('pointermove',e=>{
  const a=pointers.get(e.pointerId);if(!a)return;
  const was=pointers.size===2?distance():0;
  const mx=e.clientX-a.x,my=e.clientY-a.y;
  a.x=e.clientX;a.y=e.clientY;
  if(was){
    zoom=aim=clamp(zoom*distance()/was,1,4);
    if(aim===1)dx=dy=0;sync();
  }else if(zoom>1){
    dx+=mx;dy+=my;dirty=true;request();shift=true;
  }else if(Math.hypot(mx,my)>3)shift=true;
});
art.addEventListener('pointercancel',e=>pointers.delete(e.pointerId));
art.addEventListener('pointerup',e=>{
  if(!pointers.delete(e.pointerId))return;
  if(!shift && !stage.classList.contains('quiet'))toggle();
  wake();
});
art.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey)return;
  e.preventDefault();aim=clamp(aim*Math.exp(-e.deltaY*.0016),1,4);sync();
},{passive:false});
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.target.tagName==='BUTTON' && e.code==='Space')return;
  const key=e.key.toLowerCase();
  if(key===' ')toggle();
  else if(key==='r')replay();
  else if(key==='z')magnify();
  else if(key==='f'||(key==='escape'&&immersive))fullscreen();
  else if(key==='escape'&&aim>1)magnify();
  else if(key==='arrowleft'||key==='arrowright'){
    seek.value=time+(key==='arrowleft'?-1:1);
    seek.dispatchEvent(new Event('input'));
  }else return;
  e.preventDefault();wake();
});
window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')wake()});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{prev=0;request()});
reduce.addEventListener('change',()=>{if(reduce.matches){time=6;running=false;sync()}});
resize();

// Read the portrait directly from the page, including when opened from disk.
try {
  const data = document.getElementById('ascii-data');
  if (!data) throw new Error('Missing embedded portrait');
  scene.prepare(data.textContent);
  ready = true;
  sync();
} catch (error) {
  console.error(error);
  $('error').hidden = false;
  document.querySelector('.controls').style.display = 'none';
}
