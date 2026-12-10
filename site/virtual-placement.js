import {depthSampler} from './depth-data.js';
import {bindImageImport} from './import.js';
import {furniture} from './furniture.js';
import {placementSample} from './placement-sample.js';
import {createPlacementRenderer} from './placement-renderer.js';

const $=id=>document.getElementById(id);
const canvas=$('surface'),frame=$('frame'),marker=$('mark'),renderer=createPlacementRenderer(canvas);
const tabs=[...document.querySelectorAll('[data-view]')];
const config={size:[value=>value/100,value=>`${Math.round(value*100)}%`],
  rotation:[value=>value,value=>`${value}°`],
  offset:[value=>value/100,value=>`${Math.round(value*100)}%`]};
const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));
let sample,depthAt,items,selected,serial,view='scene',pending;

function draw(){
  pending=undefined;
  const placed=items.map(item=>({...item,depth:clamp(depthAt(item.x,item.y)+item.offset)}));
  renderer.draw(view,placed,$('occlusion').checked);
  marker.hidden=!selected || view!=='scene' || !renderer.enabled;
  if(!marker.hidden){marker.style.left=`${selected.x*100}%`;marker.style.top=`${selected.y*100}%`;}
}
function queue(){
  if(pending===undefined) pending=requestAnimationFrame(draw);
}
function setView(next){
  view=next;
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.view===view)));
  queue();
}
function select(item){
  selected=item;
  $('editor').hidden=!item;
  for(const button of $('objects').children) button.setAttribute('aria-pressed',String(Number(button.dataset.id)===item?.id));
  if(item) for(const [field,[,label]] of Object.entries(config)){
    $(field).value=field==='rotation'?item[field]:Math.round(item[field]*100);
    $(field+'-val').value=label(item[field]);
  }
  queue();
}
function showItems(){
  const nodes=items.map(item=>{
    const model=furniture.find(model=>model.id===item.model);
    const button=Object.assign(document.createElement('button'),{type:'button',textContent:`${model.name} ${item.id}`});
    button.dataset.id=item.id;
    button.addEventListener('click',()=>{select(item);setView('scene');});
    return button;
  });
  $('objects').replaceChildren(...nodes);
  for(const button of $('library').children) button.disabled=!renderer.enabled || items.length>=8;
  select(selected);
}
function put(model,settings={}){
  return {id:serial++,model,x:.43,y:.79,size:1,rotation:-22,offset:0,...settings};
}
function load(scene,example=false){
  renderer.setScene(scene);
  depthAt=depthSampler(scene.depth);
  const {width,height}=scene.original;
  frame.style.setProperty('--scene-ratio',`${width} / ${height}`);
  frame.style.setProperty('--scene-max',`${Math.min(1440,width/height*680)}px`);
  $('scene-name').textContent=scene.name;$('scene-size').textContent=`${width} × ${height}`;
  $('status').textContent=renderer.enabled ? 'Choose furniture, then click a spot on the floor.' : '3D placement requires WebGL. Original and Depth remain available.';
  serial=1;
  items=example && renderer.enabled ? [
    put('chair',{x:.36,y:.87,rotation:-26,size:1.04}),
    put('table',{x:.56,y:.84,rotation:-6,size:1.02}),
    put('plant',{x:.85,y:.72,rotation:-18,size:.86,offset:.12}),
  ] : [];
  selected=items[0];
  showItems();setView('scene');
}
function move(x,y){
  if(!selected || !renderer.enabled) return;
  selected.x=clamp(x,.02,.98);selected.y=clamp(y,.02,.98);
  setView('scene');
}

for(const model of furniture){
  const button=Object.assign(document.createElement('button'),{type:'button',textContent:model.name});
  button.dataset.model=model.id;
  button.addEventListener('click',()=>{
    if(items.length>=8) return;
    selected=put(model.id,{x:.43+items.length*.041,y:.78+items.length*.013});
    items.push(selected);showItems();setView('scene');
  });
  $('library').append(button);
}
$('remove').addEventListener('click',()=>{items=items.filter(item=>item!==selected);selected=items.at(-1);showItems();});
for(const [field,[convert,label]] of Object.entries(config)){
  $(field).addEventListener('input',()=>{
    if(!selected) return;
    selected[field]=convert($(field).valueAsNumber);
    $(field+'-val').value=label(selected[field]);
    setView('scene');
  });
}
$('occlusion').addEventListener('change',()=>setView('scene'));
frame.addEventListener('click',event=>{
  const bounds=frame.getBoundingClientRect();
  move((event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height);
});
frame.addEventListener('keydown',event=>{
  const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!direction || !selected) return;
  event.preventDefault();
  const step=event.shiftKey ? .05 : .012;
  move(selected.x+step*direction[0],selected.y+step*direction[1]);
});
tabs.forEach(tab=>tab.addEventListener('click',()=>setView(tab.dataset.view)));
$('sample').addEventListener('click',()=>load(sample,true));
$('export').addEventListener('click',()=>{
  if(pending!==undefined) cancelAnimationFrame(pending);
  draw();
  canvas.toBlob(blob=>{
    if(!blob) return;
    const url=URL.createObjectURL(blob);
    const link=Object.assign(document.createElement('a'),{href:url,download:'virtual-placement.png'});
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  },'image/png');
});
bindImageImport({kinds:['depth'],onReady:scene=>load(scene)});
sample=placementSample();
load(sample,true);
