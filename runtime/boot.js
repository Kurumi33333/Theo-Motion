window.ready=(async()=>{if(typeof initContent==='function')await initContent()})();
window.duration=D;
window.renderAtTime=t=>{GATE_TRACE.events=[];GATE_TRACE.frame=null;c.setTransform(cv.width/W,0,0,cv.height/H,0,0);c.globalAlpha=1;c.imageSmoothingEnabled=false;t=Math.min(D-.000001,Math.max(0,t));background(t);c.save();drawContent(t);c.restore();header(t)};
window.ready.then(()=>{
  if(location.search.includes('render')||window.NO_PLAY){window.renderAtTime(0);return}
  let curT=0,playing=true,dragging=false,lastNow=performance.now();
  const st=document.createElement('style');
  st.textContent=`.tm-bar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99;display:flex;align-items:center;gap:10px;width:min(92vw,780px);padding:8px 14px;border-radius:999px;background:rgba(10,16,32,0.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(130,196,255,0.28);box-shadow:0 8px 28px rgba(0,0,0,0.42);font:600 12px/1 system-ui,-apple-system,sans-serif;color:#eef6ff;user-select:none;transition:opacity .2s}.tm-btn{appearance:none;border:0;background:rgba(130,196,255,0.16);color:#eef6ff;width:28px;height:28px;border-radius:50%;cursor:pointer;display:grid;place-items:center;font-size:12px;flex:0 0 auto}.tm-btn:hover{background:rgba(130,196,255,0.32)}.tm-track-wrap{position:relative;flex:1;height:22px;display:flex;align-items:center;cursor:pointer;touch-action:none}.tm-track{position:relative;width:100%;height:5px;border-radius:999px;background:rgba(255,255,255,0.18)}.tm-fill{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:#72d8ff;pointer-events:none}.tm-thumb{position:absolute;top:50%;width:13px;height:13px;border-radius:50%;background:#ffffff;border:2px solid #72d8ff;transform:translate(-50%,-50%);box-shadow:0 0 8px rgba(114,216,255,0.7);pointer-events:none}.tm-tick{position:absolute;top:-3px;width:2px;height:11px;background:rgba(255,255,255,0.45);border-radius:1px;transform:translateX(-50%);pointer-events:none}.tm-time{font-variant-numeric:tabular-nums;white-space:nowrap;color:#b9e5ff;min-width:92px;text-align:right}.tm-ch{white-space:nowrap;color:#eef6ff;opacity:.88;max-width:74px;overflow:hidden;text-overflow:ellipsis}`;
  document.head.appendChild(st);
  const bar=document.createElement('div');bar.className='tm-bar';
  const btn=document.createElement('button');btn.className='tm-btn';btn.title='播放 / 暂停 (Space)';btn.textContent='⏸';
  const wrap=document.createElement('div');wrap.className='tm-track-wrap';
  const track=document.createElement('div');track.className='tm-track';
  const fill=document.createElement('div');fill.className='tm-fill';
  const thumb=document.createElement('div');thumb.className='tm-thumb';
  track.append(fill,thumb);
  const chs=(typeof JOB!=='undefined'&&Array.isArray(JOB.chapters))?JOB.chapters:[];
  chs.forEach(ch=>{if(ch.start>0&&ch.start<D){const tk=document.createElement('div');tk.className='tm-tick';tk.style.left=(ch.start/D*100)+'%';tk.title=ch.zh||ch.en||'';track.appendChild(tk)}});
  wrap.appendChild(track);
  const chLbl=document.createElement('span');chLbl.className='tm-ch';
  const tmLbl=document.createElement('span');tmLbl.className='tm-time';
  bar.append(btn,wrap,chLbl,tmLbl);
  document.body.appendChild(bar);
  function syncUI(){
    const p=Math.min(1,Math.max(0,curT/D))*100;
    fill.style.width=p+'%';thumb.style.left=p+'%';
    tmLbl.textContent=curT.toFixed(2)+'s / '+D.toFixed(1)+'s';
    let name='';for(let i=0;i<chs.length;i++){if(curT>=chs[i].start)name=chs[i].zh||chs[i].en||''}
    chLbl.textContent=name;
    btn.textContent=playing?'⏸':'▶';
  }
  function seekByClientX(clientX){
    const r=track.getBoundingClientRect();
    const u=Math.min(1,Math.max(0,(clientX-r.left)/Math.max(1,r.width)));
    curT=u*D;
    window.renderAtTime(curT);
    syncUI();
  }
  btn.addEventListener('click',()=>{playing=!playing;lastNow=performance.now();syncUI()});
  wrap.addEventListener('pointerdown',e=>{dragging=true;wrap.setPointerCapture(e.pointerId);seekByClientX(e.clientX)});
  wrap.addEventListener('pointermove',e=>{if(dragging)seekByClientX(e.clientX)});
  wrap.addEventListener('pointerup',e=>{if(dragging){dragging=false;lastNow=performance.now()}});
  wrap.addEventListener('pointercancel',()=>{dragging=false;lastNow=performance.now()});
  window.addEventListener('keydown',e=>{
    if(e.code==='Space'){e.preventDefault();playing=!playing;lastNow=performance.now();syncUI()}
    else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      e.preventDefault();const step=e.shiftKey?1.0:0.1;
      curT=(curT+(e.code==='ArrowRight'?step:-step)+D)%D;
      window.renderAtTime(curT);lastNow=performance.now();syncUI();
    }
  });
  function loop(now){
    const dt=(now-lastNow)/1000;lastNow=now;
    if(playing&&!dragging){curT=(curT+Math.min(0.1,Math.max(0,dt)))%D;window.renderAtTime(curT);syncUI()}
    requestAnimationFrame(loop);
  }
  window.renderAtTime(0);syncUI();requestAnimationFrame(loop);
});
