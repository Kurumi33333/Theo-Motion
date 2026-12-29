function arrow(x,y,X,Y,col=aqua,width=3){line(x,y,X,Y,col,width);const a=Math.atan2(Y-y,X-x);poly([[X,Y],[X-13*Math.cos(a-.52),Y-13*Math.sin(a-.52)],[X-13*Math.cos(a+.52),Y-13*Math.sin(a+.52)]],col)}
function grid(x,y,w,h,nx,ny,col=TOKENS.colors.lineDepth){for(let i=0;i<=nx;i++)line(x+i*w/nx,y,x+i*w/nx,y+h,col,.7);for(let j=0;j<=ny;j++)line(x,y+j*h/ny,x+w,y+j*h/ny,col,.7)}
function swatches(colors,x,y,w,h,gap=8){colors.forEach((col,i)=>rect(x+i*(w+gap),y,w,h,col))}
function chapterAt(t){return Math.max(0,Math.min(JOB.chapters.length-1,T.findIndex((v,i)=>i<T.length-1&&t>=v&&t<T[i+1])))}
function background(t){const mode=brandBackgroundMode(JOB);brandBackground(t,mode,chapterAt(t),JOB.chapters.map(ch=>ch.wave));if(mode!=='ocean')alpha(0.48,()=>rect(0,0,W,H,TOKENS.colors.stage))}
// Continuous object track. A whole track belongs to one persistent visual object, not to pages.
function track(t,keys){if(t<=keys[0].t)return keys[0].v.slice();for(let i=1;i<keys.length;i++){if(t<=keys[i].t){let a=keys[i-1],b=keys[i],u=ease((t-a.t)/(b.t-a.t));return a.v.map((x,k)=>mix(x,b.v[k],u))}}return keys[keys.length-1].v.slice()}
// Cubic Bezier path with explicit control points; no added independent sin offset.
function pathPoint(p0,p1,p2,p3,u){u=clamp(u);let v=1-u;return p0.map((x,k)=>v*v*v*x+3*v*v*u*p1[k]+3*v*u*u*p2[k]+u*u*u*p3[k])}
function limitedSpring(t){const s=TOKENS.motion.spring;return springResponse(Math.max(0,t),s.stiffness,s.damping,s.mass)} // icon/local feedback follows tokens.motion.spring
// Pure directional dot-matrix wave field (rounded matte bed, borderless solid dots,
// continuous fBM organic drift, seeded determinism, zero glow blobs / outer rings / rotation / radial ripples).
function dotWave(x,y,w,h,t,{cols=30,rows=39,radius=24,seed=4217,mode='auto',bgAlpha=0.58,pad=20,sparkle=true,sweep=-1}={}){
 const parseRgb=str=>{const s=String(str||'').trim();if(s.charAt(0)==='#'){const hex=s.slice(1);if(hex.length===6)return [parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16)]}const m=s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);return m?[+m[1],+m[2],+m[3]]:[66,232,255]};
 const lerpRgb=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
 const smooth=(e0,e1,v)=>{const u=clamp((v-e0)/(e1-e0));return u*u*(3-2*u)};
 const hash1=i=>{const n=Math.sin(i*127.1+31.7+seed*0.13)*43758.5453123;return n-Math.floor(n)};
 const noise1=v=>{const i=Math.floor(v),f=v-i,u=f*f*(3-2*f);return mix(hash1(i),hash1(i+1),u)};
 const fbm1=v=>noise1(v)*0.62+noise1(v*2.07+13.4)*0.26+noise1(v*4.19+29.1)*0.12;
 const hash2=(ix,iy)=>{const n=Math.sin(ix*127.1+iy*311.7+seed*0.07)*43758.5453123;return n-Math.floor(n)};
 const noise2=(px,py)=>{const ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);return mix(mix(hash2(ix,iy),hash2(ix+1,iy),ux),mix(hash2(ix,iy+1),hash2(ix+1,iy+1),ux),uy)};
 const fbm2=(px,py)=>noise2(px,py)*0.58+noise2(px*2.02,py*2.02)*0.28+noise2(px*4.08,py*4.08)*0.14;
 const rrPath=(rx,ry,rw,rh,r)=>{const k=Math.min(r,rw*0.5,rh*0.5);c.beginPath();c.moveTo(rx+k,ry);c.arcTo(rx+rw,ry,rx+rw,ry+rh,k);c.arcTo(rx+rw,ry+rh,rx,ry+rh,k);c.arcTo(rx,ry+rh,rx,ry,k);c.arcTo(rx,ry,rx+rw,ry,k);c.closePath()};
 const fillStar=(sx,sy,outerR,col)=>{const inner=outerR*0.28;c.beginPath();c.moveTo(sx,sy-outerR);c.quadraticCurveTo(sx+inner*0.5,sy-inner*0.5,sx+outerR,sy);c.quadraticCurveTo(sx+inner*0.5,sy+inner*0.5,sx,sy+outerR);c.quadraticCurveTo(sx-inner*0.5,sy+inner*0.5,sx-outerR,sy);c.quadraticCurveTo(sx-inner*0.5,sy-inner*0.5,sx,sy-outerR);c.closePath();c.fillStyle=col;c.fill()};
 const pal={
  trough:parseRgb(TOKENS.colors.cobaltStrong||TOKENS.colors.blue),
  mid:parseRgb(TOKENS.colors.oceanMid||TOKENS.colors.blue),
  accentA:parseRgb(TOKENS.colors.aqua),
  accentB:parseRgb(TOKENS.colors.edgeBlue||TOKENS.colors.surface),
  star:parseRgb(TOKENS.colors.paper),
  bed:parseRgb(TOKENS.colors.ink)
 };
 const sBase=seed*0.017;
 const baseAngle=(hash1(1)*Math.PI*2);
 const counterOffset=Math.PI*(0.35+hash1(2)*0.50);
 const flowAngle=baseAngle+(fbm1(sBase+11+t*0.14)-0.5)*1.95;
 const flowCos=Math.cos(flowAngle),flowSin=Math.sin(flowAngle);
 const counterAngle=flowAngle+counterOffset+(fbm1(sBase+37+t*0.11)-0.5)*1.25;
 const counterCos=Math.cos(counterAngle),counterSin=Math.sin(counterAngle);
 const liveFreq1=(0.95+hash1(3)*0.45)*(0.82+0.38*fbm1(sBase+53+t*0.17));
 const liveFreq2=(0.75+hash1(4)*0.45)*(0.80+0.42*fbm1(sBase+71+t*0.15));
 const liveWarp=(1.05+hash1(5)*0.45)*(0.78+0.48*fbm1(sBase+89+t*0.16));
 const liveMix=mode==='diagonal'?0.18:mode==='interference'?0.48:(0.16+0.36*fbm1(sBase+107+t*0.19));
 const driftX=t*(0.28+hash1(6)*0.22)*(hash1(7)>0.5?1:-1)+0.16*(fbm1(sBase+131+t*0.21)-0.5);
 const driftY=t*(0.24+hash1(8)*0.20)*(hash1(9)>0.5?1:-1)+0.16*(fbm1(sBase+149+t*0.18)-0.5);
 const phase1=t*(0.46+hash1(10)*0.20)+0.35*(fbm1(sBase+167+t*0.24)-0.5);
 const phase2=t*(0.26+hash1(11)*0.18)+0.35*(fbm1(sBase+191+t*0.19)-0.5);
 const chromaBias=(fbm1(sBase+211+t*0.22)-0.5)*0.40;
 const spX=cols>1?(w-pad*2)/(cols-1):0,spY=rows>1?(h-pad*2)/(rows-1):0;
 const hasSweep=sweep>=0;
 c.save();
 rrPath(x,y,w,h,radius);c.clip();
 if(bgAlpha>0.005){
  c.fillStyle='rgba('+Math.round(pal.bed[0]*0.42)+','+Math.round(pal.bed[1]*0.42)+','+Math.round(pal.bed[2]*0.42)+','+clamp(bgAlpha).toFixed(3)+')';
  c.fillRect(x,y,w,h);
 }
 for(let gy=0;gy<rows;gy++){
  const uY=rows>1?gy/(rows-1):0.5,cy=uY-0.5,nyEdge=Math.abs(cy)*2;
  for(let gx=0;gx<cols;gx++){
   const uX=cols>1?gx/(cols-1):0.5,cx=uX-0.5,nxEdge=Math.abs(cx)*2;
   const sqDist=Math.pow(Math.pow(nxEdge,4.2)+Math.pow(nyEdge,4.2),1/4.2);
   const edgeVig=1-0.62*smooth(0.68,1.06,sqDist);
   let dotFade=1;
   if(hasSweep){
    const diag=uY+Math.sin(uX*Math.PI*2.1-t*3.4)*0.045;
    const behind=sweep*1.12-diag;
    if(behind>0.16)continue;
    if(behind>0)dotFade=clamp(1-behind/0.16);
   }
   const nx=sBase+uX*2.4-driftX,ny=sBase+uY*3.0-driftY;
   const qx=fbm2(nx,ny),qy=fbm2(nx+4.3,ny+1.9);
   const cloud=fbm2(nx+qx*liveWarp,ny+qy*liveWarp);
   const ridgeMod=0.66+0.54*fbm2(nx*0.72+17.3,ny*0.72-9.4+t*0.22);
   const silkBend=(qx-0.5)*0.30+Math.sin((cx*-flowSin+cy*flowCos)*Math.PI*1.6+qy*2.2)*0.10;
   const p1=(cx*flowCos+cy*flowSin)*liveFreq1-phase1+silkBend;
   const p2=(cx*counterCos+cy*counterSin)*liveFreq2-phase2+(qy-0.5)*0.28;
   const w1=0.5+0.5*Math.sin(p1*Math.PI*2),w2=0.5+0.5*Math.sin(p2*Math.PI*2);
   const crest=Math.pow(mix(w1,w1*0.56+w2*0.44,liveMix),2.15)*ridgeMod;
   const dotSeed=hash2(gx,gy);
   const twinkle=0.5+0.5*Math.sin(t*(2.2+dotSeed*3.0)+dotSeed*23+qx*2.4);
   const energy=smooth(0.20,0.94,cloud*0.46+crest*0.58+twinkle*0.08);
   const lift=Math.pow(energy,1.45);
   const chroma=clamp(0.16+qy*0.68+chromaBias);
   const push=(lift-0.25)*4.2;
   const dx=x+pad+gx*spX+flowCos*push+(qx-0.5)*1.8;
   const dy=y+pad+gy*spY+flowSin*push+(qy-0.5)*2.0;
   const rad=0.68+lift*2.32;
   const a=clamp((0.12+Math.pow(energy,1.24)*0.88)*edgeVig*dotFade);
   if(a<=0.025)continue;
   let rgb;
   if(energy<0.34)rgb=lerpRgb(pal.trough,pal.mid,energy/0.34);
   else if(energy<0.74)rgb=lerpRgb(pal.mid,lerpRgb(pal.accentA,pal.accentB,chroma),smooth(0,1,(energy-0.34)/0.40));
   else rgb=lerpRgb(lerpRgb(pal.accentA,pal.accentB,chroma*0.65),pal.star,smooth(0,1,(energy-0.74)/0.26));
   const col='rgba('+Math.round(rgb[0])+','+Math.round(rgb[1])+','+Math.round(rgb[2])+','+a.toFixed(3)+')';
   if(sparkle&&energy>0.91&&twinkle>0.82){
    const spk=((energy-0.91)/0.09)*((twinkle-0.82)/0.18);
    fillStar(dx,dy,rad*(1.45+spk*0.85),col);
   }else{
    c.beginPath();c.arc(dx,dy,rad,0,Math.PI*2);c.fillStyle=col;c.fill();
   }
  }
 }
 c.restore();
}
// promptInput owns a self-built palette (the page brand tokens do not carry these hues):
// keep every literal inside this block; the rest of runtime/components.js stays token-only.
const PROMPT_INPUT_PALETTE = Object.freeze({
  shell:'#050507', chip:'#121216', arrow:'#080B2E', letter:'#EAF7FF',
  sparkBlue:'#3186FE', geminiBlue:'#4285F4', deepBlue:'#1D6DF2', cyan:'#42E8FF',
  green:'#34A853', yellow:'#FBBC04', red:'#EA4335',
  dirt:['#3B3128','#504032','#69523D','#85674A'],
  flareRed:'rgba(252,64,54,0.96)', blueFade:'rgba(49,134,254,0)', flareOrange:'rgba(255,118,46,0.72)',
  flareYellow:'rgba(255,202,8,0.96)', flareGreen:'rgba(98,212,76,0.72)', flareGreenDeep:'rgba(36,188,94,0.94)',
  bloomCore:'rgba(66,150,255,0.44)', bloomMid:'rgba(66,232,255,0.18)', bloomEdge:'rgba(36,91,207,0)',
  shellShadow:'rgba(66,133,244,0.34)', orbShadow:'rgba(66,155,255,0.68)', hairline:'rgba(255,255,255,0.16)',
  caretShadow:'rgba(66,232,255,0.65)', sendShadow:'rgba(66,133,244,0.72)',
  idleFill:'rgba(234,247,255,0.14)', idleStroke:'rgba(234,247,255,0.56)'
});
// Morphing Gemini-style prompt input bar:
// pure-black obsidian surface, continuous circle -> iOS squircle capsule morph,
// bottom-anchored upward growth, blue-dominant 4-color sparkle & rim bloom,
// underdamped spring overshoot via tokens.motion.promptSpring and the shared springResponse().
function solid3d(kind,cx,cy,radius,rxDeg,ryDeg,rzDeg,lit=1,m=null){
 /* Reference-work 3D icons (drawDie3D / drawCube3D / drawTileStack3D / drawNormalCrystal3D) as one shared component.
    Faces are lit in three hard brand-colour tiers; deconstruction = whole blocks split apart and linked (spread), never shattered faces.
    m={t,start,end,from:[dx,dy]} adds the built-in entrance (tumble + two-hop bounce, spring spread, lock pop, idle breath) and exit (extra rotation, slide back, blocks fly apart). */
 if(m&&m.t!=null){const tt=m.t,s0=m.start,e0=m.end,fr=m.from||[-68,0],outp=S(tt,e0-.3,e0),u=clamp((tt-s0)/.6),ro=out(u),a=out((tt-s0)/.18)*(1-outp);
  if(a<=.005)return;
  const hop=u<1?(u<.58?Math.sin(u/.58*Math.PI)*.9*radius:Math.sin((u-.58)/.42*Math.PI)*.3*radius):0,lk=tt-s0-.6,pop=lk>=0?1+.1*(1-clamp(limitedSpring(lk))):1,br=lk>=0?Math.sin(lk*4.5)*3:0,spread=mix(.2,1,Math.min(1.08,Math.max(0,limitedSpring(tt-s0))))+.45*outp;
  alpha(a,()=>solid3d(kind,cx+mix(fr[0],0,ro)+fr[0]*.5*outp,cy+mix(fr[1],0,ro)+fr[1]*.5*outp-hop+Math.sin(tt*2.6)*3,radius*pop,rxDeg+mix(-300,0,ro)+br+75*outp,ryDeg+mix(-420,0,ro)+br*.8-110*outp,rzDeg+mix(-150,0,ro)-45*outp,kind==='crystal'?lit*S(tt,s0+.3,s0+1):lit,{spread}));return}
 const C=TOKENS.colors,spread=m&&m.spread!=null?m.spread:1;
 const PAL={core:[C.aqua,C.oceanMid,C.cobaltStrong],part:[C.oceanMid,C.blue,C.cobaltStrong],base:[C.blue,C.cobaltStrong,C.ink],dark:[C.cobaltStrong,C.ink,C.ink]};
 const EDGE={core:[C.paper,2.8],part:[C.aqua,2],base:[C.paper,2.2],dim:[C.dim,1.8]};
 /* parts are convex: {v:[[x,y,z]...],f:[[i,j,k,...]...],cen?}; faces are oriented outward from the part centre */
 const box=(x,y,z,sx,sy,sz,rz=0)=>{const co=Math.cos(rz),si=Math.sin(rz),v=[];for(const dz of[-1,1])for(const dy of[-1,1])for(const dx of[-1,1]){const px=dx*sx,py=dy*sy;v.push([x+px*co-py*si,y+px*si+py*co,z+dz*sz])}return {v,f:[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]]}};
 const frustum=(n,r0,r1,y0,y1,x=0,z=0)=>{const v=[],f=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2;v.push([x+Math.cos(a)*r0,y0,z+Math.sin(a)*r0])}for(let i=0;i<n;i++){const a=i/n*Math.PI*2;v.push([x+Math.cos(a)*r1,y1,z+Math.sin(a)*r1])}for(let i=0;i<n;i++)f.push([i,(i+1)%n,n+(i+1)%n,n+i]);f.push(Array.from({length:n},(_,i)=>i));if(r1>0)f.push(Array.from({length:n},(_,i)=>n+i));return {v,f}};
 const icoHalves=()=>{const t=(1+Math.sqrt(5))/2,v0=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]],f0=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]],mid=new Map(),nv=v0.map(q=>{const l=Math.hypot(...q);return q.map(c=>c/l)}),get=(i,j)=>{const k=i<j?i+'_'+j:j+'_'+i;if(!mid.has(k)){const q=[0,1,2].map(c=>(nv[i][c]+nv[j][c])/2),l=Math.hypot(...q);nv.push(q.map(c=>c/l));mid.set(k,nv.length-1)}return mid.get(k)},up=[],dn=[];for(const[a,b,c]of f0){const ab=get(a,b),bc=get(b,c),ca=get(c,a);for(const f of[[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]])((nv[f[0]][1]+nv[f[1]][1]+nv[f[2]][1])<0?up:dn).push(f)}return [{v:nv,f:up,cen:[0,0,0]},{v:nv,f:dn,cen:[0,0,0]}]};
 const head=()=>{const q=frustum(4,.78,0,-.15,1.1),co=0,si=-1;return {v:q.v.map(p=>[p[0]*co-p[1]*si,p[0]*si+p[1]*co,p[2]]),f:q.f}};
 const P=(p,pal,ed,off=[0,0,0],o={})=>({p,pal,ed,off,...o});
 const KINDS={
  crystal:()=>({pc:[P(frustum(4,1,0,0,-1.22),'core','core',[0,-.18,0]),P(frustum(4,1,0,0,1.22),'part','part',[0,.18,0])],lk:[[0,1]]}),
  cube:()=>({pc:[P(box(0,0,0,1,1,1),'core','core',[0,0,0],{hero:1})],lk:[]}),
  die:()=>({pc:[P(box(0,0,0,1,1,1),'base','base',[0,0,0],{hero:1,pips:true})],lk:[]}),
  core:()=>({pc:[P(box(0,0,0,.62,.62,.62),'core','core'),P(box(0,0,0,.28,.28,.28),'part','part',[-1.3,-1.15,0]),P(box(0,0,0,.28,.28,.28),'part','part',[1.35,-1.05,0]),P(box(0,0,0,.28,.28,.28),'part','part',[1.25,1.2,0])],lk:[[0,1],[0,2],[0,3]]}),
  stack:()=>({pc:[P(box(0,0,0,1.05,.17,1.05),'base','dim',[0,.78,0]),P(box(0,0,0,.9,.17,.9),'part','base',[0,0,0]),P(box(0,0,0,.72,.17,.72),'core','part',[0,-.78,0])],lk:[]}),
  pyramid:()=>({pc:[P(frustum(4,1.3,1,.95,.35),'base','base',[0,.3,0]),P(frustum(4,.95,.62,.3,-.3),'part','part',[0,0,0]),P(frustum(4,.55,0,-.35,-1.1),'core','core',[0,-.3,0])],lk:[]}),
  cylinder:()=>({pc:[P(frustum(14,.95,.95,.25,.85),'base','base',[0,.35,0]),P(frustum(14,.95,.95,-.3,.3),'part','part',[0,0,0]),P(frustum(14,.95,.95,-.85,-.25),'core','core',[0,-.35,0])],lk:[]}),
  sphere:()=>{const h=icoHalves();return {pc:[P(h[0],'core','core',[0,-.24,0]),P(h[1],'part','part',[0,.24,0])],lk:[[0,1]]}},
  ring:()=>({pc:Array.from({length:8},(_,i)=>{const a=i/8*Math.PI*2,r=1.1;return P(box(Math.cos(a)*r,Math.sin(a)*r,0,.36,.2,.26,a+Math.PI/2),i%2?'base':'part',i%2?'base':'part',[Math.cos(a)*.22,Math.sin(a)*.22,0])}),lk:Array.from({length:8},(_,i)=>[i,(i+1)%8])}),
  arrow:()=>({pc:[P(box(-.55,0,0,.8,.24,.24),'base','base',[-.3,0,0]),P(head(),'core','core',[.34,0,0])],lk:[[0,1]]}),
  gem:()=>({pc:[P(frustum(8,.62,1.05,-.78,-.12),'core','core',[0,-.15,0]),P(frustum(8,1.05,0,-.12,1.15),'part','part',[0,.15,0])],lk:[[0,1]]}),
  voxels:()=>({pc:[[-.84,.84,.5,'core'],[0,.84,.36,'part'],[.84,.84,.46,'base'],[0,0,.5,'part'],[.84,0,.3,'base'],[.84,-.84,.42,'core']].map(([x,y,r,pl])=>P(box(x,y,0,r,r,r),pl,pl,[x*.35,y*.35,0])),lk:[]})
 };
 const K=(KINDS[kind]||KINDS.crystal)(),rad=Math.PI/180,ax=rxDeg*rad,ay=ryDeg*rad,az=rzDeg*rad;
 const cxA=Math.cos(ax),sxA=Math.sin(ax),cyA=Math.cos(ay),syA=Math.sin(ay),czA=Math.cos(az),szA=Math.sin(az);
 const rot=q=>{const y1=q[1]*cxA-q[2]*sxA,z1=q[1]*sxA+q[2]*cxA,x2=q[0]*cyA+z1*syA,z2=-q[0]*syA+z1*cyA;return [x2*czA-y1*szA,x2*szA+y1*czA,z2]};
 const proj=q=>{const k=4.6/(4.4-q[2]);return [cx+q[0]*radius*k,cy+q[1]*radius*k,k]};
 const Ld=[-.38,-.52,.76],cen=vs=>[0,1,2].map(i=>vs.reduce((t,q)=>t+q[i],0)/vs.length),faces=[],centers=[],PIPS=[1,6,2,5,4,3],PM={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],6:[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]};
 K.pc.forEach((pc,pi)=>{
  const o=pc.off.map(c=>c*spread),vs=pc.p.v.map(q=>[q[0]+o[0],q[1]+o[1],q[2]+o[2]]),pcen=pc.p.cen?pc.p.cen.map((c,i)=>c+o[i]):cen(vs),pal=PAL[pc.pal],ed=EDGE[pc.ed];
  centers.push(rot(cen(vs)));
  pc.p.f.forEach((ids,fi)=>{
   const fv=ids.map(i=>vs[i]),a=fv[0],b=fv[1],d=fv[2],e1=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],e2=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];
   let n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];const nl=Math.hypot(...n);if(nl<1e-6)return;n=n.map(c=>c/nl);
   const fc=cen(fv);if(n[0]*(fc[0]-pcen[0])+n[1]*(fc[1]-pcen[1])+n[2]*(fc[2]-pcen[2])<0)n=n.map(c=>-c);
   const rn=rot(n),rv=fv.map(rot),rfc=cen(rv),vx=-rfc[0],vy=-rfc[1],vz=4.4-rfc[2],vdot=rn[0]*vx+rn[1]*vy+rn[2]*vz;
   if(vdot<=1e-4)return;
   const nd=Math.max(0,rn[0]*Ld[0]+rn[1]*Ld[1]+rn[2]*Ld[2])*(.25+.75*clamp(lit)),isHero=pc.hero===fi;
   const col=isHero?C.oceanMid:(nd>.62?pal[0]:nd>.3?pal[1]:pal[2]),f={pts:rv.map(proj),col,ec:isHero?C.aqua:ed[0],ew:isHero?3.2:ed[1],z:rfc[2],pips:[]};
   if(pc.pips&&fv.length===4){const uV=[0,1,2].map(i=>(fv[1][i]-fv[0][i])/2),vV=[0,1,2].map(i=>(fv[3][i]-fv[0][i])/2),ce=cen(fv),vcos=vdot/Math.hypot(vx,vy,vz);
    for(const[pu,pv]of PM[PIPS[fi]]){const q=proj(rot([0,1,2].map(i=>ce[i]+uV[i]*pu*.48+vV[i]*pv*.48)));f.pips.push([q[0],q[1],5.6*q[2]*(radius/40)*Math.sqrt(Math.max(.25,vcos))])}f.pc=isHero?C.aqua:C.paper}
   faces.push(f);
  });
 });
 for(const[i,j]of K.lk){const p=proj(centers[i]),q=proj(centers[j]);line(p[0],p[1],q[0],q[1],C.aqua,1.8)}
 faces.sort((p,q)=>p.z-q.z);
 for(const f of faces){
  poly(f.pts,f.col);
  for(let i=0;i<f.pts.length;i++){const q=f.pts[(i+1)%f.pts.length];line(f.pts[i][0],f.pts[i][1],q[0],q[1],f.ec,f.ew)}
  for(const p of f.pips)circ(p[0],p[1],p[2],f.pc);
 }
}
function promptInput(cx,bottomY,t,{width=656,prompt='按照此风格给我做一个草地的变体。',model='Nano Banana 3',refLabel='母版_土地.png',refImage=null,showRef=true,loop=4.6,seed=7}={}){
 const PAL=PROMPT_INPUT_PALETTE;
 const spToken=TOKENS.motion.promptSpring;
 const sp=(dt)=>springResponse(Math.max(0,dt),spToken.stiffness,spToken.damping,spToken.mass);
 const inv=(u,a,b)=>clamp((u-a)/(b-a));
 const local=loop>0?((t%loop)+loop)%loop:Math.max(0,t);
 const orbSize=62,baseH=122,tallH=showRef?198:122;
 const enterP=sp(local-0.08);
 const expW=sp(local-0.52);
 const expH1=sp(local-0.54);
 const expH2=showRef?sp(local-1.06):0;
 const colH=sp(local-3.14);
 const colW=sp(local-3.20);
 const exitP=sp(local-3.74);

 let cw=mix(orbSize,width,expW);
 let ch=mix(orbSize,baseH,expH1);
 ch=mix(ch,tallH,expH2);
 cw=mix(cw,orbSize,colW);
 ch=mix(ch,orbSize,colH);
 cw=Math.max(46,cw);
 ch=Math.max(46,ch);

 const openR=clamp((cw-orbSize)/Math.max(1,width-orbSize));
 const scale=mix(0.76,1,enterP)*mix(1,0.70,clamp(exitP,0,1.08));
 const op=clamp(enterP*1.3)*clamp(1-exitP);
 if(op<=0.005)return;

 // Continuous superellipse path: n=2 (true circle) when orb -> n=3.6 (iOS squircle capsule) when open
 const traceSuper=(px,py,pw,ph,rad,n)=>{
  const hw=pw/2,hh=ph/2,r=Math.min(rad,hw,hh),steps=18;
  const cx0=px+hw,cy0=py+hh;
  const ex=2/n;
  const corner=(sx,sy,a0,a1,move)=>{
   const ox=cx0+sx*(hw-r),oy=cy0+sy*(hh-r);
   for(let i=0;i<=steps;i++){
    const a=a0+(a1-a0)*(i/steps);
    const ca=Math.cos(a),sa=Math.sin(a);
    const vx=ox+Math.sign(ca)*Math.pow(Math.abs(ca),ex)*r;
    const vy=oy+Math.sign(sa)*Math.pow(Math.abs(sa),ex)*r;
    if(move&&i===0)c.moveTo(vx,vy);else c.lineTo(vx,vy);
   }
  };
  c.beginPath();
  corner(1,-1,-Math.PI/2,0,true);
  corner(1,1,0,Math.PI/2,false);
  corner(-1,1,Math.PI/2,Math.PI,false);
  corner(-1,-1,Math.PI,Math.PI*1.5,false);
  c.closePath();
 };

 // Replicated blue-dominant 4-color Gemini concave star (softly rounded tips)
 const drawSpark=(sx,sy,rad)=>{
  const n=40,p=0.64;
  c.save();
  c.beginPath();
  for(let i=0;i<=n;i++){
   const th=(i/n)*Math.PI*2;
   const ct=Math.cos(th),st=Math.sin(th);
   const vx=sx+rad*Math.sign(ct)*Math.pow(Math.abs(ct),2/p);
   const vy=sy+rad*Math.sign(st)*Math.pow(Math.abs(st),2/p);
   if(i===0)c.moveTo(vx,vy);else c.lineTo(vx,vy);
  }
  c.closePath();
  c.clip();
  c.fillStyle=PAL.sparkBlue;
  c.fillRect(sx-rad-2,sy-rad-2,(rad+2)*2,(rad+2)*2);
  const blob=(ox,oy,br,rgba0,rgba1)=>{
   const g=c.createRadialGradient(sx+ox*rad,sy+oy*rad,0,sx+ox*rad,sy+oy*rad,br*rad);
   g.addColorStop(0,rgba0);g.addColorStop(1,rgba1);
   c.fillStyle=g;c.fillRect(sx-rad-2,sy-rad-2,(rad+2)*2,(rad+2)*2);
  };
  blob(-0.10,-0.88,0.85,PAL.flareRed,PAL.blueFade);
  blob(-0.48,-0.34,0.72,PAL.flareOrange,PAL.blueFade);
  blob(-0.90,0.00,0.86,PAL.flareYellow,PAL.blueFade);
  blob(-0.48,0.34,0.72,PAL.flareGreen,PAL.blueFade);
  blob(-0.10,0.88,0.85,PAL.flareGreenDeep,PAL.blueFade);
  c.restore();
 };

 const drawDirtThumb=(tx,ty,sz)=>{
  const pal=PAL.dirt;
  const cell=sz/9;
  c.save();
  traceSuper(tx,ty,sz,sz,10,3.2);
  c.clip();
  for(let gy=0;gy<9;gy++){
   for(let gx=0;gx<9;gx++){
    const d=(gx+gy)%4;
    const h=((gx*29+gy*17+seed*13)^(gx*gy))&7;
    c.fillStyle=pal[d===0||h===1?3:d===2?0:(h<4?1:2)];
    c.fillRect(tx+gx*cell,ty+gy*cell,cell+0.5,cell+0.5);
   }
  }
  c.restore();
 };

 const nCorner=mix(2.0,3.5,openR);
 const rad=mix(Math.min(cw,ch)/2,Math.min(Math.min(cw,ch)/2,54),openR);
 const scW=cw*scale,scH=ch*scale;
 const bx=cx-scW/2,by=bottomY-scH;

 c.save();
 c.globalAlpha*=op;

 // Compact elliptical soft bloom hugging the capsule (never reaches canvas bottom)
 const bRx=scW*0.56+32,bRy=scH*0.72+44,bCy=by+scH/2;
 c.save();
 c.translate(cx,bCy);
 c.scale(bRx/bRy,1);
 const ag=c.createRadialGradient(0,0,bRy*0.10,0,0,bRy);
 ag.addColorStop(0,PAL.bloomCore);
 ag.addColorStop(0.38,PAL.bloomMid);
 ag.addColorStop(0.72,PAL.bloomEdge);
 ag.addColorStop(1,PAL.bloomEdge);
 c.fillStyle=ag;
 c.fillRect(-bRy,-bRy,bRy*2,bRy*2);
 c.restore();

 // Pure-black obsidian shell with subtle cool-blue outer bloom
 c.save();
 c.shadowColor=PAL.shellShadow;
 c.shadowBlur=22;
 traceSuper(bx,by,scW,scH,rad*scale,nCorner);
 c.fillStyle=PAL.shell;
 c.fill();
 c.restore();

 // Rotating blue-dominant Gemini rim border
 c.save();
 traceSuper(bx,by,scW,scH,rad*scale,nCorner);
 const rimAng=t*1.45;
 const rg=c.createLinearGradient(
  cx+Math.cos(rimAng)*scW*0.52,by+scH/2+Math.sin(rimAng)*scH*0.52,
  cx-Math.cos(rimAng)*scW*0.52,by+scH/2-Math.sin(rimAng)*scH*0.52
 );
 rg.addColorStop(0,PAL.geminiBlue);
 rg.addColorStop(0.45,PAL.deepBlue);
 rg.addColorStop(0.68,PAL.cyan);
 rg.addColorStop(0.80,PAL.green);
 rg.addColorStop(0.89,PAL.yellow);
 rg.addColorStop(0.95,PAL.red);
 rg.addColorStop(1,PAL.geminiBlue);
 c.strokeStyle=rg;
 c.lineWidth=2;
 c.stroke();
 c.restore();

 // Clip inner contents to shell
 c.save();
 traceSuper(bx,by,scW,scH,rad*scale,nCorner);
 c.clip();

 // Orb sparkle
 const orbOp=clamp(1-sp(local-0.50)*1.8)+clamp(sp(local-3.30)*1.2);
 if(orbOp>0.01){
  c.save();
  c.globalAlpha*=clamp(orbOp);
  c.shadowColor=PAL.orbShadow;
  c.shadowBlur=14;
  drawSpark(cx,by+scH/2,16*scale*mix(1,0.72,clamp(sp(local-0.50))));
  c.restore();
 }

 // Inner composer content (rock-solid bottom-anchored)
 const inIn=sp(local-0.72);
 const sendLift=sp(local-2.98);
 const inOp=clamp(inIn*1.2)*clamp(1-sendLift*1.4);
 if(inOp>0.01){
  const liftY=mix(0,-14,sendLift);
  const padL=28,padR=24;
  const innerW=width;
  const lx=cx-innerW/2+padL;
  const rx=cx+innerW/2-padR;
  const footY=bottomY-34+liftY;
  const lineY=footY-52;
  c.save();
  c.globalAlpha*=inOp;

  // Optional reference chip
  if(showRef){
   const chipP=sp(local-1.12);
   if(chipP>0.02){
    const cyChip=lineY-76+mix(10,0,chipP);
    const chipW=164,chipH=46;
    c.save();
    c.globalAlpha*=clamp(chipP*1.2);
    traceSuper(lx,cyChip,chipW,chipH,18,3.2);
    c.fillStyle=PAL.chip;
    c.fill();
    c.strokeStyle=PAL.hairline;
    c.lineWidth=1;
    c.stroke();
    if(refImage&&refImage.complete&&refImage.naturalWidth>0){
     c.save();traceSuper(lx+5,cyChip+5,36,36,10,3.2);c.clip();
     c.imageSmoothingEnabled=false;c.drawImage(refImage,lx+5,cyChip+5,36,36);c.restore();
    }else{
     drawDirtThumb(lx+5,cyChip+5,36);
    }
    c.fillStyle=PAL.letter;
    c.font='600 21px "PingFang SC","Microsoft YaHei",sans-serif';
    c.textBaseline='middle';
    c.textAlign='left';
    c.fillText(refLabel.replace(/\.png$/i,''),lx+48,cyChip+chipH/2+1);
    c.restore();
   }
  }

  // Typed prompt text (typography gate >= 19px)
  const typeP=inv(local,1.42,2.48);
  const count=Math.floor(typeP*prompt.length+0.0001);
  const shown=prompt.slice(0,count);
  c.fillStyle=PAL.letter;
  c.font='600 25px "PingFang SC","Microsoft YaHei",sans-serif';
  c.textBaseline='middle';
  c.textAlign='left';
  c.fillText(shown,lx,lineY);
  const tw=c.measureText(shown).width;

  // Blinking cyan-blue caret with subtle bloom
  const isTyping=local>=1.42&&local<=2.48;
  const caretOp=isTyping?1:(Math.sin(local*7)>0?0.95:0.15);
  if(caretOp>0.1){
   c.save();
   c.globalAlpha*=caretOp;
   c.shadowColor=PAL.caretShadow;
   c.shadowBlur=10;
   c.fillStyle=PAL.cyan;
   c.fillRect(lx+tw+5,lineY-13,3,26);
   c.restore();
  }

  // Model pill (charcoal chip + replicated Gemini icon, auto-sized to display full model name)
  c.font='500 19px "JetBrains Mono","Microsoft YaHei",monospace';
  const modelText=String(model||'Nano Banana 3');
  const pillH=34;
  const pillW=Math.max(176,Math.ceil(c.measureText(modelText).width)+50);
  traceSuper(lx,footY-pillH/2,pillW,pillH,17,2.6);
  c.fillStyle=PAL.chip;
  c.fill();
  c.strokeStyle=PAL.hairline;
  c.lineWidth=1;
  c.stroke();
  drawSpark(lx+18,footY,9);
  c.fillStyle=PAL.letter;
  c.textAlign='left';
  c.textBaseline='middle';
  c.fillText(modelText,lx+34,footY+1);

  // Send button + single crisp cool-blue ripple
  const ready=local>=2.48;
  const pressP=sp(local-2.86);
  const relP=sp(local-2.98);
  const bScale=1-mix(0,0.16,pressP)+mix(0,0.16,relP);
  const sxBtn=rx-18;
  const rP=sp(local-2.96);
  if(local>2.96&&rP<1.2){
   c.save();
   c.globalAlpha*=Math.max(0,1-rP)*0.9;
   c.beginPath();
   c.arc(sxBtn,footY,18*mix(0.92,2.1,rP),0,Math.PI*2);
   c.strokeStyle=PAL.cyan;
   c.lineWidth=2;
   c.stroke();
   c.restore();
  }
  c.save();
  c.translate(sxBtn,footY);
  c.scale(bScale,bScale);
  if(ready){
   c.shadowColor=PAL.sendShadow;
   c.shadowBlur=18;
   const sg=c.createLinearGradient(-16,-16,16,16);
   sg.addColorStop(0,PAL.cyan);sg.addColorStop(0.55,PAL.geminiBlue);sg.addColorStop(1,PAL.deepBlue);
   c.fillStyle=sg;
  }else{
   c.fillStyle=PAL.idleFill;
  }
  c.beginPath();c.arc(0,0,18,0,Math.PI*2);c.fill();
  c.strokeStyle=ready?PAL.arrow:PAL.idleStroke;
  c.lineWidth=2.4;c.lineCap='round';c.lineJoin='round';
  c.beginPath();c.moveTo(0,6);c.lineTo(0,-6);c.moveTo(-5,-1);c.lineTo(0,-6);c.lineTo(5,-1);c.stroke();
  c.restore();

  c.restore();
 }

 c.restore();
 c.restore();
}
function uiClick(t,at,dur=.24){
 const dt=t-at,done=dt>=0,pressed=dt>=0&&dt<=dur,u=clamp(dt/dur);
 const down=dt>=0&&dt<.08?dt/.08:0,up=dt>=.08?limitedSpring((dt-.08)*2.4):0;
 const scale=!pressed?1:(dt<.08?mix(1,.93,down):mix(.93,1,up));
 const burst=dt>=0&&dt<.38?clamp(dt/.38):0;
 return {active:pressed,pressed,scale,k:u,burst,done};
}
function uiDrag(t,from,to,start,dur=.78,opts={}){
 const arc=opts.arc!=null?opts.arc:28,settle=opts.settle!=null?opts.settle:.22;
 const dt=t-start,active=dt>=0&&dt<=dur,dropped=dt>=dur,u0=clamp(dt/dur),k=opts.curve==='ease'?ease(u0):(u0<=0?0:u0>=1?1:1-Math.pow(1-u0,3.4)*(1-u0*0.45));
 const lift=active?Math.sin(Math.PI*k):0;
 const x=mix(from[0],to[0],k),y=mix(from[1],to[1],k)-lift*arc;
 const glow=dt>=0?clamp((k-.32)/.35)*(1-clamp((dt-dur)/settle)):0;
 return {active,dropped,k,x,y,lift,glow};
}
function uiCursor(t,keyframes,opts={}){
 if(!keyframes||!keyframes.length)return {x:0,y:0,vx:0,vy:0,mode:'arrow',clicking:false,clickK:0};
 const C=TOKENS.colors,sz=opts.size||26,maxLean=opts.lean!=null?opts.lean:14,show=opts.show!==false;
 const ks=keyframes;
 let x=ks[0].x,y=ks[0].y,vx=0,vy=0,mode=ks[0].mode||'arrow',clicking=false,clickK=0;
 if(t<=ks[0].t){
  x=ks[0].x;y=ks[0].y;mode=ks[0].mode||'arrow';
 }else if(t>=ks[ks.length-1].t){
  const last=ks[ks.length-1];x=last.x;y=last.y;mode=last.mode||'arrow';
 }else{
  for(let i=0;i<ks.length-1;i++){
   const a=ks[i],b=ks[i+1];
   if(t>=a.t&&t<=b.t){
    const span=Math.max(1e-4,b.t-a.t),pause=b.pause!=null?b.pause:(b.click?.06:0),moveSpan=Math.max(1e-4,span-pause);
    const u=clamp((t-a.t)/moveSpan),k=ease(u),dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy);
    const arc=b.arc!=null?b.arc:Math.min(24,dist*.09);
    const nx=dist>1?-dy/dist:0,ny=dist>1?dx/dist:0,bend=Math.sin(Math.PI*k)*arc;
    x=mix(a.x,b.x,k)+nx*bend;y=mix(a.y,b.y,k)+ny*bend;
    const spd=u>0&&u<1?6*u*(1-u)/moveSpan:0;
    vx=dx*spd;vy=dy*spd;
    mode=u>.72?(b.mode||a.mode||'arrow'):(a.mode||'arrow');
    break;
   }
  }
 }
 // Detect active click burst on any click keyframe
 let burstK=0,clickScale=1;
 for(let i=0;i<ks.length;i++){
  const kf=ks[i];
  if(!kf.click)continue;
  const dt=t-kf.t;
  if(dt>=0&&dt<.38){
   clicking=dt<.22;clickK=clamp(dt/.22);burstK=clamp(dt/.38);
   clickScale=dt<.07?mix(1,.84,dt/.07):mix(.84,1,limitedSpring((dt-.07)*2.8));
   break;
  }
 }
 if(!show)return {x,y,vx,vy,mode,clicking,clickK};
 // Brand-native click burst ring in aqua
 if(burstK>0&&burstK<1){
  const br=sz*(.35+1.35*out(burstK)),ba=(1-burstK)*.88;
  c.save();c.globalAlpha*=ba;c.strokeStyle=C.aqua;c.lineWidth=2.4*(1-burstK*.5);
  c.beginPath();c.arc(x,y,br,0,Math.PI*2);c.stroke();
  c.restore();
 }
 const studio=opts.style==='studio';
 const SP=UI_SURFACE_PALETTE.dark;
 const leanRad=clamp(vx/900,-1,1)*maxLean*Math.PI/180;
 c.save();
 c.translate(x,y);
 c.rotate(leanRad);
 c.scale(clickScale,clickScale);
 if(studio){c.shadowColor=SP.shadow;c.shadowBlur=10;c.shadowOffsetX=0;c.shadowOffsetY=4}
 if(mode==='grab'){
  // Focused drag reticle + solid grip diamond
  c.fillStyle=studio?SP.accent:C.aqua;c.strokeStyle=studio?SP.cursorStroke:C.ink;c.lineWidth=2.2;c.lineJoin='round';
  const r=sz*.38;
  c.beginPath();c.moveTo(0,-r);c.lineTo(r,0);c.lineTo(0,r);c.lineTo(-r,0);c.closePath();c.fill();c.stroke();
  c.strokeStyle=studio?SP.cursorStroke:C.paper;c.lineWidth=1.8;
  c.beginPath();c.arc(0,0,sz*.60,0,Math.PI*2);c.stroke();
 }else{
  // Crisp geometric cursor arrow (brand mode or studio dark-fill/white-outline mode)
  const s=sz/26;
  c.beginPath();
  c.moveTo(0,0);
  c.lineTo(0,22*s);
  c.lineTo(5.8*s,16.8*s);
  c.lineTo(10.6*s,25.2*s);
  c.lineTo(14.4*s,23.2*s);
  c.lineTo(9.6*s,15*s);
  c.lineTo(17.2*s,14.6*s);
  c.closePath();
  c.fillStyle=studio?(mode==='pointer'?SP.accent:SP.cursorFill):(mode==='pointer'?C.aqua:C.paper);
  c.fill();
  c.strokeStyle=studio?SP.cursorStroke:C.ink;
  c.lineWidth=2.2;
  c.lineJoin='round';
  c.stroke();
 }
 c.restore();
 return {x,y,vx,vy,mode,clicking,clickK};
}

// Registered self-built neutral studio palette for authentic product UI viewports (ui_surface).
// Separates realistic software/app UI surfaces from TheoryU brand stage tokens (zero OS chrome).
const UI_SURFACE_PALETTE = Object.freeze({
  dark: Object.freeze({
    bg:'#111318', surface:'#181B22', elevated:'#20242E', canvas:'#0D0F14',
    border:'rgba(255,255,255,0.09)', borderStrong:'rgba(255,255,255,0.18)',
    text:'#F3F5F8', textMuted:'#9BA3B4', textSubtle:'#687082',
    accent:'#3B82F6', accentHover:'#60A5FA', accentSoft:'rgba(59,130,246,0.16)', accentText:'#FFFFFF',
    cyan:'#38BDF8', success:'#22C55E', successSoft:'rgba(34,197,94,0.15)',
    warning:'#F59E0B', danger:'#EF4444',
    checkerA:'#1D212B', checkerB:'#252A36',
    shadow:'rgba(0,0,0,0.48)', cardShadow:'rgba(0,0,0,0.32)',
    cursorFill:'#111318', cursorStroke:'#FFFFFF',
    // Rich sprite/art swatches for realistic creative-tool previews
    artOutline:'#181425', artHair:'#E0523C', artHairHi:'#FF8450', artSkin:'#F6C6A8', artSkinShade:'#D99B7B',
    artArmor:'#4B5BAB', artArmorHi:'#7C93E8', artArmorDark:'#2D3668', artGold:'#F7C948', artGoldShade:'#C98B24',
    artCape:'#B83254', artCapeDark:'#7A1E3A', artBoot:'#4A362B', artSteel:'#CBD5E1'
  }),
  light: Object.freeze({
    bg:'#F7F8FA', surface:'#FFFFFF', elevated:'#F1F3F6', canvas:'#EEF1F5',
    border:'rgba(15,23,42,0.08)', borderStrong:'rgba(15,23,42,0.15)',
    text:'#0F172A', textMuted:'#475569', textSubtle:'#8A94A6',
    accent:'#2563EB', accentHover:'#1D4ED8', accentSoft:'rgba(37,99,235,0.11)', accentText:'#FFFFFF',
    cyan:'#0EA5E9', success:'#16A34A', successSoft:'rgba(22,163,74,0.12)',
    warning:'#D97706', danger:'#DC2626',
    checkerA:'#F3F5F8', checkerB:'#E7EBF0',
    shadow:'rgba(15,23,42,0.22)', cardShadow:'rgba(15,23,42,0.09)',
    cursorFill:'#0F172A', cursorStroke:'#FFFFFF',
    artOutline:'#181425', artHair:'#E0523C', artHairHi:'#FF8450', artSkin:'#F6C6A8', artSkinShade:'#D99B7B',
    artArmor:'#4B5BAB', artArmorHi:'#7C93E8', artArmorDark:'#2D3668', artGold:'#F7C948', artGoldShade:'#C98B24',
    artCape:'#B83254', artCapeDark:'#7A1E3A', artBoot:'#4A362B', artSteel:'#CBD5E1'
  })
});

function uiSurface(x,y,w,h,opts={},drawFn=null){
 const theme=opts.theme==='light'?'light':'dark';
 const P=UI_SURFACE_PALETTE[theme];
 const r=opts.radius!=null?opts.radius:14;
 const uiFont='-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Inter", "Segoe UI", sans-serif';
 const monoFont='"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace';
 const rrect=(rx,ry,rw,rh,rr)=>{
  const k=Math.max(0,Math.min(rr,rw*0.5,rh*0.5));
  c.beginPath();
  c.moveTo(rx+k,ry);c.arcTo(rx+rw,ry,rx+rw,ry+rh,k);c.arcTo(rx+rw,ry+rh,rx,ry+rh,k);
  c.arcTo(rx,ry+rh,rx,ry,k);c.arcTo(rx,ry,rx+rw,ry,k);c.closePath();
 };
 c.save();
 // Soft studio elevation shadow on the TheoryU brand stage (no OS window chrome)
 if(opts.shadow!==false){
  c.save();
  c.shadowColor=P.shadow;c.shadowBlur=38;c.shadowOffsetX=0;c.shadowOffsetY=18;
  rrect(x,y,w,h,r);c.fillStyle=P.bg;c.fill();
  c.restore();
 }
 rrect(x,y,w,h,r);c.fillStyle=P.bg;c.fill();
 c.save();
 rrect(x,y,w,h,r);c.clip();
 c.translate(x,y);
 const ui={
  pal:P,w,h,theme,
  rect(rx,ry,rw,rh,fill,rad=0,stroke=null,lw=1){
   c.save();
   if(rad>0){rrect(rx,ry,rw,rh,rad);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}}
   else{if(fill){c.fillStyle=fill;c.fillRect(rx,ry,rw,rh)}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.strokeRect(rx,ry,rw,rh)}}
   c.restore();
  },
  panel(px,py,pw,ph,po={}){
   c.save();
   const pr=po.radius!=null?po.radius:10;
   if(po.shadow){c.shadowColor=P.cardShadow;c.shadowBlur=18;c.shadowOffsetY=8}
   rrect(px,py,pw,ph,pr);
   c.fillStyle=po.fill||P.surface;c.fill();
   c.shadowBlur=0;c.shadowOffsetY=0;
   if(po.glow&&po.glow>0.01){
    c.save();c.globalAlpha*=po.glow*0.18;c.fillStyle=po.glowColor||P.accent;c.fill();c.restore();
   }
   c.strokeStyle=po.stroke||P.border;c.lineWidth=po.lw||1;c.stroke();
   c.restore();
  },
  text(str,tx,ty,to={}){
   c.save();
   if(to.alpha!=null)c.globalAlpha*=clamp(to.alpha);
   const sz=to.size||13,wt=to.weight||500,fam=to.mono?monoFont:uiFont;
   c.font=`${wt} ${sz}px ${fam}`;
   c.fillStyle=to.color||P.text;
   c.textAlign=to.align||'left';
   c.textBaseline=to.baseline||'middle';
   c.fillText(String(str),tx,ty);
   c.restore();
  },
  badge(str,bx,by,bo={}){
   c.save();
   const sz=bo.size||11,wt=bo.weight||600,fam=bo.mono?monoFont:uiFont;
   c.font=`${wt} ${sz}px ${fam}`;
   const tw=c.measureText(String(str)).width;
   const px=bo.padX||8,ph=bo.h||22,pw=tw+px*2;
   let lx=bx;
   if(bo.align==='right')lx=bx-pw;
   else if(bo.align==='center')lx=bx-pw*0.5;
   rrect(lx,by-ph*0.5,pw,ph,bo.radius!=null?bo.radius:ph*0.5);
   c.fillStyle=bo.bg||P.accentSoft;c.fill();
   if(bo.border){c.strokeStyle=bo.border;c.lineWidth=1;c.stroke()}
   c.fillStyle=bo.color||P.accentHover;c.textAlign='center';c.textBaseline='middle';
   c.fillText(String(str),lx+pw*0.5,by+0.5);
   c.restore();
  },
  button(label,bx,by,bw,bh,bo={}){
   const sc=bo.scale!=null?bo.scale:1,rad=bo.radius!=null?bo.radius:8;
   c.save();
   c.translate(bx+bw*0.5,by+bh*0.5);c.scale(sc,sc);
   const primary=!!bo.primary,disabled=!!bo.disabled,success=!!bo.success;
   const bg=disabled?P.elevated:(success?P.success:(primary?P.accent:P.elevated));
   const fg=disabled?P.textSubtle:(primary||success?P.accentText:P.text);
   if((primary||success)&&!disabled){c.shadowColor=success?P.successSoft:P.accentSoft;c.shadowBlur=16;c.shadowOffsetY=4}
   rrect(-bw*0.5,-bh*0.5,bw,bh,rad);
   c.fillStyle=bg;c.fill();
   c.shadowBlur=0;c.shadowOffsetY=0;
   if(!primary&&!success){c.strokeStyle=bo.stroke||P.borderStrong;c.lineWidth=1;c.stroke()}
   c.font=`600 ${bo.size||13}px ${uiFont}`;
   c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
   c.fillText(String(label),0,0.5);
   c.restore();
  },
  checker(cx,cy,cw,ch,cell=8,rad=8){
   c.save();
   if(rad>0){rrect(cx,cy,cw,ch,rad);c.clip()}
   c.fillStyle=P.checkerA;c.fillRect(cx,cy,cw,ch);
   c.fillStyle=P.checkerB;
   for(let yy=cy,row=0;yy<cy+ch;yy+=cell,row++){
    for(let xx=cx+(row%2)*cell;xx<cx+cw;xx+=cell*2){
     c.fillRect(xx,yy,cell,cell);
    }
   }
   c.restore();
  },
  line(x1,y1,x2,y2,col=null,lw=1,dash=null){
   c.save();
   c.strokeStyle=col||P.border;c.lineWidth=lw;
   if(dash)c.setLineDash(dash);
   c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
   c.restore();
  },
  slider(sx,sy,sw,k,so={}){
   const kk=clamp(k),tx=sx+sw*kk,active=!!so.active;
   c.save();
   rrect(sx,sy-3,sw,6,3);c.fillStyle=P.elevated;c.fill();
   if(kk>0.001){rrect(sx,sy-3,Math.max(6,sw*kk),6,3);c.fillStyle=P.accent;c.fill()}
   if(so.stops){
    so.stops.forEach(u=>{
     const mx=sx+sw*u;
     c.fillStyle=u<=kk+0.02?P.accentHover:P.textSubtle;
     c.beginPath();c.arc(mx,sy,2.6,0,Math.PI*2);c.fill();
    });
   }
   if(active){c.fillStyle=P.accentSoft;c.beginPath();c.arc(tx,sy,13,0,Math.PI*2);c.fill()}
   c.fillStyle=P.accentText;c.strokeStyle=active?P.accent:P.borderStrong;c.lineWidth=2.2;
   c.beginPath();c.arc(tx,sy,7,0,Math.PI*2);c.fill();c.stroke();
   c.restore();
  },
  swatch(sx,sy,sz,col,active=false){
   c.save();
   rrect(sx,sy,sz,sz,4);c.fillStyle=col;c.fill();
   c.strokeStyle=active?P.accentText:P.borderStrong;c.lineWidth=active?1.8:1;c.stroke();
   c.restore();
  },
  pixels(grid,palMap,cx,cy,px,po={}){
   const rows=grid.length,cols=grid[0].length,gw=cols*px,gh=rows*px;
   const x0=cx-gw*0.5,y0=cy-gh*0.5;
   const maxR=po.revealRows!=null?Math.floor(po.revealRows):rows;
   c.save();
   if(po.alpha!=null)c.globalAlpha*=clamp(po.alpha);
   if(po.shadow){
    c.fillStyle=P.cardShadow;
    c.beginPath();c.ellipse(cx,y0+gh+px*0.35,gw*0.38,px*0.45,0,0,Math.PI*2);c.fill();
   }
   for(let r=0;r<Math.min(rows,maxR);r++){
    const row=grid[r];
    for(let col=0;col<cols;col++){
     const colVal=palMap[row[col]];
     if(!colVal)continue;
     c.fillStyle=P[colVal]||colVal;
     c.fillRect(Math.round(x0+col*px),Math.round(y0+r*px),Math.ceil(px),Math.ceil(px));
    }
   }
   c.restore();
  },
  withTransform(tx,ty,rot,sc,fn){
   c.save();c.translate(tx,ty);if(rot)c.rotate(rot);if(sc!=null&&sc!==1)c.scale(sc,sc);fn();c.restore();
  }
 };
 if(typeof drawFn==='function')drawFn(ui);
 c.restore();
 // Crisp outer bezel stroke
 rrect(x,y,w,h,r);c.strokeStyle=P.borderStrong;c.lineWidth=1.2;c.stroke();
 c.restore();
 return ui;
}

// Deterministic, seekable HTML/CSS/SVG Product UI Stage floating 1:1 over the 960x720 <canvas>.
// Supports smooth 2D camera push-in/pull-out (focus on one protagonist per beat) and zero OS window chrome.
const _TM_DOM_STAGES = new Map();
function uiDomStage(id,opts={},onFrame=null){
 if(typeof document==='undefined'||typeof cv==='undefined')return null;
 let rec=_TM_DOM_STAGES.get(id);
 const theme=opts.theme==='light'?'light':'dark';
 const P=UI_SURFACE_PALETTE[theme];
 if(!rec){
  const host=document.createElement('div');
  host.dataset.tmDomStage=id;
  Object.assign(host.style,{
   position:'fixed',left:'0px',top:'0px',width:W+'px',height:H+'px',
   transformOrigin:'0 0',pointerEvents:'none',overflow:'hidden',zIndex:'10',
   fontFamily:'-apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif',
   WebkitFontSmoothing:'antialiased',MozOsxFontSmoothing:'grayscale'
  });
  const vars={
   '--ui-bg':P.bg,'--ui-surface':P.surface,'--ui-elevated':P.elevated,'--ui-canvas':P.canvas,
   '--ui-border':P.border,'--ui-border-strong':P.borderStrong,
   '--ui-text':P.text,'--ui-muted':P.textMuted,'--ui-subtle':P.textSubtle,
   '--ui-accent':P.accent,'--ui-accent-hover':P.accentHover,'--ui-accent-soft':P.accentSoft,'--ui-accent-text':P.accentText,
   '--ui-cyan':P.cyan,'--ui-success':P.success,'--ui-success-soft':P.successSoft,
   '--ui-checker-a':P.checkerA,'--ui-checker-b':P.checkerB,'--ui-shadow':P.shadow
  };
  Object.entries(vars).forEach(([k,v])=>host.style.setProperty(k,v));
  const cam=document.createElement('div');
  cam.className='tm-dom-cam';
  Object.assign(cam.style,{position:'absolute',inset:'0',transformOrigin:'0 0',willChange:'transform'});
  if(opts.css){
   const st=document.createElement('style');
   st.dataset.tmDomStyle=id;st.textContent=opts.css;
   host.appendChild(st);
  }
  const content=document.createElement('div');
  content.className='tm-dom-content';
  Object.assign(content.style,{position:'absolute',inset:'0'});
  if(opts.html)content.innerHTML=opts.html;
  cam.appendChild(content);
  host.appendChild(cam);
  document.body.appendChild(host);
  const syncBounds=()=>{
   const r=cv.getBoundingClientRect();
   if(!r.width||!r.height)return;
   host.style.left=r.left+'px';host.style.top=r.top+'px';
   host.style.transform=`scale(${r.width/W})`;
  };
  syncBounds();
  if(typeof window!=='undefined'){
   window.addEventListener('resize',syncBounds);
   if(typeof ResizeObserver!=='undefined'){
    const ro=new ResizeObserver(syncBounds);ro.observe(cv);
   }
  }
  rec={host,cam,content,syncBounds,pal:P};
  _TM_DOM_STAGES.set(id,rec);
 }
 rec.syncBounds();
 const vis=opts.visible!==false;
 rec.host.style.display=vis?'block':'none';
 if(opts.opacity!=null)rec.host.style.opacity=String(clamp(opts.opacity));
 const api={
  host:rec.host,cam:rec.cam,root:rec.content,pal:rec.pal,
  q(sel){return rec.content.querySelector(sel)},
  qa(sel){return [...rec.content.querySelectorAll(sel)]},
  focus(cx,cy,zoom=1){
   const z=Math.max(0.5,zoom);
   const tx=W*0.5-cx*z,ty=H*0.5-cy*z;
   rec.cam.style.transform=`translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${z.toFixed(4)})`;
   return {tx,ty,z};
  },
  resetCam(){rec.cam.style.transform='translate3d(0,0,0) scale(1)';return {tx:0,ty:0,z:1}}
 };
 if(vis&&typeof onFrame==='function')onFrame(api);
 return api;
}

// Crisp SVG DOM Cursor floating cleanly above uiDomStage (Oil Video restrained physics:
// <=220px zero tilt, >220px <=4deg lean, click press squash 0.88x + 2px dip + subtle ring).
const _TM_DOM_CURSORS = new Map();
function uiDomCursor(id,t,keyframes,opts={}){
 if(typeof document==='undefined'||typeof cv==='undefined')return null;
 let rec=_TM_DOM_CURSORS.get(id);
 const P=UI_SURFACE_PALETTE.dark;
 const sz=opts.size||26;
 if(!rec){
  const host=document.createElement('div');
  host.dataset.tmDomCursor=id;
  Object.assign(host.style,{
   position:'fixed',left:'0px',top:'0px',width:W+'px',height:H+'px',
   transformOrigin:'0 0',pointerEvents:'none',overflow:'hidden',zIndex:'20'
  });
  const ring=document.createElement('div');
  Object.assign(ring.style,{
   position:'absolute',left:'0px',top:'0px',width:'36px',height:'36px',marginLeft:'-18px',marginTop:'-18px',
   borderRadius:'50%',border:`2px solid ${P.accentHover}`,opacity:'0',willChange:'transform,opacity'
  });
  const wrap=document.createElement('div');
  Object.assign(wrap.style,{
   position:'absolute',left:'0px',top:'0px',transformOrigin:'0 0',willChange:'transform',
   filter:'drop-shadow(0 3px 6px rgba(0,0,0,0.45))'
  });
  wrap.innerHTML=`<svg width="${sz}" height="${sz}" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
   <g data-mode="arrow"><path d="M3 2.5L3 22.8L8.4 17.6L12.6 25.4L16.1 23.6L11.9 15.8L19.4 15.2L3 2.5Z" fill="${P.cursorFill}" stroke="${P.cursorStroke}" stroke-width="1.9" stroke-linejoin="round"/></g>
   <g data-mode="pointer" style="display:none"><path d="M10.5 3.5C10.5 2.4 11.4 1.5 12.5 1.5C13.6 1.5 14.5 2.4 14.5 3.5V11.2L16.2 10.6C17.1 10.3 18.1 10.8 18.4 11.7L19.6 11.4C20.5 11.2 21.4 11.8 21.6 12.7L22.2 12.8C23.1 12.9 23.8 13.7 23.8 14.6V19.2C23.8 23.1 20.6 26.2 16.7 26.2H13.4C10.5 26.2 8 24.4 7.1 21.7L4.7 15.3C4.3 14.3 4.8 13.1 5.8 12.7C6.8 12.3 7.9 12.8 8.4 13.7L10.5 16.6V3.5Z" fill="${P.cursorStroke}" stroke="${P.cursorFill}" stroke-width="1.7" stroke-linejoin="round"/></g>
   <g data-mode="grab" style="display:none"><path d="M8.5 11.5V6.5C8.5 5.4 9.4 4.5 10.5 4.5C11.6 4.5 12.5 5.4 12.5 6.5V10.5M12.5 9.5V5.5C12.5 4.4 13.4 3.5 14.5 3.5C15.6 3.5 16.5 4.4 16.5 5.5V10.5M16.5 9.5V6.8C16.5 5.7 17.4 4.8 18.5 4.8C19.6 4.8 20.5 5.7 20.5 6.8V11.5M20.5 11.5V10.2C20.5 9.2 21.3 8.4 22.3 8.4C23.3 8.4 24.1 9.2 24.1 10.2V17.5C24.1 22 20.5 25.5 16 25.5H13.6C10.4 25.5 7.6 23.4 6.7 20.3L5.1 15.2C4.7 14 5.4 12.7 6.6 12.3C7.6 12 8.5 12.6 8.5 11.5Z" fill="${P.cursorStroke}" stroke="${P.cursorFill}" stroke-width="1.7" stroke-linejoin="round"/></g>
  </svg>`;
  host.append(ring,wrap);
  document.body.appendChild(host);
  const syncBounds=()=>{
   const r=cv.getBoundingClientRect();
   if(!r.width||!r.height)return;
   host.style.left=r.left+'px';host.style.top=r.top+'px';
   host.style.transform=`scale(${r.width/W})`;
  };
  syncBounds();
  if(typeof window!=='undefined'){
   window.addEventListener('resize',syncBounds);
   if(typeof ResizeObserver!=='undefined'){const ro=new ResizeObserver(syncBounds);ro.observe(cv)}
  }
  rec={host,wrap,ring,syncBounds};
  _TM_DOM_CURSORS.set(id,rec);
 }
 rec.syncBounds();
 const vis=opts.visible!==false&&keyframes&&keyframes.length>0;
 rec.host.style.display=vis?'block':'none';
 if(!vis)return null;
 // Evaluate deterministic trajectory using restrained Oil Video cursor rules
 const ks=keyframes;
 let x=ks[0].x,y=ks[0].y,vx=0,segDist=0,mode=ks[0].mode||'arrow';
 if(t<=ks[0].t){x=ks[0].x;y=ks[0].y;mode=ks[0].mode||'arrow'}
 else if(t>=ks[ks.length-1].t){const L=ks[ks.length-1];x=L.x;y=L.y;mode=L.mode||'arrow'}
 else{
  for(let i=0;i<ks.length-1;i++){
   const a=ks[i],b=ks[i+1];
   if(t>=a.t&&t<=b.t){
    const span=Math.max(1e-4,b.t-a.t),pause=b.pause!=null?b.pause:(b.click?.07:0),moveSpan=Math.max(1e-4,span-pause);
    const u=clamp((t-a.t)/moveSpan),k=(u<=0?0:u>=1?1:1-Math.pow(1-u,3.6)*(1-u*0.35)),dx=b.x-a.x,dy=b.y-a.y;
    segDist=Math.hypot(dx,dy);
    const arc=b.arc!=null?b.arc:(segDist<=110?0:Math.min(14,segDist*.03));
    const nx=segDist>1?-dy/segDist:0,ny=segDist>1?dx/segDist:0,bend=Math.sin(Math.PI*k)*arc;
    x=mix(a.x,b.x,k)+nx*bend;y=mix(a.y,b.y,k)+ny*bend;
    const spd=u>0&&u<1?6*u*(1-u)/moveSpan:0;
    vx=dx*spd;
    mode=u>.76?(b.mode||a.mode||'arrow'):(a.mode||'arrow');
    break;
   }
  }
 }
 // Click press squash (0.88x + 2px dip) & restrained ring (max opacity 0.28)
 let burstK=0,clickScale=1,dipY=0;
 for(let i=0;i<ks.length;i++){
  const kf=ks[i];if(!kf.click)continue;
  const dt=t-kf.t;
  if(dt>=0&&dt<.34){
   burstK=clamp(dt/.34);
   clickScale=dt<.07?mix(1,.88,dt/.07):mix(.88,1,limitedSpring((dt-.07)*3.2));
   dipY=dt<.07?mix(0,2,dt/.07):mix(2,0,clamp((dt-.07)/.14));
   break;
  }
 }
 // Restrained tilt: <=220px strictly 0deg; >220px max 4deg on arrow only
 const maxTilt=opts.maxTiltDeg!=null?opts.maxTiltDeg:4;
 const tiltDeg=(segDist>220&&mode==='arrow'&&burstK===0)?clamp(vx/900,-1,1)*maxTilt:0;
 const ox=mode==='arrow'?-3:(mode==='pointer'?-12:-14);
 const oy=mode==='arrow'?-2:(mode==='pointer'?-2:-10);
 rec.wrap.style.transform=`translate3d(${(x+ox).toFixed(2)}px,${(y+oy+dipY).toFixed(2)}px,0) rotate(${tiltDeg.toFixed(2)}deg) scale(${clickScale.toFixed(3)})`;
 rec.wrap.querySelectorAll('g[data-mode]').forEach(g=>{g.style.display=g.dataset.mode===mode?'block':'none'});
 if(burstK>0&&burstK<1){
  const rsc=0.35+1.15*out(burstK),ra=(1-burstK)*0.28;
  rec.ring.style.opacity=ra.toFixed(3);
  rec.ring.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${rsc.toFixed(3)})`;
 }else{rec.ring.style.opacity='0'}
 return {x,y,mode,burstK};
}

// Vintage CRT power-on (0.34s) / power-off (0.38s) tube gate with restrained brightness <= 1.22
function crtGate(x,y,w,h,t,opts={}){
 const onAt=opts.onAt!=null?opts.onAt:0,onDur=opts.onDur||0.34;
 const offAt=opts.offAt!=null?opts.offAt:Infinity,offDur=opts.offDur||0.38;
 const maxBright=Math.min(1.22,opts.maxBrightness!=null?opts.maxBrightness:1.22);
 let open=1,lineA=0,rgbShift=0,scanA=0,bright=1;
 if(t<onAt){open=0;bright=0}
 else if(t<onAt+onDur){
  const u=clamp((t-onAt)/onDur);
  const hx=out(clamp(u/0.46)),hy=out(clamp((u-0.34)/0.66));
  open=hy;
  lineA=(1-hy)*Math.sin(Math.PI*clamp(u/0.75))*0.88;
  rgbShift=(1-hy)*2.2;
  scanA=(1-u)*0.32;
  bright=mix(maxBright,1,u);
  const scaleX=Math.max(0.02,hx),scaleY=Math.max(0.012,hy);
  if(opts.draw!==false){
   c.save();
   c.fillStyle='rgba(8,12,24,'+(0.28*(1-hy)).toFixed(3)+')';
   c.fillRect(x,y,w,h);
   if(lineA>0.01){
    const cy=y+h/2,lw=w*scaleX,lx=x+(w-lw)/2;
    c.fillStyle='rgba(218,224,234,'+lineA.toFixed(3)+')';
    c.fillRect(lx,cy-0.75,lw,1.5);
    c.fillStyle='rgba(60,232,255,'+(lineA*0.35).toFixed(3)+')';
    c.fillRect(lx-rgbShift,cy-0.75,lw,1.5);
    c.fillStyle='rgba(255,96,128,'+(lineA*0.25).toFixed(3)+')';
    c.fillRect(lx+rgbShift,cy-0.75,lw,1.5);
   }
   if(scanA>0.01){
    c.fillStyle='rgba(4,8,18,'+scanA.toFixed(3)+')';
    for(let sy=y;sy<y+h;sy+=4)c.fillRect(x,sy,w,1.5);
   }
   c.restore();
  }
  return {scaleX,scaleY,opacity:clamp(u/0.18),brightness:bright,lineAlpha:lineA,rgbShift,scanAlpha:scanA,phase:'on',active:true};
 }else if(t>=offAt){
  const u=clamp((t-offAt)/offDur);
  const hy=1-out(clamp(u/0.62)),hx=1-out(clamp((u-0.46)/0.54));
  open=hy;
  lineA=(u<0.94)?Math.sin(Math.PI*clamp(u/0.92))*0.85:0;
  rgbShift=u<0.85?2.0*u:0;
  scanA=u*0.35;
  bright=mix(1,maxBright,Math.sin(Math.PI*u));
  const scaleX=Math.max(0.008,hx),scaleY=Math.max(0.01,hy);
  if(opts.draw!==false&&u<1){
   c.save();
   if(lineA>0.01){
    const cy=y+h/2,lw=w*scaleX,lx=x+(w-lw)/2;
    c.fillStyle='rgba(218,224,234,'+lineA.toFixed(3)+')';
    c.fillRect(lx,cy-0.75,lw,1.5);
   }
   c.restore();
  }
  return {scaleX,scaleY,opacity:u>=1?0:1-clamp((u-0.82)/0.18),brightness:bright,lineAlpha:lineA,rgbShift,scanAlpha:scanA,phase:'off',active:u<1};
 }
 return {scaleX:1,scaleY:1,opacity:1,brightness:1,lineAlpha:0,rgbShift:0,scanAlpha:0,phase:'open',active:true};
}

// Disney pinch-grab drag: pinch pickup -> thumbnail ghost swaying under fingers -> spring drop
function uiPinchDrag(t,from,to,start,dur,opts={}){
 const d=Math.max(0.05,dur||0.9),arc=opts.arc!=null?opts.arc:-28;
 const raw=(t-start)/d,u=clamp(raw),k=ease(u);
 const dx=to[0]-from[0],dy=to[1]-from[1],len=Math.hypot(dx,dy)||1;
 const nx=-dy/len,ny=dx/len,bend=Math.sin(Math.PI*k)*arc;
 const x=mix(from[0],to[0],k)+nx*bend,y=mix(from[1],to[1],k)+ny*bend;
 const active=t>=start&&t<=start+d;
 const dropped=t>start+d;
 const pickP=active?limitedSpring(clamp((t-start)/0.26)*3.6):0;
 const dropFade=active?(1-clamp((t-(start+d-0.14))/0.14)):0;
 const opacity=active?clamp(pickP)*dropFade:0;
 const tiltDeg=active?Math.sin(t*5.2)*3.2:0;
 const scale=0.74+0.26*clamp(pickP);
 const glow=u>0.68&&u<1?Math.sin(clamp((u-0.68)/0.32)*Math.PI):0;
 const bounce=dropped?mix(1.08,1,limitedSpring(clamp((t-(start+d))/0.28)*3.4)):1;
 if(opts.draw!==false&&opacity>0.01){
  const gw=opts.ghostW||76,gh=opts.ghostH||56;
  c.save();
  c.globalAlpha=opacity;
  c.translate(x,y+12);
  c.rotate(tiltDeg*Math.PI/180);
  c.scale(scale,scale);
  c.fillStyle=TOKENS.colors.cobaltStrong;
  c.fillRect(-gw/2,-gh/2,gw,gh);
  c.strokeStyle=TOKENS.colors.aqua;
  c.lineWidth=1.8;
  c.strokeRect(-gw/2,-gh/2,gw,gh);
  c.restore();
 }
 return {x,y,k,u,active,dropped,opacity,tiltDeg,scale,glow,bounce};
}

// Zero-text in-place stacked asset comparison: scanline wipes -> 0.28s rapid beat cuts
function skinSwapCompare(x,y,w,h,t,items,opts={}){
 const list=Array.isArray(items)&&items.length?items:[TOKENS.colors.blue,TOKENS.colors.aqua,TOKENS.colors.cobaltStrong];
 const n=list.length,wipeDur=opts.wipeDur||0.85,beatDur=opts.beatDur||0.28;
 const wipeTotal=n*wipeDur;
 let phase='wipe',activeIdx=0,nextIdx=Math.min(1,n-1),wipeK=0;
 if(t<wipeTotal){
  phase='wipe';
  const step=Math.floor(Math.max(0,t)/wipeDur);
  activeIdx=step%n;nextIdx=(step+1)%n;
  wipeK=ease(clamp((t-step*wipeDur)/wipeDur));
 }else{
  phase='beat';
  const bt=t-wipeTotal;
  activeIdx=Math.floor(bt/beatDur)%n;
  nextIdx=activeIdx;
  wipeK=0;
 }
 if(opts.draw!==false){
  const drawSlot=(item)=>{
   if(typeof item==='function')item(x,y,w,h);
   else if(typeof item==='string'){c.fillStyle=item;c.fillRect(x,y,w,h)}
   else if(item&&item.draw)item.draw(x,y,w,h);
  };
  c.save();
  c.beginPath();c.rect(x,y,w,h);c.clip();
  drawSlot(list[activeIdx]);
  if(phase==='wipe'&&wipeK>0.005){
   const wx=w*wipeK;
   c.save();
   c.beginPath();c.rect(x,y,wx,h);c.clip();
   drawSlot(list[nextIdx]);
   c.restore();
   c.fillStyle=TOKENS.colors.aqua;
   c.fillRect(x+wx-1.5,y,3,h);
  }
  c.restore();
 }
 return {phase,activeIdx,nextIdx,wipeK};
}

// High-fidelity official brand endcard lockup (logo + halo + sheen + wordmark + tagline + domain pill)
function brandLockup(cx,cy,t,opts={}){
 const title=opts.title||'Brand',accent=opts.accent||'AI';
 const tagline=opts.tagline||'',domain=opts.domain||'';
 const start=opts.start||0,lt=Math.max(0,t-start);
 const auraP=ease(clamp(lt/0.72));
 const breathe=1+0.035*Math.sin(Math.max(0,lt-0.55)*2.4);
 const icoP=limitedSpring(clamp((lt-0.04)/0.50)*3.6);
 const icoA=clamp((lt-0.04)/0.24);
 const sheenP=clamp((lt-0.52)/0.78);
 const wmP=ease(clamp((lt-0.22)/0.44));
 const tgP=ease(clamp((lt-0.38)/0.44));
 const urlP=ease(clamp((lt-0.50)/0.42));
 if(opts.draw!==false&&lt>0){
  c.save();
  // Volumetric studio halo
  const rad=220*(0.72+0.28*auraP)*breathe;
  const g=c.createRadialGradient(cx,cy-18,8,cx,cy-18,rad);
  g.addColorStop(0,'rgba(29,86,224,'+(0.34*auraP).toFixed(3)+')');
  g.addColorStop(0.45,'rgba(60,232,255,'+(0.14*auraP).toFixed(3)+')');
  g.addColorStop(1,'rgba(12,26,75,0)');
  c.fillStyle=g;c.beginPath();c.arc(cx,cy-18,rad,0,Math.PI*2);c.fill();
  // Elevated official emblem box
  const sz=88,sc=0.78+0.22*icoP,iy=cy-86+18*(1-icoP);
  c.save();
  c.globalAlpha=icoA;
  c.translate(cx,iy);c.scale(sc,sc);
  c.fillStyle=TOKENS.colors.blue;
  c.beginPath();c.roundRect(-sz/2,-sz/2,sz,sz,20);c.fill();
  if(opts.logoImg&&opts.logoImg.complete&&opts.logoImg.naturalWidth){
   c.save();c.beginPath();c.roundRect(-sz/2,-sz/2,sz,sz,20);c.clip();
   c.drawImage(opts.logoImg,-sz/2,-sz/2,sz,sz);c.restore();
  }else{
   c.fillStyle=TOKENS.colors.paper;
   c.beginPath();c.moveTo(-18,-22);c.lineTo(18,-10);c.lineTo(18,22);c.lineTo(-18,10);c.closePath();c.fill();
  }
  if(sheenP>0&&sheenP<1){
   c.save();c.beginPath();c.roundRect(-sz/2,-sz/2,sz,sz,20);c.clip();
   const sx=mix(-sz*1.3,sz*1.3,sheenP);
   c.fillStyle='rgba(234,248,255,0.38)';
   c.beginPath();c.moveTo(sx,-sz);c.lineTo(sx+26,-sz);c.lineTo(sx+6,sz);c.lineTo(sx-20,sz);c.closePath();c.fill();
   c.restore();
  }
  c.restore();
  // Wordmark + tagline + domain pill
  if(wmP>0.01){
   c.save();c.globalAlpha=wmP;
   text(title+(accent?' '+accent:''),cx,cy+14+16*(1-wmP),52,TOKENS.colors.paper,'center');
   c.restore();
  }
  if(tagline&&tgP>0.01){
   c.save();c.globalAlpha=tgP*0.86;
   small(tagline,cx,cy+56+12*(1-tgP),TOKENS.colors.aqua,'center');
   c.restore();
  }
  if(domain&&urlP>0.01){
   c.save();c.globalAlpha=urlP;
   const py=cy+92+10*(1-urlP);
   c.fillStyle='rgba(234,248,255,0.10)';
   c.beginPath();c.roundRect(cx-78,py-16,156,32,16);c.fill();
   small(domain,cx,py+6,TOKENS.colors.paper,'center');
   c.restore();
  }
  c.restore();
 }
 return {auraP,icoP,sheenP,wmP,tgP,urlP};
}
