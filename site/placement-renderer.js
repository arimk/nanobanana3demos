import {furniture} from './furniture.js';
import {buildProgram,screenVertex,setTexture,screenQuad} from './gpu.js';

const focal=2.65;
const distance=depth=>2+5*depth;
const sceneShader=`
precision highp float;
varying vec2 uv;
uniform sampler2D photo,depthMap;
uniform int view;
uniform vec4 shadows[8];
uniform vec2 shadowWidth[8];
uniform float occlusion;
float depth(vec2 p){return dot(texture2D(depthMap,p).rgb,vec3(.333333));}
void main(){
  vec4 source=texture2D(photo,uv);
  if(view==2){gl_FragColor=vec4(vec3(depth(uv)),1.);return;}
  if(view==1){gl_FragColor=source;return;}
  float shade=0.;
  float scene=depth(uv);
  for(int i=0;i<8;i++){
    vec4 mark=shadows[i];
    vec2 delta=(uv-mark.xy)/max(vec2(.001),shadowWidth[i]);
    float clear=mix(1.,smoothstep(mark.w-.12,mark.w-.026,scene),occlusion);
    shade+=exp(-dot(delta,delta)*2.)*mark.z*clear;
  }
  gl_FragColor=vec4(source.rgb*(1.-min(.47,shade)),source.a);
}`;
const objectVertex=`
attribute vec3 vertex,normal,tint;
uniform vec3 anchor;
uniform float angle,scale,aspect;
varying vec3 material,surfaceNormal;
varying float distanceToCamera;
void main(){
  float c=cos(angle),s=sin(angle);
  mat3 yaw=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
  vec3 p=yaw*(vertex*scale)+anchor;
  material=tint;surfaceNormal=yaw*normal;
  distanceToCamera=-p.z;
  gl_Position=vec4(p.x*${focal}/aspect,p.y*${focal},-1.012*p.z-.2012,-p.z);
}`;
const objectFragment=`
precision highp float;
uniform sampler2D depthMap;
uniform vec2 resolution;
uniform float occlusion;
varying vec3 material,surfaceNormal;
varying float distanceToCamera;
void main(){
  vec2 uv=vec2(gl_FragCoord.x/resolution.x,1.-gl_FragCoord.y/resolution.y);
  float z=2.+5.*dot(texture2D(depthMap,uv).rgb,vec3(.333333));
  if(occlusion>.5 && distanceToCamera>z+.13) discard;
  vec3 n=normalize(surfaceNormal);
  float direct=max(0.,dot(n,normalize(vec3(-.72,.94,.52))));
  float shine=pow(max(0.,dot(n,normalize(vec3(-.38,.66,1.)))),27.);
  float rim=max(0.,dot(n,normalize(vec3(.74,.24,-.56))));
  gl_FragColor=vec4(clamp(material*(.59+.42*direct+.1*rim)+shine*.12,0.,1.),1.);
}`;

export function createPlacementRenderer(canvas){
  const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false,antialias:true});
  if(!gl){
    const context=canvas.getContext('2d');
    return {
      enabled:false,
      setScene(scene){this.scene=scene;canvas.width=scene.original.width;canvas.height=scene.original.height;},
      draw(view){context.drawImage(view==='depth'?this.scene.depth:this.scene.original,0,0);},
    };
  }
  const background=buildProgram(gl,screenVertex,sceneShader),objects=buildProgram(gl,objectVertex,objectFragment);
  const quad=screenQuad(gl,background);
  const blueprints=new Map(furniture.map(model=>{
    const mesh=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
    gl.bufferData(gl.ARRAY_BUFFER,model.mesh,gl.STATIC_DRAW);
    return [model.id,{mesh,count:model.mesh.length/9,shadow:model.shadow}];
  }));
  const photo=gl.createTexture(),depth=gl.createTexture();
  const locate=(program,names)=>Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(program,name)]));
  const bg=locate(background,['photo','depthMap','view','shadows[0]','shadowWidth[0]','occlusion']);
  const obj=locate(objects,['depthMap','resolution','occlusion','anchor','angle','scale','aspect']);
  const attributes=['vertex','normal','tint'].map(name=>gl.getAttribLocation(objects,name));
  gl.useProgram(background);
  gl.uniform1i(bg.photo,0);gl.uniform1i(bg.depthMap,1);
  gl.useProgram(objects);gl.uniform1i(obj.depthMap,1);
  let aspect=1;
  return {
    enabled:true,
    setScene(scene){
      const size=Math.min(1,1200/Math.max(scene.original.width,scene.original.height));
      canvas.width=Math.max(1,Math.round(scene.original.width*size));
      canvas.height=Math.max(1,Math.round(scene.original.height*size));
      aspect=canvas.width/canvas.height;
      gl.viewport(0,0,canvas.width,canvas.height);
      setTexture(gl,0,photo,scene.original);
      setTexture(gl,1,depth,scene.depth);
    },
    draw(view,items,occlusion){
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(background);
      const placements=new Float32Array(32),spread=new Float32Array(16);
      if(view==='scene'){
        items.forEach((item,i)=>{
          const z=distance(item.depth),size=blueprints.get(item.model).shadow*item.size*focal/z;
          placements.set([item.x,item.y+.008,.36,item.depth],i*4);
          spread.set([size/aspect,size*.39],i*2);
        });
      }
      gl.uniform4fv(bg['shadows[0]'],placements);
      gl.uniform2fv(bg['shadowWidth[0]'],spread);
      gl.uniform1i(bg.view,['scene','original','depth'].indexOf(view));
      gl.uniform1f(bg.occlusion,Number(occlusion));
      quad();
      if(view!=='scene') return;
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(objects);
      gl.uniform2f(obj.resolution,canvas.width,canvas.height);
      gl.uniform1f(obj.aspect,aspect);
      gl.uniform1f(obj.occlusion,Number(occlusion));
      for(const item of items){
        const model=blueprints.get(item.model),z=distance(item.depth);
        gl.uniform3f(obj.anchor,(item.x*2-1)*aspect*z/focal,(1-item.y*2)*z/focal,-z);
        gl.uniform1f(obj.angle,item.rotation*Math.PI/180);
        gl.uniform1f(obj.scale,item.size);
        gl.bindBuffer(gl.ARRAY_BUFFER,model.mesh);
        attributes.forEach((attribute,i)=>{
          gl.enableVertexAttribArray(attribute);
          gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,36,i*12);
        });
        gl.drawArrays(gl.TRIANGLES,0,model.count);
      }
      attributes.forEach(attribute=>gl.disableVertexAttribArray(attribute));
    },
  };
}
