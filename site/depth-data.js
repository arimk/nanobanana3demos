import {makeCanvas} from './assets.js';

export function depthFromLayers(scene,distances){
  const {width,height}=scene.original;
  const map=makeCanvas(width,height),out=map.getContext('2d');
  const patch=makeCanvas(width,height),ctx=patch.getContext('2d');
  for(const [index,layer] of scene.layers.entries()){
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(layer.image,0,0);
    ctx.globalCompositeOperation='source-in';
    const base=distances[index];
    const gradient=ctx.createLinearGradient(0,0,0,height);
    for(const [stop,value] of [[0,base],[1,base-(index===0 ? 0 : .13)]]){
      const shade=Math.round(value*255);
      gradient.addColorStop(stop,`rgb(${shade},${shade},${shade})`);
    }
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,width,height);
    ctx.globalCompositeOperation='source-over';
    out.drawImage(patch,0,0);
  }
  return map;
}

export function depthSampler(map) {
  const {width,height}=map;
  const data=map.getContext('2d').getImageData(0,0,width,height).data;
  return (u,v)=>{
    const x=Math.max(0,Math.min(width-1,Math.floor(u*width)));
    const y=Math.max(0,Math.min(height-1,Math.floor(v*height)));
    const values=[];
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
      const row=Math.max(0,Math.min(height-1,y+dy));
      const column=Math.max(0,Math.min(width-1,x+dx));
      const i=(row*width+column)*4;
      values.push((data[i]+data[i+1]+data[i+2])/765);
    }
    return values.sort((a,b)=>a-b)[4];
  };
}
