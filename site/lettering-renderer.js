import {makeCanvas} from './assets.js';

const vertex = `
attribute vec2 position;
varying vec2 uv;
void main(){
  uv = vec2(position.x*.5+.5, .5-position.y*.5);
  gl_Position = vec4(position,0.,1.);
}`;

const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D photograph, surfaceMask, coordinates, letters;
uniform vec2 anchor, imageSize, textSize;
uniform vec3 ink;
uniform float angle, wrap, enabled;

vec2 mapped(vec2 p) {
  vec4 encoded = texture2D(coordinates,p);
  return vec2(dot(encoded.rg,vec2(65280.,255.)), dot(encoded.ba,vec2(65280.,255.))) / 65535. * 5. - 2.;
}

void main() {
  vec4 photo = texture2D(photograph,uv);
  float mask = texture2D(surfaceMask,uv).a;
  if (enabled < .5 || mask < .005) {gl_FragColor = photo; return;}
  vec2 local = mix(uv-anchor,mapped(uv)-mapped(anchor),wrap) * imageSize;
  float c=cos(angle), s=sin(angle);
  vec2 printUV = mat2(c,-s,s,c)*local/textSize+.5;
  if (any(lessThan(printUV,vec2(0.))) || any(greaterThan(printUV,vec2(1.)))) {gl_FragColor = photo; return;}
  float alpha = texture2D(letters,printUV).a * mask;
  float luminance = dot(photo.rgb,vec3(.2126,.7152,.0722));
  vec3 shadedInk = clamp(ink * (.47 + .82*luminance) + vec3(max(0.,luminance-.52)*.25), 0., 1.);
  gl_FragColor = mix(photo,vec4(shadedInk,1.),alpha);
}`;

function pixels(source, width, height) {
  const view = makeCanvas(width,height).getContext('2d',{willReadFrequently:true});
  view.drawImage(source,0,0,width,height);
  return view.getImageData(0,0,width,height).data;
}

export function inspectMask(image) {
  const scale = Math.min(1,320 / Math.max(image.width,image.height));
  const width = Math.max(1,Math.round(image.width*scale));
  const height = Math.max(1,Math.round(image.height*scale));
  const mask = pixels(image,width,height);
  let count=0,sumX=0,sumY=0;
  for(let y=0;y<height;y++) {
    for(let x=0;x<width;x++) {
      if (mask[(y*width+x)*4+3]<165) continue;
      const u=(x+.5)/width, v=(y+.5)/height;
      count++; sumX+=u; sumY+=v;
    }
  }
  const contains = (u,v) => u>=0 && u<1 && v>=0 && v<1 &&
    mask[(Math.floor(v*height)*width+Math.floor(u*width))*4+3]>=165;
  const nearest = (u,v) => {
    let point, best=Infinity;
    for(let y=0;y<height;y++) {
      for(let x=0;x<width;x++) {
        if(mask[(y*width+x)*4+3]<165) continue;
        const distance=(u*width-x-.5)**2+(v*height-y-.5)**2;
        if(distance>=best) continue;
        point=[(x+.5)/width,(y+.5)/height]; best=distance;
      }
    }
    return point ?? [.5,.5];
  };
  return {
    contains, nearest,
    center: count ? nearest(sumX/count,sumY/count) : [.5,.5],
    area:count/(width*height),
  };
}

function surfaceCoordinates(normals, mask) {
  const ratio=Math.min(1,600/Math.max(mask.width,mask.height));
  const width=Math.max(1,Math.round(mask.width*ratio)), height=Math.max(1,Math.round(mask.height*ratio));
  const directions=pixels(normals,width,height), coverage=pixels(mask,width,height);
  const field=new Float32Array(width*height*2);
  const weight=(pixel,channel)=>{
    const component=directions[4*pixel+channel]/127.5-1;
    const alpha=coverage[4*pixel+3]/255;
    return 1+alpha*(1/Math.sqrt(Math.max(.095,1-component*component))-1);
  };
  const middleX=Math.floor(width/2), middleY=Math.floor(height/2);
  for(let y=0;y<height;y++){
    const row=y*width;
    for(const direction of [-1,1]){
      let sum=(middleX+.5)/width;
      for(let x=middleX;x>=0 && x<width;x+=direction){
        field[(row+x)*2]=sum;
        sum+=direction*weight(row+x,0)/width;
      }
    }
  }
  for(let x=0;x<width;x++){
    for(const direction of [-1,1]){
      let sum=(middleY+.5)/height;
      for(let y=middleY;y>=0 && y<height;y+=direction){
        const i=y*width+x;
        field[i*2+1]=sum;
        sum+=direction*weight(i,1)/height;
      }
    }
  }
  const data=new Uint8Array(width*height*4);
  for(let i=0;i<field.length;i++){
    const word=Math.round(Math.max(0,Math.min(1,(field[i]+2)/5))*65535);
    data[2*i]=word>>8;
    data[2*i+1]=word&255;
  }
  return {width,height,data};
}

function fallbackRenderer(canvas) {
  const ctx=canvas.getContext('2d');
  const plate=makeCanvas(1,1);
  const overlay=plate.getContext('2d');
  return {
    wrapped:false,
    setScene(scene) {
      this.scene=scene;
      canvas.width=plate.width=scene.original.width;
      canvas.height=plate.height=scene.original.height;
    },
    setSurface(mask){this.mask=mask;},
    setText(label){this.label=label;},
    draw({anchor,ink,angle,enabled}){
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(this.scene.original,0,0);
      if(!enabled) return;
      const {bitmap,width,height}=this.label;
      overlay.clearRect(0,0,plate.width,plate.height);
      overlay.save();
      overlay.translate(anchor[0]*canvas.width,anchor[1]*canvas.height);
      overlay.rotate(angle);
      overlay.drawImage(bitmap,-width/2,-height/2,width,height);
      overlay.restore();
      overlay.globalCompositeOperation='source-in';
      overlay.fillStyle=ink;
      overlay.fillRect(0,0,plate.width,plate.height);
      overlay.globalCompositeOperation='destination-in';
      overlay.drawImage(this.mask,0,0,plate.width,plate.height);
      overlay.globalCompositeOperation='source-over';
      ctx.drawImage(plate,0,0);
    },
  };
}

export function createLetteringRenderer(canvas) {
  const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});
  if(!gl) return fallbackRenderer(canvas);
  function compile(type,source){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const uniforms=Object.fromEntries(['anchor','imageSize','textSize','ink','angle','wrap','enabled']
    .map(name=>[name,gl.getUniformLocation(program,name)]));
  const textures=['photograph','surfaceMask','coordinates','letters'].map((name,i)=>{
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(program,name),i);
    return texture;
  });
  const put=(index,...source)=>{
    gl.activeTexture(gl.TEXTURE0+index);
    gl.bindTexture(gl.TEXTURE_2D,textures[index]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,...source);
  };
  return {
    wrapped:true,
    setScene(scene){
      canvas.width=scene.original.width; canvas.height=scene.original.height;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uniforms.imageSize,canvas.width,canvas.height);
      put(0,gl.RGBA,gl.UNSIGNED_BYTE,scene.original);
      this.normals=scene.normals;
    },
    setSurface(mask){
      put(1,gl.RGBA,gl.UNSIGNED_BYTE,mask);
      const {width,height,data}=surfaceCoordinates(this.normals,mask);
      put(2,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
    },
    setText({bitmap,width,height}){
      put(3,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
      gl.uniform2f(uniforms.textSize,width,height);
    },
    draw({anchor,ink,angle,wrap,enabled}){
      const color=ink.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255);
      gl.uniform2fv(uniforms.anchor,anchor);
      gl.uniform3fv(uniforms.ink,color);
      gl.uniform1f(uniforms.angle,angle);
      gl.uniform1f(uniforms.wrap,wrap);
      gl.uniform1f(uniforms.enabled,Number(enabled));
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    },
  };
}
