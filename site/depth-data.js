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
