#!/usr/bin/env node
// Static planning + scoped implementation checks. Acorn parses JS, not regex.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const acorn=require('acorn'),walk=require('acorn-walk');
const {auditRuntime:auditAsciiRuntime}=require('./ascii-density-gate.cjs');
const root=path.resolve(__dirname,'..');
const PROFILES=new Set(['mg','product-ui','game-fx','technical']);
function profileOf(job){return job.profile===undefined?'mg':job.profile}
const reg=JSON.parse(fs.readFileSync(path.join(root,'component-registry.json'),'utf8'));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'brand/theoryu.tokens.json'),'utf8'));
const titlePlate=manifest.geometry&&manifest.geometry.titlePlate;
const validIcon=value=>reg.semantic_icons.some(item=>value===item.id||value===item.name);
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
function literalNumber(node){
 if(!node)return null;
 if(node.type==='Literal'&&typeof node.value==='number')return node.value;
 if(node.type==='UnaryExpression'&&node.operator==='-'&&node.argument.type==='Literal'&&typeof node.argument.value==='number')return -node.argument.value;
 return null;
}
function check(job,source,plan,mode='code'){
 const issues=[],review=[],fail=(code,msg)=>issues.push({code,msg});
 const profile=profileOf(job);
 if(!PROFILES.has(profile))fail('PROFILE_UNKNOWN','Unknown work profile: '+profile);
 if(job.visualReview!==undefined&&!Array.isArray(job.visualReview))fail('VISUAL_REVIEW_SCHEMA','visualReview must be an array');
 if(['product-ui','game-fx','technical'].includes(profile)&&(!Array.isArray(job.visualReview)||!job.visualReview.length))fail('VISUAL_REVIEW_REQUIRED','Declare visualReview checkpoints for this profile');
 for(const v of Array.isArray(job.visualReview)?job.visualReview:[]){
  if(!v||!Number.isFinite(v.t)||v.t<0||!Number.isFinite(job.duration)||v.t>=job.duration||!Array.isArray(v.roi)||v.roi.length!==4||!v.roi.every(Number.isFinite)||v.roi[0]<0||v.roi[1]<0||v.roi[2]<=0||v.roi[3]<=0||v.roi[0]+v.roi[2]>1||v.roi[1]+v.roi[3]>1)fail('VISUAL_REVIEW_SCHEMA','Each checkpoint requires valid t and normalized roi [x,y,w,h]');
  for(const [key,max] of [['minContrast',127.5],['minFocusRatio',10],['minChange',255]])if(v&&v[key]!==undefined&&(!Number.isFinite(v[key])||v[key]<0||v[key]>max))fail('VISUAL_REVIEW_SCHEMA','Invalid '+key);
 }
 if(job.visualEvents!==undefined){
  if(!Array.isArray(job.visualEvents))fail('VISUAL_EVENTS','visualEvents must be an array');
  else for(const e of job.visualEvents)if(!e||![e.zoomInEnd,e.click,e.stateChange,e.zoomOutStart].every(Number.isFinite)||!(0<=e.zoomInEnd&&e.zoomInEnd<=e.click&&e.click<=e.stateChange&&e.stateChange<=e.zoomOutStart&&e.zoomOutStart<job.duration))fail('CLICK_CAUSAL_WINDOW','Invalid declared event order');
  else if(!Array.isArray(job.visualReview)||!job.visualReview.some(v=>v&&v.t===e.click)||!job.visualReview.some(v=>v&&v.t===e.stateChange&&v.minChange>0))fail('VISUAL_EVENT_EVIDENCE','Declare click and stateChange checkpoints with minChange on stateChange');
 }
 if(!titlePlate||!Number.isInteger(titlePlate.maxChars)||titlePlate.maxChars<1||!(typeof titlePlate.maxWidthRatio==='number'&&titlePlate.maxWidthRatio>=1)){
  fail('TITLE_PLATE_TOKEN','geometry.titlePlate limits missing or invalid in brand/theoryu.tokens.json');
  return {status:'BLOCK',issues,review};
 }
 const asciiReport=auditAsciiRuntime();
 for(const item of asciiReport.issues)fail('ASCII_DENSITY_GATE',item.message||item.code);
 const typoGate=manifest.typography&&manifest.typography.gate;
 if(!typoGate||!['minFontPx','maxCharsPerLine','maxCharsPerFrame','maxTextRunsPerFrame'].every(k=>Number.isFinite(typoGate[k])&&typoGate[k]>=1)){
  fail('TYPOGRAPHY_GATE_TOKEN','typography.gate limits missing or invalid in brand/theoryu.tokens.json');
  return {status:'BLOCK',issues,review};
 }
 if(typoGate.maxTextRunsPerFrame<1||typoGate.maxCharsPerFrame<1)fail('TYPOGRAPHY_GATE_TOKEN','typography.gate density limits must be positive');
 if(typoGate.minFontPx>19)fail('TYPOGRAPHY_GATE_TOKEN','small() draws at 19px, so typography.gate.minFontPx cannot exceed 19');
 for(const chapter of job.chapters||[]){
  if(chapter.icon!=null)fail('HEADER_ICON_FORBIDDEN','Top-right chapter header icons are forbidden (omit chapter.icon or set null): '+String(chapter.icon));
  const zh=typeof chapter.zh==='string'?chapter.zh:'';
  const count=Array.from(zh).length;
  if(!zh.trim())fail('TITLE_PLATE','Chapter title text is required');
  else if(count>titlePlate.maxChars)fail('TITLE_PLATE','Chapter title "'+zh+'" is '+count+' chars (max '+titlePlate.maxChars+')');
  const en=typeof chapter.en==='string'?chapter.en:'';
  if(en&&Array.from(en).length>typoGate.maxCharsPerLine)fail('TEXT_LINE_LENGTH','Chapter title "'+en+'" is '+Array.from(en).length+' chars (max '+typoGate.maxCharsPerLine+')');
 }
 const canonical=x=>reg.aliases[x]||x;
 if(!plan||!Array.isArray(plan.elements)||!plan.elements.length){fail('PLAN_REQUIRED','Create component-plan.json with elements before writing code');return {status:'BLOCK',issues,review}}
 const ids=new Set(),byId=new Map();
 for(const e of plan.elements){
  if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)){fail('ELEMENT_ID','Each element needs a unique id');continue}
  ids.add(e.id);byId.set(e.id,e);
  if(typeof e.role!=='string'||!e.role.trim()){fail('ROLE_REQUIRED',e.id+': role must be a registered role name, a registered alias, or a new role declared mode:"new"');continue}
  if(/progress[-_]?bar|timeline[-_]?bar|playback[-_]?bar|scrubber|footer[-_]?bar|footer[-_]?progress/i.test(e.id+' '+e.role))fail('PROGRESS_BAR_FORBIDDEN',e.id+': bottom progress bars and playback scrubbers are forbidden');
  const role=canonical(e.role),known=Object.hasOwn(reg.components,role);
  if(known){
   if(e.mode!=='reuse'||!reg.components[role].includes(e.api))fail('REUSE_REQUIRED',e.id+': '+role+' must use '+reg.components[role].join(' / '));
  }else{
   if(e.mode!=='new'||typeof e.reason!=='string'||!e.reason.trim()||!Array.isArray(e.dependencies))fail('NOVELTY_DECLARATION',e.id+': declare new capability, reason and dependencies');
   if(e.mode==='new'&&e.onboarding!=='prototype-only')fail('ONBOARDING_DECLARATION',e.id+': role "'+e.role+'" is not in component-registry.json. Pick one: (a) declare onboarding:"prototype-only" for a project-local prototype that never enters the shared library; (b) register the role in the library (runtime function, component-registry.json components + library, preview DEMOS demo, unregistered-function rule, npm run relock, version bump) and plan it as mode:"reuse" with its API; (c) reuse an existing role');
   if(e.mode==='new'&&e.onboarding==='prototype-only'&&typeof e.reason==='string'&&e.reason.trim()&&Array.isArray(e.dependencies))review.push({id:e.id,role:e.role,reason:e.reason,onboarding:'prototype-only',library:false});
   for(const d of e.dependencies||[]){if(!reg.components[canonical(d)])fail('UNKNOWN_DEPENDENCY',e.id+': '+d)}
  }
 }
 if(profile==='mg'&&job.style!=='geometry-plates')fail('PROFILE','New projects must use geometry-plates');
 const onboarding=review.map(r=>({id:r.id,role:r.role,action:r.onboarding,library:false,hint:'project-local prototype; not collected on the shelf; register it in the shared library (runtime function + component-registry.json components/library + preview DEMOS demo + unregistered-function rule + relock + version bump) before another work can reuse it'}));
 {
  const ch=Array.isArray(job.chapters)?job.chapters:[],MIN_WAVE_DELTA=160;
  for(let i=1;profile==='mg'&&i<ch.length;i++){const a=ch[i-1].wave,b=ch[i].wave;if(!Array.isArray(a)||!Array.isArray(b))continue;
   const d=[0,1,2,3].reduce((t,k)=>t+Math.abs((Number(b[k])||0)-(Number(a[k])||0)),0);
   if(d<MIN_WAVE_DELTA)fail('WAVE_POSE_DELTA','chapters '+i+' -> '+(i+1)+': background wave pose changes by only '+d+' (min '+MIN_WAVE_DELTA+', sum of |dx|+|dy|+|d roll|+|d size| on wave[0..3]). The background must visibly move between shots; give each chapter its own pose (reference work: 229-629)');}
 }
 if(mode==='plan')return {status:issues.length?'BLOCK':review.length?'REVIEW':'PASS',issues,review,onboarding};
 let ast;try{ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true})}catch(e){fail('PARSE',e.message);return {status:'BLOCK',issues,review,onboarding}}
 const approved=new Set(Object.values(reg.components).flat()),seen=new Map(),scopeNodes=new Set(),scopeIds=new Map(),parents=new Map();
 const bindVals=new Map(),bindCount=new Map();
 walk.simple(ast,{VariableDeclarator(n){if(n.id.type!=='Identifier')return;const k=n.id.name;bindCount.set(k,(bindCount.get(k)||0)+1);const v=literalNumber(n.init);if(v!=null)bindVals.set(k,v);else bindVals.delete(k)}});
 const numOf=(node)=>{const lit=literalNumber(node);if(lit!=null)return lit;if(node&&node.type==='Identifier'&&bindCount.get(node.name)===1&&bindVals.has(node.name))return bindVals.get(node.name);return null};
 const alphaFactor=(anc)=>{for(const a of anc||[])if(a.type==='CallExpression'&&a.callee.type==='Identifier'&&a.callee.name==='alpha'){const f=literalNumber(a.arguments[0]);if(f!=null&&f<0.6)return f}return null};
 const opaqueColor=(node)=>{if(!node)return false;if(node.type==='Literal'){if(typeof node.value!=='string')return false;const m=node.value.match(/^rgba\([^)]*,\s*([0-9.]+)\s*\)$/i);return m?Number(m[1])>=0.85:/^rgb/i.test(node.value)||node.value.startsWith('#')}return node.type==='Identifier'||node.type==='MemberExpression'||node.type==='LogicalExpression'||node.type==='ConditionalExpression'}
 const usesGlobalProgress=(node)=>{let hit=false;if(!node)return false;walk.simple(node,{BinaryExpression(b){if(b.operator==='/'&&b.left.type==='Identifier'&&b.left.name==='t'&&b.right.type==='Identifier'&&b.right.name==='D')hit=true}});return hit};
 let heroText=0,icon3d=0,solidStatic=0;
 const TEXT_API={text:{str:0,size:3},en:{str:0,size:3},small:{str:0,size:null},steppedEn:{str:0,size:3},steppedCN:{str:0,size:3}};
 const reserved=new Set([...approved,...reg.primitive,'element','drawContent','TOKENS','JOB','ASSETS','c','cv','W','H','D','T','SERIF_ART','window','document']);
 function callsIn(node){const calls=[];walk.simple(node,{CallExpression(n){if(n.callee.type==='Identifier')calls.push(n.callee.name)}});return calls}
 walk.fullAncestor(ast,(n,state,anc)=>{
  parents.set(n,anc.slice(0,-1));
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&n.callee.name==='element'){
   const [id,fn]=n.arguments;
   if(id?.type!=='Literal'||typeof id.value!=='string'||!byId.has(id.value)||!['ArrowFunctionExpression','FunctionExpression'].includes(fn?.type)){fail('ELEMENT_SCOPE','element(id, ()=>...) requires declared literal ID and inline callback');return}
   if(seen.has(id.value))fail('DUPLICATE_SCOPE',id.value+' declared more than once');
   seen.set(id.value,fn);scopeNodes.add(fn);scopeIds.set(fn,id.value);
   const e=byId.get(id.value),role=canonical(e.role),calls=callsIn(fn);
   if(e.mode==='reuse'&&!calls.includes(e.api))fail('MISSING_API',e.id+' must call '+e.api+' within its own scope');
   if(e.mode==='new')for(const d of e.dependencies||[]){if(!reg.components[canonical(d)]?.some(a=>calls.includes(a)))fail('MISSING_DEPENDENCY',e.id+' must reuse '+d)}
  }
 });
 walk.fullAncestor(ast,(n,_state,anc)=>{
  if(n.type==='CallExpression'){
   const f=n.callee;
   if(f.type==='Identifier'&&(f.name==='solid3d'||/^draw\w*3D$/.test(f.name))){icon3d++;if(f.name==='solid3d'&&n.arguments.length<9)solidStatic++}
   if(f.type==='Identifier'&&f.name==='semantic'){const arg=n.arguments[0];if(arg?.type==='Literal'&&!validIcon(arg.value))fail('ICON_SEMANTIC','Unknown semantic icon: '+String(arg.value));}
   if(f.type==='Identifier'&&Object.hasOwn(TEXT_API,f.name)){
    const line=n.loc.start.line,spec=TEXT_API[f.name],strArg=n.arguments[spec.str];
    if(strArg&&strArg.type==='Literal'&&typeof strArg.value==='string'){
     const len=Array.from(strArg.value).length;
     if(len>typoGate.maxCharsPerLine)fail('TEXT_LINE_LENGTH',f.name+' text "'+strArg.value+'" is '+len+' chars (max '+typoGate.maxCharsPerLine+') at '+line);
    }
    if(spec.size!=null){const hz=numOf(n.arguments[spec.size]);if(hz!=null&&hz>=96&&['text','en'].includes(f.name))heroText++;const sz=literalNumber(n.arguments[spec.size]);if(sz!=null&&sz<typoGate.minFontPx)fail('TEXT_MIN_SIZE',f.name+' font size '+sz+' < '+typoGate.minFontPx+' at '+line);}
   }
   if(f.type==='Identifier'&&f.name==='line'){
    const x1=numOf(n.arguments[0]),y1=numOf(n.arguments[1]),x2=numOf(n.arguments[2]),y2=numOf(n.arguments[3]);
    const span=(x1!=null&&x2!=null)?Math.abs(x2-x1):null;
    const isBottomHoriz=(y1!=null&&y2!=null&&y1>=650&&y2>=650&&Math.abs(y1-y2)<=4);
    if(usesGlobalProgress(n.arguments[2])||usesGlobalProgress(n.arguments[0])||(isBottomHoriz&&(span==null||span>=200))){
     fail('PROGRESS_BAR_FORBIDDEN','Bottom progress bar / footer line is forbidden at '+n.loc.start.line);
    }
   }
   if(f.type==='Identifier'&&f.name==='rect'){
    const y=numOf(n.arguments[1]),w=numOf(n.arguments[2]),h=numOf(n.arguments[3]);
    if(usesGlobalProgress(n.arguments[2])||(y!=null&&y>=650&&h!=null&&h<=16&&(w==null||w>=200))){
     fail('PROGRESS_BAR_FORBIDDEN','Bottom progress bar / footer rect is forbidden at '+n.loc.start.line);
    }
    if(w!=null&&h!=null&&w>=380&&h>=280&&w*h>=0.20*960*720&&opaqueColor(n.arguments[4])&&alphaFactor(anc)==null){
     const scopeFn=(anc||[]).find(a=>scopeIds.has(a));
     const el=scopeFn?byId.get(scopeIds.get(scopeFn)):null;
     const role=el&&typeof el.role==='string'?canonical(el.role):'';
     if(role!=='pixel_tile_stage')fail('OPAQUE_PANEL','Opaque full-bleed panel hides the ASCII background; draw directly on the canvas (the '+Math.round(w*h/(960*720)*100)+'% stage plate is reserved for a pixel_tile_stage reveal) at '+n.loc.start.line);
    }
   }
   if(f.type==='MemberExpression'&&f.object.type==='Identifier'&&f.object.name==='c'){
    const k=f.computed?f.property.value:f.property.name;
    if(['fillText','strokeText','measureText','fillRect','strokeRect','beginPath','lineTo','bezierCurveTo','arc','fill','stroke'].includes(k))fail('RAW_CANVAS','Use runtime wrappers instead of c.'+k+' at '+n.loc.start.line);
   }
   if(job.three!==true&&f.type==='MemberExpression'&&!f.computed){
    const rawCanvasMethods=['fillRect','strokeRect','fillText','strokeText','measureText','beginPath','moveTo','lineTo','bezierCurveTo','arcTo','clearRect','drawImage','putImageData','createImageData','createPattern','getContext'];
    if(rawCanvasMethods.includes(f.property.name))fail('RAW_CANVAS','Use runtime primitives instead of raw canvas .'+f.property.name+' at '+n.loc.start.line);
    if(f.property.name==='createElement'&&n.arguments[0]&&n.arguments[0].type==='Literal'&&n.arguments[0].value==='canvas')fail('RAW_CANVAS','Do not create offscreen canvases in 2D projects; use runtime primitives (job.three:true is reserved for the 3D plate) at '+n.loc.start.line);
   }
   if(f.type==='Identifier'&&(approved.has(f.name)||reg.primitive.includes(f.name))&&!['S','ep','ease','out','mix','clamp','serifMetrics'].includes(f.name)){
    if(!(parents.get(n)||[]).some(p=>scopeNodes.has(p)))fail('UNSCOPED_DRAW',f.name+' must be inside element(id, callback)');
   }
  }
  if(job.three!==true&&n.type==='MemberExpression'&&!n.computed&&['fillStyle','strokeStyle','imageSmoothingEnabled','imageSmoothingQuality','globalAlpha','font'].includes(n.property.name)){
   fail('RAW_CANVAS','Do not touch raw canvas state .'+n.property.name+' at '+n.loc.start.line);
  }
  if(n.type==='FunctionDeclaration'&&n.id&&reserved.has(n.id.name)&&n.id.name!=='drawContent')fail('SHADOW_RUNTIME','Do not redefine '+n.id.name);
  if(n.type==='VariableDeclarator'&&n.id.type==='Identifier'&&reserved.has(n.id.name))fail('SHADOW_RUNTIME','Do not redefine '+n.id.name);
  if(n.type==='AssignmentExpression'&&n.left.type==='Identifier'&&reserved.has(n.left.name))fail('MUTATE_RUNTIME','Do not assign '+n.left.name);
  if(n.type==='Literal'&&typeof n.value==='string'&&/^#[0-9a-f]{3,8}$/i.test(n.value))fail('RAW_COLOR','Use TOKENS.colors instead of '+n.value);
 });
 for(const id of ids)if(!seen.has(id))fail('MISSING_SCOPE',id+' is planned but not implemented');
 // CLICK_CAUSAL_WINDOW: if a uiDomCursor click keyframe declares zoomWindow:[zoomInEnd,zoomOutStart], click t must fall inside it
 if(mode==='code'&&source){
  const reClick=/\{[^{}]*click\s*:\s*true[^{}]*\}/g;
  let m;
  while((m=reClick.exec(source))!==null){
   const block=m[0];
   const tm=block.match(/\bt\s*:\s*([0-9]+(?:\.[0-9]+)?)/);
   const zm=block.match(/zoomWindow\s*:\s*\[\s*([0-9]+(?:\.[0-9]+)?)\s*,\s*([0-9]+(?:\.[0-9]+)?)\s*\]/);
   if(tm&&zm){
    const ct=Number(tm[1]),z0=Number(zm[1]),z1=Number(zm[2]);
    if(ct<z0||ct>z1)fail('CLICK_CAUSAL_WINDOW','Cursor click at t='+ct+' falls outside close-up zoomWindow ['+z0+', '+z1+']');
   }
  }
  // BRAND_LOGO_PLACEHOLDER: single-letter text placeholder inside brand lockup / sidebar logo without explicit placeholderLogo:true
  const hasPlaceholderOpt=/placeholderLogo\s*:\s*true/.test(source);
  if(!hasPlaceholderOpt&&/(class="hp-logo"[^>]*>\s*[A-Z]\s*<\/div>|id="hp-brand-end"[\s\S]{0,420}>\s*[A-Z]\s*<\/div>)/.test(source)){
   review.push({id:'brand_logo',role:'brand_lockup',reason:'Single-letter brand logo placeholder detected; wire official brand logo asset or set placeholderLogo:true',onboarding:'review',library:true});
  }
 }
 return {status:issues.length?'BLOCK':review.length?'REVIEW':'PASS',issues,review,onboarding,heroText,icon3d,solidStatic,source_sha256:digest(source),plan_sha256:digest(JSON.stringify(plan)),job_sha256:digest(JSON.stringify(job))};
}

function checkAlphaFlicker(counts, label, maxDrop = 0.15) {
 if (!Array.isArray(counts) || counts.length < 3) return [];
 const sorted = counts.slice().sort((a, b) => a - b);
 const mid = Math.floor(sorted.length / 2);
 const med = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
 if (med <= 0) return [];
 const out = [];
 for (let i = 0; i < counts.length; i++) {
  const drop = (med - counts[i]) / med;
  if (drop > maxDrop) {
   out.push({ code: 'ALPHA_FRAME_FLICKER', msg: label + '[' + i + '] opaque pixels dropped ' + (drop * 100).toFixed(1) + '% below median (' + counts[i] + ' vs ' + Math.round(med) + ')' });
  }
 }
 return out;
}

module.exports={check,checkAlphaFlicker};
if(require.main===module){
 try{
  const mode=process.argv[2],project=path.resolve(process.argv[3]||'.');
  if(!['plan','code'].includes(mode))throw Error('Usage: node scripts/gate.cjs plan|code PROJECT');
  const job=JSON.parse(fs.readFileSync(path.join(project,'job.json'),'utf8'));
  const plan=JSON.parse(fs.readFileSync(path.join(project,'component-plan.json'),'utf8'));
  const source=mode==='code'?fs.readFileSync(path.join(project,'content.js'),'utf8'):'';
  const r=check(job,source,plan,mode);
  const rel=path.relative(path.resolve(__dirname,'..'),project).split(path.sep).join('/');
  const KNOWN=['examples/hd2d-texture-pipeline'];
  if(/^examples(\/|$)/.test(rel)&&!KNOWN.includes(rel))r.issues.push({code:'PROJECT_LOCATION',msg:'examples/ holds locked reference works only. Put a new work in projects/<name>/ (or output/<name>/), never under examples/'});
  if(!/^(examples|templates)(\/|$)/.test(rel)){
   const selFile=path.resolve(__dirname,'..','preset-selection.json');
   if(fs.existsSync(selFile)){
    const sel=JSON.parse(fs.readFileSync(selFile,'utf8')).preset;
    if(job.background!==sel)r.issues.push({code:'BACKGROUND_MISMATCH',msg:'job.background "'+job.background+'" differs from preset-selection.json preset "'+sel+'". The user\'s choice is final'});
   }else if(!process.argv.includes('--user-unavailable'))r.issues.push({code:'BACKGROUND_NOT_ASKED',msg:'preset-selection.json not found. Run npm run picker:serve, give the user http://127.0.0.1:4780/picker and wait for their choice. Use --user-unavailable only when the user said they cannot choose or it is a non-interactive run'});
  }
  if(mode==='code'&&profileOf(job)==='mg'&&!r.heroText)r.issues.push({code:'TEXT_CLOSEUP',msg:'No text close-up shot: draw at least one text()/en() call with size >= 96 as a full-screen typographic hero beat (push-in / magnifier lens, staggered entrance and exit)'});
  if(mode==='code'&&profileOf(job)==='mg'&&r.heroText&&!r.icon3d)r.issues.push({code:'TEXT_CLOSEUP_ICON',msg:'The text close-up needs a 3D icon beside the hero word: call solid3d(kind,cx,cy,radius,rx,ry,rz,lit) with kind crystal | cube | die | core | stack | pyramid | cylinder | sphere | ring | arrow | gem | voxels (or draw a project-local drawXxx3D solid). Animate rx/ry/rz and lit so it rotates and lights up'});
  if(mode==='code'&&r.solidStatic)r.issues.push({code:'SOLID3D_MOTION',msg:'solid3d() needs the 9th argument {t,start,end,from} so the icon has an entrance (fade + spring slide + light ramp) and an exit (fade + slide back + spin), as in the reference work'});
  if(mode==='code'&&job.audio!=='none'){
   const sheet=path.join(project,'audio.json');
   if(!fs.existsSync(sheet))r.issues.push({code:'AUDIO_MISSING',msg:'No audio.json: every work has sound design (sparse, restrained). Add PROJECT/audio.json (see templates/audio.json and docs/constraints.md Sound effects) or declare job.audio:"none" for a silent work'});
   else{
    const cp=require('child_process');
    let ran=false;
    for(const py of ['python','python3']){
     const res=cp.spawnSync(py,[path.resolve(__dirname,'sfx.py'),'check',sheet,'--duration',String(job.duration)],{encoding:'utf8'});
     if(res.error)continue;
     ran=true;
     try{if(res.status!==0)throw Error('checker failed');for(const i of JSON.parse(res.stdout).issues)r.issues.push(i)}catch(e){r.issues.push({code:'AUDIO_RENDER',msg:'sfx.py check failed: '+String(res.stderr||res.stdout).slice(0,300)})}
     break;
    }
    if(!ran)r.issues.push({code:'AUDIO_CHECK_FAILED',msg:'No Python interpreter available for audio validation'});
   }
  }
  if(mode==='code'&&job.assetsFile){
   const assetsPath=path.resolve(project,job.assetsFile);
   if(!fs.existsSync(assetsPath))r.issues.push({code:'ASSET_MISSING',msg:assetsPath});
   else{
    const cp=require('child_process');
    let ran=false;
    for(const py of ['python3','python']){
     const res=cp.spawnSync(py,[path.resolve(__dirname,'chroma_key_safe.py'),'--check-json',assetsPath],{encoding:'utf8'});
     if(res.error)continue;
     ran=true;
     try{if(res.status!==0)throw Error('checker failed');for(const i of JSON.parse(res.stdout).issues)r.issues.push(i)}catch(e){r.issues.push({code:'ASSET_CHECK_FAILED',msg:String(res.stderr||e).slice(0,300)})}
     break;
    }
    if(!ran)r.issues.push({code:'ASSET_CHECK_FAILED',msg:'No Python interpreter available'});
   }
  }
  const smokeIdx=process.argv.indexOf('--smoke');
  if(mode==='code'&&smokeIdx>=0&&process.argv[smokeIdx+1]){
   const {runSmoke}=require(path.resolve(__dirname,'playwright_smoke.cjs'));
   const sr=runSmoke(process.argv[smokeIdx+1],{duration:job.duration||30});
   for(const i of sr.issues)r.issues.push(i);
  }
  if(r.issues.length)r.status='BLOCK';
  console.log(JSON.stringify(r,null,2));process.exitCode=r.status==='BLOCK'?1:0;
 }catch(e){console.error(JSON.stringify({status:'BLOCK',issues:[{code:'INPUT',msg:e.message}]}));process.exitCode=1}
}
