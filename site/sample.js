function image(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), {width, height});
  const context = canvas.getContext('2d');
  return {canvas, context, pixels: context.createImageData(width, height)};
}

export function sampleScene({completeLayers = false} = {}) {
  const width = 900, height = 580;
  const [original, normals, depth, backdrop, orb, ring, moon] = Array.from({length: 7}, () => image(width, height));
  const colors = [[55, 119, 108], [216, 104, 53], [203, 178, 126]];
  const put = (target, i, rgb) => target.pixels.data.set([...rgb, 255], i);
  const lit = (color, nx, ny, nz) => {
    const diffuse = Math.max(0, -.42 * nx + .55 * ny + .72 * nz);
    const specular = Math.max(0, -.22 * nx + .29 * ny + .93 * nz) ** 16;
    return color.map(channel => channel * (.48 + .69 * diffuse) + 35 * specular);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = (x - width / 2) / height, py = (height / 2 - y) / height;
      const i = (y * width + x) * 4;
      const grain = (((x * 391 + y * 655) ^ (x * y * 137)) & 127) / 127 - .5;
      const horizon = -.18;
      const floor = py < horizon;
      const fade = Math.max(0, 1 - .86 * Math.hypot((px + .14) * .9, py - .14));
      const groove = floor && Math.abs((py + .54 - .085 * px) * 9 % 1) < .008 ? .76 : 1;
      const bg = (floor ? [58, 65, 73] : [44, 53, 65]).map(c => c * (.57 + .53 * fade) * groove + grain * 3);
      put(backdrop, i, bg);
      let nearest = 0, rgb = bg, normal = floor ? [0, .78, .626] : [0, 0, 1];
      let z = floor ? .16 * (horizon - py) : 0;
      const ax = (px + .246) / .252, ay = (py + .025) / .267;
      const a = 1 - ax * ax - ay * ay;
      const bx = (px - .314) / .15, by = (py + .22) / .153;
      const b = 1 - bx * bx - by * by;
      const dx = px - .192, dy = py - .053;
      const rotX = .85 * dx + .527 * dy, rotY = -.527 * dx + .85 * dy;
      const u = rotX / .282, v = rotY / .162;
      const radius = Math.hypot(u, v);
      const tube = (radius - .75) / .233;
      const c = 1 - tube * tube;
      if (a > 0) {
        const nz = Math.sqrt(a);
        nearest = 1; z = .31 + .29 * nz; normal = [ax, ay * .945, nz];
      }
      if (b > 0 && nearest === 0) {
        const nz = Math.sqrt(b);
        nearest = 3; z = .28 + .24 * nz; normal = [bx, by * .98, nz];
      }
      if (c > 0 && (completeLayers || nearest === 0 || .43 + .21 * Math.sqrt(c) > z)) {
        const nx = tube * u / radius, ny = tube * v / radius;
        nearest = 2; z = .43 + .21 * Math.sqrt(c); normal = [.85 * nx - .527 * ny, .527 * nx + .85 * ny, Math.sqrt(c)];
      }
      if (nearest) {
        const ripple = nearest === 1 ? .97 + .038 * Math.sin((ax * .7 + ay * .37 + normal[2] * .53) * 76) : 1;
        rgb = colors[nearest - 1].map(color => color * ripple + grain * 4);
        if (completeLayers) rgb = lit(rgb, ...normal);
        else put([orb, ring, moon][nearest - 1], i, rgb);
      }
      if (completeLayers) {
        if (a > 0) {
          const ripple = .97 + .038 * Math.sin((ax * .7 + ay * .37 + Math.sqrt(a) * .53) * 76);
          put(orb, i, lit(colors[0].map(color => color * ripple + grain * 4), ax, ay * .945, Math.sqrt(a)));
        }
        if (c > 0) {
          const nx = tube * u / radius, ny = tube * v / radius;
          put(ring, i, lit(colors[1].map(color => color + grain * 4), .85*nx-.527*ny, .527*nx+.85*ny, Math.sqrt(c)));
        }
        if (b > 0) put(moon, i, lit(colors[2].map(color => color + grain * 4), bx, by * .98, Math.sqrt(b)));
      }
      put(original, i, rgb);
      put(normals, i, [(1 - normal[0]) * 127.5, (1 + normal[1]) * 127.5, (1 + normal[2]) * 127.5]);
      put(depth, i, Array(3).fill((1 - z) * 255));
    }
  }
  for (const asset of [original, normals, depth, backdrop, orb, ring, moon]) {
    asset.context.putImageData(asset.pixels, 0, 0);
  }
  return {
    name: 'Orbital Forms',
    original: original.canvas,
    normals: normals.canvas,
    depth: depth.canvas,
    layers: [
      {name: 'Backdrop', image: backdrop.canvas}, {name: 'Jade sphere', image: orb.canvas},
      ...(completeLayers ? [{name: 'Sand sphere', image: moon.canvas}, {name: 'Copper ring', image: ring.canvas}]
        : [{name: 'Copper ring', image: ring.canvas}, {name: 'Sand sphere', image: moon.canvas}]),
    ],
  };
}
