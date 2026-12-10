import {depthSampler} from './depth-data.js';
import {bindImageImport} from './import.js';
import {focusSample} from './focus-sample.js';
import {createFocusRenderer} from './focus-renderer.js';

const $=id=>document.getElementById(id);
const canvas=$('surface'),frame=$('frame'),marker=$('mark');
const renderer=createFocusRenderer(canvas);
const tabs=[...document.querySelectorAll('[data-view]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let scene,sample,sampleDepth,view='focus',focus=.48,point,transition,pending;

function draw(now){
  pending=undefined;
  if(transition){
    const t=Math.min(1,Math.max(0,(now-transition.start)/transition.duration));
    const eased=t*t*(3-2*t);
    focus=transition.from+(transition.to-transition.from)*eased;
    if(t>=1) transition=undefined;
  }
  renderer.draw({focus,view,aperture:$('aperture').valueAsNumber,bloom:$('bloom').valueAsNumber/100,shape:$('shape').value});
  marker.hidden=!point || view!=='focus';
  if(!marker.hidden){
    marker.style.left=`${point[0]*100}%`;
    marker.style.top=`${point[1]*100}%`;
  }
  if(transition) queue();
}

function queue(){
  if(pending===undefined) pending=requestAnimationFrame(draw);
}

function setView(next){
  view=next;
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.view===view)));
  queue();
}

function setFocus(value,{position,animate=true}={}){
  point=position;
  const duration=animate && !reduced.matches ? Number($('transition').value) : 0;
  if(duration>0 && Math.abs(value-focus)>.003){
    transition={from:focus,to:value,start:performance.now(),duration};
  }else{
    transition=undefined;
    focus=value;
  }
  $('distance').value=Math.round(value*100);
  $('distance-val').value=`${Math.round(value*100)}%`;
  setView('focus');
}

function focusAt(u,v,animate=true){
  const limit=value=>Math.max(0,Math.min(.999,value));
  const position=[limit(u),limit(v)];
  setFocus(sampleDepth(...position),{position,animate});
}

function setScene(next){
  scene=next;
  sampleDepth=depthSampler(scene.depth);
  renderer.setScene(scene);
  const {width,height}=scene.original;
  frame.style.setProperty('--scene-ratio',`${width} / ${height}`);
  frame.style.setProperty('--scene-max',`${Math.min(1440,width/height*680)}px`);
  $('scene-name').textContent=scene.name;
  $('scene-size').textContent=`${width} × ${height}`;
  $('status').textContent=renderer.accelerated ? '' : 'Canvas mode supports aperture and focus. Bokeh shape and highlights require WebGL.';
  focusAt(...(scene.presets?.[1] ?? [.5,.5]),false);
}

frame.addEventListener('click',event=>{
  const bounds=frame.getBoundingClientRect();
  focusAt((event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height);
});
frame.addEventListener('keydown',event=>{
  const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!direction) return;
  event.preventDefault();
  const [x,y]=point ?? [.5,.5];
  const step=event.shiftKey ? .085 : .024;
  focusAt(x+direction[0]*step,y+direction[1]*step);
});
document.querySelectorAll('[data-distance]').forEach((button,index)=>{
  button.addEventListener('click',()=>{
    if(scene.presets) focusAt(...scene.presets[index]);
    else setFocus(Number(button.dataset.distance));
  });
});
for(const tab of tabs) tab.addEventListener('click',()=>setView(tab.dataset.view));
$('distance').addEventListener('input',()=>setFocus($('distance').valueAsNumber/100,{animate:false}));
for(const [field,format] of [['aperture',value=>`f/${Number(value).toFixed(1)}`],['bloom',value=>`${value}%`]]){
  const update=()=>{
    $(field+'-val').value=format($(field).value);
    setView('focus');
  };
  $(field).addEventListener('input',update);
  update();
}
$('shape').addEventListener('change',()=>setView('focus'));
$('shape').disabled=$('bloom').disabled=!renderer.accelerated;
$('sample').addEventListener('click',()=>setScene(sample));
$('export').addEventListener('click',()=>{
  if(pending!==undefined) cancelAnimationFrame(pending);
  draw(performance.now());
  canvas.toBlob(blob=>{
    if(!blob) return;
    const url=URL.createObjectURL(blob);
    const link=Object.assign(document.createElement('a'),{href:url,download:'focus-camera.png'});
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  },'image/png');
});

bindImageImport({kinds:['depth'],onReady(scene){setScene(scene);if(renderer.accelerated) $('status').textContent='Depth is ready. Click a subject to focus.';}});
sample=focusSample();
setScene(sample);
