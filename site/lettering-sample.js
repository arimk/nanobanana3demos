import {makeCanvas} from './assets.js';

const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const mix = (a,b,t) => a+(b-a)*t;
const highlight = (n, center, width) => Math.exp(-(((n-center)/width)**2));

export function letteringSample() {
  const width = 864, height = 560;
  const [original, normals, mask] = Array.from({length: 3}, () => makeCanvas(width,height));
  const images = [original,normals,mask].map(canvas => {
    const ctx = canvas.getContext('2d');
    return [ctx,ctx.createImageData(width,height)];
  });
  const [, rgb] = images[0], [, angles] = images[1], [, alpha] = images[2];
  const cy = height*.54, cx = width*.50, halfWidth = 131, top = 108, foot = 477;
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const i=(y*width+x)*4;
      const grain=(((x*703+y*317)^(x*y*193))&127)/127-.5;
      const glow=highlight(x,width*.37,380)*highlight(y,190,360);
      const shadow=highlight(x,cx+33,171)*highlight(y,foot+1,22);
      const bg=[34,48,57].map((c,k)=>(c+[25,38,44][k]*glow)*(1-.68*shadow)+grain*3);
      let color=bg, nx=0, ny=0, nz=1, eligible=false;
      const inset= 13*highlight(y,top,29)+8*highlight(y,foot,19);
      const rx=halfWidth-inset;
      const u=(x-cx)/rx;
      if (Math.abs(u)<1 && y>=top && y<=foot) {
        nx=u;
        nz=Math.sqrt(1-u*u);
        ny=y<top+32 ? (top+32-y)/91 : y>foot-18 ? (foot-18-y)/55 : 0;
        const light=.37 + .57*Math.max(0,-.43*nx+.83*nz);
        const bands=highlight(u,-.50,.19)*.36 + highlight(u,.34,.105)*.16 + highlight(u,.83,.09)*.15;
        const palette=[mix(227,252,clamp((cy-y+160)/300)),mix(86,116,clamp((cy-y+120)/290)),mix(46,45,clamp((cy-y+120)/290))];
        color=palette.map((channel,k)=>channel*light+bands*[153,177,177][k]+grain*5);
        if (y<top+7 || y>foot-8) color=color.map((_,k)=>[160,180,185][k]*(light+bands*.54)+grain*11);
        else eligible=true;
        const strip=y>407 && y<409 || y>426 && y<428;
        if (strip) color=color.map((channel,k)=>mix(channel,[248,171,105][k]*light,.44));
      }
      const topCircle=(x-cx)**2/115**2+(y-top)**2/22**2;
      if (topCircle<1) {
        const rim=topCircle>.87;
        const brim=.7 + .28*highlight(x,cx-37,60) + .09*highlight(y,top-12,9);
        const tab=(x-cx+6)**2/30**2+(y-top-3)**2/7**2<1;
        const hole=(x-cx+26)**2/13**2+(y-top)**2/5**2<1;
        const tongue=(x-cx+19)**2/6**2+(y-top)**2/3**2<1;
        color = (hole ? tongue ? [196,208,206] : [46,57,60] : rim ? [223,230,228] : tab ? [216,223,218] : [143,162,165])
          .map(c=>c*brim+grain*10);
        eligible=false;
      }
      rgb.data.set([...color,255],i);
      angles.data.set([127.5*(1-nx),127.5*(1+ny),127.5*(1+nz),255],i);
      if (eligible) alpha.data.set([255,255,255,255],i);
    }
  }
  for(const [ctx,data] of images) ctx.putImageData(data,0,0);
  return {name:'Sunset Soda',original,normals,layers:[{name:'Soda can',image:mask}]};
}
