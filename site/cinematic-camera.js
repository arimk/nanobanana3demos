import {makeCanvas} from './assets.js';
import {depthSampler} from './depth-data.js';
import {bindImageImport} from './import.js';
import {textLayersSample} from './text-layers-sample.js';
import {createOrbitRenderer} from './orbit-renderer.js';

const $=id=>document.getElementById(id);
const canvas=$('surface'),frame=$('frame'),world=$('world'),reference=$('reference');
const renderer=createOrbitRenderer(canvas,world);
const tabs=[...document.querySelectorAll('[data-view]')];
const exportAvailable=renderer.is3D && typeof canvas.captureStream==='function' && typeof MediaRecorder==='function';
const controls=['sample','upload','preset','strength','duration','depth','loop','timeline','play'];
let scene,sample,centerDepth,view='motion',time=0,playing=false,started,pending,recording;

function example(){
  const scene=textLayersSample();
  const {width,height}=scene.original;
  const depth=makeCanvas(width,height),out=depth.getContext('2d');
  for(const [index,layer] of scene.layers.entries()){
    const patch=makeCanvas(width,height),ctx=patch.getContext('2d');
    ctx.drawImage(layer.image,0,0);
    ctx.globalCompositeOperation='source-in';
    const base=[.97,.78,.56,.25][index];
    const gradient=ctx.createLinearGradient(0,0,0,height);
    for(const [stop,value] of [[0,base],[1,base-(index===0 ? 0 : .13)]]){
      const shade=Math.round(value*255);
      gradient.addColorStop(stop,`rgb(${shade},${shade},${shade})`);
    }
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,width,height);
    out.drawImage(patch,0,0);
  }
  return {...scene,depth,name:'Alpine Camera'};
}

function cameraAt(position){
  const t=position*position*(3-2*position);
  const gain=$('strength').valueAsNumber/100;
  const strength=$('depth').valueAsNumber/100;
  const camera={yaw:0,pitch:0,zoom:1,panX:0,panY:0,strength};
  switch($('preset').value){
    case 'pan':
      return {...camera,zoom:1+.24*gain,panX:(t-.5)*.84*gain,panY:(.5-t)*.13*gain};
    case 'orbit':
      return {...camera,zoom:1+.27*gain,yaw:(t-.5)*1.06*gain,pitch:Math.sin(t*Math.PI)*.17*gain};
    case 'dolly': {
      const distance=3.1/(1+t*.68*gain);
      const subjectZ=((1-centerDepth)-.46)*1.65*strength;
      return {...camera,zoom:3.1/distance,lens:(distance-subjectZ)/(3.1-subjectZ)};
    }
    default:
      return {...camera,zoom:1+t*.43*gain,panX:t*.11*gain,panY:t*.065*gain};
  }
}
function queue(){
  if(pending===undefined) pending=requestAnimationFrame(draw);
}

function draw(now){
  pending=undefined;
  const duration=$('duration').valueAsNumber;
  if(playing){
    started ??= now-time*duration*1000;
    time=Math.max(0,Math.min(1,(now-started)/(duration*1000)));
  }
  $('time').value=`${(time*duration).toFixed(1)} s`;
  $('timeline').value=Math.round(time*1000);
  if(view==='motion') renderer.draw(cameraAt(time));
  if(recording && playing && (time===1 || now-recording.lastFrame>=30)){
    recording.lastFrame=now;
    recording.context.drawImage(canvas,0,0);
    recording.track.requestFrame?.();
  }
  if(!playing) return;
  if(time<1){queue();return;}
  if(recording){
    pause();
    const capture=recording;
    setTimeout(()=>{if(recording===capture && capture.recorder.state==='recording') capture.recorder.stop();},110);
  }else if($('loop').checked){
    time=0;started=undefined;queue();
  }else pause();
}

function pause(){
  playing=false;
  started=undefined;
  $('play').textContent='Play';
}

function show(next){
  view=next;
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.view===view)));
  canvas.hidden=view!=='motion' || !renderer.is3D;
  world.hidden=view!=='motion' || renderer.is3D;
  reference.hidden=view!=='original';
  if(view==='original'){pause();reference.replaceChildren(scene.original);}
  queue();
}

function setScene(value){
  scene=value;
  const layers=scene.layers.map(layer=>{
    layer.image.className='parallax-plane';layer.image.hidden=false;
    return {...layer,visible:true};
  });
  renderer.setScene(scene,layers);
  centerDepth=depthSampler(scene.depth)(.5,.51);
  const {width,height}=scene.original;
  frame.style.aspectRatio=`${width} / ${height}`;
  frame.style.setProperty('--scene-ratio',`${width} / ${height}`);
  frame.style.setProperty('--scene-max',`${Math.min(1440,width/height*680)}px`);
  $('scene-name').textContent=scene.name;$('scene-size').textContent=`${width} × ${height}`;
  $('status').textContent=exportAvailable ? '' : 'Video export requires WebGL and a browser with canvas recording.';
  pause();time=0;show('motion');
}

function play(){
  show('motion');
  if(time>=1) time=0;
  started=undefined;playing=true;
  $('play').textContent='Pause';
  queue();
}

$('play').addEventListener('click',()=>{if(playing) pause();else play();});
$('timeline').addEventListener('input',()=>{
  pause();time=$('timeline').valueAsNumber/1000;show('motion');
});
$('preset').addEventListener('change',()=>{pause();time=0;show('motion');});
for(const [field,format] of [['duration',value=>`${Number(value).toFixed(1)} s`],['strength',value=>`${value}%`],['depth',value=>`${value}%`]]){
  const update=()=>{
    $(field+'-val').value=format($(field).value);
    if(field==='duration') started=undefined;
    queue();
  };
  $(field).addEventListener('input',update);update();
}
for(const tab of tabs) tab.addEventListener('click',()=>show(tab.dataset.view));
$('sample').addEventListener('click',()=>setScene(sample));

function recordUI(active){
  for(const id of controls) $(id).disabled=active;
  tabs.forEach(tab=>tab.disabled=active);
  $('export').textContent=active ? 'Cancel export' : 'Export video';
}

function finish(capture){
  capture.stream.getTracks().forEach(track=>track.stop());
  capture.context.canvas.remove();
  if(recording!==capture) return;
  recording=undefined;
  pause();recordUI(false);
  if(capture.error){$('status').textContent=capture.error;return;}
  if(capture.cancelled){$('status').textContent='Export cancelled.';return;}
  const mimeType=capture.recorder.mimeType || capture.chunks[0]?.type || 'video/webm';
  const video=new Blob(capture.chunks,{type:mimeType});
  if(video.size<512){$('status').textContent='The browser returned no video frames. Try exporting again.';return;}
  const extension=mimeType.includes('mp4')?'mp4':'webm';
  const url=URL.createObjectURL(video);
  const link=Object.assign(document.createElement('a'),{href:url,download:`cinematic-camera.${extension}`});
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),12000);
  $('status').textContent='Video ready.';
}

function cancel(){
  if(!recording) return;
  recording.cancelled=true;
  pause();
  if(recording.recorder.state!=='inactive') recording.recorder.stop();
}

$('export').disabled=!exportAvailable;
$('export').addEventListener('click',()=>{
  if(recording){cancel();return;}
  if(!exportAvailable) return;
  let stream,plate;
  try {
    pause();time=0;show('motion');renderer.draw(cameraAt(time));
    plate=makeCanvas(canvas.width,canvas.height);
    plate.className='capture-surface';
    plate.setAttribute('aria-hidden','true');
    document.body.append(plate);
    const context=plate.getContext('2d',{alpha:false});
    context.drawImage(canvas,0,0);
    stream=plate.captureStream(30);
    const track=stream.getVideoTracks()[0];
    const mimeType=['video/webm;codecs=vp8','video/webm','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
    const recorder=new MediaRecorder(stream,mimeType?{mimeType,videoBitsPerSecond:4_000_000}:{});
    const capture={recorder,stream,track,context,chunks:[],cancelled:false,lastFrame:-Infinity};
    recorder.ondataavailable=event=>{if(event.data.size) capture.chunks.push(event.data);};
    recorder.onerror=()=>{capture.error='The browser could not encode the video.';};
    recorder.onstop=()=>finish(capture);
    recorder.onstart=()=>{if(recording===capture && !capture.cancelled) play();};
    recording=capture;
    recorder.start();
    recordUI(true);
    $('status').textContent='Recording the camera move…';
  }catch{
    recording=undefined;
    stream?.getTracks().forEach(track=>track.stop());
    plate?.remove();
    $('status').textContent='Video capture is unavailable in this browser.';
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden && recording) cancel();});
bindImageImport({kinds:['layers','depth'],onReady(scene){setScene(scene);if(exportAvailable) $('status').textContent='Scene ready. Choose a camera move and press Play.';}});
sample=example();
setScene(sample);
