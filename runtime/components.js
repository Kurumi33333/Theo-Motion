// Geometry extension: explicitly opt-in. The approved V12 header remains the default.
// IQD is the default geometric plate renderer; all visible layers have independent vertices.
function angularPlate(x,y,w,h,{fill=paper,accent=aqua,cut=18,offset=5,progress=1,variant='editorial'}={}){
 const p=clamp(progress);if(!p)return;
 const f=QUAD_GEOMETRY.layout(variant,p,x,y,w,h);
 if(fill!==accent)for(const layer of f.layers.filter(l=>l.role!=='face'))poly(layer.points,layer.role==='back'?blue:accent);
 poly(f.layers.find(l=>l.role==='face').points,fill);
}
// Stepped title-plate entrance on the 12fps type clock: [dx, dy, scale, rotationDeg]
// around the plate centre. One shared table drives the runtime header and the shelf preset demo;
// the three frames settle monotonically from lower-left without overshooting into the title,
// and exit frames replay the entry frames (1,0) in reverse.
const PLATE_ENTRANCE={
 fps:TOKENS.motion.typeFPS,
 frames:3,
 exitFrames:2,
 delay:0,
 variants:Object.keys(QUAD_GEOMETRY.presets),
 steps:[[-18,26,.78,-4],[-7,9,.93,-1.2],[0,0,1,0]],
 state(index){
  const i=Math.max(0,Math.min(this.steps.length-1,Math.floor(index))),s=this.steps[i];
  return {dx:s[0],dy:s[1],scale:s[2],rot:s[3],phase:i/(this.steps.length-1)};
 },
 count(length,index){
  const i=Math.max(0,Math.min(this.frames-1,Math.floor(index)));
  const span=Math.max(1,this.frames-2);
  return Math.min(length,Math.max(1,Math.ceil(length*Math.min(1,i/span))));
 },
 exitIndex(frame){
  return this.frames-2-Math.max(0,Math.min(this.exitFrames-1,Math.floor(frame)));
 }
};
function plateCN(s,x,baseline,size,age,exit=-1){
 const limits=titlePlateLimits();
 if(typeof s!=="string"||Array.from(s).length>limits.maxChars)throw Error("Title plate text exceeds "+limits.maxChars+" chars: "+String(s));
 const n=Math.floor(age*PLATE_ENTRANCE.fps);if(n<0||exit>=PLATE_ENTRANCE.exitFrames/PLATE_ENTRANCE.fps)return;
 c.save();
 const measured=serifMetrics(s,size,700).width,h=76,w=Math.max(120,Math.min((measured+28)*1.5,h*limits.maxWidthRatio));
 const key=JOB.chapters.findIndex(ch=>ch.zh===s),family=QUAD_GEOMETRY.choose(JOB.title||'motionkit',Math.max(0,key));
 const index=exit>=0?PLATE_ENTRANCE.exitIndex(exit*PLATE_ENTRANCE.fps):n,step=PLATE_ENTRANCE.state(index);
 const px=x-15,py=baseline-41,cx=px+w/2,cy=py+h/2;
 c.translate(cx+step.dx*w/300,cy+step.dy*h/76);c.rotate(step.rot*Math.PI/180);c.scale(step.scale,step.scale);c.translate(-cx,-cy);
 drawQuadPlate(px,py,w,h,{variant:family,phase:step.phase,stepped:true});
 const rest=QUAD_GEOMETRY.layout(family,1,px,py,w,h,{stagger:true,stepped:true}).safe;
 const fontSize=Math.min(size,(rest[2]-rest[0]-10)*size/Math.max(1,measured),(rest[3]-rest[1])*1.08);
 const count=PLATE_ENTRANCE.count(s.length,index);
 const left=(rest[0]+rest[2])/2-measured*fontSize/size/2;
 text(s.slice(0,count),left,(rest[1]+rest[3])/2+fontSize*.32,fontSize,ink,700,'left',true);c.restore();
}
function arrow(x,y,X,Y,col=aqua,width=3){line(x,y,X,Y,col,width);const a=Math.atan2(Y-y,X-x);poly([[X,Y],[X-13*Math.cos(a-.52),Y-13*Math.sin(a-.52)],[X-13*Math.cos(a+.52),Y-13*Math.sin(a+.52)]],col)}
function grid(x,y,w,h,nx,ny,col=TOKENS.colors.lineDepth){for(let i=0;i<=nx;i++)line(x+i*w/nx,y,x+i*w/nx,y+h,col,.7);for(let j=0;j<=ny;j++)line(x,y+j*h/ny,x+w,y+j*h/ny,col,.7)}
function pillessTag(s,x,y,{size=19,fill=blue,fg=paper}={}){c.save();const w=serifMetrics(s,size,700).width+34;angularPlate(x,y,w,size+15,{fill,accent:fill,cut:12,offset:0});text(s,x+9,y+size+4,size,fg,700);c.restore()}
function swatches(colors,x,y,w,h,gap=8){colors.forEach((col,i)=>rect(x+i*(w+gap),y,w,h,col))}
function chapterAt(t){return Math.max(0,Math.min(JOB.chapters.length-1,T.findIndex((v,i)=>i<T.length-1&&t>=v&&t<T[i+1])))}
function header(t){const i=chapterAt(t),ch=JOB.chapters[i],age=t-T[i],exit=i===JOB.chapters.length-1?-1:t-(T[i+1]-4/TOKENS.motion.typeFPS);if(exit>=4/TOKENS.motion.typeFPS)return;let g=Math.floor(age*TOKENS.motion.typeFPS);if(g<0)return;
 text(String(i+1).padStart(2,'0'),47,46,19,aqua,800);
 const left=44;const available=710;let size=Math.min(ch.titleSize||65,65*available/Math.max(1,serifMetrics(ch.en,65,700).width));
 steppedEn(ch.en,left,113,size,paper,age,exit);
 if(!JOB.hideHeaderZh){if(JOB.style==='geometry-plates')plateCN(ch.zh,50,159,32,age-PLATE_ENTRANCE.delay,exit);else steppedCN(ch.zh,50,159,32,age-.12,exit);}
 if(ch.icon!==null&&ch.icon!==undefined){
  const iconAge=age-0.06;
  if(iconAge>=0){
   const ps=TOKENS.motion.promptSpring||{stiffness:320,damping:18.5,mass:0.65};
   const outDur=4/TOKENS.motion.typeFPS;
   const uOut=exit>=0?ease(clamp(exit/outDur)):0;
   const scIn=Math.max(0,springResponse(iconAge,ps.stiffness,ps.damping,ps.mass));
   const sc=scIn*mix(1,0.35,uOut);
   const ia=clamp(iconAge/0.11)*(1-uOut);
   if(ia>0.005&&sc>0.01){
    const xx=780,yy=63,sz=51,cx=xx+sz*0.5,cy=yy+sz*0.5;
    c.save();c.translate(cx,cy);c.scale(sc,sc);c.translate(-cx,-cy);
    alpha(ia,()=>semantic(ch.icon,xx,yy,sz));
    c.restore();
   }
  }
 }
}
function background(t){const mode=brandBackgroundMode(JOB);brandBackground(t,mode,chapterAt(t),JOB.chapters.map(ch=>ch.wave));rect(0,677,W,43,TOKENS.colors.stage);line(48,677,912,677,TOKENS.colors.footerLine,1);line(48,677,48+864*clamp(t/D),677,aqua,2);small(JOB.series||'THEORYU / MOTION',48,705,dim)}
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
 if(m&&m.t!=null){const tt=m.t,s0=m.start,e0=m.end,fr=m.from||[-68,0],outp=S(tt,e0-.3,e0),u=clamp((tt-s0)/.6),ro=out(u),a=ep(tt,s0,s0+.18)*(1-outp);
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
   const rn=rot(n);if(rn[2]<=.03)return;
   const rv=fv.map(rot),nd=Math.max(0,rn[0]*Ld[0]+rn[1]*Ld[1]+rn[2]*Ld[2])*(.25+.75*clamp(lit)),isHero=pc.hero===fi;
   const col=isHero?C.oceanMid:(nd>.62?pal[0]:nd>.3?pal[1]:pal[2]),f={pts:rv.map(proj),col,ec:isHero?C.aqua:ed[0],ew:isHero?3.2:ed[1],z:rv.reduce((t,q)=>t+q[2],0)/rv.length,pips:[]};
   if(pc.pips&&fv.length===4){const uV=[0,1,2].map(i=>(fv[1][i]-fv[0][i])/2),vV=[0,1,2].map(i=>(fv[3][i]-fv[0][i])/2),ce=cen(fv);
    for(const[pu,pv]of PM[PIPS[fi]]){const q=proj(rot([0,1,2].map(i=>ce[i]+uV[i]*pu*.48+vV[i]*pv*.48)));f.pips.push([q[0],q[1],5.6*q[2]*(radius/40)*Math.sqrt(Math.max(.25,rn[2]))])}f.pc=isHero?C.aqua:C.paper}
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

 // Compact elliptical soft bloom hugging the capsule (never reaches y=677 footer or canvas bottom)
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
