#!/usr/bin/env python3
"""Offline frame rendering. Requires Python 3.10+, playwright, Chromium, FFmpeg/ffprobe, installed fonts."""
import argparse,base64,hashlib,io,json,math,shutil,subprocess,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
p=argparse.ArgumentParser();p.add_argument('html',type=Path);p.add_argument('--out',type=Path);p.add_argument('--width',type=int,default=1920);p.add_argument('--fps',type=int,default=60);p.add_argument('--seconds',type=float);p.add_argument('--check-only',action='store_true');p.add_argument('--chromium');a=p.parse_args()
if a.out is None:a.out=a.html.with_suffix('.mp4')
_orp=Path(__file__).resolve().parents[1]/'output'
try:_rel=a.out.resolve().relative_to(_orp)
except ValueError:_rel=None
if _rel is not None and len(_rel.parts)<2:p.error('outputs go in output/<project>/<file>, one folder per project (scratch: output/_scratch/<task>/)')
if a.width%8 or a.width<320 or a.fps<=0: p.error('width must be divisible by 8, fps > 0')
w=a.width;h=w*3//4;a.out.parent.mkdir(parents=True,exist_ok=True)
ROOT=Path(__file__).resolve().parents[1]
manifest=json.loads((ROOT/'brand/theoryu.tokens.json').read_text(encoding='utf-8'))
runtime_tokens=json.loads((ROOT/'runtime/tokens.json').read_text(encoding='utf-8'))
repo_registry=json.loads((ROOT/'component-registry.json').read_text(encoding='utf-8'))
animation_registry=json.loads((ROOT/'animation-registry.json').read_text(encoding='utf-8'))
typo=manifest['typography']['gate']
for key in ('minFontPx','maxCharsPerLine','maxCharsPerFrame','maxTextRunsPerFrame'): assert isinstance(typo,dict) and typo.get(key,0)>0, 'typography.gate missing '+key+' in brand manifest'
assert runtime_tokens['brand']['typography']['gate']==typo,'brand manifest and runtime/tokens.json typography.gate disagree'
for key in ('spring','rhythm','gsapEase'): assert runtime_tokens['motion'][key]==manifest['motion'][key],'brand manifest and runtime/tokens.json motion.'+key+' disagree'
node_bin=shutil.which('node');assert node_bin,'node is required for the runtime contract check'
contract=json.loads(subprocess.check_output([node_bin,str(ROOT/'scripts/anim_contract.cjs')],text=True,encoding='utf-8'))
# Component onboarding fallback: every registered API must exist in the runtime, and no runtime
# function may skip registration or the explicit INTERNAL allowlist in scripts/runtime_inventory.cjs.
inv=contract['inventory']
assert not inv['missingDefinitions'],'Registered runtime API missing an implementation: '+', '.join(inv['missingDefinitions'])
assert not inv['unregistered'],'Unregistered runtime function (register it in component-registry.json or add it to scripts/runtime_inventory.cjs INTERNAL with a reason): '+', '.join(inv['unregistered'])
def find_chromium(explicit):
 import os,glob
 if explicit:return explicit
 if os.environ.get('CHROMIUM_PATH'):return os.environ['CHROMIUM_PATH']
 for n in ('chromium','chromium-browser','google-chrome','chrome'):
  f=shutil.which(n)
  if f:return f
 home=Path.home();roots=[os.environ.get('PLAYWRIGHT_BROWSERS_PATH'),os.path.join(os.environ.get('LOCALAPPDATA',''),'ms-playwright'),str(home/'.cache'/'ms-playwright'),str(home/'Library'/'Caches'/'ms-playwright')]
 pats=['chromium-*/chrome-win64/chrome.exe','chromium-*/chrome-win/chrome.exe','chromium-*/chrome-linux/chrome','chromium-*/chrome-mac/Chromium.app/Contents/MacOS/Chromium']
 for r in roots:
  if not r:continue
  for pat in pats:
   hits=sorted(glob.glob(os.path.join(r,pat)),key=lambda x:int(''.join(c for c in Path(x).parts[-3 if 'chrome-' in x else -2].split('-')[-1] if c.isdigit()) or 0),reverse=True)
   if hits:return hits[0]
 for f in (r'C:\Program Files\Google\Chrome\Application\chrome.exe',r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'):
  if os.path.exists(f):return f
 return None
# Text is already outlined at build time. Emoji icons may use platform fonts.
with sync_playwright() as pw:
 exe=find_chromium(a.chromium)
 if not exe:
  print('No Chromium found; installing Playwright Chromium once (python -m playwright install chromium)...',file=sys.stderr)
  subprocess.run([sys.executable,'-m','playwright','install','chromium'],check=True)
 browser=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(a.html.read_text(encoding='utf-8').replace('<script>','<script>window.NO_PLAY=true;',1));page.evaluate('window.ready');page.evaluate('document.fonts.ready');page.evaluate('([w,h])=>{const c=document.querySelector("canvas");c.width=w;c.height=h}',[w,h]);d=page.evaluate('window.duration');assert d>0
 artifact=page.evaluate("""()=>{
  const ts=[-0.1,0,0.01,0.03,0.05,0.08,0.12,0.16,0.2,0.28,0.4,0.6,0.9],P=PLATE_ENTRANCE,sp=TOKENS.motion.spring;
  return {tokens:TOKENS,sampleTimes:ts,
   plate:{fps:P.fps,frames:P.frames,exitFrames:P.exitFrames,delay:P.delay,variants:Array.from(P.variants),steps:P.steps,
    states:Array.from({length:P.frames},(_,i)=>P.state(i)),
    counts:Array.from({length:P.frames},(_,i)=>P.count(4,i)),
    exitIndices:Array.from({length:P.exitFrames},(_,k)=>P.exitIndex(k))},
   spring:ts.map(t=>springResponse(t,sp.stiffness,sp.damping,sp.mass)),
   limited:ts.map(t=>limitedSpring(t)),
   runtimeApis:Array.from(new Set(Object.values(COMPONENT_REGISTRY.components).flat())).map(n=>[n,eval('typeof '+n)])};
 }""")
 assert artifact['tokens']==runtime_tokens,'Artifact TOKENS drifted from runtime/tokens.json: rebuild the HTML instead of editing it; gate limits come from the brand manifest'
 missing_apis=[name for name,kind in artifact['runtimeApis'] if kind!='function']
 assert not missing_apis,'Artifact missing runtime API implementation: '+', '.join(missing_apis)
 plate=artifact['plate'];expected=contract['plate']
 for key in ('fps','frames','exitFrames','delay','variants','steps','states','counts','exitIndices'):
  assert plate.get(key)==expected.get(key),'Artifact PLATE_ENTRANCE.'+key+' drifted from the runtime source: '+repr(plate.get(key))+' != '+repr(expected.get(key))
 spec=next(x['spec'] for x in animation_registry['animations'] if x.get('key')=='plate_stepped_entrance')
 assert (plate['fps'],plate['frames'],plate['exitFrames'],plate['delay'])==(spec['fps'],spec['frames'],spec['exitFrames'],spec['delay']) and spec['textFrames']==plate['frames'] and plate['variants']==spec['variants'],'Artifact PLATE_ENTRANCE drifted from animation-registry.json'
 assert artifact['sampleTimes']==contract['sampleTimes'],'Artifact sample grid mismatch'
 for name in ('spring','limited'):
  got,exp=artifact[name],contract[name];assert len(got)==len(exp)
  for i,(g,e) in enumerate(zip(got,exp)): assert math.isclose(g,e,rel_tol=0,abs_tol=1e-12),'Artifact '+name+' curve drifted at sample '+str(i)+': '+repr(g)+' != '+repr(e)
 page.evaluate("""()=>{window.__textAudit=[];const base=serifDraw;serifDraw=function(value,x,y,size,options){window.__textAudit.push([String(value),Number(size)]);return base(value,x,y,size,options)};}""")
 text_seen={'frames':0,'min_font_px':None,'max_chars_per_frame':0,'max_text_runs_per_frame':0}
 def audit_text(t):
  records=page.evaluate('()=>{const r=window.__textAudit;window.__textAudit=[];return r}')
  runs=len(records);chars=sum(len(s) for s,_ in records)
  for s,sz in records: assert sz>=typo['minFontPx'],'Text below min font size: %.1fpx < %spx for %r at %.2fs'%(sz,typo['minFontPx'],s[:20],t)
  assert runs<=typo['maxTextRunsPerFrame'],'Text density: %d runs > %s per frame at %.2fs'%(runs,typo['maxTextRunsPerFrame'],t)
  assert chars<=typo['maxCharsPerFrame'],'Text density: %d chars > %s per frame at %.2fs'%(chars,typo['maxCharsPerFrame'],t)
  text_seen['frames']+=1;text_seen['max_chars_per_frame']=max(text_seen['max_chars_per_frame'],chars);text_seen['max_text_runs_per_frame']=max(text_seen['max_text_runs_per_frame'],runs)
  if records:
   mn=min(sz for _,sz in records);text_seen['min_font_px']=mn if text_seen['min_font_px'] is None else min(text_seen['min_font_px'],mn)
 def frame(t):
  s=page.evaluate('(t)=>{window.renderAtTime(t);return document.querySelector("canvas").toDataURL("image/png").split(",")[1]}',t)
  if errors:raise RuntimeError(errors)
  audit_text(t)
  return base64.b64decode(s)
 ts=[0.0,.15,d*.17,d*.34,d*.5,d*.67,d*.83,d-.03];
 boundaries=page.evaluate('JOB.chapters.map(c=>c.start)');audit_times=sorted(set(ts+[max(0,min(d-.00001,b+dt)) for b in boundaries for dt in [-.6,-.2,0,.2,.6]]+[i/12 for i in range(math.ceil(d*12))]));
 plan=page.evaluate('COMPONENT_PLAN');registry=page.evaluate('COMPONENT_REGISTRY');observed={}
 assert registry==repo_registry,'Artifact COMPONENT_REGISTRY drifted from component-registry.json: rebuild the HTML instead of editing it'
 canonical_role=lambda r: repo_registry['aliases'].get(r,r)
 prototype_only=[]
 for e in plan['elements']:
  if canonical_role(e.get('role')) not in repo_registry['components']:
   assert e.get('mode')=='new' and e.get('onboarding')=='prototype-only','Unregistered role '+repr(e.get('role'))+' in element '+repr(e.get('id'))+' must be planned mode:"new" with onboarding:"prototype-only" (project-local prototype; not in the shared library)'
   prototype_only.append({'id':e['id'],'role':e['role'],'reason':e.get('reason','')})
 for t in audit_times:
  events=page.evaluate('(t)=>{window.renderAtTime(t);return window.motionkitTrace()}',t)
  if errors:raise RuntimeError(errors)
  audit_text(t)
  for e in events:observed.setdefault(e['id'],set()).update(e['apis'])
 for e in plan['elements']:
  assert e['id'] in observed,'Never executed: '+e['id']
  if e['mode']=='reuse':assert e['api'] in observed[e['id']],'Missing executed API: '+e['id']
  else:
   for dep in e.get('dependencies',[]):assert observed[e['id']].intersection(registry['components'][registry['aliases'].get(dep,dep)]),'Missing executed dependency: '+e['id']+' '+dep
 a.out.with_suffix('.gate.json').write_text(json.dumps({'status':'PASS_RUNTIME_TRACE','sample_count':len(audit_times),'observed':{k:sorted(v) for k,v in observed.items()},'text_gate':text_seen,'limits':typo,'onboarding':{'registered_roles':len(repo_registry['components']),'prototype_only':prototype_only,'library_entry_required':bool(prototype_only)},'visual_review_required':True},indent=2),encoding='utf-8');
 if prototype_only: print('ONBOARDING: %d prototype-only element(s) are not in the shared library: %s' % (len(prototype_only), ', '.join(x['id']+' ('+x['role']+')' for x in prototype_only)))
 f0=frame(ts[3]);frame(ts[-1]);assert hashlib.sha256(f0).digest()==hashlib.sha256(frame(ts[3])).digest(),'Non-deterministic frame'
 board=Image.new('RGB',(1280,1040),'#071326');draw=ImageDraw.Draw(board)
 for i,t in enumerate(ts):
  im=Image.open(io.BytesIO(frame(t))).convert('RGB');im.thumbnail((320,240));x=(i%4)*320;y=(i//4)*260;board.paste(im,(x,y));draw.text((x+6,y+242),f'{t:.2f}s',fill='white')
 board=board.crop((0,0,1280,520));board.save(a.out.with_suffix('.storyboard.jpg'),quality=94)
 if not a.check_only:
  duration=min(d,a.seconds) if a.seconds is not None else d;n=math.ceil(duration*a.fps-1e-8);assert n>0
  cmd=['ffmpeg','-y','-hide_banner','-loglevel','error','-f','image2pipe','-vcodec','png','-framerate',str(a.fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',str(a.out)]
  proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
  try:
   for i in range(n):
    proc.stdin.write(frame(i/a.fps))
    if i%120==0:print(f'{i}/{n}',flush=True)
  finally:
   proc.stdin.close();code=proc.wait()
  if code:raise RuntimeError('FFmpeg failed')
  probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,avg_frame_rate,nb_frames,codec_name,duration','-of','json',str(a.out)]));s=probe['streams'][0];assert (s['width'],s['height'],s['codec_name'])==(w,h,'h264') and int(s['nb_frames'])==n;print(json.dumps(probe,indent=2))
  sheet=a.html.parent/'audio.json'
  if sheet.is_file():  # optional sound effects: cue sheet next to the html (build.py copies it from the project)
   wav=a.out.with_suffix('.sfx.wav');tmp=a.out.with_suffix('.mux.mp4')
   subprocess.run([sys.executable,str(Path(__file__).with_name('sfx.py')),'mix',str(sheet),'--duration',f'{duration:.3f}','--out',str(wav)],check=True)
   subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-i',str(a.out),'-i',str(wav),'-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(tmp)],check=True)
   tmp.replace(a.out);wav.unlink();print('AUDIO: sound effects muxed from '+str(sheet))
 browser.close();print('PASS: deterministic frames, no browser errors, storyboard saved')
