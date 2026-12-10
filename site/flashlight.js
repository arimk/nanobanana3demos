import {sampleScene} from './sample.js';
import {bindImageImport} from './import.js';
import {$,clamp,pointIn,showScene,viewTabs,rangeValues,savePng,photoPass} from './effect-common.js';

const fragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D original,depth,normals;
uniform vec2 aim;
uniform float aspect,power,width,ambient,warmth,shadows;
uniform int view;
float height(vec2 p){return (1.-dot(texture2D(depth,p).rgb,vec3(.333333)))*.62;}
void main(){
  vec4 source=texture2D(original,uv);
  if(view==1){gl_FragColor=source;return;}
  if(view==2){float d=1.-height(uv)/.62;gl_FragColor=vec4(vec3(d),1.);return;}
  vec3 surface=vec3((uv.x-.5)*aspect,.5-uv.y,height(uv));
  vec3 lamp=vec3((aim.x-.5)*aspect,.5-aim.y,1.04);
  vec3 ray=lamp-surface;
  float distance=max(.001,length(ray));
  vec3 direction=ray/distance;
  float cone=1.-smoothstep(width*.60,width*.99,length(ray.xy)/max(ray.z,.1));
  float core=exp(-2.2*dot(ray.xy,ray.xy)/max(.001,width*width));
  vec3 rgb=texture2D(normals,uv).rgb;
  vec3 normal=normalize(vec3(1.-2.*rgb.r,2.*rgb.g-1.,2.*rgb.b-1.0001));
  float lambert=max(0.,dot(normal,direction));
  float shadow=1.;
  if(shadows>.5 && cone>.002 && dot(ray.xy,ray.xy)>.0005){
    for(int i=1;i<=10;i++){
      float t=float(i)/11.;
      vec2 p=uv+vec2(ray.x/aspect,-ray.y)*t;
      shadow=min(shadow,1.-.91*smoothstep(.011,.043,height(p)-(surface.z+ray.z*t)));
    }
  }
  vec3 base=source.rgb*source.rgb;
  vec3 tint=mix(vec3(.71,.86,1.),vec3(1.,.79,.52),warmth);
  float reflection=pow(max(0.,dot(normal,normalize(direction+vec3(0.,0.,1.)))),27.);
  float light=cone*power*(.81+.26*core)*shadow/(.38+distance*distance);
  vec3 result=base*ambient*vec3(.76,.83,1.1)+(base*(.16+.84*lambert)+reflection*.065)*tint*light;
  gl_FragColor=vec4(sqrt(clamp(result,0.,1.)),source.a);
}`;

const canvas=$('surface'),frame=$('frame');
const pass=photoPass(canvas,fragment,['original','depth','normals'],
  ['aim','aspect','power','width','ambient','warmth','shadows','view']);
let aim=[.63,.37],view='effect',pending;
const sample={...sampleScene(),name:'After Hours'};
const setView=viewTabs(next=>{view=next;queue();});

function render(){
  pending=undefined;
  if(!pass.enabled){pass.plain(view);return;}
  const {gl,program,uniforms:u}=pass;
  gl.useProgram(program);
  gl.uniform2fv(u.aim,aim);
  gl.uniform1f(u.aspect,canvas.width/canvas.height);
  gl.uniform1f(u.power,$('power').valueAsNumber/100);
  gl.uniform1f(u.width,$('beam').valueAsNumber/40);
  gl.uniform1f(u.ambient,$('ambient').valueAsNumber/100);
  gl.uniform1f(u.warmth,$('warmth').valueAsNumber/100);
  gl.uniform1f(u.shadows,Number($('shadows').checked));
  gl.uniform1i(u.view,['effect','original','depth'].indexOf(view));
  pass.quad();
}
function queue(){
  if(pending===undefined) pending=requestAnimationFrame(render);
}
function load(scene){
  pass.setScene(scene);showScene(scene,frame);setView('effect');
  $('status').textContent=pass.enabled?'':'The lighting effect requires WebGL. Original and Depth remain available.';
}
function reset(){
  aim=[.63,.37];
  for(const [field,value] of Object.entries({power:125,beam:24,ambient:7,warmth:56})){
    $(field).value=value;$(field).dispatchEvent(new Event('input'));
  }
  $('shadows').checked=true;setView('effect');
}
function move(point){aim=point;queue();}
frame.addEventListener('pointermove',event=>{if(view==='effect') move(pointIn(frame,event));});
frame.addEventListener('click',event=>{move(pointIn(frame,event));setView('effect');});
frame.addEventListener('keydown',event=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!delta) return;
  event.preventDefault();
  const step=event.shiftKey ? .085 : .024;
  move(aim.map((value,i)=>clamp(value+delta[i]*step)));setView('effect');
});
rangeValues({power:value=>`${value}%`,beam:value=>`${value}°`,ambient:value=>`${value}%`,warmth:value=>`${value}%`},()=>setView('effect'));
$('shadows').addEventListener('change',()=>setView('effect'));
$('sample').addEventListener('click',()=>{reset();load(sample);});
$('reset').addEventListener('click',reset);
savePng(canvas,'virtual-flashlight.png',()=>{if(pending!==undefined) cancelAnimationFrame(pending);render();});
bindImageImport({kinds:['depth','normals'],onReady:load});
load(sample);
