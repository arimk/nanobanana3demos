import {makeCanvas} from './assets.js';

const focus = 3.1;
const zeroOffset = [0, 0, 0];

const vertexSource = `
attribute vec3 surface;
uniform float aspect, yaw, pitch, strength, zoom, lens, layerBias;
uniform vec2 pan;
uniform vec3 translation;
varying vec2 uv;
void main() {
  uv = clamp(surface.xy, 0., 1.);
  const float focus = ${focus};
  float z = (surface.z - .46) * 1.65 * strength + layerBias;
  vec2 screen = vec2((surface.x * 2. - 1.) * aspect, 1. - surface.y * 2.);
  vec3 p = vec3(screen * (focus-z) / focus, z) + translation;
  float cy = cos(yaw), sy = sin(yaw), cx = cos(pitch), sx = sin(pitch);
  p = vec3(cy*p.x + sy*p.z, p.y, -sy*p.x + cy*p.z);
  p = vec3(p.x, cx*p.y - sx*p.z, sx*p.y + cx*p.z - focus / zoom);
  gl_Position = vec4((p.x-pan.x)*focus*lens/aspect, (p.y-pan.y)*focus*lens, -1.02*p.z-.202, -p.z);
}`;

const fragmentSource = `
precision mediump float;
uniform sampler2D image;
uniform float pickId;
varying vec2 uv;
void main() {
  vec4 pixel = texture2D(image, uv);
  if (pixel.a < .025) discard;
  if (pickId > 0. && pixel.a < .18) discard;
  gl_FragColor = pickId > 0. ? vec4(pickId / 255., 0., 0., 1.) : pixel;
}`;

const rotateY = ([x,y,z], angle) => {
  const c=Math.cos(angle), s=Math.sin(angle);
  return [c*x+s*z,y,c*z-s*x];
};
const rotateX = ([x,y,z], angle) => {
  const c=Math.cos(angle), s=Math.sin(angle);
  return [x,c*y-s*z,s*y+c*z];
};
const localZ = (layer,index,camera) => (layer.nearness-.46)*1.65*camera.strength+index*.007;

export function projectLayerCenter(layer,index,camera,aspect) {
  const [u,v]=layer.center;
  const z=localZ(layer,index,camera);
  const scale=(focus-z)/focus;
  const offset=layer.offset ?? zeroOffset;
  const point=[(u*2-1)*aspect*scale+offset[0],(1-v*2)*scale+offset[1],z+offset[2]];
  const [x,y,rotatedZ]=rotateX(rotateY(point,camera.yaw),camera.pitch);
  const distance=focus/camera.zoom-rotatedZ;
  if(distance<=.1) return null;
  const lens=camera.lens ?? 1;
  return [.5+(x-(camera.panX ?? 0))*focus*lens/(2*aspect*distance),
    .5-(y-(camera.panY ?? 0))*focus*lens/(2*distance)];
}

export function pointOnLayerPlane(u,v,layer,index,camera,aspect) {
  const unrotate=point=>rotateY(rotateX(point,-camera.pitch),-camera.yaw);
  const lens=camera.lens ?? 1;
  const [ox,oy,oz]=unrotate([camera.panX ?? 0,camera.panY ?? 0,focus/camera.zoom]);
  const [dx,dy,dz]=unrotate([(u*2-1)*aspect/(focus*lens),(1-v*2)/(focus*lens),-1]);
  if(Math.abs(dz)<.01) return null;
  const z=localZ(layer,index,camera)+(layer.offset ?? zeroOffset)[2];
  const distance=(z-oz)/dz;
  if(distance<=0) return null;
  return [ox+dx*distance,oy+dy*distance];
}

function samplePixels(source, width, height) {
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext('2d', {willReadFrequently: true});
  context.drawImage(source, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

function layerDepths(layer, owners, samples, columns, rows, index, count) {
  const points = columns * rows;
  const depth = new Float32Array(points);
  depth.fill(-1);
  const visited = new Uint32Array(points);
  const histogram = new Uint32Array(256);
  let length = 0, visible = 0;
  for (let i = 0; i < points; i++) {
    if (owners[i] !== index) continue;
    const value = samples[i];
    histogram[value]++;
    visible++;
    // Resampling a depth image blends foreground and background at cutout edges.
    const x = i % columns;
    if ((x > 0 && owners[i-1] !== index) || (x < columns-1 && owners[i+1] !== index) ||
        (i >= columns && owners[i-columns] !== index) ||
        (i < points-columns && owners[i+columns] !== index)) continue;
    depth[i] = value / 255;
    visited[length++] = i;
  }
  let sum = 0;
  const near = visible ? histogram.findIndex(value => (sum += value) >= visible / 2) / 255
    : index ? .18 + .67 * index / (count - 1) : .08;
  if (!length) depth.fill(near);

  // Hidden regions borrow the nearest depth sample on this plane.
  function extend(from, to) {
    if (depth[to] !== -1) return;
    depth[to] = depth[from];
    visited[length++] = to;
  }
  for (let start = 0; start < length; start++) {
    const i = visited[start];
    const x = i % columns;
    if (x > 0) extend(i, i-1);
    if (x < columns-1) extend(i, i+1);
    if (i >= columns) extend(i, i-columns);
    if (i < points-columns) extend(i, i+columns);
  }
  layer.nearness = near;

  // Smooth noisy boundaries while retaining curvature inside each surface.
  return depth.map((value, i) => {
    const x = i % columns;
    const left = depth[x ? i-1 : i];
    const right = depth[x < columns-1 ? i+1 : i];
    const up = depth[i >= columns ? i-columns : i];
    const down = depth[i < points-columns ? i+columns : i];
    const smoothed = (4*value + left + right + up + down) / 8;
    const relief = index === 0 ? .33 : .31;
    return Math.max(near-relief, Math.min(near+relief, smoothed));
  });
}

function makeMesh(depth, columns, rows, backdrop) {
  const padding = backdrop ? 1 : 0;
  const width = columns + 2 * padding;
  const height = rows + 2 * padding;
  const vertices = new Float32Array(width * height * 3);
  const indices = new Uint16Array((width-1) * (height-1) * 6);
  const sample = (value, size) => Math.min(size - 1, Math.max(0, value));
  const coordinate = (value, size) => value < 0 ? -.7 : value >= size ? 1.7 : value / (size - 1);
  let k = 0, face = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const col = x-padding, row = y-padding;
      vertices[k++] = coordinate(col, columns);
      vertices[k++] = coordinate(row, rows);
      vertices[k++] = depth[sample(row, rows)*columns + sample(col, columns)];
      if (x === width-1 || y === height-1) continue;
      const i = y * width + x;
      indices.set([i, i+width, i+1, i+1, i+width, i+width+1], face);
      face += 6;
    }
  }
  return {vertices, indices};
}

function prepareMeshes(scene, layers) {
  const {width, height} = scene.depth;
  const size = 188 / Math.max(width, height);
  const columns = Math.max(12, Math.round(width * size));
  const rows = Math.max(12, Math.round(height * size));
  const points = columns * rows;
  const owners = new Uint8Array(points);
  const samples = new Uint8Array(points);
  const pixels = samplePixels(scene.depth, columns, rows);
  const alpha = layers.map(layer => samplePixels(layer.image, columns, rows));
  const centers = layers.map(() => [0,0,0]);
  for (let i = 0; i < points; i++) {
    const p = i*4;
    samples[i] = 255 - Math.round((pixels[p] + pixels[p+1] + pixels[p+2]) / 3);
    for(let index=0;index<layers.length;index++){
      const weight=alpha[index][p+3]/255;
      centers[index][0]+=(i%columns+.5)*weight;
      centers[index][1]+=(Math.floor(i/columns)+.5)*weight;
      centers[index][2]+=weight;
    }
    for (let index = layers.length-1; index > 0; index--) {
      if (alpha[index][p+3] < 128) continue;
      owners[i] = index;
      break;
    }
  }
  return layers.map((layer, i) => {
    const [sumX,sumY,count]=centers[i];
    layer.center=count ? [sumX/(count*columns),sumY/(count*rows)] : [.5,.5];
    const depth = layerDepths(layer, owners, samples, columns, rows, i, layers.length);
    return makeMesh(depth, columns, rows, i === 0);
  });
}

export function createOrbitRenderer(canvas, fallback) {
  const gl = canvas.getContext('webgl', {alpha: false, antialias: true, preserveDrawingBuffer: true});
  if (!gl) {
    return {
      is3D: false,
      setScene(scene, layers) {
        this.layers = layers;
        prepareMeshes(scene, layers);
        fallback.replaceChildren(...layers.map(layer => layer.image));
      },
      draw(camera) {
        const {yaw,pitch,strength,zoom,lens=1,panX=0,panY=0}=camera;
        this.layers.forEach(layer => {
          layer.image.hidden = !layer.visible;
          const shift = (1 + layer.nearness*6) * strength;
          const [x,y,z]=layer.offset ?? zeroOffset;
          const parallax=.67+layer.nearness*.52;
          layer.image.style.transform = `translate(${yaw*shift+x*35-panX*35*parallax}%, ${pitch*shift-y*50+panY*50*parallax}%) scale(${zoom*lens + .075*strength + z*.24})`;
        });
      },
    };
  }
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const shader = gl.createProgram();
  gl.attachShader(shader, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(shader, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(shader);
  if (!gl.getProgramParameter(shader, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(shader));
  gl.useProgram(shader);
  gl.clearColor(.065, .065, .071, 1);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const attribute = gl.getAttribLocation(shader, 'surface');
  gl.enableVertexAttribArray(attribute);
  const uniforms = Object.fromEntries(['aspect','yaw','pitch','strength','zoom','lens','pan','layerBias','translation','pickId']
    .map(name => [name, gl.getUniformLocation(shader, name)]));
  const buffer = (target, data) => {
    const handle = gl.createBuffer();
    gl.bindBuffer(target, handle);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return handle;
  };
  let meshes = [];
  function draw({yaw,pitch,strength,zoom,lens=1,panX=0,panY=0}, picking=false) {
    if(picking) gl.disable(gl.BLEND);
    else gl.enable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(uniforms.yaw,yaw);
    gl.uniform1f(uniforms.pitch,pitch);
    gl.uniform1f(uniforms.strength,strength);
    gl.uniform1f(uniforms.zoom,zoom);
    gl.uniform1f(uniforms.lens,lens);
    gl.uniform2f(uniforms.pan,panX,panY);
    meshes.forEach((mesh,i)=>{
      if(!mesh.layer.visible) return;
      gl.uniform1f(uniforms.layerBias,i*.007);
      gl.uniform3fv(uniforms.translation,mesh.layer.offset ?? zeroOffset);
      gl.uniform1f(uniforms.pickId,picking ? i+1 : 0);
      gl.bindTexture(gl.TEXTURE_2D,mesh.texture);
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertices);
      gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);
      gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
    });
  }
  return {
    is3D: true,
    setScene(scene, layers) {
      for (const mesh of meshes) {
        gl.deleteBuffer(mesh.vertices);
        gl.deleteBuffer(mesh.indices);
        gl.deleteTexture(mesh.texture);
      }
      const {width, height} = scene.original;
      const scale = Math.min(1, 1500 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(uniforms.aspect, width / height);
      meshes = prepareMeshes(scene, layers).map(({vertices, indices}, i) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layers[i].image);
        return {
          texture, layer: layers[i], count: indices.length,
          vertices: buffer(gl.ARRAY_BUFFER, vertices), indices: buffer(gl.ELEMENT_ARRAY_BUFFER, indices),
        };
      });
    },
    draw,
    pick(u,v,camera) {
      if(u<0 || u>=1 || v<0 || v>=1) return -1;
      const pixel=new Uint8Array(4);
      draw(camera,true);
      gl.readPixels(Math.floor(u*canvas.width),canvas.height-1-Math.floor(v*canvas.height),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      draw(camera);
      const index=pixel[0]-1;
      return index<meshes.length ? index : -1;
    },
  };
}
