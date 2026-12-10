import {buildProgram,screenVertex,setTexture,screenQuad} from './gpu.js';

export const $=id=>document.getElementById(id);
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));

export function pointIn(frame,event){
  const bounds=frame.getBoundingClientRect();
  return [clamp((event.clientX-bounds.left)/bounds.width),clamp((event.clientY-bounds.top)/bounds.height)];
}

export function showScene(scene,frame){
  const {width,height}=scene.original;
  frame.style.setProperty('--scene-ratio',`${width} / ${height}`);
  frame.style.setProperty('--scene-max',`${Math.min(1440,width/height*680)}px`);
  $('scene-name').textContent=scene.name;
  $('scene-size').textContent=`${width} × ${height}`;
}

export function viewTabs(onChange){
  const tabs=[...document.querySelectorAll('[data-view]')];
  function select(view){
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.view===view)));
    onChange(view);
  }
  tabs.forEach(tab=>tab.addEventListener('click',()=>select(tab.dataset.view)));
  return select;
}

export function rangeValues(formats,onChange){
  for(const [name,format] of Object.entries(formats)){
    const input=$(name);
    input.addEventListener('input',()=>{
      $(name+'-val').value=format(input.valueAsNumber);
      onChange();
    });
    $(name+'-val').value=format(input.valueAsNumber);
  }
}

export function savePng(canvas,filename,render){
  $('export').addEventListener('click',()=>{
    render();
    canvas.toBlob(blob=>{
      if(!blob) return;
      const url=URL.createObjectURL(blob);
      const link=Object.assign(document.createElement('a'),{href:url,download:filename});
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
    },'image/png');
  });
}

export function photoPass(canvas,fragment,sourceKeys,uniformNames){
  const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});
  if(!gl){
    const context=canvas.getContext('2d');
    return {
      enabled:false,
      setScene(scene){this.scene=scene;canvas.width=scene.original.width;canvas.height=scene.original.height;},
      plain(view){context.drawImage(view==='depth'?this.scene.depth:this.scene.original,0,0);},
    };
  }
  const program=buildProgram(gl,screenVertex,fragment);
  gl.useProgram(program);
  const quad=screenQuad(gl,program);
  const textures=sourceKeys.map(key=>gl.createTexture());
  sourceKeys.forEach((key,i)=>gl.uniform1i(gl.getUniformLocation(program,key),i));
  return {
    enabled:true,gl,program,quad,
    uniforms:Object.fromEntries(uniformNames.map(name=>[name,gl.getUniformLocation(program,name)])),
    setScene(scene){
      const size=Math.min(1,1080/Math.max(scene.original.width,scene.original.height));
      canvas.width=Math.max(1,Math.round(scene.original.width*size));
      canvas.height=Math.max(1,Math.round(scene.original.height*size));
      gl.viewport(0,0,canvas.width,canvas.height);
      sourceKeys.forEach((key,i)=>setTexture(gl,i,textures[i],scene[key]));
    },
  };
}
