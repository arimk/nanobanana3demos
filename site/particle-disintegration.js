import {makeCanvas} from './assets.js';
import {bindImageImport} from './import.js';
import {particleSample} from './particle-sample.js';
import {$,clamp,pointIn,showScene,viewTabs,rangeValues,savePng} from './effect-common.js';

const canvas=$('surface'),frame=$('frame'),ctx=canvas.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let scene,grid,depth,layers,selected,particles,obstacles,progress=0,flight,pending,view='effect';
const setView=viewTabs(next=>{view=next;queue();});
const sample=particleSample();
const random=(i,s)=>((Math.imul(i+s*971,12634391)^Math.imul(i+31,1597334677))>>>0)/4294967296;

function read(image,w,h){
  const layer=makeCanvas(w,h),readback=layer.getContext('2d',{willReadFrequently:true});
  readback.drawImage(image,0,0,w,h);
  return readback.getImageData(0,0,w,h).data;
}

function sourceMaps(){
  const step=Math.max(2,Math.max(canvas.width,canvas.height)/250);
  const w=Math.ceil(canvas.width/step),h=Math.ceil(canvas.height/step);
  grid={w,h,dx:canvas.width/w,dy:canvas.height/h};
  const source=read(scene.depth,w,h);
  depth=Float32Array.from({length:w*h},(_,i)=>(source[i*4]+source[i*4+1]+source[i*4+2])/765);
  layers=scene.layers.map(layer=>({...layer,pixels:read(layer.image,w,h)}));
  for(let layer=1;layer<layers.length;layer++){
    const current=layers[layer],bins=new Uint32Array(256);
    const above=layers.slice(layer+1);
    let count=0;
    for(let i=0;i<depth.length;i++){
      if(current.pixels[i*4+3]<170 || above.some(front=>front.pixels[i*4+3]>100)) continue;
      bins[Math.round(depth[i]*255)]++;
      count++;
    }
    let cumulative=0;
    current.distance=count ? bins.findIndex(n=>(cumulative+=n)>=count/2)/255 : .75-layer*.1;
  }
}

function choose(index){
  selected=index;
  progress=0;flight=undefined;
  const {w,h,dx,dy}=grid;
  const pixels=layers[index].pixels;
  let sumX=0,sumY=0,count=0;
  for(let i=0;i<w*h;i++){
    if(pixels[i*4+3]<22) continue;
    sumX+=(i%w+.5)*dx;sumY+=(Math.floor(i/w)+.5)*dy;count++;
  }
  const centerX=sumX/Math.max(1,count),centerY=sumY/Math.max(1,count);
  particles=[];
  obstacles=new Float32Array(w*h).fill(1);
  for(let i=0;i<w*h;i++){
    const p=i*4;
    const front=layers.findLastIndex((layer,j)=>j>0 && j!==selected && layer.pixels[p+3]>120);
    const originalFront=layers.findLastIndex((layer,j)=>j>0 && layer.pixels[p+3]>120);
    if(front>0) obstacles[i]=front===originalFront ? depth[i] : layers[front].distance;
    if(pixels[p+3]<22) continue;
    const x=(i%w+.5)*dx,y=(Math.floor(i/w)+.5)*dy;
    const theta=random(i,1)*Math.PI*2,spread=.40+.60*random(i,3);
    const radial=Math.max(20,Math.hypot(x-centerX,y-centerY));
    const distance=originalFront===index ? depth[i] : layers[index].distance;
    particles.push({
      x,y,distance,alpha:pixels[p+3]/255,color:`rgb(${pixels[p]},${pixels[p+1]},${pixels[p+2]})`,
      vx:(Math.cos(theta)*.67+(x-centerX)/radial*.45)*spread,
      vy:(Math.sin(theta)*.61+(y-centerY)/radial*.50)*spread,
      vz:(random(i,5)-.55)*.60,delay:clamp((1-y/canvas.height)*.48+random(i,8)*.29,0,.79),
    });
  }
  for(const button of $('objects').children) button.setAttribute('aria-pressed',String(Number(button.dataset.layer)===selected));
  refresh();queue();
}

function load(next){
  scene=next;
  const {width,height}=next.original;
  const scale=Math.min(1,1080/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  showScene(scene,frame);
  sourceMaps();
  $('objects').replaceChildren(...layers.slice(1).reverse().map((layer,i)=>{
    const index=layers.length-1-i;
    const button=Object.assign(document.createElement('button'),{type:'button',textContent:layer.name});
    button.dataset.layer=index;
    button.addEventListener('click',()=>{choose(index);setView('effect');});
    return button;
  }));
  choose(layers.length-1);setView('effect');
  $('status').textContent='Click an object to scatter it, or select it from the list.';
}

function refresh(){
  $('progress').value=Math.round(progress*100);
  $('progress-val').value=`${Math.round(progress*100)}%`;
  $('action').textContent=(flight?.to ?? progress)>.015 ? 'Reassemble' : 'Disintegrate';
}

function drawFragments(){
  const {w,h,dx,dy}=grid;
  const width=canvas.width,height=canvas.height;
  const travel=$('spread').valueAsNumber/100*Math.min(width,height)*.58;
  const wind=$('wind').valueAsNumber/100;
  const occlusion=$('occlusion').checked;
  ctx.save();
  for(const piece of particles){
    if(progress<=piece.delay) continue;
    const t=(progress-piece.delay)/(1-piece.delay);
    const spread=t**.79;
    const z=clamp(piece.distance+piece.vz*spread);
    const speed=(1.19-z*.46)*travel*spread;
    const perspective=(piece.distance-z)*spread*.23;
    const x=piece.x+(piece.vx+wind*t*.88)*speed+(piece.x-width*.5)*perspective;
    const y=piece.y+piece.vy*speed-t*t*height*.045+(piece.y-height*.5)*perspective;
    if(x<0 || y<0 || x>=width || y>=height) continue;
    const i=Math.min(h-1,Math.floor(y/dy))*w+Math.min(w-1,Math.floor(x/dx));
    if(occlusion && z>obstacles[i]+.024) continue;
    const size=Math.max(1,Math.min(dx,dy)*(1-t*.58)*(1.08-z*.24));
    ctx.globalAlpha=piece.alpha*(1-t*.52);
    ctx.fillStyle=piece.color;
    ctx.fillRect(x-size/2,y-size/2,size,size);
  }
  ctx.restore();
}

function drawLayer(layer,index){
  if(index!==selected || progress<=.0001){
    ctx.drawImage(layer.image,0,0,canvas.width,canvas.height);
    return;
  }
  if(progress>=.9999) return;
  ctx.save();
  ctx.beginPath();
  for(const piece of particles){
    if(progress<=piece.delay) ctx.rect(piece.x-grid.dx/2,piece.y-grid.dy/2,grid.dx+.25,grid.dy+.25);
  }
  ctx.clip();
  ctx.drawImage(layer.image,0,0,canvas.width,canvas.height);
  ctx.restore();
}

function render(now=performance.now()){
  pending=undefined;
  if(flight){
    const t=clamp((now-flight.start)/flight.duration);
    const eased=t*t*(3-2*t);
    progress=flight.from+(flight.to-flight.from)*eased;
    if(t>=1) flight=undefined;
    refresh();
  }
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(view==='original') ctx.drawImage(scene.original,0,0,canvas.width,canvas.height);
  else{
    if(progress<.0001) ctx.drawImage(scene.original,0,0,canvas.width,canvas.height);
    else{
      layers.forEach(drawLayer);
      drawFragments();
    }
  }
  if(flight) queue();
}

function queue(){
  if(pending===undefined) pending=requestAnimationFrame(render);
}

function animate(to){
  if(reduced.matches){progress=to;flight=undefined;}
  else flight={from:progress,to,start:performance.now(),duration:Math.max(230,1250*Math.abs(to-progress))};
  refresh();setView('effect');
}

frame.addEventListener('click',event=>{
  const [u,v]=pointIn(frame,event),{w,h}=grid;
  const i=Math.min(h-1,Math.floor(v*h))*w+Math.min(w-1,Math.floor(u*w));
  const index=layers.findLastIndex((layer,j)=>j>0 && layer.pixels[i*4+3]>128);
  if(index>0){
    if(selected!==index) choose(index);
    animate(1);
  }
});
$('action').addEventListener('click',()=>animate((flight?.to ?? progress)>.015 ? 0 : 1));
$('occlusion').addEventListener('change',()=>setView('effect'));
rangeValues({progress:value=>`${value}%`,wind:value=>`${value}%`,spread:value=>`${value}%`},()=>{
  setView('effect');
});
$('progress').addEventListener('input',()=>{
  flight=undefined;progress=$('progress').valueAsNumber/100;refresh();queue();
});
$('sample').addEventListener('click',()=>load(sample));
savePng(canvas,'particle-disintegration.png',()=>{if(pending!==undefined) cancelAnimationFrame(pending);render();});
bindImageImport({kinds:['layers','depth'],onReady:load});
load(sample);
