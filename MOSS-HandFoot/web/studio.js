import {Selection} from "./selection.js";
import {app} from "../../scripts/app.js";
import {api} from "../../scripts/api.js";

const styleSheet=document.createElement("link");
styleSheet.rel="stylesheet";
styleSheet.href=new URL("./studio.css",import.meta.url).href;
document.head.append(styleSheet);
const KIND="MOSSHandFootP0";
const compact=el=>{for(const ev of ["pointerdown","mousedown","dblclick","wheel","keydown","keyup"])el.addEventListener(ev,e=>e.stopPropagation());};
const $=(root,q)=>root.querySelector(q);
const modes=["多指 / 趾","缺指 / 趾","粘连","关节方向","指根连接","抓握 / 遮挡","整体重建"];
const doses=[.48,.60,.54,.58,.62,.48,.64];
const labels={edit:"重绘",keep:"保护",context:"上下文",sketch:"草图"};
const paints={edit:"#fa7261",keep:"#36c897",context:"#69adff",sketch:"#f0b960"};
const num=(v,a,b)=>Math.max(a,Math.min(b,v));
const cache=new WeakMap();
const viewPath=({type,filename,subfolder})=>api.apiURL("/view?"+new URLSearchParams({filename,subfolder:subfolder||"",type}));
function sourceURL(name){
 const p=name.lastIndexOf("/");
 return viewPath({filename:name.slice(p+1),subfolder:name.slice(0,p),type:"input"});
}
function imageOf(url){
 return new Promise((resolve,reject)=>{
  const im=new Image();
  im.onload=()=>resolve(im);
  im.onerror=()=>reject(new Error("无法打开图片，请重新载入。"));
  im.src=url;
 });
}
function basePhrase(target,i){
 const custom=target==="自定义",foot=target==="脚部";
 if(custom)return "Restore the selected area, matching the surrounding line work, colors, lighting and perspective. Preserve the rest of the image.";
 const subject=custom?"Correct the local structure and contours.":foot?
 "One anatomically correct forefoot, one broad big toe and four smaller toes attached to a continuous forefoot. Keep the ankle direction and perspective.":
 "One anatomically correct hand with a single thumb and four fingers, continuous knuckles and a natural wrist angle.";
 const concern=[
 "Restore a clean silhouette and continuous surrounding background in the redundant area.",
 "Reconstruct the missing digit from its root to a correctly aligned tip, leaving a natural gap.",
 "Separate the fused tips with a visible gap and matching contact shadows.",
 "Align each joint in the direction of the pose, with natural foreshortening.",
 "Connect each digit to its own root in a natural arc, with no branching.",
 "Preserve the foreground object, contact edges and overlap order. Only show the visible parts.",
 "Rebuild the full group from its base to the tips, keeping the original angle and identity."
 ][i];
 return subject+" "+concern+" Keep occluded parts hidden. Match the surrounding line weight, shading and color.";
}
function negative(target){
 return target==="手部"?"extra fingers, missing fingers, fused fingers, duplicate thumbs, broken knuckles":
 target==="脚部"?"extra toes, fused toes, duplicate big toe, detached toes, malformed forefoot":"duplicated parts, disconnected contours, broken edges";
}
function defaults(){
 return {v:1,target:"手部",mode:modes[0],source:"",dimensions:[],strokes:[],seed:142857,
 count:2,stack:1,positive:basePhrase("手部",0),negative:negative("手部"),identity:"",direction:"按原图",visible:"按原图",
 triggers:true,inheritNeg:true,inheritPos:false,guide:true,style:true,fill:false,vsr:false,
 size:768,steps:18,inner:3,cfg:2.5,denoise:.48,focus:"Image First",context:3,expand:4,blend:8,feather:2,color:0};
}
function button(name,text,title=""){
 return `<button type="button" data-act="${name}" title="${title}">${text}</button>`;
}
function field(key,label,kind,options){
 const inner=kind==="sel"?`<select data-k="${key}">${options.map(x=>`<option>${x}</option>`).join("")}</select>`:
 kind==="text"?`<textarea data-k="${key}" rows="${options}" spellcheck="false"></textarea>`:
 kind==="check"?`<input data-k="${key}" type="checkbox">`:
 `<input type="number" data-k="${key}" min="${options[0]}" max="${options[1]}" step="${options[2]||1}">`;
 return kind==="check"?`<label class="hf-check">${inner}${label}</label>`:`<label class="hf-field"><span>${label}</span>${inner}</label>`;
}
function shell(){
 return `<div class="hf-top"><div><b>智能局部精修</b><small> MOSS  /  BF16</small></div>
 <div class="hf-actions">${button("open","载入原图")}${button("main","返回单采样")}${button("close","收起  ×")}</div></div>
 <div class="hf-work">
  <div class="hf-left">
   <div class="hf-tools">
    <div class="hf-actions">${Object.entries(labels).map(([k,label])=>`<button data-layer="${k}" style="--ink:${paints[k]}"><i></i>${label}</button>`).join("")}</div>
    <div class="hf-actions">${button("erase","橡皮","仅擦除选中图层")}${button("pan","平移","也可以按住空格拖动")}${button("undo","撤销")}${button("redo","重做")}${button("wipe","清本层","可撤销")}</div>
   </div>
   <div class="hf-brush">
    <label>笔径 <input type="range" min="1" max="200" value="18" data-brush><output>18 px</output></label>
    <input type="color" value="#654436" aria-label="草图颜色">${button("pick","吸色","点原图取色并切换到草图")}
    <span class="hf-spacer"></span>${button("fit","适应")}${button("pixels","1∶1","原图像素大小")}${button("zoom","看局部")}${button("show","图层")}${button("ab","按住看原图")}
   </div>
   <div class="hf-stage"><canvas aria-label="原图及笔迹画布"></canvas>
    <div class="hf-empty"><span>＋</span><b>选择或拖入需要修复的原图</b><small>PNG · JPG · WebP　保留原尺寸</small></div>
    <span class="hf-scale"></span>
   </div>
   <div class="hf-info"><span data-tip></span><span data-size></span></div>
   <div class="hf-results">
    <div class="hf-actions">${button("edit","编辑原图")}<span data-detail>候选将按种子逐张出现</span><span class="hf-spacer"></span>${button("commit","确认保存")}${button("next","接着修下一处")}</div>
    <div class="hf-strip"></div>
   </div>
  </div>
  <aside>
    <div class="hf-side">
     <div class="hf-cap">01　自由精修 / 手足专项</div>
     <div class="hf-pair">${field("target","部位","sel",["自定义","手部","脚部"])}${field("mode","错误类型","sel",modes)}</div>
     <div class="hf-pair" data-pose>${field("direction","拇指 / 大趾方向","sel",["按原图","画面左侧","画面右侧","画面上方","画面下方"])}${field("visible","可见指尖 / 趾尖数","sel",["按原图","1","2","3","4","5"])}</div>
     <div class="hf-pair">${field("stack","LoRA 堆","sel",[1,2])}${field("size","处理边长","sel",[512,768,1024])}</div>
     <div class="hf-pair">${field("denoise","降噪","num",[.05,1,.01])}${field("count","串行张数","sel",[1,2,4,6,8])}</div>
     <div class="hf-actions">${button("preset","恢复该模式建议值")}<span>保留笔迹与种子</span></div>
     <div class="hf-cap">02　局部描述</div>
     ${field("positive","正面词 · 写清方向和遮挡关系","text",4)}
     ${field("identity","角色、服饰或笔触补充（可选）","text",2)}
     ${field("negative","局部负面词","text",2)}
     <div class="hf-pair">${field("triggers","继承触发词","check")}${field("style","全局画风设置","check")}${field("inheritNeg","继承负面词","check")}${field("inheritPos","附加主正面词","check")}</div>
     <div class="hf-cap">03　种子与高级设置</div>
     <div class="hf-seed">${field("seed","起始种子 · 每张 +1","num",[0,9007199254740980])}${button("random","换种")}</div>
     <details><summary>遮罩、草图与回贴</summary>
      <div class="hf-pair">${field("expand","采样扩边 px","num",[0,64])}${field("blend","采样柔化 px","num",[0,64])}${field("feather","向内羽化 px","num",[0,24])}${field("context","上下文倍率","num",[1,10,.1])}
      ${field("guide","使用草图","check")}${field("fill","填补空洞","check")}</div>
      <small>红区决定写回边界。绿区始终受保护。蓝框仅扩大视野。开启填洞会补齐红区内的空洞。</small>
     </details>
     <details><summary>采样与后处理</summary>
      <div class="hf-pair">${field("steps","Euler / simple 步数","num",[1,60])}${field("cfg","CFG","num",[0,12,.1])}
      ${field("inner","LanPaint 内层","num",[0,10])}${field("focus","偏好","sel",["Image First","Prompt First"])}
      ${field("color","颜色匹配强度","num",[0,1,.05])}${field("vsr","RTX VSR 2×","check")}</div>
     </details>
     <div class="hf-checkview" hidden><img alt="采样遮罩预览"><span></span></div>
    </div>
    <footer>
     <div role="status" class="hf-status">载入原图后，用红笔圈涂要修的位置。</div>
     <div class="hf-actions">${button("inspect","检查遮罩")}${button("run","生成候选")}</div>
    </footer>
  </aside>
 </div>
 <input hidden type="file" data-imagefile accept="image/png,image/jpeg,image/webp">`;
}
async function switchGroup(n,id){
 const manager=n.graph?.getNodeById(id===50?689:224);
 if(!manager||!manager.properties?.quickGroupManagerState){
  if(id===50){n.mode=0;app.canvas.setDirty(true,true)}
  return;
 }
 const m=await import("../ComfyUI-Aaalice-Nodes/lib/quick_group_manager_runtime.js");
 const result=m.applyQuickGroupManagerAction(manager,String(id),"enable");
 if(!result.ok)throw new Error("组切换失败，请使用快速组管理器");
 for(const i of [689,224])m.refreshQuickGroupManagerControls(n.graph.getNodeById(i));
 app.canvas.setDirty(true,true);
}
function onlyStudio(output,id){
 const kept={};
 function add(key){
  if(kept[key])return;
  const n=output[key];
  if(!n)throw Error("工作流缺少精修依赖 "+key);
  kept[key]=n;
  for(const f of Object.values(n.inputs||{})){
   if(Array.isArray(f)&&f.length===2&&typeof f[1]==="number"&&output[String(f[0])])add(String(f[0]));
  }
 }
 add(String(id));
 return kept;
}
class Studio {
 constructor(node,w,card){
  this.n=node;this.w=w;this.card=card;this.dialog=null;this.results=[];this.sel=-1;
  this.undo=[];this.redo=[];this.layer="edit";this.zoom=1;this.offset=[0,0];
  this.selectedImg=null;this.source=null;this.overlay=true;this.status="";this.running=false;
  this.reset();
 }
 reset(){
  try{this.s={...defaults(),...JSON.parse(this.w.value)}}catch{this.s=defaults()}
  this.refreshCard();
 }
 refreshCard(){
  const s=this.s;
  $(this.card,"[data-summary]").textContent=(s.target==="自定义"?"自由精修":s.target+"  ·  "+s.mode)+"　/　LoRA "+s.stack+"　/　"+s.size+" px　/　"+s.count+" 张";
  const im=$(this.card,"img");
  const path=this.results.length?viewPath(this.results[Math.max(0,this.sel)]):s.source?sourceURL(s.source):"";
  im.hidden=!path;
  if(path){if(im.getAttribute("src")!==path)im.src=path}else im.removeAttribute("src");
  $(this.card,"[data-blank]").hidden=!!path;
  $(this.card,"[data-count]").textContent=this.running?"生成中 "+this.results.length+" / "+s.count:this.results.length?this.results.length+" 张候选 · 点击查看":s.source?"已载入原图":"尚未载入原图";
 }
 store(){
  this.w.value=JSON.stringify(this.s);
  this.n.setDirtyCanvas(true,true);
  this.refreshCard();
 }
 toast(text,bad=false){
  this.status=text;
  if(this.dialog){const t=$(this.dialog,".hf-status");t.textContent=text;t.classList.toggle("is-error",bad)}
 }
 async try(fn){
  try{await fn()}catch(e){this.toast(e?.message||"操作失败，请检查工作流和本机服务",true)}
 }
 async open(){
  if(this.dialog?.open)return;
  if(!this.dialog)this.build();
  this.dialog.showModal();
  $(this.dialog,'[data-act="main"]').hidden=!this.n.graph?.getNodeById(224)?.properties?.quickGroupManagerState;
  const free=$(this.dialog,'[data-k="target"]').options[0];free.value="自定义";free.textContent="自由精修";
  this.sync();this.showResults();
  if(this.s.source&&!this.source)await this.try(async()=>this.setSource(await imageOf(sourceURL(this.s.source))));
  if(this.source){this.layers();this.fit(this.sel>=0)}
  if(this.status)this.toast(this.status);
 }
 close(){this.dialog?.close();this.pan=false;this.space=false;this.original=false;this.store()}
 dispose(){this.observer?.disconnect();this.dialog?.remove();if(this.previewURL)URL.revokeObjectURL(this.previewURL)}
 build(){
  const d=this.dialog=document.createElement("dialog");
  d.className="moss-hf";
  d.innerHTML=shell();document.body.append(d);
  this.canvas=$(d,"canvas");this.ctx=this.canvas.getContext("2d");
  this.stage=$(d,".hf-stage");
  const file=$(d,"[data-imagefile]");
  file.onchange=()=>{if(file.files[0])this.try(()=>this.upload(file.files[0]));file.value=""};
  this.stage.ondragover=e=>{e.preventDefault();e.stopPropagation()};
  this.stage.ondrop=e=>{e.preventDefault();e.stopPropagation();const f=e.dataTransfer.files[0];if(f)this.try(()=>this.upload(f))};
  $(d,".hf-empty").onclick=()=>file.click();
  this.brush=$(d,"[data-brush]");
  this.brush.oninput=()=>$(d,"output").textContent=this.brush.value+" px";
  this.color=$(d,"input[type=color]");
  this.color.oninput=()=>this.setTool("sketch");
  d.addEventListener("cancel",e=>{e.preventDefault();this.close()});
  d.addEventListener("keydown",e=>{
   e.stopPropagation();
   if(e.key==="Escape"){e.preventDefault();this.close();return}
   if(e.target.matches("textarea,input,select"))return;
   if(e.code==="Space"){e.preventDefault();this.space=true}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();this.action(e.shiftKey?"redo":"undo")}
   if(e.key==="["||e.key==="]"){this.brush.value=Number(this.brush.value)+(e.key==="["?-2:2);this.brush.oninput()}
  });
  d.addEventListener("keyup",e=>{e.stopPropagation();if(e.code==="Space")this.space=false});
  for(const b of d.querySelectorAll("[data-layer]"))b.onclick=()=>this.setTool(b.dataset.layer);
  for(const b of d.querySelectorAll("[data-act]"))b.onclick=()=>this.try(()=>this.action(b.dataset.act));
  const ab=$(d,'[data-act="ab"]');
  ab.onpointerdown=e=>{ab.setPointerCapture(e.pointerId);this.original=true;this.paint()};
  ab.onlostpointercapture=()=>{this.original=false;this.paint()};
  for(const e of d.querySelectorAll("[data-k]")){
   const k=e.dataset.k;
   const apply=()=>{
    if(e.type==="number"&&(!e.checkValidity()||e.value===""))return;
    const before=this.s[k];
    this.s[k]=e.type==="checkbox"?e.checked:typeof before==="number"?Number(e.value):e.value;
    if(k==="positive"||k==="negative")this.customPrompt=true;
    if((k==="target"||k==="mode")&&before!==this.s[k]){
     if(k==="target"){this.s.direction="按原图";this.s.visible="按原图"}
     this.preset(false);
    }
    if(k==="guide")this.paint();
    this.invalidate();this.store();
   };
   e.oninput=apply;
   e.onchange=()=>{if(!e.checkValidity()||e.value===""&&e.type==="number")e.value=this.s[k];apply()};
  }
  this.initPaint();
  this.ps=new Selection(this);this.ps.ui();
  this.observer=new ResizeObserver(()=>{if(d.open)this.fit(this.sel>=0)});
  this.observer.observe(this.stage);
 }
 sync(){
  for(const w of this.dialog.querySelectorAll("[data-k]")){
   if(w.type==="checkbox")w.checked=this.s[w.dataset.k];else w.value=this.s[w.dataset.k];
  }
  $(this.dialog,"[data-pose]").hidden=this.s.target==="自定义";
  $(this.dialog,'[data-k="mode"]').parentElement.hidden=this.s.target==="自定义";
  this.tools();
 }
 preset(force){
  const x=this.s,i=modes.indexOf(x.mode);
  if(force||!this.customPrompt){
   x.positive=basePhrase(x.target,i);x.negative=negative(x.target);this.customPrompt=false;
  }
  x.denoise=doses[i];x.expand=[1,3,4,6].includes(i)?6:4;x.blend=x.expand*2;x.feather=2;
  x.context=i===6?2.3:3;x.fill=false;
  this.sync();this.toast(this.customPrompt?"已保留手动修改的局部词。点「恢复该模式建议值」可重置提示词。":"已切换建议参数。请按实际姿势选择方向和可见数量。");
 }
 setTool(layer){
  if(this.ps){this.ps.tool="brush";this.ps.resetPoints();this.ps.cancel();this.ps.set("view","red");this.ps.view()}
  this.layer=layer;this.eraser=false;this.pan=false;this.pick=false;this.overlay=true;
  if(this.sel>=0)this.select(-1);
  this.tools();this.paint();
 }
 tools(){
  const d=this.dialog;
  for(const w of d.querySelectorAll("[data-layer]"))w.classList.toggle("active",this.layer===w.dataset.layer);
  for(const [k,v] of Object.entries({erase:this.eraser,pan:this.pan,pick:this.pick,show:this.overlay}))
   $(d,'[data-act="'+k+'"]').classList.toggle("active",!!v);
  $(d,"[data-tip]").textContent=this.sel>=0?"滚轮放大 · 拖动平移 · 按住看原图":this.pick?"点击原图取色":this.eraser?"擦除当前图层 · Ctrl Z 撤销":
  ({edit:"涂满要改变的区域，缺指时留出新轮廓的位置",keep:"覆盖要保留的轮廓、手指或物件",context:"拖一个蓝框，包含手腕或前脚掌",sketch:"在红区画出正确轮廓，吸色可修掉多余结构"})[this.layer];
  this.ps?.ui();
  this.canvas.style.cursor=this.pan||this.sel>=0?"grab":"crosshair";
 }
 invalidate(){
  if(!this.dialog)return;
  $(this.dialog,".hf-checkview").hidden=true;
  this.maskRect=null;
  this.paint();
 }
 async upload(file,carry=false){
  if(this.running||this.ps.waiting)throw Error("处理期间请先保留当前原图");
  if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error("请选择 PNG、JPG 或 WebP");
  if(!carry&&(this.s.strokes.length||this.s.selection||this.s.regions?.length)&&!confirm("更换原图会清空本轮笔迹和候选列表，继续吗？"))return;
  const url=URL.createObjectURL(file);
  let im;
  try{im=await imageOf(url)}finally{URL.revokeObjectURL(url)}
  if(im.width*im.height>24000000)throw Error("请使用 2400 万像素以内的图片");
  const fd=new FormData();
  const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
  fd.append("image",file,"hf_"+crypto.randomUUID()+"."+ext);fd.append("type","input");fd.append("subfolder","moss_hf");
  const resp=await api.fetchApi("/upload/image",{method:"POST",body:fd});
  if(!resp.ok)throw Error("无法上传到本机 ComfyUI 输入目录");
  const f=await resp.json();
  this.s.source=[f.subfolder,f.name].filter(Boolean).join("/");
  this.s.dimensions=[im.width,im.height];delete this.s.selection;if(!carry)this.s.regions=[];this.s.strokes=[];this.results=[];this.undo=[];this.redo=[];
  this.sel=-1;this.selectedImg=null;await this.setSource(im);this.setTool("edit");if(this.s.target==="自定义")this.ps.choose("sam");this.invalidate();
  this.store();this.showResults();this.toast("已载入 "+im.width+" × "+im.height+"。滚轮缩放，空格拖动画面。");
 }
 async setSource(im){
  this.source=im;
  $(this.dialog,".hf-empty").hidden=true;
  $(this.dialog,"[data-size]").textContent=im.width+" × "+im.height;
  this.planes={};
  for(const key in paints){const c=document.createElement("canvas");c.width=im.width;c.height=im.height;this.planes[key]=c}
  await this.ps.source();this.layers();this.fit(false);
 }
 fit(detail){
  if(!this.dialog?.open||!this.source)return;
  const w=this.stage.clientWidth,h=this.stage.clientHeight;
  const r=detail&&(this.results[this.sel]?.box||this.maskRect||this.roi());
  const [x,y,a,b]=r||[0,0,this.source.width,this.source.height];
  this.zoom=Math.min(w/(a-x),h/(b-y))*.94;
  this.offset=[w/2-(a+x)*this.zoom/2,h/2-(b+y)*this.zoom/2];this.paint();
 }
 roi(){
  const p=this.s.strokes.filter(x=>x.layer==="edit"&&!x.erase);
  if(!p.length)return this.ps?.extent()||null;
  let x=Infinity,y=Infinity,a=-Infinity,b=-Infinity;
  for(const l of p)for(const [u,v] of l.p){x=Math.min(x,u-l.width/2);y=Math.min(y,v-l.width/2);a=Math.max(a,u+l.width/2);b=Math.max(b,v+l.width/2)}
  const margin=Math.max(35,Math.max(a-x,b-y)*.4);
  return [x-margin,y-margin,a+margin,b+margin];
 }
 drawStroke(s){
  const c=this.planes[s.layer].getContext("2d");
  if(s.wipe){c.clearRect(0,0,c.canvas.width,c.canvas.height);return}
  const [first,...pts]=s.p;
  const last=pts.at(-1)||first;
  c.globalCompositeOperation=s.erase?"destination-out":"source-over";
  c.lineCap="round";c.lineJoin="round";c.lineWidth=s.width;c.fillStyle=c.strokeStyle=s.color;
  c.beginPath();
  if(s.rect)c.fillRect(...first,last[0]-first[0],last[1]-first[1]);
  else if(!pts.length){c.arc(...first,s.width/2,0,Math.PI*2);c.fill()}
  else{c.moveTo(...first);for(const pt of pts)c.lineTo(...pt);c.stroke()}
  c.globalCompositeOperation="source-over";
 }
 layers(only){
  if(!this.planes)return;
  for(const [k,c]of Object.entries(this.planes))if(!only||only===k)c.getContext("2d").clearRect(0,0,c.width,c.height);
  if(!only||only==="edit")this.ps?.baseLayer();
  for(const s of this.s.strokes)if(!only||s.layer===only)this.drawStroke(s);
  this.paint();
 }
 paint(){
  if(!this.dialog?.open||!this.source||this.queuedFrame)return;
  this.queuedFrame=requestAnimationFrame(()=>{
   this.queuedFrame=null;
   const cv=this.canvas,c=this.ctx,z=this.zoom,[x,y]=this.offset,dpr=Math.min(2,devicePixelRatio||1);
   const w=Math.round(this.stage.clientWidth*dpr),h=Math.round(this.stage.clientHeight*dpr);
   if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
   c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
   c.setTransform(z*dpr,0,0,z*dpr,x*dpr,y*dpr);c.imageSmoothingEnabled=z<3;
   c.globalAlpha=1;
   c.drawImage(this.original?this.source:(this.selectedImg||this.source),0,0);
   if(!this.original&&this.sel<0&&this.overlay){
    this.ps.paint(c,z);
    c.globalAlpha=1;
    if(this.maskRect){const [x0,y0,a,b]=this.maskRect;c.strokeStyle="#9acaff";c.lineWidth=1.75/z;c.setLineDash([6/z,4/z]);c.strokeRect(x0,y0,a-x0,b-y0);c.setLineDash([])}
    if(["brush","erase","edge","quick"].includes(this.ps.tool)&&this.hover&&!this.space&&!this.pan&&!this.pick&&this.layer!=="context"){
     c.beginPath();c.arc(...this.hover,this.brush.value/2,0,Math.PI*2);c.lineWidth=2.5/z;c.strokeStyle="#070e13";c.stroke();
     c.lineWidth=1.3/z;c.strokeStyle=this.eraser?"#fff":paints[this.layer];c.stroke();
    }
   }
   $(this.dialog,".hf-scale").textContent=(this.original?"原图  ·  ":this.sel>=0?"候选 "+(this.sel+1)+"  ·  ":"")+Math.round(z*100)+"%";
  });
 }
 coords(e){
  const r=this.canvas.getBoundingClientRect();
  return [Math.round((e.clientX-r.left-this.offset[0])/this.zoom),Math.round((e.clientY-r.top-this.offset[1])/this.zoom)];
 }
 remember(){
  this.undo.push({strokes:this.s.strokes.slice(),selection:this.s.selection});
  if(this.undo.length>80)this.undo.shift();
  while(this.undo.length>2&&this.undo.reduce((sum,v)=>sum+(v.selection?.length||0),0)>64000000)this.undo.shift();this.redo=[];
 }
 initPaint(){
  const cv=this.canvas;
  cv.oncontextmenu=e=>e.preventDefault();
  cv.onwheel=e=>{
   if(!this.source)return;
   e.preventDefault();e.stopPropagation();
   const [x,y]=this.coords(e),nz=num(this.zoom*Math.exp(-e.deltaY*.0014),.015,40);
   this.offset[0]+=x*(this.zoom-nz);this.offset[1]+=y*(this.zoom-nz);this.zoom=nz;this.paint();
  };
  cv.onpointerdown=e=>{
   if(!this.source||this.move||this.live||this.ps.waiting)return;cv.tabIndex=-1;cv.focus({preventScroll:true});
   e.preventDefault();cv.setPointerCapture(e.pointerId);
   if(e.button===1||this.space||this.pan||this.sel>=0||this.running){
    this.move=[e.clientX-this.offset[0],e.clientY-this.offset[1]];return;
   }
   const [x,y]=this.coords(e);
   if(x<0||y<0||x>=this.source.width||y>=this.source.height)return;
   if(this.pick){
    const c=document.createElement("canvas").getContext("2d");c.drawImage(this.source,-x,-y);
    this.color.value="#"+[...c.getImageData(0,0,1,1).data.slice(0,3)].map(v=>v.toString(16).padStart(2,"0")).join("");
    this.setTool("sketch");return;
   }
   this.remember();this.ps.dirty();
   this.overlay=true;
   const erase=this.eraser||e.button===2,rect=this.layer==="context"&&!erase;
   if(rect)this.s.strokes=this.s.strokes.filter(a=>a.layer!=="context");
   this.live={p:[[x,y]],layer:this.layer,width:Number(this.brush.value),erase,rect,color:this.layer==="sketch"?this.color.value:paints[this.layer]};
   this.s.strokes.push(this.live);this.layers(this.layer);this.invalidate();this.tools();
  };
  cv.onpointermove=e=>{
   if(!this.source)return;
   const pt=this.coords(e);this.hover=pt;
   if(this.move)this.offset=[e.clientX-this.move[0],e.clientY-this.move[1]];
   else if(this.live){
    const s=this.live,prev=s.p.at(-1);
    if(s.rect){s.p[1]=pt;this.layers("context")}
    else if(pt[0]!==prev[0]||pt[1]!==prev[1]){
     s.p.push(pt);this.drawStroke({...s,p:[prev,pt]});
    }
   }
   this.paint();
  };
  cv.onpointerleave=()=>{this.hover=null;this.paint()};
  cv.onlostpointercapture=()=>{this.move=null;if(this.live){this.live=null;this.ps.view();this.store()}};
 }
 async inspect(){
  if(this.ps.preview)throw Error("请先在「选择并遮住」应用或放弃预览");
  if(!this.source||!this.s.selection&&!this.s.strokes.some(s=>s.layer==="edit"&&!s.erase))throw Error("请先载入原图并用红色涂满要修的部位");
  this.ps.tab("paint");this.store();
  const str=this.w.value;
  const r=await api.fetchApi("/moss-hf/v1/inspect",{method:"POST",headers:{"Content-Type":"application/json"},body:str});
  if(!r.ok)throw Error((await r.text()).slice(0,145));
  if(this.w.value!==str)throw Error("笔迹已变动，请重新检查。");
  this.maskRect=JSON.parse(r.headers.get("X-HF-Rect"));
  const [l,t,a,b]=this.maskRect;
  const panel=$(this.dialog,".hf-checkview");
  if(this.previewURL)URL.revokeObjectURL(this.previewURL);
  this.previewURL=URL.createObjectURL(await r.blob());
  $(panel,"img").src=this.previewURL;
  $(panel,"span").textContent="采样区预览 · 裁框 "+(a-l)+" × "+(b-t)+" px　写回上限 "+r.headers.get("X-HF-Area")+" px　草图 "+(this.s.guide?r.headers.get("X-HF-Sketch"):0)+" px";
  panel.hidden=false;this.overlay=true;this.paint();this.tools();
  this.toast("蓝色虚线是实际裁框。预览中红色可写回，黄色仅参与采样，绿色受保护。");
  if(!this.running)panel.scrollIntoView({block:"nearest"});
 }
 async run(){
  if(this.running||this.ps.waiting)return;
  if(this.results.length&&!confirm("重新生成将替换候选列表，已确认的 PNG 不受影响。继续吗？"))return;
  if([...this.dialog.querySelectorAll("[data-k]")].some(w=>!w.checkValidity()))throw Error("请检查数字参数");
  this.busy(true);
  try{
   await this.inspect();
   await switchGroup(this.n,50);
   const data=await app.graphToPrompt();
   const output=onlyStudio(data.output,this.n.id);
   const active=output[this.n.id];
   if(active.class_type!==KIND||active.inputs.config!==this.w.value)throw Error("精修参数尚未同步，请重新载入日常版");
   this.results=[];this.sel=-1;this.selectedImg=null;this.job=null;this.showResults();
   this.toast("已提交本机，按种子依次生成 "+this.s.count+" 张候选。");
   const result=await api.queuePrompt(0,{workflow:data.workflow,output});
   this.promptID=result?.prompt_id;
  }catch(err){
   this.busy(false);
   throw Error(err?.response?.error?.message||err.message||"提交失败，请检查模型和连线");
  }
 }
 busy(v){
  this.running=v;
  if(this.dialog){
   this.dialog.querySelectorAll("[data-k],[data-layer],[data-act=run],[data-act=main],[data-act=random],[data-act=open],[data-act=preset],[data-act=wipe],[data-act=undo],[data-act=redo]").forEach(b=>b.disabled=v);
   $(this.dialog,'[data-act="run"]').textContent=v?"生成中…":"生成候选";
  }
  this.refreshCard();
 }
 got(items,job,done=false){
  if(this.job!==job){this.results=[];this.sel=-1;this.selectedImg=null;this.job=job}
  for(const x of items)if(!this.results.find(b=>b.ticket===x.ticket))this.results.push(x);
  if(done){this.busy(false);this.promptID=null}
  this.showResults();this.refreshCard();
  this.toast(done?"候选已就绪。对比原图后，选择一张确认保存。":"候选 "+this.results.length+" / "+this.s.count+" 已完成");
  if(this.dialog?.open&&this.sel<0&&this.results.length===1)this.try(()=>this.select(0));
 }
 showResults(){
  if(!this.dialog)return;
  const strip=$(this.dialog,".hf-strip");
  strip.replaceChildren();
  for(const [i,x] of this.results.entries()){
   const b=document.createElement("button");
   b.classList.toggle("active",this.sel===i);
   const im=document.createElement("img");im.src=viewPath({...x,filename:x.thumb||x.filename});im.alt="候选 "+(i+1);
   const t=document.createElement("span");t.textContent=(i+1)+"  /  "+x.seed+(x.saved?" ✓":"");
   b.append(im,t);b.onclick=()=>this.try(()=>this.select(i));strip.appendChild(b);
  }
  strip.hidden=!this.results.length;
  const item=this.results[this.sel];
  $(this.dialog,'[data-act="commit"]').disabled=!item||!!item.saved;
  $(this.dialog,'[data-act="commit"]').textContent=item?.saved?"已保存 ✓":"确认保存";
  $(this.dialog,'[data-act="next"]').disabled=!item||this.running;
  $(this.dialog,"[data-detail]").textContent=item?"种子 "+item.seed+" · 降噪 "+item.denoise+" · 改动 "+item.changed+" px":this.results.length?"请选择候选":"候选将按种子逐张出现";
  this.tools();this.paint();
 }
 async select(i){
  const item=this.results[i];
  const old=this.sel;
  this.sel=i;this.selectedImg=null;this.showResults();
  if(item){
   const im=await imageOf(viewPath(item));
   if(this.sel!==i||this.results[i]!==item)return;
   this.selectedImg=im;this.paint();
   if(old===-1)this.fit(true);
  }
 }
 async save(){
  const item=this.results[this.sel];if(!item||item.saved)return;
  const r=await api.fetchApi("/moss-hf/v1/commit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ticket:item.ticket})});
  if(!r.ok)throw Error((await r.text()).slice(0,120));
  item.saved=await r.json();this.showResults();
  this.toast("已保存到 "+item.saved.subfolder+"/"+item.saved.filename);
 }
 async action(a){
  if(a==="close"){this.close();return}
  if(this.ps.waiting)throw Error("选区正在计算，请稍候");
  if(this.running&&["undo","redo","wipe","main","random","preset","open","next"].includes(a))return;
  if(a==="pixels"&&this.source){
   const e=this.results[this.sel]?.edit||this.roi()||[0,0,this.source.width,this.source.height];
   this.zoom=1;
   this.offset=[(this.stage.clientWidth-e[0]-e[2])/2,(this.stage.clientHeight-e[1]-e[3])/2];
   this.paint();return;
  }
  if(a==="open"){$(this.dialog,"[data-imagefile]").click();return}
  if(a==="main"){await switchGroup(this.n,1);this.close();return}
  if(a==="show"){this.overlay=!this.overlay;this.tools();this.paint();return}
  if(a==="erase"){this.ps.choose(this.eraser?"brush":"erase");return}
  if(a==="pick"){this.ps.choose(this.pick?"brush":"drop");return}
  if(a==="pan"){this.ps.choose(this.pan?"brush":"pan");return}
  if(a==="fit"||a==="zoom"){this.fit(a==="zoom");return}
  if(a==="inspect"){await this.select(-1);await this.inspect();return}
  if(a==="run"){await this.run();return}
  if(a==="edit"){await this.select(-1);return}
  if(a==="commit"){await this.save();return}
  if(a==="next"){
   const item=this.results[this.sel];
   if(!item||this.running)return;
   await this.save();
   const res=await fetch(viewPath(item));
   if(!res.ok)throw Error("无法重新读取候选");
   await this.upload(await res.blob(),true);
   this.toast("上一处已保存。当前以确认图继续精修。");return;
  }
  if(a==="ab")return;
  if(a==="undo"||a==="redo"){
   const [from,to]=a==="undo"?[this.undo,this.redo]:[this.redo,this.undo];
   if(!from.length)return;
   to.push({strokes:this.s.strokes.slice(),selection:this.s.selection});Object.assign(this.s,from.pop());await this.select(-1);await this.ps.restore();
  }
  if(a==="wipe"){this.remember();if(this.layer==="edit"){delete this.s.selection;this.ps.raster=null;this.ps.dirty()}this.s.strokes=this.s.strokes.filter(v=>v.layer!==this.layer);await this.select(-1);this.layers()}
  if(a==="random"){this.s.seed=crypto.getRandomValues(new Uint32Array(1))[0];this.sync()}
  if(a==="preset")this.preset(true);
  this.invalidate();this.store();
 }
}

function display(n){
 if(!n)return;
 const studio=cache.get(n);
 if(studio)studio.try(()=>studio.open());
}
function dock(n){
 const id=n?.properties?.mossHandFootNode;
 if(!id||n.hfDock||n.type!=="MOSSOneSettings")return;
 const el=document.createElement("div");
 el.className="hf-dock";
 el.innerHTML='<button type="button"><b>智能局部精修</b><span>智能选区 · 遮罩 · 重绘</span><strong> ↗ </strong></button>';
 compact(el);
 $(el,"button").onclick=()=>display(n.graph?.getNodeById(id));
 const w=n.addDOMWidget("$$handFoot","moss-hf-link",el,{serialize:false,hideOnZoom:false,getMinHeight:()=>42,getHeight:()=>42});
 w.serialize=false;w.computeSize=width=>[width,42];n.hfDock=true;
}
app.registerExtension({
 name:"MOSS.Local.HandFootP0",
 async beforeRegisterNodeDef(cls,def){
  if(def.name!==KIND)return;
  const old=cls.prototype.onNodeCreated;
  cls.prototype.onNodeCreated=function(...args){
   const result=old?.apply(this,args);
   const w=this.widgets.find(x=>x.name==="config");
   if(!w)return result;
   const labels=["模型 1","编码器 1","触发词 1","模型 2","编码器 2","触发词 2","VAE","画风档案","全局负面词","主正面词"];
   const labelPorts=()=>this.inputs?.slice(0,10).forEach((v,i)=>v.label=labels[i]);
   labelPorts();
   w.type="converted-widget";w.hidden=true;w.computeSize=()=>[0,-4];w.draw=()=>{};
   w.serializeValue=()=>w.value;
   const card=document.createElement("div");
   card.className="hf-overview";
   card.innerHTML=`<div><b>智能局部精修</b> <span>SELECT　/　P1.2</span></div><small data-summary></small>
    <div class="hf-frame"><img hidden alt="当前修复图"><div data-blank><strong>＋</strong>在精修台载入图片</div></div>
    <div><small data-count></small><button type="button">打开精修台　↗</button></div>`;
   compact(card);
   const node=this,studio=new Studio(node,w,card);cache.set(node,studio);
   card.onclick=()=>display(node);
   const cw=node.addDOMWidget("$$hf","moss-hf-surface",card,{serialize:false,hideOnZoom:false,getMinHeight:()=>480,getHeight:()=>640});
   cw.serialize=false;cw.computeSize=width=>[width,640];
   const config=node.onConfigure,exec=node.onExecuted,remove=node.onRemoved;
   node.onConfigure=function(...a){const r=config?.apply(node,a);labelPorts();studio.reset();return r};
   node.onExecuted=function(msg){const r=exec?.call(node,msg);if(msg.hf)studio.got(msg.hf,msg.hf_job?.[0],true);return r};
   node.onRemoved=function(...a){studio.dispose();cache.delete(node);return remove?.apply(node,a)};
   return result;
  };
 },
 afterConfigureGraph(){for(const n of app.graph?._nodes||[]){dock(n);cache.get(n)?.reset()}}
});
api.addEventListener("moss-hf:ready",e=>{
 const msg=e.detail;
 const studio=cache.get(app.graph?.getNodeById(Number(msg.node)));
 if(studio)studio.got([msg.candidate],msg.job);
});
for(const type of ["execution_error","execution_interrupted","execution_success"]){
 api.addEventListener(type,e=>{
  for(const node of app.graph?._nodes||[]){
   const s=cache.get(node);
   if(!s?.running||!s.promptID||s.promptID!==e.detail?.prompt_id)continue;
   s.busy(false);s.promptID=null;s.showResults();
   if(type!=="execution_success")s.toast(type==="execution_interrupted"?"已中止，完成的候选仍可保存。":(e.detail.exception_message||"执行错误，请检查 ComfyUI。").slice(0,180),true);
  }
 });
}
