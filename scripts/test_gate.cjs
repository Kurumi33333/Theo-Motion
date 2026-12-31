const assert=require('node:assert/strict'),{check}=require('./gate.cjs');
const job={style:'geometry-plates'};
const reuse={elements:[{id:'p',role:'palette',mode:'reuse',api:'swatches'}]};
const novel={elements:[{id:'input',role:'input_field',mode:'new',onboarding:'prototype-only',reason:'No existing input field',dependencies:['palette','text']}]};
const cases=[
 ['reuse',reuse,"function drawContent(t){element('p',()=>swatches([aqua],0,0,10,10))}",'PASS'],
 ['missing reuse',reuse,"function drawContent(t){element('p',()=>rect(0,0,100,50,paper))}",'BLOCK'],
 ['new component',novel,"function drawContent(t){element('input',()=>{swatches([aqua],0,0,10,10);text('a',10,10,20)})}",'REVIEW'],
 ['new missing dependency',novel,"function drawContent(t){element('input',()=>text('a',10,10,12))}",'BLOCK'],
 ['wrong profile',reuse,"function drawContent(t){element('p',()=>swatches([aqua],0,0,10,10))}",'BLOCK',{style:'v12'}],
 ['unscoped',reuse,"function drawContent(t){element('p',()=>swatches([aqua],0,0,10,10));rect(0,0,50,20,paper)}",'BLOCK'],
 ['raw colors',reuse,"function drawContent(t){element('p',()=>swatches(['#ff0000'],0,0,10,10))}",'BLOCK'],
 ['raw text',reuse,"function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);c.fillText('a',0,0)})}",'BLOCK'],
 ['shadow',reuse,"function swatches(){} function drawContent(t){element('p',()=>swatches())}",'BLOCK']
];
for(const [name,plan,source,want,j] of cases){const got=check(j||job,source,plan);assert.equal(got.status,want,name+JSON.stringify(got));console.log('PASS '+name)}
assert.equal(check(job,'',{elements:[{id:'p',role:'normal_text',mode:'new',reason:'custom',dependencies:[]}]},'plan').status,'BLOCK');
console.log('PASS planning alias reuse');

// New-role onboarding: an unregistered role must be an explicit project-local prototype.
const noDecl={elements:[{id:'input',role:'input_field',mode:'new',reason:'No existing input field',dependencies:['palette','text']}]};
const missing=check(job,"function drawContent(t){element('input',()=>{swatches([aqua],0,0,10,10);text('a',10,10,20)})}",noDecl);
assert.equal(missing.status,'BLOCK');assert(missing.issues.some(i=>i.code==='ONBOARDING_DECLARATION'),'missing onboarding declaration must BLOCK');
const wrongDecl={elements:[{id:'input',role:'input_field',mode:'new',onboarding:'registered',reason:'No existing input field',dependencies:['palette','text']}]};
assert.equal(check(job,'',wrongDecl,'plan').status,'BLOCK','onboarding must be exactly prototype-only');
const planned=check(job,'',novel,'plan');
assert.equal(planned.status,'REVIEW');
assert.equal(planned.onboarding.length,1);assert.equal(planned.onboarding[0].id,'input');assert.equal(planned.onboarding[0].action,'prototype-only');assert.equal(planned.onboarding[0].library,false,'gate must echo the prototype-only onboarding status');
assert.equal(check(job,"function drawContent(t){element('input',()=>{swatches([aqua],0,0,10,10);text('a',10,10,20)})}",novel).onboarding[0].library,false,'code gate must echo onboarding');
const emptyRole=check(job,'',{elements:[{id:'x',mode:'new',onboarding:'prototype-only',reason:'x',dependencies:[]}]},'plan');
assert.equal(emptyRole.status,'BLOCK');assert(emptyRole.issues.some(i=>i.code==='ROLE_REQUIRED'),'role is required');
console.log('PASS new-role onboarding declaration');

const iconPlan={elements:[{id:'g',role:'semantic_icon',mode:'reuse',api:'semantic'}]};
const hdrIconBad=check({...job,chapters:[{zh:'查找',icon:'nonsense'}]},'',iconPlan,'plan');
assert.equal(hdrIconBad.status,'BLOCK');assert(hdrIconBad.issues.some(i=>i.code==='HEADER_ICON_FORBIDDEN'),'chapter header icon must be forbidden');
const hdrIconAlsoBad=check({...job,chapters:[{zh:'查找',icon:'search'}]},'',iconPlan,'plan');
assert.equal(hdrIconAlsoBad.status,'BLOCK');assert(hdrIconAlsoBad.issues.some(i=>i.code==='HEADER_ICON_FORBIDDEN'),'even registered icon is forbidden in chapter header');
assert.equal(check({...job,chapters:[{zh:'查找',icon:null}]},'',iconPlan,'plan').status,'PASS');
assert.equal(check(job,"function drawContent(t){element('g',()=>semantic('wrong',0,0))}",iconPlan).status,'BLOCK');
assert.equal(check(job,"function drawContent(t){element('g',()=>semantic('search',0,0))}",iconPlan).status,'PASS');
console.log('PASS icon semantics in plan and code');

// Chapter zh title character limit.
const token=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../brand/theoryu.tokens.json'),'utf8')).geometry.titlePlate;
const plateJob=zh=>({style:'geometry-plates',chapters:[{start:0,en:'TITLE',zh,icon:null,wave:[0,0,0,0,1,0,0]}]});
assert.equal(check(plateJob('字'.repeat(token.maxChars)),'',reuse,'plan').status,'PASS','title at maxChars must pass');
const longTitle=check(plateJob('字'.repeat(token.maxChars+1)),'',reuse,'plan');
assert.equal(longTitle.status,'BLOCK');assert(longTitle.issues.some(i=>i.code==='TITLE_PLATE'),'overlong title must be blocked');
console.log('PASS chapter title character limits');

// Typography gate: minimum font size, per-line characters and chapter EN title length.
const typeGate=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../brand/theoryu.tokens.json'),'utf8')).typography.gate;
for(const key of ['minFontPx','maxCharsPerLine','maxCharsPerFrame','maxTextRunsPerFrame'])assert(Number.isFinite(typeGate[key])&&typeGate[key]>=1,'typography.gate missing '+key);
const smallFont=check(job,"function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);text('短',10,10,"+(typeGate.minFontPx-1)+")})}",reuse);
assert.equal(smallFont.status,'BLOCK');assert(smallFont.issues.some(i=>i.code==='TEXT_MIN_SIZE'),'text below minFontPx must be blocked');
assert.equal(check(job,"function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);text('短',10,10,"+typeGate.minFontPx+")})}",reuse).status,'PASS','text at minFontPx must pass');
const longLine=check(job,"function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);text('"+'字'.repeat(typeGate.maxCharsPerLine+1)+"',10,10,20)})}",reuse);
assert.equal(longLine.status,'BLOCK');assert(longLine.issues.some(i=>i.code==='TEXT_LINE_LENGTH'),'text line beyond maxCharsPerLine must be blocked');
const longEn=check({...job,chapters:[{start:0,en:'X'.repeat(typeGate.maxCharsPerLine+1),zh:'标题',icon:null,wave:[0,0,0,0,1,0,0]}]},'',reuse,'plan');
assert.equal(longEn.status,'BLOCK');assert(longEn.issues.some(i=>i.code==='TEXT_LINE_LENGTH'),'overlong chapter EN title must be blocked');
assert.equal(check({...job,chapters:[{start:0,en:'X'.repeat(typeGate.maxCharsPerLine),zh:'标题',icon:null,wave:[0,0,0,0,1,0,0]}]},'',reuse,'plan').status,'PASS','chapter EN title at maxCharsPerLine must pass');
console.log('PASS typography gate: min font size and text density');

// Opaque stage panels: the canvas is the stage; beats 01-05 must not wrap the frame in an opaque
// rect/clip container. The 844x476 plate is reserved for a pixel_tile_stage reveal element.
const visual={elements:[{id:'v',role:'concept_visual',mode:'new',onboarding:'prototype-only',reason:'visual',dependencies:['text']}]};
const platePlan={elements:[{id:'v',role:'pixel_tile_stage',mode:'new',onboarding:'prototype-only',reason:'plate reveal',dependencies:['text']}]};
const panelSrc="function drawContent(t){const vx=58,vy=152,vw=844,vh=476;element('v',()=>{clip(vx,vy,vw,vh,()=>rect(vx,vy,vw,vh,paper),22);text('a',0,0,20)})}";
const panel=check(job,panelSrc,visual);
assert.equal(panel.status,'BLOCK');assert(panel.issues.some(i=>i.code==='OPAQUE_PANEL'),'opaque stage container must be blocked');
assert.equal(check(job,panelSrc,platePlan).status,'REVIEW','pixel_tile_stage reveal plate must stay allowed');
const veilSrc="function drawContent(t){const vx=58,vy=152,vw=844,vh=476;element('v',()=>{alpha(0.3,()=>rect(vx,vy,vw,vh,ink));text('a',0,0,20)})}";
assert.equal(check(job,veilSrc,visual).status,'REVIEW','a low-alpha veil is not an opaque container');
console.log('PASS opaque panel rule: direct-on-canvas by default, stage plate only for reveal');

// Raw canvas bypass: 2D projects must use runtime primitives; offscreen canvas is reserved for job.three 3D plates.
const rawCv="function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);const g=document.createElement('canvas').getContext('2d');g.fillStyle='rgb(1,2,3)';g.fillRect(0,0,2,2)})}";
const rawRes=check(job,rawCv,reuse);
assert.equal(rawRes.status,'BLOCK');assert(rawRes.issues.some(i=>i.code==='RAW_CANVAS'),'raw canvas in a 2D project must be blocked');
assert.equal(check({...job,three:true},rawCv,reuse).status,'PASS','job.three 3D plates may bake textures with canvas');
console.log('PASS raw canvas rule: 2D projects cannot bypass runtime primitives');
const waveJob={...job,chapters:[{start:0,wave:[480,360,-8,126,1.1,60,0]},{start:4,wave:[500,380,20,110,1.06,60,0]}]};
const waveRes=check(waveJob,'',reuse,'plan');
assert(waveRes.issues.some(i=>i.code==='WAVE_POSE_DELTA'),'near-identical chapter wave poses must be blocked');
const waveOk=check({...job,chapters:[{start:0,wave:[620,340,-30,140,1.12,60,0]},{start:4,wave:[450,440,70,98,1.08,66,0]}]},'',reuse,'plan');
assert(!waveOk.issues.some(i=>i.code==='WAVE_POSE_DELTA'),'distinct wave poses must pass');
const heroSrc="function drawContent(t){element('p',()=>{text('完美像素',40,500,116)})}";
assert(check(job,heroSrc,reuse).heroText>=1,'size>=96 text counts as a text close-up');
assert.equal(check(job,"function drawContent(t){element('p',()=>{text('x',40,500,40)})}",reuse).heroText,0);
console.log('PASS wave pose delta and text close-up detection');
assert.equal(check(job,"function drawContent(t){element('p',()=>{text('x',40,500,116);solid3d('crystal',700,330,120,0,0,0,1)})}",reuse).icon3d,1,'solid3d call counts as a 3D icon');
assert.equal(check(job,heroSrc,reuse).icon3d,0);
console.log('PASS text close-up 3D icon detection');
assert.equal(check(job,"function drawContent(t){element('p',()=>{solid3d('cube',1,2,50,0,0,0,1)})}",reuse).solidStatic,1,'solid3d without motion arg is counted');
assert.equal(check(job,"function drawContent(t){element('p',()=>{solid3d('cube',1,2,50,0,0,0,1,{t,start:0,end:3})})}",reuse).solidStatic,0);
console.log('PASS solid3d motion argument detection');

// Bottom progress bar and footer scrubber are forbidden in plan and code.
const pbPlan={elements:[{id:'progress_bar',role:'progress_bar',mode:'new',onboarding:'prototype-only',reason:'bar',dependencies:['text']}]};
const pbPlanRes=check(job,'',pbPlan,'plan');
assert.equal(pbPlanRes.status,'BLOCK');assert(pbPlanRes.issues.some(i=>i.code==='PROGRESS_BAR_FORBIDDEN'),'progress_bar element must be blocked in plan');
const pbLine=check(job,"function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);line(48,677,48+864*clamp(t/D),677,aqua,2)})}",reuse);
assert.equal(pbLine.status,'BLOCK');assert(pbLine.issues.some(i=>i.code==='PROGRESS_BAR_FORBIDDEN'),'t/D progress line must be blocked');
const pbRect=check(job,"function drawContent(t){element('p',()=>{swatches([aqua],0,0,10,10);rect(48,677,864,3,aqua)})}",reuse);
assert.equal(pbRect.status,'BLOCK');assert(pbRect.issues.some(i=>i.code==='PROGRESS_BAR_FORBIDDEN'),'bottom footer bar rect must be blocked');
console.log('PASS progress bar and header icon prohibitions');

// v1.42.0 gate rules: ALPHA_FRAME_FLICKER, CLICK_CAUSAL_WINDOW, BRAND_LOGO_PLACEHOLDER
{
 const {checkAlphaFlicker} = require("./gate.cjs");
 const okFlicker = checkAlphaFlicker([29400, 29500, 29100, 28900, 28800], "WALK_BACK_ALPHA16");
 assert.equal(okFlicker.length, 0);
 const badFlicker = checkAlphaFlicker([29400, 29500, 29100, 19232, 28800], "WALK_BACK_ALPHA16");
 assert.equal(badFlicker.length, 1);
 assert.equal(badFlicker[0].code, "ALPHA_FRAME_FLICKER");
 assert(badFlicker[0].msg.includes("WALK_BACK_ALPHA16[3]"));
 console.log("PASS alpha frame flicker detection");

 const clickBad = check(
  job,
  'function drawContent(t){element("cur",()=>{uiDomCursor("c",t,[{t:10.5,x:100,y:100,click:true,zoomWindow:[8.0,9.5]}]);});}',
  {elements:[{id:"cur",role:"ui_cursor",reuse:true}]},
  "code"
 );
 assert(clickBad.issues.some(i => i.code === "CLICK_CAUSAL_WINDOW"), "Expected CLICK_CAUSAL_WINDOW");
 const clickOk = check(
  job,
  'function drawContent(t){element("cur",()=>{uiDomCursor("c",t,[{t:8.8,x:100,y:100,click:true,zoomWindow:[8.0,9.5]}]);});}',
  {elements:[{id:"cur",role:"ui_cursor",reuse:true}]},
  "code"
 );
 assert(!clickOk.issues.some(i => i.code === "CLICK_CAUSAL_WINDOW"), "Unexpected CLICK_CAUSAL_WINDOW");
 console.log("PASS click causal window detection");

 const logoRev = check(
  job,
  'function drawContent(t){element("ui",()=>{const html=`<div class="hp-logo">H</div>`;uiDomStage("s",{html},()=>{});});}',
  {elements:[{id:"ui",role:"ui_surface",reuse:true}]},
  "code"
 );
 assert(logoRev.review.some(r => r.id === "brand_logo"), "Expected BRAND_LOGO_PLACEHOLDER review");
 console.log("PASS brand logo placeholder review");
}

{
 const p=reuse;
 const ui={...job,profile:'product-ui',duration:10,visualReview:[{t:1,roi:[0,0,.5,.5]}]};
 assert(!check(ui,"function drawContent(t){element('p',()=>text('x',1,2,24))}",p).issues.some(i=>i.code==='PROFILE'));
 assert(check({...ui,visualReview:[]},'',p,'plan').issues.some(i=>i.code==='VISUAL_REVIEW_REQUIRED'));
 assert(check({...ui,profile:'unknown'},'',p,'plan').issues.some(i=>i.code==='PROFILE_UNKNOWN'));
 assert(check({...ui,visualEvents:[{zoomInEnd:3,click:2,stateChange:4,zoomOutStart:5}]},'',p,'plan').issues.some(i=>i.code==='CLICK_CAUSAL_WINDOW'));
 assert(check({...ui,visualReview:[{t:1,roi:[0,0,2,1]}]},'',p,'plan').issues.some(i=>i.code==='VISUAL_REVIEW_SCHEMA'));
 console.log('PASS profile and checkpoint validation');
}
