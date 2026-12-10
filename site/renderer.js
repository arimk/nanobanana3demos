const vertex = `
attribute vec2 position;
varying vec2 uv;
void main(){
  uv = vec2(position.x * .5 + .5, .5 - position.y * .5);
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D colorMap, normals, depths, occlusionMask;
uniform vec3 lightPosition[4], lightColor[4];
uniform vec2 lightSettings[4];
uniform float aspect, ambient;
uniform int view;
float zAt(vec2 p) {
  return (1. - texture2D(depths, p).r) * .64 * (1. - texture2D(occlusionMask, p).a);
}
void main() {
  vec4 source = texture2D(colorMap, uv);
  vec3 n = texture2D(normals, uv).rgb;
  vec3 d = texture2D(depths, uv).rgb;
  if (view == 1) {gl_FragColor = source; return;}
  if (view == 2) {gl_FragColor = vec4(n, 1.); return;}
  if (view == 3) {gl_FragColor = vec4(d, 1.); return;}
  float mask = texture2D(occlusionMask, uv).a;
  vec3 normal = normalize(mix(vec3(1.-2.*n.r, 2.*n.g-1., 2.*n.b-1.) + vec3(0.,0.,.0001), vec3(0.,0.,1.), mask));
  vec3 point = vec3((uv.x-.5)*aspect, .5-uv.y, zAt(uv));
  vec3 base = pow(source.rgb, vec3(2.2));
  vec3 result = base * ambient;
  for (int i=0; i<4; i++) {
    if (lightSettings[i].x <= 0.) continue;
    vec3 delta = lightPosition[i] - point;
    float dist = max(length(delta), .001);
    vec3 direction = delta / dist;
    float lambert = max(0., dot(normal, direction));
    float specular = pow(max(0., dot(normal, normalize(direction + vec3(0.,0.,1.001)))), 23.)*.13;
    float attenuation = lightSettings[i].x / pow(1. + 2.8 * dist, lightSettings[i].y);
    float shadow = 1.;
    if (lambert > 0. && abs(delta.x) + abs(delta.y) > .035) {
      for (int j=1; j<=9; j++) {
        float t = float(j) / 10.;
        vec2 p = uv + vec2(delta.x / aspect, -delta.y) * t;
        float obstruction = zAt(p) - (point.z + delta.z * t);
        shadow = min(shadow, 1. - .82 * smoothstep(.026, .057, obstruction));
      }
    }
    result += (base * lambert + specular) * lightColor[i] * attenuation * shadow;
  }
  gl_FragColor = vec4(pow(clamp(result, 0., 1.), vec3(1./2.2)), source.a);
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', {preserveDrawingBuffer: true, premultipliedAlpha: false});
  if (!gl) {
    const ctx = canvas.getContext('2d');
    return {
      supported: false,
      setSize(width, height) { canvas.width = width; canvas.height = height; },
      setTextures(images) { this.images = images; },
      draw(view) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(this.images[view === 'normals' ? 1 : view === 'depth' ? 2 : 0], 0, 0, canvas.width, canvas.height);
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
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = Object.fromEntries(['aspect', 'ambient', 'view', 'lightPosition[0]', 'lightColor[0]', 'lightSettings[0]']
    .map(name => [name, gl.getUniformLocation(program, name)]));
  const textures = ['colorMap', 'normals', 'depths', 'occlusionMask'].map((name, i) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(program, name), i);
    return texture;
  });
  const uploaded = [];
  return {
    supported: true,
    setSize(width, height) {
      canvas.width = width; canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform1f(uniforms.aspect, width / height);
    },
    setTextures(images, force = false) {
      images.forEach((image, i) => {
        if (!force && uploaded[i] === image) return;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, textures[i]);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        uploaded[i] = image;
      });
    },
    draw(view, lights, ambient) {
      const positions = new Float32Array(12), colors = new Float32Array(12), settings = new Float32Array(8);
      lights.forEach((light, i) => {
        positions.set([(light.x-.5)*canvas.width/canvas.height, .5-light.y, light.height], i*3);
        colors.set(light.color.slice(1).match(/../g).map(hex => (parseInt(hex, 16) / 255) ** 1.45), i*3);
        settings.set([light.intensity, light.falloff], i*2);
      });
      gl.uniform3fv(uniforms['lightPosition[0]'], positions);
      gl.uniform3fv(uniforms['lightColor[0]'], colors);
      gl.uniform2fv(uniforms['lightSettings[0]'], settings);
      gl.uniform1f(uniforms.ambient, ambient);
      gl.uniform1i(uniforms.view, ['lit', 'original', 'normals', 'depth'].indexOf(view));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
