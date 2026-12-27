// Runtime evidence records actual execution of declared scopes, not just source mentions.
const GATE_TRACE={frame:null,events:[]};
function element(id,draw){
 if(typeof id!=='string'||typeof draw!=='function')throw Error('Invalid element scope');
 const entry={id,apis:[]};GATE_TRACE.events.push(entry);
 const prev=GATE_TRACE.frame;GATE_TRACE.frame=entry;
 try{return draw()}finally{GATE_TRACE.frame=prev}
}
function traceAPI(name){if(GATE_TRACE.frame)GATE_TRACE.frame.apis.push(name)}
window.motionkitTrace=()=>GATE_TRACE.events.map(e=>({id:e.id,apis:[...new Set(e.apis)]}));
function installTrace(){
 // These global function declarations remain assignable. Preserve underlying implementations.
 const wrap=(name,fn)=>function(...args){traceAPI(name);return fn.apply(this,args)};
 text=wrap('text',text);en=wrap('en',en);small=wrap('small',small);serifDraw=wrap('serifDraw',serifDraw);
 steppedCN=wrap('steppedCN',steppedCN);steppedEn=wrap('steppedEn',steppedEn);
 oceanRibbon=wrap('oceanRibbon',oceanRibbon);background=wrap('background',background);semantic=wrap('semantic',semantic);
 compare=wrap('compare',compare);flowNodes=wrap('flowNodes',flowNodes);spriteFrame=wrap('spriteFrame',spriteFrame);
 morphPolygon=wrap('morphPolygon',morphPolygon);track=wrap('track',track);sharedPose=wrap('sharedPose',sharedPose);pathPoint=wrap('pathPoint',pathPoint);
 grid=wrap('grid',grid);arrow=wrap('arrow',arrow);swatches=wrap('swatches',swatches);brandGrid=wrap('brandGrid',brandGrid);
 dotWave=wrap('dotWave',dotWave);solid3d=wrap('solid3d',solid3d);promptInput=wrap('promptInput',promptInput);
 uiCursor=wrap('uiCursor',uiCursor);uiClick=wrap('uiClick',uiClick);uiDrag=wrap('uiDrag',uiDrag);uiSurface=wrap('uiSurface',uiSurface);uiDomStage=wrap('uiDomStage',uiDomStage);uiDomCursor=wrap('uiDomCursor',uiDomCursor);
 brandBackground=wrap('brandBackground',brandBackground);asciiDeconstructField=wrap('asciiDeconstructField',asciiDeconstructField);
 armillaryField=wrap('armillaryField',armillaryField);reelField=wrap('reelField',reelField);headphoneField=wrap('headphoneField',headphoneField);
}
installTrace();
