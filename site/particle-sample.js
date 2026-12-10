import {makeCanvas} from './assets.js';
import {depthFromLayers} from './depth-data.js';

function poly(ctx,points,color){
  ctx.fillStyle=color;
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.fill();
}
function crystal(width,height,cx,cy,scale,c){
  const image=makeCanvas(width,height),ctx=image.getContext('2d');
  ctx.translate(cx,cy);ctx.scale(scale,scale);
  const a=[0,-174],b=[122,-63],d=[98,111],e=[-21,170],f=[-132,66],g=[-103,-73],h=[17,3];
  poly(ctx,[a,b,h,g],c[0]);poly(ctx,[a,g,h],c[1]);
  poly(ctx,[g,h,e,f],c[2]);poly(ctx,[b,d,h],c[3]);
  poly(ctx,[h,d,e],c[4]);poly(ctx,[a,h,b],c[5]);
  ctx.strokeStyle='#ffffff38';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...h);ctx.lineTo(...e);ctx.moveTo(...g);ctx.lineTo(...h);ctx.lineTo(...d);ctx.stroke();
  return image;
}

export function particleSample(){
  const width=864,height=560;
  const background=makeCanvas(width,height),ctx=background.getContext('2d');
  const fill=ctx.createRadialGradient(width*.54,height*.39,18,width*.54,height*.39,520);
  fill.addColorStop(0,'#38334d');fill.addColorStop(.55,'#252137');fill.addColorStop(1,'#141423');
  ctx.fillStyle=fill;ctx.fillRect(0,0,width,height);
  const ground=ctx.createLinearGradient(0,height*.68,0,height);
  ground.addColorStop(0,'#27213900');ground.addColorStop(1,'#110f1ce3');
  ctx.fillStyle=ground;ctx.fillRect(0,height*.68,width,height*.32);
  ctx.strokeStyle='#7d6a9c22';ctx.lineWidth=1;
  for(let i=0;i<5;i++){
    ctx.beginPath();ctx.ellipse(width*.50,height*.83,128+i*64,16+i*13,0,0,Math.PI*2);ctx.stroke();
  }
  const original=makeCanvas(width,height),out=original.getContext('2d');
  const layers=[
    {name:'Backdrop',image:background},
    {name:'Amber crystal',image:crystal(width,height,612,224,.66,['#e7af65','#ffd889','#ad6449','#d28748','#7d4d55','#ffbc69'])},
    {name:'Jade crystal',image:crystal(width,height,280,283,.86,['#65cbbf','#aef0c9','#389583','#4ba6a2','#285d68','#64d8bc'])},
    {name:'Orchid crystal',image:crystal(width,height,449,316,1.02,['#c074b0','#eda6d5','#9a5089','#b4689f','#633b74','#dc83bc'])},
  ];
  for(const layer of layers) out.drawImage(layer.image,0,0);
  const scene={name:'Crystal Study',original,layers};
  return {...scene,depth:depthFromLayers(scene,[.96,.68,.48,.29])};
}
