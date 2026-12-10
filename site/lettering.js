import {makeCanvas} from './assets.js';
import {bindImageImport} from './import.js';
import {letteringSample} from './lettering-sample.js';
import {createLetteringRenderer,inspectMask} from './lettering-renderer.js';

const $=id=>document.getElementById(id);
const canvas=$('surface'), frame=$('frame'), handle=$('handle');
const renderer=createLetteringRenderer(canvas);
const fonts={
  serif:'italic 800 $px "Playfair Display", Georgia, serif',
  condensed:'800 $px "Barlow Condensed", "Arial Narrow", sans-serif',
  display:'800 $px "Bricolage Grotesque", Arial, sans-serif',
  grotesk:'700 $px "Space Grotesk", Arial, sans-serif',
};
const tabs=[...document.querySelectorAll('[data-view]')];
const bitmap=makeCanvas(1,1);
let scene, sample, surfaces, mask, anchor=[.5,.5], view='design', pending, drag;
let rebuildText=true;

function textTexture(){
  const size=Math.max(1,Math.round(Math.min(canvas.width,canvas.height)*$('size').valueAsNumber/100));
  const font=fonts[$('font').value].replace('$',String(size));
  const lines=$('copy').value.split(/\r?\n/);
  const ctx=bitmap.getContext('2d');
  ctx.font=font;
  const lineHeight=size*1.04;
  const width=Math.ceil(Math.max(size,...lines.map(line=>ctx.measureText(line).width))+size*.7);
  const height=Math.ceil(lineHeight*lines.length+size*.5);
  const rasterScale=Math.min(1,1600/Math.max(width,height));
  bitmap.width=Math.max(1,Math.round(width*rasterScale));
  bitmap.height=Math.max(1,Math.round(height*rasterScale));
  ctx.scale(bitmap.width/width,bitmap.height/height);
  ctx.font=font;
  ctx.fillStyle='#fff';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  lines.forEach((line,i)=>ctx.fillText(line,width/2,height/2+(i-(lines.length-1)/2)*lineHeight));
  renderer.setText({bitmap,width,height});
}

function draw(){
  pending=undefined;
  if(rebuildText){
    textTexture();
    rebuildText=false;
  }
  const enabled=view==='design' && Boolean($('copy').value.trim()) && mask.area>0;
  renderer.draw({
    anchor,enabled,ink:$('ink').value,angle:$('rotation').valueAsNumber*Math.PI/180,
    wrap:$('wrap').valueAsNumber/100,
  });
  handle.hidden=!enabled;
  handle.style.left=`${anchor[0]*100}%`;
  handle.style.top=`${anchor[1]*100}%`;
}

function queue(textChanged=false){
  rebuildText ||= textChanged;
  if(pending===undefined) pending=requestAnimationFrame(draw);
}

function setView(next){
  view=next;
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.view===view)));
  queue();
}

function loadFont(){
  const font=fonts[$('font').value].replace('$','24');
  document.fonts?.load(font,$('copy').value || 'Sunset').then(()=>queue(true),()=>{});
}

function chooseTarget(index,position){
  const surface=surfaces[index];
  mask=surface.mask;
  anchor=position ? mask.nearest(...position) : mask.center;
  renderer.setSurface(surface.image);
  $('target').selectedIndex=index;
  queue();
}

function setScene(result,isSample=false){
  const nextSurfaces=result.layers.slice(isSample ? 0 : 1)
    .map(layer=>({...layer,mask:inspectMask(layer.image)})).filter(layer=>layer.mask.area>0);
  if(!nextSurfaces.length) throw Error('There was no usable foreground surface. Try a photo with a clear subject.');
  scene=result;
  surfaces=nextSurfaces;
  renderer.setScene(scene);
  $('target').replaceChildren(...surfaces.map((target,i)=>new Option(target.name,String(i))));
  const largest=surfaces.reduce((best,candidate,i)=>candidate.mask.area>surfaces[best].mask.area ? i : best,0);
  chooseTarget(largest,isSample ? [.5,.53] : undefined);
  const {width,height}=scene.original;
  frame.style.setProperty('--scene-ratio',`${width} / ${height}`);
  frame.style.setProperty('--scene-max',`${Math.min(1440,width/height*680)}px`);
  $('scene-name').textContent=scene.name;
  $('scene-size').textContent=`${width} × ${height}`;
  $('status').textContent=renderer.wrapped ? '' : 'WebGL is unavailable. You can still place flat lettering inside the object.';
  setView('design');
  queue(true);
}

const fields={
  size:value=>`${Number(value).toFixed(1)}%`,
  rotation:value=>`${value}°`,
  wrap:value=>`${value}%`,
};

function resetStyle(){
  $('copy').value='SUNSET\nSODA';
  $('font').value='serif';
  $('ink').value='#fff0c8';
  $('size').value='11.5';
  $('rotation').value='-5';
  $('wrap').value='100';
  for(const [field,format] of Object.entries(fields)) $(field+'-val').value=format($(field).value);
  loadFont();
  queue(true);
}

for(const [field,format] of Object.entries(fields)){
  $(field).addEventListener('input',()=>{
    $(field+'-val').value=format($(field).value);
    setView('design');
    queue(field==='size');
  });
}
$('copy').addEventListener('input',()=>{setView('design');loadFont();queue(true);});
$('font').addEventListener('change',()=>{setView('design');loadFont();queue(true);});
$('ink').addEventListener('input',()=>setView('design'));
$('target').addEventListener('change',()=>{
  chooseTarget($('target').selectedIndex);
  setView('design');
});
$('reset').addEventListener('click',()=>{
  resetStyle();
  chooseTarget($('target').selectedIndex,scene===sample ? [.5,.53] : undefined);
  setView('design');
});
$('sample').addEventListener('click',()=>{resetStyle();setScene(sample,true);});
tabs.forEach(tab=>tab.addEventListener('click',()=>setView(tab.dataset.view)));

function pointerPosition(event){
  const rect=canvas.getBoundingClientRect();
  return [(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height];
}

frame.addEventListener('pointerdown',event=>{
  if(event.button!==0 || !event.isPrimary || view!=='design') return;
  const [x,y]=pointerPosition(event);
  const grabbed=handle.contains(event.target) || (Math.abs(x-anchor[0])<.13 && Math.abs(y-anchor[1])<.14);
  if(!grabbed && !mask.contains(x,y)) return;
  drag={id:event.pointerId,offset:grabbed ? [anchor[0]-x,anchor[1]-y] : [0,0]};
  if(!grabbed) anchor=[x,y];
  frame.setPointerCapture(event.pointerId);
  queue();
});
frame.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId) return;
  const [x,y]=pointerPosition(event);
  const u=x+drag.offset[0],v=y+drag.offset[1];
  if(mask.contains(u,v)){
    anchor=[u,v];
    queue();
  }
});
frame.addEventListener('lostpointercapture',event=>{
  if(drag?.id===event.pointerId) drag=undefined;
});
handle.addEventListener('keydown',event=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!delta) return;
  event.preventDefault();
  const amount=event.shiftKey ? .03 : .008;
  const next=anchor.map((value,i)=>value+delta[i]*amount);
  if(mask.contains(...next)){anchor=next;queue();}
});
$('export').addEventListener('click',()=>{
  if(pending!==undefined) cancelAnimationFrame(pending);
  draw();
  canvas.toBlob(blob=>{
    if(!blob) return;
    const url=URL.createObjectURL(blob);
    const link=Object.assign(document.createElement('a'),{href:url,download:'surface-lettering.png'});
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  },'image/png');
});

bindImageImport({
  kinds:['layers','normals'],
  onReady(scene){
    setScene(scene);
    if(renderer.wrapped) $('status').textContent='Object surfaces are ready. Choose a surface and drag your label into place.';
  },
});
sample=letteringSample();
resetStyle();
setScene(sample,true);
