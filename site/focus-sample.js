import {makeCanvas} from './assets.js';

const shade=(ctx,x,y,r,center,edge)=>{
  const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,center);
  gradient.addColorStop(1,edge);
  return gradient;
};
function box(ctx,x,y,w,h,r,fill){
  ctx.fillStyle=fill;
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,r);
  ctx.fill();
}
function circle(ctx,x,y,r,fill){
  ctx.fillStyle=fill;
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fill();
}
function gradient(ctx,x,y,w,stops){
  const fill=ctx.createLinearGradient(x,y,x+w,y);
  stops.forEach(([stop,color])=>fill.addColorStop(stop,color));
  return fill;
}
const gray=depth=>`rgb(${Array(3).fill(Math.round(depth*255)).join(',')})`;

function lantern(ctx,depth,x,y,w,h,z,colors){
  const sx=x+w*.5, bottom=y+h;
  ctx.save();
  ctx.translate(sx,bottom+13);
  ctx.scale(1,.24);
  circle(ctx,0,0,w*.79,shade(ctx,0,0,w*.79,colors[2]+'70',colors[2]+'00'));
  ctx.restore();
  box(ctx,x,y,w,h,w*.14,gradient(ctx,x,y,w,[[0,'#1c2432'],[.11,colors[0]],[.44,colors[1]],[.83,colors[0]],[1,'#141a2b']]));
  box(depth,x,y,w,h,w*.14,gray(z));

  const gx=x+w*.15,gy=y+h*.17,gw=w*.70,gh=h*.615;
  box(ctx,gx,gy,gw,gh,w*.08,gradient(ctx,gx,gy,gw,[[0,'#151c2d'],[.2,colors[0]],[.49,colors[2]],[.82,colors[1]],[1,'#263047']]));
  ctx.save();
  ctx.beginPath();ctx.roundRect(gx,gy,gw,gh,w*.08);ctx.clip();
  ctx.fillStyle=shade(ctx,gx+gw*.50,gy+gh*.54,gh*.54,colors[3],colors[2]+'22');
  ctx.fillRect(gx,gy,gw,gh);
  for(let i=1;i<13;i++){
    ctx.fillStyle=i%2 ? '#06102532' : '#ffffff28';
    ctx.fillRect(gx+i*gw/13,gy,Math.max(1,w*.013),gh);
  }
  ctx.restore();
  for(const band of [.125,.80,.91]){
    box(ctx,x+w*.07,y+h*band,w*.86,Math.max(3,h*.024),3,gradient(ctx,x,y,w,[[0,'#392b3f'],[.46,colors[1]],[1,'#1b2435']]));
  }
  const cap=ctx.createLinearGradient(0,y-h*.055,0,y+h*.06);
  cap.addColorStop(0,colors[1]);cap.addColorStop(1,'#1a283a');
  box(ctx,x+w*.2,y-h*.055,w*.60,h*.085,w*.075,cap);
  box(depth,x+w*.2,y-h*.055,w*.60,h*.085,w*.075,gray(z));
}

export function focusSample(){
  const width=864,height=560;
  const original=makeCanvas(width,height),depth=makeCanvas(width,height);
  const c=original.getContext('2d'),d=depth.getContext('2d');
  const wall=c.createLinearGradient(0,0,width,height*.78);
  wall.addColorStop(0,'#251636');wall.addColorStop(.47,'#152c42');wall.addColorStop(1,'#3f2653');
  c.fillStyle=wall;c.fillRect(0,0,width,height);
  d.fillStyle=gray(.91);d.fillRect(0,0,width,height);
  for(let i=0;i<8;i++){
    const x=38+115*i;
    box(c,x,58,87,291,6,'#110e2a99');
    box(c,x+2,61,83,4,2,'#ac8cf76e');
    c.fillStyle='#594d7b4d';c.fillRect(x+12,63,2,271);
  }
  const bulbs=['#ffac72','#ef74cc','#69d9fe','#d8a8ff','#fff3ba'];
  for(let i=0;i<100;i++){
    const x=((i*197+139)%871),y=50+(i*83%306),color=bulbs[i%bulbs.length];
    const radius=1.2+(i*7%11)*.31;
    circle(c,x,y,8+radius*2.7,shade(c,x,y,8+radius*2.7,color+'69',color+'00'));
    circle(c,x,y,radius,color);
  }
  const floor=c.createLinearGradient(0,352,0,height);
  floor.addColorStop(0,'#1d2434');floor.addColorStop(1,'#241625');
  c.fillStyle=floor;c.fillRect(0,352,width,height-352);
  const map=d.createLinearGradient(0,352,0,height);
  map.addColorStop(0,gray(.80));map.addColorStop(1,gray(.16));
  d.fillStyle=map;d.fillRect(0,352,width,height-352);
  c.strokeStyle='#aa8bb02b';
  for(let y=362;y<height;y+=21+Math.round((y-362)/11)){
    c.beginPath();c.moveTo(0,y);c.lineTo(width,y);c.stroke();
  }
  lantern(c,d,612,219,120,164,.69,['#5c3157','#d494a7','#fa5aab','#ffc4eb']);
  lantern(c,d,385,176,145,260,.48,['#22546b','#8bdcd4','#45e1db','#d7fff1']);
  lantern(c,d,144,153,181,343,.22,['#6d403d','#e3a673','#ffae55','#fff0ad']);
  const grain=c.getImageData(0,0,width,height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    const n=((((x*193+y*751)^(x*y*419))&127)/127-.5)*8;
    grain.data[i]+=n;grain.data[i+1]+=n;grain.data[i+2]+=n;
  }
  c.putImageData(grain,0,0);
  return {name:'Signal Lights',original,depth,presets:[[.27,.55],[.53,.55],[.86,.24]]};
}
