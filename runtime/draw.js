const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t,sm=x=>{x=clamp(x);return x*x*(3-2*x)},ease=x=>{x=clamp(x);return x*x*x*(10+x*(-15+6*x))},out=x=>1-(1-clamp(x))**4,P=(t,a,b)=>ease((t-a)/(b-a));

// One spring step response for the whole kit: stiffness / damping / mass -> f(t), f(0)=0, f(inf)=1.
function springResponse(t,stiffness,damping,mass){
 const w0=Math.sqrt(stiffness/mass),z=damping/(2*Math.sqrt(stiffness*mass));
 if(z>1){const s=Math.sqrt(z*z-1),r1=-z*w0+w0*s,r2=-z*w0-w0*s;return 1-(r2*Math.exp(r1*t)-r1*Math.exp(r2*t))/(r2-r1)}
 if(z===1)return 1-Math.exp(-w0*t)*(1+w0*t);
 const a=z*w0,wd=w0*Math.sqrt(1-z*z);
 return 1-Math.exp(-a*t)*(Math.cos(wd*t)+(a/wd)*Math.sin(wd*t));
}

function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function poly(points,col){c.fillStyle=col;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
function line(x,y,X,Y,col=dim,w=1){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function circ(x,y,r,col,stroke=false,w=1){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(stroke){c.strokeStyle=col;c.lineWidth=w;c.stroke()}else{c.fillStyle=col;c.fill()}}
function alpha(a,fn){if(a<=.001)return;c.save();c.globalAlpha*=clamp(a);fn();c.restore()}
function clip(x,y,w,h,fn,r=0){c.save();c.beginPath();if(r>0){const k=Math.min(r,w*0.5,h*0.5);c.moveTo(x+k,y);c.arcTo(x+w,y,x+w,y+h,k);c.arcTo(x+w,y+h,x,y+h,k);c.arcTo(x,y+h,x,y,k);c.arcTo(x,y,x+w,y,k);c.closePath()}else c.rect(x,y,w,h);c.clip();fn();c.restore()}
function text(s,x,y,size,col=paper,weight=700,align='left',serif=true){c.fillStyle=col;serifDraw(s,x,y,size,{weight,align})}
function en(s,x,y,size,col=paper,align='left'){c.fillStyle=col;serifDraw(s,x,y,size,{weight:700,align,italic:true})}
function small(s,x,y,col=dim,align='left'){text(s,x,y,19,col,500,align)}
function image(im,x,y,w,h,blur=false){c.imageSmoothingEnabled=blur;c.drawImage(im,Math.round(x),Math.round(y),Math.round(w),Math.round(h));c.imageSmoothingEnabled=false}
