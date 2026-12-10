import {buildProgram} from './gpu.js';
import {depthFromLayers} from './depth-data.js';
import {textLayersSample} from './text-layers-sample.js';
import {bindImageImport} from './import.js';
import {$,showScene,viewTabs,rangeValues,savePng,photoPass} from './effect-common.js';

const cloud=`
precision highp float;
varying vec2 uv;
uniform sampler2D original,depth;
uniform float mist,time,wind;
uniform int view,kind;
float z(vec2 p){return dot(texture2D(depth,p).rgb,vec3(.333333));}
void main(){
  vec4 source=texture2D(original,uv);
  if(view==1){gl_FragColor=source;return;}
  float d=z(uv);
  if(view==2){gl_FragColor=vec4(vec3(d),1.);return;}
  float shape=.65+.22*sin(uv.y*8.6+uv.x*6.3+time*(.21+abs(wind)*.11))
    +.10*sin(uv.x*18.-uv.y*12.+time*.22);
  float veil=1.-exp(-d*d*mist*(kind==2 ? shape*2.85 : .76));
  vec3 tone=kind==1 ? vec3(.51,.61,.68) : kind==3 ? vec3(.77,.74,.62) : vec3(.76,.85,.89);
  float dim=kind==1 ? .79 : 1.;
  gl_FragColor=vec4(mix(source.rgb*dim,tone,veil),source.a);
}`;
const vertex=`
attribute vec4 seed;
uniform float time,wind,scale;
uniform int kind;
varying float distanceToViewer,spin,variant;
void main(){
  float z=seed.z;
  float proximity=1.-z;
  float speed=(.38+.72*proximity);
  float fall=kind==1 ? 1.10 : kind==3 ? .23 : .12;
  float drift=kind==1 ? .42 : .22;
  float wander=kind==1 ? .002 : kind==3 ? .032 : .018;
  vec2 p=vec2(fract(seed.x+time*wind*drift*speed+sin(time*(1.+seed.w)+seed.w*54.)*wander),
    fract(seed.y+time*speed*fall*(.78+seed.w*.49)));
  gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
  gl_PointSize=scale*(kind==1 ? 7.+19.*proximity : kind==3 ? 5.+11.*proximity : 2.+7.5*proximity);
  distanceToViewer=z;
  spin=time*(.75+seed.w*2.)+seed.w*6.283;
  variant=seed.w;
}`;
const particulate=`
precision highp float;
precision highp int;
uniform sampler2D depth;
uniform vec2 resolution;
uniform float occlusion,wind;
uniform int kind;
varying float distanceToViewer,spin,variant;
void main(){
  vec2 uv=vec2(gl_FragCoord.x/resolution.x,1.-gl_FragCoord.y/resolution.y);
  float z=dot(texture2D(depth,uv).rgb,vec3(.333333));
  if(occlusion>.5 && distanceToViewer>z+.018) discard;
  vec2 p=gl_PointCoord-.5;
  float alpha;
  vec3 color;
  if(kind==1){
    float diagonal=p.x-p.y*wind*.69;
    alpha=(1.-smoothstep(.013,.085,abs(diagonal)))*(1.-smoothstep(.13,.5,abs(p.y)));
    color=vec3(.66,.83,.98);
  }else if(kind==3){
    float c=cos(spin),s=sin(spin);
    vec2 leaf=mat2(c,-s,s,c)*p;
    alpha=1.-smoothstep(.34,.48,length(leaf*vec2(1.,2.05+abs(s)*1.6)));
    color=mix(vec3(.86,.34,.15),vec3(.96,.75,.32),variant);
    color*=.81+leaf.y*.77;
  }else{
    alpha=(1.-smoothstep(.025,.49,length(p)))*.89;
    color=vec3(.88,.96,1.);
  }
  gl_FragColor=vec4(color,alpha*(1.-distanceToViewer*.30));
}`;

const canvas=$('surface'),frame=$('frame');
const pass=photoPass(canvas,cloud,['original','depth'],['mist','time','wind','view','kind']);
const weather=['snow','rain','fog','leaves'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let view='effect',pending,playing=!reduced.matches,time=0,last,particles;
const sample={...textLayersSample(),name:'Alpine Weather'};
sample.depth=depthFromLayers(sample,[.97,.78,.55,.24]);
const setView=viewTabs(next=>{view=next;last=undefined;queue();});

if(pass.enabled){
  const {gl}=pass,program=buildProgram(gl,vertex,particulate);
  const buffer=gl.createBuffer();
  const values=new Float32Array(5400*4);
  let seed=671;
  for(let i=0;i<values.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    values[i]=(seed>>>0)/4294967296;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program,'depth'),1);
  particles={program,buffer,attribute:gl.getAttribLocation(program,'seed'),
    uniforms:Object.fromEntries(['time','wind','kind','scale','resolution','occlusion'].map(name=>[name,gl.getUniformLocation(program,name)]))};
}

function render(now=performance.now()){
  pending=undefined;
  if(playing && view==='effect' && pass.enabled){
    time+=Math.min(.045,Math.max(0,(now-(last ?? now))/1000));last=now;
  }
  if(!pass.enabled){pass.plain(view);return;}
  const {gl,program,uniforms:u}=pass;
  const kind=weather.indexOf($('type').value),wind=$('wind').valueAsNumber/100;
  const intensity=$('intensity').valueAsNumber/100;
  gl.disable(gl.BLEND);
  gl.useProgram(program);
  gl.uniform1f(u.time,time);
  gl.uniform1f(u.wind,wind);
  gl.uniform1f(u.mist,$('mist').valueAsNumber/100+(kind===2 ? intensity*.9 : 0));
  gl.uniform1i(u.view,['effect','original','depth'].indexOf(view));
  gl.uniform1i(u.kind,kind);
  pass.quad();
  if(view==='effect' && kind!==2 && intensity>0){
    const p=particles;
    gl.useProgram(p.program);
    gl.bindBuffer(gl.ARRAY_BUFFER,p.buffer);
    gl.enableVertexAttribArray(p.attribute);
    gl.vertexAttribPointer(p.attribute,4,gl.FLOAT,false,0,0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(p.uniforms.time,time);
    gl.uniform1f(p.uniforms.wind,wind);
    gl.uniform1f(p.uniforms.scale,Math.max(.7,canvas.height/560));
    gl.uniform2f(p.uniforms.resolution,canvas.width,canvas.height);
    gl.uniform1i(p.uniforms.kind,kind);
    gl.uniform1f(p.uniforms.occlusion,Number($('occlusion').checked));
    gl.drawArrays(gl.POINTS,0,Math.floor(intensity*[3700,5350,0,880][kind]));
    gl.disableVertexAttribArray(p.attribute);
  }
  if(playing && view==='effect') queue();
}
function queue(){
  if(pending===undefined) pending=requestAnimationFrame(render);
}
function load(scene){
  pass.setScene(scene);showScene(scene,frame);
  time=0;setView('effect');
  $('status').textContent=pass.enabled?'':'Weather rendering requires WebGL. Original and Depth remain available.';
}
$('play').textContent=playing?'Pause':'Play';
$('play').disabled=!pass.enabled;
$('play').addEventListener('click',()=>{
  playing=!playing;last=undefined;
  $('play').textContent=playing?'Pause':'Play';
  setView('effect');
});
$('type').addEventListener('change',()=>setView('effect'));
$('occlusion').addEventListener('change',()=>setView('effect'));
rangeValues({intensity:value=>`${value}%`,wind:value=>`${value}%`,mist:value=>`${value}%`},()=>setView('effect'));
$('sample').addEventListener('click',()=>load(sample));
savePng(canvas,'weather-machine.png',()=>{if(pending!==undefined) cancelAnimationFrame(pending);render();});
bindImageImport({kinds:['depth'],onReady:load});
load(sample);
