const color=hex=>hex.slice(1).match(/../g).map(value=>parseInt(value,16)/255);
const norm=([x,y,z])=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l];};
const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([ax,ay,az],[bx,by,bz])=>[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx];

function builder(){
  const data=[];
  const vert=(p,n,c)=>data.push(...p,...n,...c);
  const triangle=(a,b,c,tint)=>{
    const normal=norm(cross(subtract(b,a),subtract(c,a)));
    for(const point of [a,b,c]) vert(point,normal,tint);
  };
  return {
    finish:()=>new Float32Array(data),
    box(x,y,z,w,h,d,hex){
      const tint=color(hex);
      const points=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]
        .map(([u,v,t])=>[x+u*w/2,y+v*h/2,z+t*d/2]);
      for(const [a,b,c,d] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]]){
        triangle(points[a],points[b],points[c],tint);
        triangle(points[a],points[c],points[d],tint);
      }
    },
    cylinder(x,y,z,low,high,height,hex){
      const tint=color(hex);
      const slope=(low-high)/height;
      for(let i=0;i<24;i++){
        const a=i/24*Math.PI*2,b=(i+1)/24*Math.PI*2;
        const p=(angle,r,h)=>[x+Math.cos(angle)*r,y+h,z+Math.sin(angle)*r];
        const va=p(a,low,0),vb=p(b,low,0),vc=p(b,high,height),vd=p(a,high,height);
        const na=norm([Math.cos(a),slope,Math.sin(a)]),nb=norm([Math.cos(b),slope,Math.sin(b)]);
        [[va,na],[vb,nb],[vc,nb],[va,na],[vc,nb],[vd,na]].forEach(([v,n])=>vert(v,n,tint));
        for(const v of [[x,y+height,z],vd,vc]) vert(v,[0,1,0],tint);
        for(const v of [[x,y,z],vb,va]) vert(v,[0,-1,0],tint);
      }
    },
    leaf(x,y,z,w,h,d,turn,hex){
      const tint=color(hex),cs=Math.cos(turn),sn=Math.sin(turn);
      const point=(u,v)=>{
        const az=u*Math.PI*2,polar=v*Math.PI;
        const local=[Math.sin(polar)*Math.cos(az),Math.cos(polar),Math.sin(polar)*Math.sin(az)];
        const [a,b,c]=local;
        return [[x+a*w*cs-b*h*sn,y+a*w*sn+b*h*cs,z+c*d],norm([a/w*cs-b/h*sn,a/w*sn+b/h*cs,c/d])];
      };
      for(let j=0;j<8;j++)for(let i=0;i<12;i++){
        const a=point(i/12,j/8),b=point((i+1)/12,j/8),c=point((i+1)/12,(j+1)/8),d=point(i/12,(j+1)/8);
        for(const [p,n] of [a,b,c,a,c,d]) vert(p,n,tint);
      }
    },
  };
}

function chair(){
  const mesh=builder();
  for(const x of [-.24,.24]) for(const z of [-.20,.20]){
    mesh.box(x,.25,z,.069,.5,.069,'#9b633d');
  }
  mesh.box(0,.52,0,.60,.12,.57,'#996242');
  mesh.box(0,.61,.018,.57,.11,.52,'#d39063');
  for(const x of [-.24,.24]) mesh.box(x,.79,-.245,.071,.58,.073,'#9b633d');
  mesh.box(0,1.005,-.245,.56,.25,.107,'#c68257');
  mesh.box(0,.92,-.183,.47,.09,.04,'#dca478');
  return mesh.finish();
}
function table(){
  const mesh=builder();
  mesh.cylinder(0,0,0,.29,.26,.075,'#424d4d');
  mesh.cylinder(0,.07,0,.12,.132,.57,'#617c75');
  mesh.cylinder(0,.61,0,.337,.35,.095,'#8fae9a');
  mesh.cylinder(0,.703,0,.347,.34,.026,'#aec7a9');
  return mesh.finish();
}
function planter(){
  const mesh=builder();
  mesh.cylinder(0,0,0,.205,.28,.46,'#b56345');
  mesh.cylinder(0,.43,0,.292,.29,.072,'#d68462');
  mesh.cylinder(0,.499,0,.24,.24,.014,'#574033');
  mesh.cylinder(0,.49,0,.027,.018,.48,'#618642');
  const leaves=[
    [-.16,.83,.03,.13,.29,.055,.78,'#5b954f'],[.16,.95,-.11,.115,.30,.055,-.76,'#719e52'],
    [-.02,1.04,-.045,.10,.26,.053,.17,'#50854b'],[.21,.68,.09,.09,.24,.063,-1.05,'#689c49'],
    [-.20,.70,-.06,.09,.20,.061,1.05,'#477b48'],
  ];
  for(const leaf of leaves) mesh.leaf(...leaf);
  return mesh.finish();
}
function lamp(){
  const mesh=builder();
  mesh.cylinder(0,0,0,.23,.22,.07,'#526071');
  mesh.cylinder(0,.063,0,.037,.034,1.13,'#687686');
  mesh.cylinder(0,1.13,0,.283,.145,.32,'#d1a96b');
  mesh.cylinder(0,1.122,0,.251,.251,.015,'#f4cb83');
  mesh.cylinder(0,1.44,0,.048,.045,.045,'#7c735e');
  return mesh.finish();
}
export const furniture=[
  {id:'chair',name:'Chair',mesh:chair(),shadow:.40},
  {id:'table',name:'Side table',mesh:table(),shadow:.42},
  {id:'plant',name:'Planter',mesh:planter(),shadow:.44},
  {id:'lamp',name:'Floor lamp',mesh:lamp(),shadow:.36},
];
