import {makeCanvas} from './assets.js';
import {bindImageImport} from './import.js';
import {labelFont} from './label-fonts.js';
import {textLayersSample} from './text-layers-sample.js';

const $=id=>document.getElementById(id);
const canvas=$('surface'),frame=$('frame'),handle=$('handle'),ctx=canvas.getContext('2d');
const tabs=[...document.querySelectorAll('[data-view]')];
const fields=['copy','placement','font','ink','size','rotation'];
const clamp=value=>Math.max(.025,Math.min(.975,value));
let scene,sample,layers,labels,selected,serial,drag,pending,view='composite';

function makeLabel(values={}){
  return {
    id:serial++,copy:'Your text',placement:Math.min(2,layers.length),font:'display',
    ink:'#fff1d2',size:13,rotation:0,x:.5,y:.48,...values,
  };
}

function stackOrder(){
  const order=[];
  layers.forEach((layer,i)=>{
    order.push(layer);
    order.push(...labels.filter(label=>label.placement===i+1));
  });
  return order;
}

function drawLabel(label){
  const px=Math.max(1,Math.round(Math.min(canvas.width,canvas.height)*label.size/100));
  const lines=label.copy.split(/\r?\n/);
  const height=px*1.04;
  ctx.save();
  ctx.translate(label.x*canvas.width,label.y*canvas.height);
  ctx.rotate(label.rotation*Math.PI/180);
  ctx.font=labelFont(label.font,px);
  ctx.fillStyle=label.ink;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  label.width=Math.max(px,...lines.map(line=>ctx.measureText(line).width));
  label.height=height*lines.length;
  lines.forEach((line,i)=>ctx.fillText(line,0,(i-(lines.length-1)/2)*height));
  ctx.restore();
}

function draw(){
  pending=undefined;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(view==='original') ctx.drawImage(scene.original,0,0);
  else{
    for(const entry of stackOrder()){
      if(entry.image){
        if(entry.visible) ctx.drawImage(entry.image,0,0,canvas.width,canvas.height);
      }else drawLabel(entry);
    }
  }
  handle.hidden=!selected || view!=='composite';
  if(!handle.hidden){
    handle.style.left=`${selected.x*100}%`;
    handle.style.top=`${selected.y*100}%`;
  }
}

function queue(){
  if(pending===undefined) pending=requestAnimationFrame(draw);
}

function setView(next){
  view=next;
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.view===view)));
  queue();
}

function loadFont(label){
  document.fonts?.load(labelFont(label.font,24),label.copy || 'Text').then(queue,()=>{});
}

const nameOf=label=>label.copy.trim().replace(/\s+/g,' ') || 'Empty text';

function select(label){
  selected=label;
  $('editor').hidden=!label;
  for(const button of $('stack').querySelectorAll('[data-text]')){
    button.setAttribute('aria-pressed',String(Number(button.dataset.text)===label?.id));
  }
  if(label){
    for(const field of fields) $(field).value=label[field];
    $('size-val').value=`${label.size}%`;
    $('rotation-val').value=`${label.rotation}°`;
  }
  queue();
}

function imageRow(layer,index){
  const row=Object.assign(document.createElement('div'),{className:'stack-row'});
  const toggle=Object.assign(document.createElement('input'),{type:'checkbox',checked:layer.visible,id:`layer-${index}`});
  toggle.setAttribute('aria-label',`Show ${layer.name}`);
  const image=Object.assign(document.createElement('img'),{src:layer.thumbnail,alt:''});
  const label=Object.assign(document.createElement('label'),{textContent:layer.name,htmlFor:toggle.id});
  toggle.addEventListener('change',()=>{
    layer.visible=toggle.checked;
    setView('composite');
  });
  row.append(toggle,image,label);
  return row;
}

function textRow(label){
  const row=Object.assign(document.createElement('div'),{className:'stack-row text-row'});
  const button=Object.assign(document.createElement('button'),{type:'button'});
  button.dataset.text=label.id;
  const symbol=Object.assign(document.createElement('span'),{className:'text-symbol',textContent:'T'});
  symbol.style.color=label.ink;
  symbol.setAttribute('aria-hidden','true');
  const caption=Object.assign(document.createElement('span'),{textContent:nameOf(label)});
  button.append(symbol,caption);
  button.addEventListener('click',()=>{select(label);setView('composite');});
  row.append(button);
  return row;
}

function refreshStack(){
  $('stack').replaceChildren(...stackOrder().reverse().map(entry=>entry.image
    ? imageRow(entry,layers.indexOf(entry)) : textRow(entry)));
  select(selected);
}

function thumbFor(image){
  const thumb=makeCanvas(72,48);
  const scale=Math.min(72/image.width,48/image.height);
  const w=image.width*scale,h=image.height*scale;
  thumb.getContext('2d').drawImage(image,(72-w)/2,(48-h)/2,w,h);
  return thumb.toDataURL();
}

function setScene(result,example=false){
  scene=result;
  const {width,height}=result.original;
  canvas.width=width;
  canvas.height=height;
  frame.style.setProperty('--scene-ratio',`${width} / ${height}`);
  frame.style.setProperty('--scene-max',`${Math.min(1440,width/height*680)}px`);
  $('scene-name').textContent=result.name;
  $('scene-size').textContent=`${width} × ${height}`;
  $('status').textContent='';
  layers=result.layers.map(layer=>({...layer,visible:true,thumbnail:thumbFor(layer.image)}));
  $('placement').replaceChildren(...layers.slice(1).map((layer,i)=>new Option(`Behind ${layer.name}`,String(i+1))),
    new Option('In front of all layers',String(layers.length)));
  serial=1;
  labels=example ? [
    makeLabel({copy:'WILD\nNORTH',font:'condensed',size:23.5,x:.49,y:.49,placement:2}),
    makeLabel({copy:'ALPINE DUSK',font:'grotesk',size:3.6,x:.49,y:.20,placement:layers.length,ink:'#eaf7ed'}),
  ] : [makeLabel()];
  selected=labels[0];
  for(const label of labels) loadFont(label);
  refreshStack();
  setView('composite');
}

for(const field of fields){
  const control=$(field);
  const event=control.tagName==='SELECT' ? 'change' : 'input';
  control.addEventListener(event,()=>{
    if(!selected) return;
    selected[field]=field==='placement' ? Number(control.value)
      : control.type==='range' ? control.valueAsNumber : control.value;
    if(field==='placement') refreshStack();
    if(field==='font' || field==='copy') loadFont(selected);
    if(field==='size') $('size-val').value=`${selected.size}%`;
    if(field==='rotation') $('rotation-val').value=`${selected.rotation}°`;
    if(field==='copy' || field==='ink'){
      const button=$('stack').querySelector(`[data-text="${selected.id}"]`);
      button.lastElementChild.textContent=nameOf(selected);
      button.firstElementChild.style.color=selected.ink;
    }
    setView('composite');
  });
}

$('add').addEventListener('click',()=>{
  const text=makeLabel({placement:selected?.placement ?? Math.min(2,layers.length),y:selected ? clamp(selected.y+.1) : .48});
  labels.push(text);
  selected=text;
  loadFont(text);
  refreshStack();
  setView('composite');
  $('copy').focus();
  $('copy').select();
});
$('remove').addEventListener('click',()=>{
  labels=labels.filter(label=>label!==selected);
  selected=labels.at(-1);
  refreshStack();
  $('add').focus();
});
$('sample').addEventListener('click',()=>setScene(sample,true));
tabs.forEach(tab=>tab.addEventListener('click',()=>setView(tab.dataset.view)));

function pointerPosition(event){
  const rect=canvas.getBoundingClientRect();
  return [(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height];
}

function inside(label,x,y){
  const dx=(x-label.x)*canvas.width,dy=(y-label.y)*canvas.height;
  const t=label.rotation*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
  return Math.abs(c*dx+s*dy)<(label.width ?? 0)/2+12 &&
    Math.abs(-s*dx+c*dy)<(label.height ?? 0)/2+12;
}

frame.addEventListener('pointerdown',event=>{
  if(event.button!==0 || !event.isPrimary || view!=='composite' || !selected) return;
  const [x,y]=pointerPosition(event);
  if(!handle.contains(event.target) && !inside(selected,x,y)) return;
  drag={id:event.pointerId,label:selected,dx:selected.x-x,dy:selected.y-y};
  frame.setPointerCapture(event.pointerId);
});
frame.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId) return;
  const [x,y]=pointerPosition(event);
  drag.label.x=clamp(x+drag.dx);
  drag.label.y=clamp(y+drag.dy);
  queue();
});
frame.addEventListener('lostpointercapture',event=>{
  if(drag?.id===event.pointerId) drag=undefined;
});
handle.addEventListener('keydown',event=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!delta || !selected) return;
  event.preventDefault();
  const amount=event.shiftKey ? .03 : .008;
  selected.x=clamp(selected.x+delta[0]*amount);
  selected.y=clamp(selected.y+delta[1]*amount);
  queue();
});
$('export').addEventListener('click',()=>{
  if(pending!==undefined) cancelAnimationFrame(pending);
  draw();
  canvas.toBlob(blob=>{
    if(!blob) return;
    const url=URL.createObjectURL(blob);
    const link=Object.assign(document.createElement('a'),{href:url,download:'text-between-layers.png'});
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  },'image/png');
});

bindImageImport({
  kinds:['layers'],
  onReady(scene){
    setScene(scene);
    $('status').textContent='The layers are ready. Choose where your text belongs in the stack.';
  },
});
sample=textLayersSample();
setScene(sample,true);
