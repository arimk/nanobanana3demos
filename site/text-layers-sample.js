import {makeCanvas} from './assets.js';

const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
const smooth=value=>value*value*(3-2*value);
const hash=(x,y)=>((Math.imul(x+971,374761393)^Math.imul(y+271,668265263))>>>0)%997/997;
function noise(x,y){
  const px=Math.floor(x),py=Math.floor(y),fx=smooth(x-px),fy=smooth(y-py);
  const a=hash(px,py)*(1-fx)+hash(px+1,py)*fx;
  const b=hash(px,py+1)*(1-fx)+hash(px+1,py+1)*fx;
  return a*(1-fy)+b*fy;
}

function ridge(width,height,profile,base,light,snow,seed){
  const canvas=makeCanvas(width,height);
  const ctx=canvas.getContext('2d');
  const view=ctx.createImageData(width,height);
  const tops=Float32Array.from({length:width},(_,x)=>{
    const u=x/(width-1)*(profile.length-1);
    const i=Math.min(profile.length-2,Math.floor(u));
    const a=profile[i],b=profile[i+1];
    const rough=(noise(x/33,seed)-.5)*.032+(noise(x/8,seed+7)-.5)*.013;
    return (a+(b-a)*(u-i)+rough)*height;
  });
  for(let x=0;x<width;x++){
    const top=tops[x];
    const slope=(tops[Math.min(width-1,x+5)]-tops[Math.max(0,x-5)])/10;
    for(let y=Math.max(0,Math.floor(top));y<height;y++){
      const d=(y-top)/height;
      const crag=noise(x/21+y/39, y/23+seed);
      const fine=noise(x/5-y/9, y/8+seed);
      const fold=.5+.5*Math.sin(.11*x+.078*y+crag*4.4);
      const sun=clamp(.24+slope*.37+crag*.33+fold*.16);
      const grain=(hash(x,y)-.5)*7;
      const snowLine=snow*clamp(1.05-d*19+crag*.65-fold*.26);
      const fog=clamp(d*1.9);
      const p=(y*width+x)*4;
      for(let k=0;k<3;k++){
        view.data[p+k]=base[k]+light[k]*(sun*.75+fine*.25)*(1-fog*.65)+[150,153,148][k]*snowLine+grain;
      }
      view.data[p+3]=255*clamp(y-top+.5);
    }
  }
  ctx.putImageData(view,0,0);
  return canvas;
}

function addPines(canvas){
  const ctx=canvas.getContext('2d');
  for(let i=0;i<38;i++){
    const x=(i/37)*canvas.width;
    const spread=noise(i*.5,20);
    const y=canvas.height*(.84+.083*spread- .065*(x/canvas.width));
    const size=10+25*hash(i,87)+.04*x;
    ctx.fillStyle=hash(i,13)>.55 ? '#152c2c' : '#1a3534';
    for(let tier=0;tier<3;tier++){
      const w=size*(.18+.1*tier);
      ctx.beginPath();
      ctx.moveTo(x,y-size+tier*size*.19);
      ctx.lineTo(x-w,y-size*(.38-tier*.145));
      ctx.lineTo(x+w,y-size*(.38-tier*.145));
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function textLayersSample(){
  const width=864,height=560;
  const sky=makeCanvas(width,height);
  const ctx=sky.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,height);
  gradient.addColorStop(0,'#274958');
  gradient.addColorStop(.58,'#85a8a0');
  gradient.addColorStop(.84,'#e1ba91');
  gradient.addColorStop(1,'#c7a17c');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,width,height);
  const sun=ctx.createRadialGradient(width*.70,height*.285,2,width*.70,height*.285,150);
  sun.addColorStop(0,'#ffe5aecc');
  sun.addColorStop(.42,'#eeb78056');
  sun.addColorStop(1,'#fee6ba00');
  ctx.fillStyle=sun;
  ctx.fillRect(0,0,width,height);
  const distant=ridge(width,height,[.56,.48,.51,.31,.40,.37,.51,.43,.48,.37,.49],
    [63,107,117],[58,72,78],.61,4);
  const north=ridge(width,height,[.65,.56,.61,.51,.58,.63,.64,.56,.45,.36,.46,.54,.49],
    [37,69,71],[36,55,49],.38,15);
  const pines=ridge(width,height,[.74,.65,.71,.75,.73,.75,.72,.73,.65,.60,.56,.59,.55],
    [21,44,43],[24,45,38],0,18);
  addPines(pines);
  const layers=[
    {name:'Sky',image:sky}, {name:'Distant peaks',image:distant},
    {name:'North ridge',image:north}, {name:'Pine ridge',image:pines},
  ];
  const original=makeCanvas(width,height);
  const composite=original.getContext('2d');
  for(const layer of layers) composite.drawImage(layer.image,0,0);
  return {name:'Alpine Dusk',original,layers};
}
