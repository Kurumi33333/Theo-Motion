#!/usr/bin/env python3
import argparse,json,html,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser();p.add_argument('project',type=Path);p.add_argument('--out',type=Path);p.add_argument('--serif-regular');p.add_argument('--serif-bold');p.add_argument('--serif-regular-index',type=int);p.add_argument('--serif-bold-index',type=int);p.add_argument('--serif-fallback-regular');p.add_argument('--serif-fallback-bold');a=p.parse_args()
def out_guard(path):
 r=ROOT/'output'
 try:rel=path.resolve().relative_to(r)
 except ValueError:return path
 if len(rel.parts)<2:raise SystemExit('Outputs go in output/<project>/<file>, one folder per project (scratch: output/_scratch/<task>/). Got '+str(path))
 return path
if a.out is None:a.out=ROOT/'output'/a.project.resolve().name/(a.project.resolve().name+'.html')
a.out=out_guard(a.out)
fonts_cfg=json.loads((ROOT/'brand/fonts.json').read_text(encoding='utf-8'))
if not a.serif_regular and (ROOT/fonts_cfg['primary']['regular']).is_file(): a.serif_regular=str(ROOT/fonts_cfg['primary']['regular'])
if not a.serif_bold and (ROOT/fonts_cfg['primary']['bold']).is_file(): a.serif_bold=str(ROOT/fonts_cfg['primary']['bold'])
if not a.serif_fallback_regular and (ROOT/fonts_cfg['fallback']['regular']).is_file(): a.serif_fallback_regular=str(ROOT/fonts_cfg['fallback']['regular'])
if not a.serif_fallback_bold and (ROOT/fonts_cfg['fallback']['bold']).is_file(): a.serif_fallback_bold=str(ROOT/fonts_cfg['fallback']['bold'])
import hashlib, subprocess
subprocess.run(['node',str(ROOT/'scripts/gate.cjs'),'code',str(a.project)],check=True)
lock=json.loads((ROOT/'style-lock.json').read_text(encoding='utf-8'))
for rel,expected in lock['sha256'].items():
 assert hashlib.sha256((ROOT/rel).read_bytes()).hexdigest()==expected, f'Style lock mismatch: {rel}. Restore the approved library; version changes separately.'
job=json.loads((a.project/'job.json').read_text(encoding='utf-8'));tokens=json.loads((ROOT/'runtime/tokens.json').read_text(encoding='utf-8'));ch=job['chapters'];starts=[x['start'] for x in ch]
assert job['style'] in ('v12','geometry-plates'), 'Unknown style profile'
assert len(ch)>0 and starts[0]==0 and all(math.isfinite(x) for x in starts+[job['duration']]) and all(y>x for x,y in zip(starts,starts[1:]+[job['duration']])), 'Chapter times invalid'
icon_registry=json.loads((ROOT/'component-registry.json').read_text(encoding='utf-8'))['semantic_icons']
icon_ids={item['id'] for item in icon_registry};icon_names={item['name'] for item in icon_registry}
allowed_bgs=set(tokens['brand']['background']['states'])
for x in ch:
 assert len(x['wave'])==7 and all(isinstance(v,(int,float)) and math.isfinite(v) for v in x['wave']) and x['wave'][4]>0, 'Invalid wave pose'
 assert 0<len(x['en'])<=42 and 0<len(x['zh'])<=tokens['brand']['geometry']['titlePlate']['maxChars'], 'Title too long for title plate'
 icon=x.get('icon');assert icon is None or (type(icon) is int and icon in icon_ids) or (isinstance(icon,str) and icon in icon_names), 'Unknown icon'
 assert (x.get('background') or job.get('background')) in (allowed_bgs|{None}), 'Unknown theoryu background state'
assert job.get('background') in (allowed_bgs|{None}), 'Unknown theoryu background state'
bg_modes={x.get('background') or job.get('background') or 'ascii-deconstruct' for x in ch}
assert len(bg_modes)==1, 'One background per work: do not mix '+' / '.join(sorted(bg_modes))
import base64,mimetypes
assets={}
for name,rel in job.get('assets',{}).items():
 path=(a.project/rel).resolve();assert path.is_relative_to(a.project.resolve()) and path.is_file(),f'Bad asset {rel}'
 typ=mimetypes.guess_type(path.name)[0] or 'application/octet-stream';assets[name]='data:'+typ+';base64,'+base64.b64encode(path.read_bytes()).decode()
vendor=[]
for rel in job.get('vendor',[]):
 path=(a.project/rel).resolve();assert path.is_relative_to(a.project.resolve()) and path.is_file(),f'Bad vendor {rel}'
 vendor.append(path.read_text(encoding='utf-8'))
def dump(v):return json.dumps(v,ensure_ascii=False).replace('</','<\\/')
from serif_art import build_serif_art
source=(a.project/'content.js').read_text(encoding='utf-8')
# Do not silently fall back to browser/system fonts for project text.
import re
if re.search(r'\b(?:fillText|strokeText|measureText)\s*\(',source):
 raise ValueError('Use text/en/serifDraw/serifMetrics, not native Canvas text methods')
serif=build_serif_art(job,source,a.serif_regular,a.serif_bold,a.serif_regular_index,a.serif_bold_index,a.serif_fallback_regular,a.serif_fallback_bold)
fallback_cfg=fonts_cfg['fallback']
font_license=''
if any(face.get('fallback_glyph_count',0)>0 for face in serif.values()) and fallback_cfg.get('license_path') and (ROOT/fallback_cfg['license_path']).is_file():
    license_text=(ROOT/fallback_cfg['license_path']).read_text(encoding='utf-8')
    font_license='<template id="motionkit-font-license">'+html.escape(license_text)+'</template>'
parts=['const SERIF_ART='+dump(serif)+';','const TOKENS='+dump(tokens)+';','const JOB='+dump(job)+';','const ASSETS='+dump(assets)+';']
parts.extend(vendor)
for name in ['engine','serif','draw','typography','icons','ocean','geometry','ascii-art','armillary','reel','headphone','brand-backgrounds','components','grammar','governance']:
 parts.append((ROOT/f'runtime/{name}.js').read_text(encoding='utf-8'))
parts.append('const COMPONENT_PLAN='+dump(json.loads((a.project/'component-plan.json').read_text(encoding='utf-8')))+';');parts.append('const COMPONENT_REGISTRY='+dump(json.loads((ROOT/'component-registry.json').read_text(encoding='utf-8')))+';');parts.append(source);parts.append((ROOT/'runtime/boot.js').read_text(encoding='utf-8'))
assert not any('</script' in s.lower() for s in parts), 'Inline script closing tag not allowed'
page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+html.escape(job['title'])+'</title><style>html,body{margin:0;background:'+tokens['colors']['stage']+';height:100%;display:grid;place-items:center}canvas{width:min(100vw,133.333vh);height:auto;aspect-ratio:4/3;background:'+tokens['colors']['stage']+'}</style><canvas width="1920" height="1440"></canvas><script>\n'+'\n'.join(parts)+'\n</script></html>'
if font_license: page=page.replace('</canvas><script>','</canvas>'+font_license+'<script>')
a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(page,encoding='utf-8');print(a.out)
import shutil
if (a.project/'audio.json').is_file():shutil.copyfile(a.project/'audio.json',a.out.parent/'audio.json')
elif (a.out.parent/'audio.json').is_file():(a.out.parent/'audio.json').unlink()
