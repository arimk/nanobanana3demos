import {makeCanvas} from './assets.js';
import {buildProgram,screenVertex,setTexture,screenQuad} from './gpu.js';

const shader=`
precision highp float;
varying vec2 uv;
uniform sampler2D photo,depthMap,softPhoto;
uniform vec2 pixel;
uniform float focus,blurMax,bloom,hexagon;
uniform int view;
float depth(vec2 p){return dot(texture2D(depthMap,p).rgb,vec3(.333333));}
float circle(float d){
  return min(1.,abs(d-focus)*1.78)*blurMax*(1.12-.19*d);
}
vec3 exposed(vec3 color,float strength){
  vec3 linear=color*color;
  return linear*(1.+strength*bloom*1.65*smoothstep(.55,1.,max(color.r,max(color.g,color.b))));
}
void main(){
  vec4 source=texture2D(photo,uv);
  if(view==1){gl_FragColor=source;return;}
  if(view==2){float shade=depth(uv);gl_FragColor=vec4(vec3(shade),1.);return;}
  if(blurMax<.35){gl_FragColor=source;return;}
  float centerDepth=depth(uv);
  float radius=circle(centerDepth);
  float spread=max(radius,blurMax*.79);
  float power=smoothstep(.7,3.8,radius);
  vec3 accumulated=exposed(source.rgb,power)*(1.7-power);
  float weight=1.7-power;
  vec3 foreground=vec3(0.);
  float cover=0.;
  for(int i=0;i<28;i++){
    float a=float(i)*2.39996323;
    float radial=sqrt((float(i)+.5)/28.);
    float shape=.8660254/cos(mod(a+.5235988,1.0471976)-.5235988);
    float distance=radial*spread*mix(1.,shape,hexagon);
    vec2 p=uv+vec2(cos(a),sin(a))*distance*pixel;
    float z=depth(p);
    float local=circle(z);
    float coverage=smoothstep(distance-1.6,distance+.35,local);
    float nearer=(1.-smoothstep(-.075,-.022,z-centerDepth))*coverage;
    float within=1.-smoothstep(max(.15,radius*.73),max(.55,radius+1.35),distance);
    float farther=smoothstep(.025,.11,z-centerDepth);
    float w=(1.-nearer)*within*(1.-farther*.93)*max(.23,coverage);
    float defocus=max(local,radius);
    vec3 tap=defocus>6. ? texture2D(softPhoto,p).rgb : texture2D(photo,p).rgb;
    vec3 sampled=exposed(tap,smoothstep(.7,3.8,defocus));
    foreground+=sampled*nearer;
    cover+=nearer;
    accumulated+=sampled*w;
    weight+=w;
  }
  vec3 color=mix(accumulated/weight,foreground/max(.001,cover),min(.96,cover/16.));
  gl_FragColor=vec4(sqrt(clamp(color,0.,1.)),source.a);
}`;

function radius(aperture,height){
  return Math.min(42,.081*height) * (1/aperture-1/16)/(1/1.4-1/16);
}

function fallback(canvas){
  const ctx=canvas.getContext('2d');
  const mask=makeCanvas(1,1),plate=makeCanvas(1,1);
  const maskCtx=mask.getContext('2d'),plateCtx=plate.getContext('2d');
  let scene,depths,alpha;
  return {
    accelerated:false,
    setScene(next){
      scene=next;
      const scale=Math.min(1,640/Math.max(scene.original.width,scene.original.height));
      canvas.width=mask.width=plate.width=Math.max(1,Math.round(scene.original.width*scale));
      canvas.height=mask.height=plate.height=Math.max(1,Math.round(scene.original.height*scale));
      maskCtx.drawImage(scene.depth,0,0,canvas.width,canvas.height);
      depths=maskCtx.getImageData(0,0,canvas.width,canvas.height).data;
      alpha=maskCtx.createImageData(canvas.width,canvas.height);
    },
    draw({view,focus,aperture}){
      const {width:w,height:h}=canvas;
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(view==='depth' ? scene.depth : scene.original,0,0,w,h);
      if(view!=='focus') return;
      const max=radius(aperture,Math.min(w,h));
      if(max<.2) return;
      for(const band of [.38,1]){
        for(let i=3;i<alpha.data.length;i+=4){
          const distance=Math.min(1,Math.abs(depths[i-3]/255-focus)*1.78);
          alpha.data[i]=255*Math.max(0,Math.min(1,(distance-band*.47)*1.94));
        }
        maskCtx.putImageData(alpha,0,0);
        plateCtx.clearRect(0,0,w,h);
        plateCtx.filter=`blur(${Math.max(.5,max*band*.53)}px)`;
        plateCtx.drawImage(scene.original,0,0,w,h);
        plateCtx.filter='none';
        plateCtx.globalCompositeOperation='destination-in';
        plateCtx.drawImage(mask,0,0);
        plateCtx.globalCompositeOperation='source-over';
        ctx.drawImage(plate,0,0);
      }
    },
  };
}

export function createFocusRenderer(canvas){
  const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});
  if(!gl) return fallback(canvas);
  const program=buildProgram(gl,screenVertex,shader);
  gl.useProgram(program);
  const quad=screenQuad(gl,program);
  const photo=gl.createTexture(),depth=gl.createTexture(),soft=gl.createTexture();
  const uniforms=Object.fromEntries(['pixel','focus','blurMax','bloom','hexagon','view'].map(name=>[name,gl.getUniformLocation(program,name)]));
  gl.uniform1i(gl.getUniformLocation(program,'photo'),0);
  gl.uniform1i(gl.getUniformLocation(program,'depthMap'),1);
  gl.uniform1i(gl.getUniformLocation(program,'softPhoto'),2);
  return {
    accelerated:true,
    setScene(scene){
      const {width,height}=scene.original;
      const scale=Math.min(1,960/Math.max(width,height));
      canvas.width=Math.max(1,Math.round(width*scale));
      canvas.height=Math.max(1,Math.round(height*scale));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uniforms.pixel,1/canvas.width,1/canvas.height);
      setTexture(gl,0,photo,scene.original);
      setTexture(gl,1,depth,scene.depth);
      const plate=makeCanvas(canvas.width,canvas.height);
      const context=plate.getContext('2d');
      context.filter='blur(2.4px)';
      context.drawImage(scene.original,0,0,plate.width,plate.height);
      setTexture(gl,2,soft,plate);
    },
    draw({focus,aperture,bloom,shape,view}){
      gl.uniform1f(uniforms.focus,focus);
      gl.uniform1f(uniforms.blurMax,radius(aperture,Math.min(canvas.width,canvas.height)));
      gl.uniform1f(uniforms.bloom,bloom);
      gl.uniform1f(uniforms.hexagon,Number(shape==='hex'));
      gl.uniform1i(uniforms.view,['focus','original','depth'].indexOf(view));
      quad();
    },
  };
}
