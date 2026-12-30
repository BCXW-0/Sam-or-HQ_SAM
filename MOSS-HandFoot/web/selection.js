import {api} from "../../scripts/api.js";
const q=(node,sel)=>node.querySelector(sel);
const getImage=url=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error("遮罩读取失败"));im.src=url});
function plane(src){
 const el=document.createElement('canvas');el.width=src.naturalWidth||src.width;el.height=src.naturalHeight||src.height;return el;
}
const ctx=c=>c.getContext('2d',{willReadFrequently:true});
const clone=c=>{const a=plane(c);ctx(a).drawImage(c,0,0);return a};
const alpha=c=>ctx(c).getImageData(0,0,c.width,c.height);
function red(c){const g=ctx(c);g.globalCompositeOperation='source-in';g.fillStyle='#fa7261';g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='source-over';return c}
function mix(base,incoming,op){
 if(op==='new')return clone(incoming);
 const out=clone(base),g=ctx(out);
 g.globalCompositeOperation={add:'source-over',sub:'destination-out',intersect:'destination-in'}[op];
 g.drawImage(incoming,0,0);g.globalCompositeOperation='source-over';return out;
}
const opFor=(e,def)=>e.shiftKey&&e.altKey?'intersect':e.shiftKey?'add':e.altKey?'sub':def;
const tools=[
 ['move','移动 V','M5 4l14 9-7 1-4 6z M13 14l5 6'],
 ['rect','矩形 M','M3 5h18v14H3z'],
 ['ellipse','椭圆 Shift M','M21 12a9 7 0 1 1-18 0 9 7 0 1 1 18 0'],
 ['lasso','自由套索 L','M7 18C-2 12 7 2 14 4S25 15 13 17C5 20 5 11 10 13S10 21 17 21'],
 ['poly','多边形套索 Shift L','M4 5l14-2 3 11-10 7-7-8z'],
 ['mag','磁性套索','M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4zM4 8h5M15 8h5'],
 ['sam','智能点选 W','M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9l10 5-5 1-2 4z'],
 ['box','智能框选','M3 4h18v15h-5M10 19H3V8M9 11l5-4 3 5-4 4z'],
 ['quick','快速选择 Shift W','M13 12l6-9 2 2-7 9M4 20c2-5 1-9 7-7s0 9-7 7M3 8V4h6'],
 ['wand','魔棒','M4 20L16 8l2 2L6 22zM7 3v6M4 6h6M17 2v3M20 5h2M18 15v5M16 17h5'],
 ['brush','画笔 B','M8 14l10-11q4-1 2 3L11 16M3 21c4-2 0-9 7-6s-2 6-7 6z'],
 ['erase','橡皮 E','M3 14l10-11 8 7-10 11H9zM7 10l8 7M11 21h10'],
 ['edge','边缘调整笔 R','M3 5l6 4-5 5 6 6M13 5h8M13 10h5M13 15h8M13 20h5'],
 ['drop','吸管 I','M5 16L17 4q4-2 3 3L9 19l-5 1zM12 7l5 5'],
 ['pan','抓手 H','M6 13V6q2-2 3 0v5-8q2-2 3 0v8-7q3-2 3 1v7-5q3-2 3 1v8q-1 8-10 4l-6-7q0-2 4 0'],
 ['zoom','缩放 Z','M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6M10 7v6']
];
const btn=(id,t,h='')=>'<button type="button" data-x="'+id+'" title="'+(h||t)+'">'+t+'</button>';
const field=(k,l,m,v,min=0)=>'<label class="px-range"><span>'+l+'</span><input data-p="'+k+'" type="range" min="'+min+'" max="'+m+'" value="'+v+'"><output>'+v+'</output></label>';
const check=(k,l,on=false)=>'<label class="hf-check"><input type="checkbox" data-p="'+k+'" '+(on?'checked':'')+'>'+l+'</label>';
const ops={new:'新建',add:'添加',sub:'减去',intersect:'交集'};
function panels(){
 return '<section class="hf-side px-select" data-pane="select">'+
 '<div class="hf-cap">智能选区</div><div class="px-model"><select data-p="engine"><option value="large">标准　SAM 2.1 Large</option><option value="small">快速　SAM 2 Small</option><option value="hq">精细　HQ-SAM B</option><option value="hql">精细　HQ-SAM L</option><option value="dual">对照　SAM 2.1 + HQ-SAM B</option><option value="sam3">概念　SAM 3</option></select>'+btn('release','释放','释放分割模型和特征')+'</div>'+
 '<div class="hf-pair">'+check('zoom','局部放大分割')+check('auto','自动更新',true)+'</div>'+
 '<div class="px-grid">'+btn('segment','更新选区')+btn('reset','清除提示','保留当前选区，清空智能点和框')+'</div>'+
 '<div class="px-message">左键添加前景点，右键排除。先框选再点选可限定目标。</div>'+
 '<div class="hf-cap">文字定位</div><div class="px-model"><input data-p="query" placeholder="书本、红色雨伞、hair bow…" maxlength="180">'+btn('text','查找')+'</div>'+
 field('threshold','检测阈值 %',85,28,5)+
 '<div class="px-picks" hidden><div class="hf-cap">候选遮罩</div><div class="px-cards"></div><div class="px-grid">'+btn('union','合并勾选')+btn('retain','分开存入选区')+'</div></div>'+
 '<details><summary>魔棒与磁性套索</summary>'+field('tolerance','颜色容差',130,25)+field('snap','吸附半径 px',28,7,2)+check('connected','仅连续区域',true)+'</details>'+
 '<div class="hf-cap">已存选区</div><div class="px-grid">'+btn('store','存储当前')+btn('combine','合并已存')+'</div><div class="px-list"></div>'+
 '<div class="px-grid">'+btn('import','导入遮罩')+btn('export','导出 PNG')+'</div><input hidden type="file" data-maskfile accept="image/png,image/webp,image/jpeg">'+
 '<small>Shift 加选 · Alt 减选 · 两键取交集<br>Ctrl D 取消 · Ctrl Shift I 反选 · Q 快速蒙版</small></section>'+
 '<section class="hf-side px-adjust" data-pane="edge" hidden><div class="hf-cap">选择并遮住</div>'+
 '<select data-p="view"><option value="red">叠加 · 红色</option><option value="ants">轮廓 · 蚂蚁线</option><option value="bw">黑白蒙版</option><option value="black">黑底</option><option value="white">白底</option><option value="grid">透明网格</option><option value="diff">差异 · 青增橙减</option><option value="original">原图</option></select>'+
 field('opacity','叠加 %',100,53,5)+
 '<select data-p="preset"><option value="hard">硬边保留</option><option value="smart">智能边缘</option><option value="matte">精细抠图 · PyMatting</option></select>'+
 '<div class="hf-pair">'+check('matte','PyMatting')+check('fuse','双模型融合')+'</div>'+
 field('inside','内侧 px',24,3)+field('outside','外侧 px',24,5)+field('strength','细化强度 %',100,100)+
 '<div class="hf-pair">'+check('thin','保留细线',true)+check('lines','保护深色线稿')+check('fill','填补孔洞')+check('clean','清除小碎片')+'</div>'+
 field('dust','碎片上限 px',256,24)+field('smooth','平滑',12,0)+field('feather','羽化 px',20,0)+field('contrast','对比度',100,0)+field('shift','移动边缘 px',36,0,-36)+
 '<div class="px-grid">'+btn('edgepen','局部边缘笔 R')+btn('clearEdge','清空边缘笔')+'</div>'+
 '<small>黄色笔迹限制本次计算区域。预览后应用，才能参与生成。</small>'+
 '<div class="px-grid">'+btn('preview','预览细化')+btn('apply','应用')+'</div><div class="px-grid">'+btn('cancel','放弃预览')+btn('defaults','恢复参数')+'</div></section>'
}
export class Selection {
 constructor(s){
  this.s=s;this.d=s.dialog;this.op='new';this.tool='sam';this.items=[];this.saved=[];this.points=[];
  const d=this.d,work=q(d,'.hf-work'),left=q(d,'.hf-left'),aside=q(d,'aside');
  q(aside,'.hf-side').dataset.pane='paint';
  aside.insertAdjacentHTML('afterbegin','<nav class="px-tabs"><button data-tab="select">智能选区</button><button data-tab="edge">选择并遮住</button><button data-tab="paint">重绘设置</button></nav>'+panels());
  work.insertAdjacentHTML('afterbegin','<div class="px-rail">'+tools.map(([id,title,path])=>'<button type="button" data-tool="'+id+'" title="'+title+'" aria-label="'+title+'"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg></button>').join('')+'</div>');
  left.insertAdjacentHTML('afterbegin','<div class="px-bar"><b class="px-name"></b>'+Object.entries(ops).map(([id,t])=>'<button type="button" data-op="'+id+'">'+t+'</button>').join('')+'<span class="hf-spacer"></span>'+btn('all','全选')+btn('invert','反选')+btn('none','取消选择')+btn('refine','选择并遮住')+'</div>');
  this.init();
 }
 p(k){return q(this.d,'[data-p="'+k+'"]')}
 val(k){const a=this.p(k);return a.type==='checkbox'?a.checked:a.type==='range'?+a.value:a.value}
 set(k,v){const a=this.p(k);if(a.type==='checkbox')a.checked=v;else a.value=v;if(a.type==='range')a.nextElementSibling.textContent=v}
 tab(k){
  this.current=k;
  if(k!=='edge'&&this.preview){this.preview=null;this.view();this.s.paint();this.s.toast("未应用的细化预览已关闭，原选区保留")}
  this.d.querySelectorAll('[data-pane]').forEach(v=>v.hidden=v.dataset.pane!==k);
  this.d.querySelectorAll('[data-tab]').forEach(v=>v.classList.toggle('active',v.dataset.tab===k));
  if(k!=='edge'&&this.val('view')!=='red'){this.set('view','red');this.s.paint()}
 }
 init(){
  const s=this.s,d=this.d;
  d.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>this.tab(b.dataset.tab));
  d.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>{this.op=b.dataset.op;this.resetPoints();this.ui()});
  d.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>this.choose(b.dataset.tool));
  d.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>s.try(()=>this.action(b.dataset.x)));
  d.querySelectorAll('[data-p]').forEach(a=>a.oninput=()=>{
   if(a.type==='range')a.nextElementSibling.textContent=a.value;
   if(a.dataset.p==='preset')this.defaults(a.value);
   if(a.dataset.p==='view')this.view();
   if(a.dataset.p==='engine'){this.resetPoints();this.items=[];this.cards()}
   if(a.closest('.px-adjust')&&!['opacity','view'].includes(a.dataset.p))this.cancel();
   s.paint()
  });
  const file=q(d,'[data-maskfile]');
  file.onchange=()=>s.try(async()=>{
   const f=file.files[0];file.value='';if(!f)return;
   const url=URL.createObjectURL(f);try{
    const im=await getImage(url);
    if(im.width!==s.source.width||im.height!==s.source.height)throw Error('请导入与原图等大的遮罩');
    const c=this.blank();ctx(c).drawImage(im,0,0);
    const a=alpha(c),p=a.data;let transparent=false;
    for(let i=3;i<p.length;i+=4)if(p[i]!==255){transparent=true;break}
    if(!transparent)for(let i=0;i<p.length;i+=4)p[i+3]=Math.round(.299*p[i]+.587*p[i+1]+.114*p[i+2]);
    ctx(c).putImageData(a,0,0);this.put(red(c),this.op);
   }finally{URL.revokeObjectURL(url)}
  });
  this.p('query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();s.try(()=>this.action('text'))}};
  d.addEventListener('keydown',e=>this.key(e),true);
  const cv=s.canvas;
  for(const [type,fn] of [['pointerdown','start'],['pointermove','move'],['pointerup','end'],['dblclick','finish']]){
   cv.addEventListener(type,e=>{
    if(!s.source||s.running||s.sel>=0||s.pan||s.pick||s.space||s.move||e.button===1||this.tool==='brush'||this.tool==='erase')return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!this.waiting)s.try(()=>this[fn](e));
   },true)
  }
  cv.addEventListener('pointercancel',()=>{this.path=null;this.drag=false});
  this.tab('select');this.choose(s.s.target==='自定义'?'sam':'brush');
  api.fetchApi('/moss-hf/v2/tools').then(r=>r.json()).then(r=>{
   for(const o of this.p('engine').options)if(r[o.value]===false){o.disabled=true;o.textContent+=' · 缺权重'}
   if(!r.large&&r.small)this.set('engine','small');
   if(!r.sam3)this.p('engine').title='SAM 3 需要本机已授权权重。文字定位默认使用 Grounding DINO。'
  }).catch(()=>{});
 }
 defaults(mode){
  for(const [k,v] of Object.entries({preset:mode,inside:3,outside:5,strength:100,smooth:mode==='smart'?1:0,feather:mode==='smart'?1:0,contrast:0,shift:0,thin:true,lines:false,fill:false,clean:false,dust:24,matte:mode==='matte',fuse:false}))this.set(k,v);
 }
 key(e){
  if(e.target.matches('textarea,input,select')||this.s.running||this.waiting)return;
  const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
  let t=(ctrl?{}:{v:'move',w:e.shiftKey?'quick':'sam',m:e.shiftKey?'ellipse':'rect',l:e.shiftKey?'poly':'lasso',b:'brush',e:'erase',h:'pan',i:'drop',z:'zoom',r:'edge'})[k];
  let a=ctrl?({a:'all',d:'none',i:e.shiftKey?'invert':null})[k]:k==='q'?'quickmask':null;
  if(k==='escape'&&(this.path||this.preview)){this.path=null;this.drag=false;this.cancel();this.s.paint()}
  else if(k==='enter'&&this.path)this.finish();
  else if(t)this.choose(t);
  else if(a)this.s.try(()=>this.action(a));
  else return;
  e.preventDefault();e.stopImmediatePropagation()
 }
 resetPoints(){this.points=[];this.box=null;this.base=null;this.path=null;this.drag=false;this.s.paint()}
 choose(id){
  const s=this.s;if(s.running||this.waiting)return;
  if(s.sel>=0)s.select(-1);
  this.path=null;this.drag=false;
  if(!['sam','box','quick'].includes(id))this.resetPoints();
  if(['sam','box','quick','wand','mag'].includes(id))this.tab('select');
  if(id==='edge'){this.tab('edge');this.set('matte',true)}
  if(!['drop','pan'].includes(id))s.layer=['brush','erase'].includes(id)?s.layer:'edit';
  this.tool=id;s.pan=id==='pan';s.pick=id==='drop';s.eraser=id==='erase';s.overlay=true;
  s.tools();this.ui();s.paint()
 }
 ui(){
  const d=this.d;
  d.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===this.tool));
  d.querySelectorAll('[data-op]').forEach(b=>b.classList.toggle('active',b.dataset.op===this.op));
  q(d,'.px-name').textContent=tools.find(x=>x[0]===this.tool)?.[1].split(' ')[0]||'画笔';
  if(this.s.sel<0&&!this.s.pan&&!this.s.pick){
   const hint={sam:'左键选中 · 右键排除 · 追加点修正',box:'框住目标，松开自动分割',quick:'沿目标涂抹 · Alt 涂抹排除',edge:'涂抹待细化的边界 · 右键擦除',poly:'逐点点击 · 双击或 Enter 闭合',mag:'拖动沿边缘吸附 · 松开闭合',wand:'点选相近色块 · 可调整容差',move:'拖动当前选区',zoom:'单击放大 · Alt 缩小'}[this.tool];
   if(hint)q(d,'[data-tip]').textContent=hint;
  }
 }
 extent(){
  if(!this.s.planes)return null;
  const c=this.currentMask(),m=alpha(c).data,w=c.width;
  let x=w,y=c.height,r=0,b=0;
  for(let i=3;i<m.length;i+=4)if(m[i]){const j=i>>2,u=j%w,v=Math.floor(j/w);x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u+1);b=Math.max(b,v+1)}
  return r?[x-18,y-18,r+18,b+18]:null;
 }
 blank(){return plane(this.s.source)}
 currentMask(){return this.s.planes.edit}
 async restore(){
  const val=this.s.s.selection;
  this.raster=val?await getImage(val):null;
  this.resetPoints();this.s.layers();this.cancel()
 }
 async source(){
  this.serial=(this.serial||0)+1;this.originalPixels=null;this.basis=null;this.edge=null;this.preview=null;this.raster=null;
  this.saved=this.s.s.regions||[];this.list();this.items=[];this.cards();this.view();await this.restore()
 }
 baseLayer(){
  if(this.raster)ctx(this.currentMask()).drawImage(this.raster,0,0)
 }
 cancel(){this.preview=null;this.view();this.s.paint()}
 dirty(){
  this.preview=null;this.base=null;this.points=[];this.box=null;this.before=null;this.view()
 }
 put(c,op='new',source,keep=false){
  const s=this.s;
  if(s.running)return;
  const out=mix(source||this.currentMask(),c,op);
  const png=out.toDataURL();
  if(png.length>24000000)throw Error('遮罩较大，请缩小输入原图');
  s.remember();
  s.s.strokes=s.s.strokes.filter(a=>a.layer!=='edit');
  this.raster=out;s.s.selection=png;
  if(!keep)this.resetPoints();
  s.sel=-1;s.selectedImg=null;s.overlay=true;this.preview=null;
  s.layers('edit');this.view();s.invalidate();s.store();s.showResults();this.ui();
 }
 async call(action,args={}){
  if(this.waiting)throw Error('上一项操作正在处理');
  const s=this.s,id=this.serial;
  this.waiting=true;
  this.d.classList.add('px-wait');
  s.toast(action==='edge'?'正在计算边缘，首次启动 PyMatting 可能需要约 1 分钟…':action==='release'?'正在释放…':'正在分析局部图像…');
  try{
   const r=await api.fetchApi('/moss-hf/v2/select',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,source:s.s.source,dimensions:s.s.dimensions,...args})});
   if(id!==this.serial)throw Error('原图已变更');
   const result=await r.json();
   if(!r.ok)throw Error(result.error||'操作失败');
   return result
  }finally{this.waiting=false;this.d.classList.remove('px-wait')}
 }
 async smart(text=''){
  if(text)this.resetPoints();
  if(!this.base){this.base=clone(this.currentMask());this.baseOp=text?this.op:(this.tempOp||this.op)}
  const r=await this.call('segment',{points:this.points,box:this.box,text,threshold:this.val('threshold')/100,engine:this.val('engine'),zoom:this.val('zoom')});
  this.items=r.items;this.chosen=0;this.before=clone(this.base);this.cards();
  await this.loadItem(0);
  this.s.toast((r.query?'定位 '+r.query+' · ':'')+r.items.length+' 个候选 · '+r.device.toUpperCase()+' · '+r.seconds+' s');
  q(this.d,'.px-picks').scrollIntoView({block:'nearest'})
 }
 async decode(url){const im=await getImage(url),c=this.blank();ctx(c).drawImage(im,0,0);return red(c)}
 async loadItem(i){
  const v=this.items[i];if(!v)return;
  this.chosen=i;
  const c=await this.decode(v.mask);
  if(this.chosen!==i||v!==this.items[i])return;
  this.put(c,this.base?this.baseOp:this.op,this.base||this.currentMask(),true);
  this.d.querySelectorAll('.px-cards button').forEach((b,j)=>b.classList.toggle('active',j===i))
 }
 cards(){
  const wrap=q(this.d,'.px-cards');
  wrap.replaceChildren();wrap.parentElement.hidden=!this.items.length;
  this.items.forEach((item,i)=>{
   const tile=document.createElement('div'),im=new Image(),ch=document.createElement('input'),b=document.createElement('button');
   im.onload=()=>{
    if(!this.s.source)return;
    const canvas=plane(im);ctx(canvas).drawImage(im,0,0);
    const mask=alpha(canvas).data,w=canvas.width;
    let l=w,t=canvas.height,r=0,b=0;
    for(let p=3;p<mask.length;p+=4)if(mask[p]){const j=p>>2,x=j%w,y=Math.floor(j/w);l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1)}
    if(r>l&&b>t){const thumb=document.createElement('canvas');thumb.width=164;thumb.height=138;
     const g=ctx(thumb),z=Math.min(148/(r-l),124/(b-t)),dx=(164-(r-l)*z)/2,dy=(138-(b-t)*z)/2;
     g.drawImage(im,l,t,r-l,b-t,dx,dy,(r-l)*z,(b-t)*z);
     im.onload=null;im.src=thumb.toDataURL()
    }
   };
   im.src=item.mask;ch.type='checkbox';ch.checked=i===0;ch.title='加入多选';
   b.type='button';b.title=item.label+' · '+item.pixels+' px';b.append(im,document.createTextNode(item.label+' '+Math.round(item.score*100)+'%'));
   b.onclick=()=>this.s.try(()=>this.loadItem(i));
   tile.append(b,ch);wrap.append(tile)
  })
 }
 list(){
  const list=q(this.d,'.px-list');list.replaceChildren();
  this.saved.forEach((v,i)=>{
   const line=document.createElement('div'),b=document.createElement('button'),del=document.createElement('button'),im=new Image();
   im.src=v.mask;b.type=del.type='button';b.append(im,document.createTextNode(v.name));del.textContent='×';del.title='删除此选区';
   b.onclick=e=>this.s.try(async()=>{this.put(await this.decode(v.mask),opFor(e,this.op));this.s.toast('已载入 '+v.name)});
   del.onclick=()=>{this.saved.splice(i,1);this.list()};
   b.title='点击载入，右键重命名';b.oncontextmenu=e=>{e.preventDefault();const name=prompt('选区名称',v.name)?.trim();if(name){v.name=name.slice(0,24);this.list()}};
   line.append(b,del);list.append(line)
  });
  this.s.s.regions=this.saved;this.s.store()
 }
 saveSlot(mask,name){
  if(this.saved.length>=16||this.saved.reduce((n,v)=>n+v.mask.length,mask.length)>6000000)throw Error('已存选区已满，请先导出 PNG');
  this.saved.push({name,mask});this.list()
 }
 async action(id){
  const s=this.s;if(s.running||this.waiting)return;
  if(id==='release'){await this.call('release');s.toast('分割缓存已释放');return}
  if(id==='refine'){this.tab('edge');return}
  if(id==='reset'){this.resetPoints();s.toast('点和框已清除，当前遮罩保留');return}
  if(!s.source)throw Error('请先导入原图');
  if(s.sel>=0)await s.select(-1);
  if(id==='text'||id==='segment'){
   const t=this.val('query').trim();
   if(id==='text'&&!t)throw Error('请填写要寻找的目标');
   return this.smart(id==='text'?t:'')
  }
  if(id==='quickmask'){this.set('view',this.val('view')==='red'?'bw':'red');this.view();s.paint();return}
  if(id==='edgepen'){this.choose('edge');return}
  if(id==='clearEdge'){this.edge=null;this.cancel();return}
  if(id==='defaults'){this.defaults('hard');this.cancel();return}
  if(id==='cancel'){this.cancel();return}
  if(id==='apply'){
   if(!this.preview)throw Error('请先预览细化结果');
   this.before=clone(this.currentMask());this.put(this.preview);this.edge=null;this.set('view','red');this.view();s.paint();s.toast('已应用，可用 Ctrl Z 恢复');return
  }
  if(id==='preview'){
   const data={mask:this.currentMask().toDataURL(),edge:this.edge?.toDataURL()};
   for(const k of ['inside','outside','smooth','matte','lines','thin','fill','contrast','shift','feather','strength'])data[k]=this.val(k);
   data.dust=this.val('clean')?this.val('dust'):0;
   if(this.val('fuse')){
    if(this.val('engine')!=='dual'||this.items.length!==2||!this.items[0].label.startsWith('large')||!this.items[1].label.startsWith('hq'))throw Error('请先用双模型对照同一个目标');
    data.other=this.items[1-this.chosen].mask;data.matte=true;
   }
   const r=await this.call('edge',data);
   this.preview=await this.decode(r.mask);this.view();s.paint();s.toast(r.note+' · 预览中，请应用或放弃');return
  }
  if(id==='store'){this.saveSlot(this.currentMask().toDataURL(),'选区 '+(this.saved.length+1));return}
  if(['union','retain','combine'].includes(id)){
   const set=id==='combine'?this.saved:Array.from(this.d.querySelectorAll('.px-cards input')).flatMap((v,i)=>v.checked?[this.items[i]]:[]);
   if(!set.length)throw Error('请先勾选候选或存储选区');
   if(id==='retain'){for(const it of set)this.saveSlot(it.mask,'目标 '+(this.saved.length+1)+' · '+it.label);return}
   const out=this.blank();for(const it of set)ctx(out).drawImage(await getImage(it.mask),0,0);
   this.put(red(out));return
  }
  if(id==='import'){q(this.d,'[data-maskfile]').click();return}
  if(id==='export'){
   const out=clone(this.currentMask()),g=ctx(out),a=alpha(out);
   for(let i=0;i<a.data.length;i+=4){a.data[i]=a.data[i+1]=a.data[i+2]=a.data[i+3];a.data[i+3]=255}
   g.putImageData(a,0,0);const link=document.createElement('a');link.download='selection-'+Date.now()+'.png';link.href=out.toDataURL();link.click();return
  }
  const c=this.blank(),g=ctx(c);
  if(id!=='none'){g.fillStyle='#fa7261';g.fillRect(0,0,c.width,c.height)}
  if(id==='invert'){g.globalCompositeOperation='destination-out';g.drawImage(this.currentMask(),0,0)}
  this.put(c);this.items=[];this.cards();this.edge=null;
 }
 pixels(){
  if(this.originalPixels)return this.originalPixels;
  const c=this.blank();ctx(c).drawImage(this.s.source,0,0);return this.originalPixels=alpha(c).data
 }
 wand([x,y]){
  const c=this.blank(),w=c.width,h=c.height,im=this.pixels(),mask=alpha(c),a=mask.data;
  const tol=this.val('tolerance')**2*3,p=4*(y*w+x);
  const ok=i=>((im[i]-im[p])**2+(im[i+1]-im[p+1])**2+(im[i+2]-im[p+2])**2<=tol);
  if(this.val('connected')){
   const queue=new Int32Array(w*h);let end=0;
   const offer=j=>{if(!a[j*4+3]&&ok(j*4)){queue[end++]=j;a[j*4+3]=255}};
   offer(p/4);
   for(let i=0;i<end;i++){
    const j=queue[i];if(j%w)offer(j-1);if(j%w<w-1)offer(j+1);if(j>=w)offer(j-w);if(j<w*(h-1))offer(j+w)
   }
  }else for(let i=0;i<a.length;i+=4)if(ok(i))a[i+3]=255;
  ctx(c).putImageData(mask,0,0);this.put(red(c),this.tempOp)
 }
 snap([x,y]){
  const a=this.pixels(),w=this.s.source.width,h=this.s.source.height,r=this.val('snap');
  let max=8,best=[x,y];
  for(let j=Math.max(1,y-r);j<=Math.min(y+r,h-2);j++)for(let i=Math.max(1,x-r);i<=Math.min(x+r,w-2);i++){
   const o=(j*w+i)*4;
   let score=0;
   for(let k=o;k<o+3;k++)score+=Math.abs(a[k-4]-a[k+4])+Math.abs(a[k-4*w]-a[k+4*w]);
   score/=1+.085*((i-x)**2+(j-y)**2);
   if(score>max){max=score;best=[i,j]}
  }
  return best
 }
 point(e){
  const [x,y]=this.s.coords(e);return [Math.max(0,Math.min(this.s.source.width-1,x)),Math.max(0,Math.min(this.s.source.height-1,y))]
 }
 async start(e){
  const s=this.s,p=this.point(e),[x,y]=s.coords(e),t=this.tool;
  if(x<0||y<0||x>=s.source.width||y>=s.source.height)return;
  this.tempOp=opFor(e,this.op);this.negative=e.button===2||t==='quick'&&e.altKey;
  if(t==='zoom'){s.canvas.onwheel({clientX:e.clientX,clientY:e.clientY,deltaY:e.altKey?320:-320,preventDefault(){},stopPropagation(){}});return}
  if(t==='wand'){this.wand(p);return}
  if(t==='sam'){
   if((e.shiftKey||e.altKey)&&!this.negative)this.resetPoints();
   this.points.push([...p,this.negative?0:1]);s.paint();
   if(this.val('auto'))await this.smart();return
  }
  if(t==='poly'){this.path??=[];this.path.push(p);s.paint();return}
  if(t==='box')this.resetPoints();
  this.drag=true;s.canvas.setPointerCapture(e.pointerId);this.path=[p];s.paint()
 }
 move(e){
  if(!this.drag)return;
  let p=this.point(e);if(this.tool==='mag')p=this.snap(p);
  if(['rect','ellipse','box','move'].includes(this.tool))this.path[1]=p;
  else if(Math.hypot(this.path.at(-1)[0]-p[0],this.path.at(-1)[1]-p[1])>.75)this.path.push(p);
  this.s.paint()
 }
 trace(g,path,tool){
  const [x,y]=path[0],[r,b]=path.at(-1);
  g.beginPath();
  if(tool==='rect'||tool==='box')g.rect(x,y,r-x,b-y);
  else if(tool==='ellipse')g.ellipse((x+r)/2,(y+b)/2,Math.abs(x-r)/2,Math.abs(y-b)/2,0,0,2*Math.PI);
  else{g.moveTo(x,y);for(const p of path)g.lineTo(...p);if(path.length===1)g.lineTo(x+.1,y)}
 }
 finish(){if(this.tool==='poly'&&this.path?.length>2){this.drag=true;this.end()}}
 async end(){
  if(!this.drag||!this.path)return;
  const line=this.path,t=this.tool,s=this.s;
  this.drag=false;this.path=null;
  const [x,y]=line[0],[a,b]=line.at(-1);
  if(t==='box'){
   this.box=[Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b)];s.paint();
   this.tool='sam';this.ui();if(this.val('auto'))await this.smart();return
  }
  if(t==='quick'){
   if(this.negative)this.tempOp=this.op;
   const step=Math.max(1,Math.ceil(line.length/10));
   this.points.push(...line.filter((_,i)=>!(i%step)).map(p=>[...p,this.negative?0:1]));s.paint();
   if(this.val('auto'))await this.smart();return
  }
  if(t==='edge'){
   this.edge??=this.blank();const g=ctx(this.edge);
   g.strokeStyle='#ffc04a';g.lineWidth=+s.brush.value;g.lineCap=g.lineJoin='round';
   g.globalCompositeOperation=this.negative?'destination-out':'source-over';this.trace(g,line,t);g.stroke();this.cancel();return
  }
  const c=this.blank(),g=ctx(c);g.fillStyle='#fa7261';
  if(t==='move')g.drawImage(this.currentMask(),a-x,b-y);
  else{this.trace(g,line,t);g.closePath();g.fill()}
  this.put(c,t==='move'?'new':this.tempOp)
 }
 view(){
  this.composite=null;this.border=null;
  if(!this.s.planes)return;
  const m=this.preview||this.currentMask(),mode=this.val('view'),w=m.width,h=m.height;
  if(['red','original'].includes(mode))return;
  const c=this.blank(),g=ctx(c);
  if(mode==='diff'){
   const b=this.preview?this.currentMask():this.before||this.currentMask();
   const add=mix(m,b,'sub'),sub=mix(b,m,'sub');
   for(const [layer,color] of [[add,'#37eac8'],[sub,'#ff904a']]){
    const z=ctx(layer);z.globalCompositeOperation='source-in';z.fillStyle=color;z.fillRect(0,0,w,h);g.drawImage(layer,0,0)
   }
  }else if(mode==='ants'){
   const a=alpha(m).data,edges=[];
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4+3;
    if(a[i]>=128&&(x===0||y===0||x===w-1||y===h-1||a[i-4]<128||a[i+4]<128||a[i-w*4]<128||a[i+w*4]<128))edges.push(x,y)
   }
   this.border=edges
  }else{
   g.drawImage(m,0,0);g.globalCompositeOperation='source-in';
   if(mode==='bw'){g.fillStyle='white';g.fillRect(0,0,w,h)}else g.drawImage(this.s.source,0,0);
   g.globalCompositeOperation='destination-over';
   if(mode==='grid'){
    const pat=document.createElement('canvas');pat.width=pat.height=32;const z=ctx(pat);
    z.fillStyle='#b7b7b7';z.fillRect(0,0,32,32);z.fillStyle='#ddd';z.fillRect(0,0,16,16);z.fillRect(16,16,16,16);
    g.fillStyle=g.createPattern(pat,'repeat')
   }else g.fillStyle=mode==='white'?'white':'black';
   g.fillRect(0,0,w,h)
  }
  this.composite=c
 }
 paint(g,z){
  if(this.val('view')==='original')return;
  g.save();
  if(this.composite)g.drawImage(this.composite,0,0);
  if(this.border){
   const offset=Math.floor(performance.now()/140);
   for(let i=0;i<this.border.length;i+=2){
    const x=this.border[i],y=this.border[i+1];
    g.fillStyle=(Math.floor((x+y)*z/5)+offset)%2?'#fff':'#111';g.fillRect(x,y,Math.max(1,1.4/z),Math.max(1,1.4/z))
   }
   if(!this.ants)this.ants=setTimeout(()=>{this.ants=0;this.s.paint()},140)
  }
  const {planes,s}=this.s;
  if(!this.composite)for(const [k,v] of Object.entries({context:.18,edit:this.val('opacity')/100,sketch:s.guide?1:.24,keep:.76})){
   g.globalAlpha=v;g.drawImage(k==='edit'&&this.preview?this.preview:planes[k],0,0)
  }
  if(this.edge&&!this.preview){g.globalAlpha=.6;g.drawImage(this.edge,0,0)}
  g.globalAlpha=1;g.lineWidth=1.6/z;g.strokeStyle='#fff';g.setLineDash([5/z,4/z]);
  if(this.box){const [x,y,a,b]=this.box;g.strokeRect(x,y,a-x,b-y)}
  if(this.path?.length){this.trace(g,this.path,this.tool);g.stroke()}
  g.setLineDash([]);
  for(const [x,y,yes] of this.points){
   g.beginPath();g.arc(x,y,6/z,0,2*Math.PI);g.fillStyle=yes?'#208860':'#d3504a';g.fill();g.stroke();
   g.beginPath();g.moveTo(x-3/z,y);g.lineTo(x+3/z,y);if(yes){g.moveTo(x,y-3/z);g.lineTo(x,y+3/z)}g.stroke()
  }
  g.restore()
 }
}
