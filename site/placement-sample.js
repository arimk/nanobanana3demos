import {makeCanvas} from './assets.js';

function plate(ctx,x,y,w,h,r,fill){
  ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
}
function polygon(ctx,points,color){
  ctx.fillStyle=color;ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.fill();
}
function gray(z){
  const value=Math.round(z*255);
  return `rgb(${value},${value},${value})`;
}

export function placementSample(){
  const width=864,height=560,horizon=335;
  const original=makeCanvas(width,height),depth=makeCanvas(width,height);
  const c=original.getContext('2d'),d=depth.getContext('2d');
  const wall=c.createLinearGradient(0,0,width,height*.52);
  wall.addColorStop(0,'#e1d1af');wall.addColorStop(.46,'#c4b197');wall.addColorStop(1,'#877f77');
  c.fillStyle=wall;c.fillRect(0,0,width,horizon+4);
  d.fillStyle=gray(.94);d.fillRect(0,0,width,horizon+4);
  plate(c,68,48,252,238,3,'#554f49');
  plate(c,74,55,240,223,2,'#b9bca6');
  const outside=c.createLinearGradient(0,58,0,279);
  outside.addColorStop(0,'#b9d1c4');outside.addColorStop(.73,'#e2d9b6');outside.addColorStop(1,'#b5b39a');
  plate(c,80,61,228,212,1,outside);
  polygon(c,[[80,239],[126,194],[159,208],[211,178],[254,211],[309,195],[309,272],[80,272]],'#8f9b83');
  c.fillStyle='#665f51';c.fillRect(191,61,7,212);c.fillRect(80,158,229,6);
  plate(c,58,276,268,11,2,'#8c7c65');
  plate(c,0,horizon-11,width,12,0,'#a3947f');

  const floor=c.createLinearGradient(0,horizon,0,height);
  floor.addColorStop(0,'#8c725e');floor.addColorStop(.78,'#aa8d6d');floor.addColorStop(1,'#8a6c58');
  c.fillStyle=floor;c.fillRect(0,horizon,width,height-horizon);
  const floorDepth=d.createLinearGradient(0,horizon,0,height);
  floorDepth.addColorStop(0,gray(.93));floorDepth.addColorStop(1,gray(.22));
  d.fillStyle=floorDepth;d.fillRect(0,horizon,width,height-horizon);
  c.lineWidth=1;
  for(let i=-5;i<14;i++){
    c.strokeStyle=i%2 ? '#f0d7a327' : '#3a302a47';
    c.beginPath();c.moveTo(420+(i-4)*43,horizon);c.lineTo(420+(i-4)*164,height);c.stroke();
  }
  for(const y of [347,365,393,433,491]){
    c.strokeStyle='#5e4d4050';c.beginPath();c.moveTo(0,y);c.lineTo(width,y);c.stroke();
  }
  polygon(c,[[151,333],[341,333],[506,558],[119,558]],'#fff1ba22');
  polygon(c,[[75,341],[148,341],[197,530],[56,530]],'#fff2cc28');

  const couch=c.createLinearGradient(521,244,760,452);
  couch.addColorStop(0,'#7e825c');couch.addColorStop(.46,'#626747');couch.addColorStop(1,'#3f4937');
  c.save();
  c.shadowColor='#25211d7d';c.shadowBlur=23;c.shadowOffsetY=12;
  plate(c,515,279,313,126,21,couch);
  c.restore();
  plate(c,515,279,313,126,21,couch);plate(d,515,279,313,126,21,gray(.58));
  for(let i=0;i<3;i++){
    plate(c,562+i*73,292,69,76,15,'#737654');
    plate(d,562+i*73,292,69,76,15,gray(.57));
  }
  plate(c,530,350,291,66,15,'#525840');plate(d,530,350,291,66,15,gray(.51));
  plate(c,524,333,34,72,9,'#757958');plate(d,524,333,34,72,9,gray(.49));
  plate(c,789,334,32,72,9,'#595f45');plate(d,789,334,32,72,9,gray(.50));
  for(const x of [551,789]){
    plate(c,x,405,12,19,3,'#4a3729');plate(d,x,405,12,19,3,gray(.52));
  }
  const pixels=c.getImageData(0,0,width,height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,n=((((x*113+y*811)^(x*y*797))&127)/127-.5)*8;
    pixels.data[i]+=n;pixels.data[i+1]+=n;pixels.data[i+2]+=n;
  }
  c.putImageData(pixels,0,0);
  return {name:'North Loft',original,depth};
}
