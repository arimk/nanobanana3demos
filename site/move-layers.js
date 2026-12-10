import {makeCanvas} from './assets.js';
import {bindImageImport} from './import.js';
import {sampleScene} from './sample.js';
import {createOrbitRenderer,pointOnLayerPlane,projectLayerCenter} from './orbit-renderer.js';

const $=id=>document.getElementById(id);
const frame=$('frame'),surface=$('surface'),world=$('world'),marker=$('marker'),reference=$('reference');
const renderer=createOrbitRenderer(surface,world);
const modes=[...document.querySelectorAll('[data-mode]')];
const axis=['x','y','z'];
const limits=[[-1.4,1.4],[-1,1],[-.85,.7]];
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const offsets=[[0,0,0],[-.19,.06,.04],[.18,-.08,.32],[.28,.19,-.22]];
const camera={yaw:0,pitch:0,strength:1.04,zoom:1};
let scene,sample,layers,selected,mode='move',original=false,pending,drag;

const aspect=()=>scene.original.width/scene.original.height;

function draw(){
  pending=undefined;
  if(original) return;
  renderer.draw(camera);
  const position=projectLayerCenter(layers[selected],selected,camera,aspect());
  marker.hidden=mode!=='move' || !layers[selected].visible || !position ||
    position.some(coordinate=>coordinate<.02 || coordinate>.98);
  if(!marker.hidden){
    marker.style.left=`${position[0]*100}%`;
    marker.style.top=`${position[1]*100}%`;
  }
}

function queue(){
  if(pending===undefined) pending=requestAnimationFrame(draw);
}

function showOriginal(value){
  original=value;
  $('compare').textContent=original ? 'Edited scene' : 'Original';
  $('compare').setAttribute('aria-pressed',String(original));
  surface.hidden=original || !renderer.is3D;
  world.hidden=original || renderer.is3D;
  reference.hidden=!original;
  if(original){
    marker.hidden=true;
    reference.replaceChildren(scene.original);
  }
  queue();
}

function setMode(next){
  mode=next;
  frame.dataset.mode=mode;
  frame.setAttribute('aria-label',mode==='orbit'
    ? 'Layer scene. Drag or use arrow keys to orbit.'
    : 'Layer scene. Drag to move the selected object. Use arrow keys for horizontal and vertical movement and Page Up or Page Down for depth.');
  for(const button of modes) button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
  showOriginal(false);
}

function updateFields(){
  layers[selected].offset.forEach((value,i)=>{
    const property=axis[i];
    $(property).value=value;
    $(property+'-val').value=value.toFixed(2);
  });
}

function select(index){
  selected=index;
  for(const button of $('layer-list').querySelectorAll('button[data-layer]')){
    button.setAttribute('aria-pressed',String(Number(button.dataset.layer)===selected));
  }
  updateFields();
  queue();
}

function move(i,value){
  layers[selected].offset[i]=clamp(value,...limits[i]);
  updateFields();
  queue();
}

function listLayers(){
  const rows=layers.map((layer,i)=>{
    const row=Object.assign(document.createElement('div'),{className:'layer'});
    const visible=Object.assign(document.createElement('input'),{type:'checkbox',checked:true});
    visible.setAttribute('aria-label',`Show ${layer.name}`);
    visible.addEventListener('change',()=>{
      layer.visible=visible.checked;
      showOriginal(false);
    });
    const mini=makeCanvas(72,48);
    const scale=Math.min(72/layer.image.width,48/layer.image.height);
    const w=layer.image.width*scale,h=layer.image.height*scale;
    mini.getContext('2d').drawImage(layer.image,(72-w)/2,(48-h)/2,w,h);
    const thumb=Object.assign(document.createElement('img'),{src:mini.toDataURL(),alt:''});
    const button=Object.assign(document.createElement('button'),{type:'button',textContent:layer.name,disabled:i===0});
    button.dataset.layer=i;
    button.addEventListener('click',()=>{select(i);setMode('move');});
    row.append(visible,thumb,button);
    return row;
  });
  $('layer-list').replaceChildren(...rows.reverse());
  $('layer-count').textContent=rows.length;
}

function setScene(result,example=false){
  scene=result;
  layers=scene.layers.map((layer,i)=>{
    layer.image.className='parallax-plane';
    layer.image.hidden=false;
    return {...layer,visible:true,offset:example ? [...offsets[i]] : [0,0,0]};
  });
  renderer.setScene(scene,layers);
  const {width,height}=scene.original;
  frame.style.aspectRatio=`${width} / ${height}`;
  frame.style.setProperty('--scene-max',`${Math.min(1440,aspect()*690)}px`);
  $('scene-name').textContent=scene.name;
  $('scene-size').textContent=`${width} × ${height}`;
  $('status').textContent=renderer.is3D ? '' : 'WebGL is unavailable. The layer list and position controls can still move flat cutouts.';
  camera.yaw=example ? -.23 : 0;
  camera.pitch=example ? .13 : 0;
  listLayers();
  select(layers.length-1);
  setMode('move');
}

function turn(yaw,pitch){
  camera.yaw=clamp(yaw,-.83,.83);
  camera.pitch=clamp(pitch,-.48,.48);
  queue();
}

function point(event){
  const box=frame.getBoundingClientRect();
  return [(event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height];
}

frame.addEventListener('pointerdown',event=>{
  if(original || event.button!==0 || !event.isPrimary) return;
  const [u,v]=point(event);
  if(mode==='orbit' || event.shiftKey){
    drag={id:event.pointerId,u,v,yaw:camera.yaw,pitch:camera.pitch};
  }else{
    if(!marker.contains(event.target) && renderer.pick){
      const hit=renderer.pick(u,v,camera);
      if(hit<1) return;
      select(hit);
    }
    const start=pointOnLayerPlane(u,v,layers[selected],selected,camera,aspect());
    if(!start) return;
    drag={id:event.pointerId,start,offset:layers[selected].offset.slice()};
  }
  frame.setPointerCapture(event.pointerId);
});

frame.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId) return;
  const [u,v]=point(event);
  if(!drag.start){turn(drag.yaw+2.6*(u-drag.u),drag.pitch+2.1*(v-drag.v));return;}
  const end=pointOnLayerPlane(u,v,layers[selected],selected,camera,aspect());
  if(!end) return;
  move(0,drag.offset[0]+end[0]-drag.start[0]);
  move(1,drag.offset[1]+end[1]-drag.start[1]);
});
frame.addEventListener('lostpointercapture',event=>{
  if(drag?.id===event.pointerId) drag=undefined;
});
frame.addEventListener('keydown',event=>{
  if(original) return;
  const delta={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[1,1],ArrowDown:[1,-1],PageUp:[2,1],PageDown:[2,-1]}[event.key];
  if(!delta) return;
  const [i,sign]=delta;
  if(mode==='orbit' && i===2) return;
  event.preventDefault();
  const amount=event.shiftKey ? .16 : .05;
  if(mode==='orbit'){
    turn(camera.yaw+(i===0 ? sign*amount : 0),camera.pitch-(i===1 ? sign*amount : 0));
  }else move(i,layers[selected].offset[i]+sign*amount);
});

axis.forEach((property,i)=>{
  $(property).addEventListener('input',()=>{
    move(i,$(property).valueAsNumber);
    showOriginal(false);
  });
});
for(const button of modes) button.addEventListener('click',()=>setMode(button.dataset.mode));
$('compare').addEventListener('click',()=>showOriginal(!original));
$('center-camera').addEventListener('click',()=>{turn(0,0);showOriginal(false);});
$('reset-layer').addEventListener('click',()=>{
  layers[selected].offset=[0,0,0];
  updateFields();
  showOriginal(false);
});
$('reset-scene').addEventListener('click',()=>{
  for(const layer of layers) layer.offset=[0,0,0];
  updateFields();
  showOriginal(false);
});
$('sample').addEventListener('click',()=>setScene(sample,true));

bindImageImport({
  kinds:['layers','depth'],
  onReady(scene){
    setScene(scene);
    if(renderer.is3D) $('status').textContent='Your layers are ready. Select an object and drag it to rearrange the scene.';
  },
});
sample=sampleScene({completeLayers:true});
setScene(sample,true);
