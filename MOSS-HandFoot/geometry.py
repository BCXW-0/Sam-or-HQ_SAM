"""Original-resolution brush and protected compositing. CPU only; no model dependencies."""
import json
import math
from .masks import unpack
import re
import numpy as np
from PIL import Image, ImageDraw, ImageOps, ImageColor
from scipy import ndimage as ndi

TARGETS = ("手部", "脚部", "自定义")
MODES = ("多指 / 趾", "缺指 / 趾", "粘连", "关节方向", "指根连接", "抓握 / 遮挡", "整体重建")
SIZES = (512, 768, 1024)
MAX_PIXELS = 236_000_000

def load_config(text):
    if len(text)>36_000_000:
        raise ValueError("笔迹数据过多，请合并本轮后分次处理")
    cfg=json.loads(text)
    if not isinstance(cfg,dict) or cfg.get("v")!=1:
        raise ValueError("请打开手足精修台设置参数")
    for k,a,b in [('count',1,8),('seed',0,9007199254740980),('stack',1,2),
                  ('steps',1,60),('inner',0,10),('expand',0,64),('blend',0,64),
                  ('feather',0,24),('size',512,1024)]:
        if type(cfg.get(k)) is not int or not a<=cfg[k]<=b:
            raise ValueError("检查整数参数 "+k)
    for k,a,b in [('cfg',0,12),('denoise',0.05,1),('context',1,10),('color',0,1)]:
        if type(cfg.get(k)) not in (int,float) or not a<=cfg[k]<=b:
            raise ValueError("检查参数 "+k)
    if cfg['size'] not in SIZES or cfg['count'] not in (1,2,4,6,8) or cfg.get('mode') not in MODES or cfg.get('target') not in TARGETS:
        raise ValueError("请检查精修模式、尺寸及候选数")
    if cfg.get('focus') not in ('Image First','Prompt First'):
        raise ValueError('未知 LanPaint 模式')
    if not str(cfg.get('positive','')).strip():
        raise ValueError('请填写局部正面描述')
    for k in ['positive','negative','identity','source']:
        if not isinstance(cfg.get(k),str) or len(cfg[k])>8192:
            raise ValueError('检查输入 '+k)
    if cfg.get("direction","按原图") not in ("按原图","画面左侧","画面右侧","画面上方","画面下方") or cfg.get("visible","按原图") not in ("按原图","1","2","3","4","5"):
        raise ValueError("请选择方向及可见数量")
    return cfg

def pose(cfg):
    if cfg["target"]=="自定义":return ""
    finger=cfg["target"]=="手部"
    side={"画面左侧":"left","画面右侧":"right","画面上方":"top","画面下方":"bottom"}.get(cfg.get("direction"))
    amount=cfg.get("visible","按原图")
    hints=[]
    if side:hints.append("The "+("thumb" if finger else "big toe")+" is on the image-"+side+" side.")
    if amount!="按原图":
        word="fingertip" if finger else "toe tip"
        hints.append("Show exactly "+amount+" visible "+word+("s" if amount!="1" else "")+". Keep the rest concealed.")
    return " ".join(hints)

def read_source(root,cfg):
    name=cfg["source"]
    if not name:
        raise ValueError('请在手足精修台导入原图')
    file=(root/name).resolve()
    if not file.is_relative_to(root.resolve()) or file.suffix.lower() not in ('.png','.jpg','.jpeg','.webp') or not file.is_file():
        raise ValueError('未找到输入原图，请重新载入')
    with Image.open(file) as im:
        if im.width*im.height>MAX_PIXELS:
            raise ValueError("请使用 2400 万像素以内的图片")
        src=ImageOps.exif_transpose(im).convert("RGBA")
    if [src.width,src.height]!=cfg.get("dimensions"):
        raise ValueError("原图尺寸已变化，请重新选择原图")
    return src

def unique_text(*parts):
    result=[]
    seen=set()
    for p in parts:
        # Split tags only at the top level, keep parenthesised LoRA phrases intact.
        depth=0
        buf=''
        for ch in str(p or '')+',':
            if ch in '([{':depth+=1
            if ch in ')]}':depth=max(0,depth-1)
            if ch in ',，\n' and not depth:
                token=buf.strip()
                key=' '.join(token.casefold().split())
                if key and key not in seen:
                    result.append(token)
                    seen.add(key)
                buf=''
            else:buf+=ch
        if buf.strip():result.append(buf.strip().rstrip(','))
    return ', '.join(result)

def layers(src,cfg):
    w,h=src.size
    masks={k:Image.new("L",src.size) for k in ('edit','keep','context','sketch')}
    if cfg.get('selection'):masks['edit']=Image.fromarray(unpack(cfg['selection'],src.size))
    sketch=src.convert('RGB')
    strokes=cfg.get("strokes",[])
    if len(strokes)>2500:raise ValueError('笔迹过多，请分次修复')
    total=0
    for s in strokes:
        layer=s['layer']
        if layer not in masks:raise ValueError('笔迹图层无效')
        total+=len(s['p'])
        if total>200000:raise ValueError("笔迹点过多，请分次修复")
        xy=[(max(0,min(w-1,round(x))),max(0,min(h-1,round(y)))) for x,y in s['p']]
        if not xy:continue
        width=max(1,min(512,round(s['width'])))
        def paint(img,ink):
            draw=ImageDraw.Draw(img)
            if s.get('rect'):
                left,right=sorted([xy[0][0],xy[-1][0]])
                upper,lower=sorted([xy[0][1],xy[-1][1]])
                draw.rectangle((left,upper,right,lower),fill=ink)
            else:
                if len(xy)>1:draw.line(xy,fill=ink,width=width,joint='curve')
                r=width//2
                for x,y in (xy[0],xy[-1]):
                    draw.ellipse((x-r,y-r,x+width-r-1,y+width-r-1),fill=ink)
        paint(masks[layer],0 if s.get('erase') else 255)
        if layer=='sketch' and not s.get('erase'):
            if not re.fullmatch('#[0-9a-fA-F]{6}',s['color']): raise ValueError('草图颜色无效')
            paint(sketch,ImageColor.getrgb(s['color']))
    opacity=np.array(masks['edit'],dtype='float32')/255
    edit=opacity>0
    if cfg.get('fill'):
        filled=ndi.binary_fill_holes(edit)
        opacity[filled&~edit]=1
        edit=filled
    keep=(np.array(masks['keep'])!=0)
    edit &= ~keep
    if not edit.any():raise ValueError('请用红色标出要重绘的位置，不能全部被保护区覆盖')
    guide=(np.array(masks['sketch'])!=0)&edit if cfg.get('guide') else np.zeros_like(edit)
    init=np.array(src.convert('RGB'))
    if cfg.get('guide') and guide.any():init[guide]=np.asarray(sketch)[guide]
    return init,edit,keep,np.array(masks['context'])!=0,int(guide.sum()),opacity

def bounds(m):
    yy=np.flatnonzero(m.any(1));xx=np.flatnonzero(m.any(0))
    return int(xx[0]),int(yy[0]),int(xx[-1])+1,int(yy[-1])+1

def plan(src,cfg):
    # Work entirely in original pixels up to the final square crop.
    init,edit,keep,context,guide,opacity=layers(src,cfg)
    x,y,r,b=bounds(edit)
    pad=cfg['expand']
    blur=cfg['blend']
    auto=max(96, math.ceil(max(r-x,b-y)*cfg['context']), max(r-x,b-y)+2*(pad+blur+8))
    cx=(x+r)//2;cy=(y+b)//2
    l,t=cx-auto//2,cy-auto//2
    a,d=l+auto,t+auto
    if context.any():
        u,v,i,j=bounds(context)
        l,t,a,d=min(l,u),min(t,v),max(a,i),max(d,j)
    side=max(a-l,d-t)
    # Do not unnecessarily pad at image edges.
    l=max(min(0,src.width-side),min(max(0,src.width-side),(l+a-side)//2))
    t=max(min(0,src.height-side),min(max(0,src.height-side),(t+d-side)//2))
    if side>8192 or side*side>MAX_PIXELS:
        raise ValueError('上下文过大。请缩小蓝框，或只处理一处手脚。')
    box=(l,t,l+side,t+side)
    def extract(arr):
        u,v,i,j=box
        z=arr[max(0,v):min(src.height,j),max(0,u):min(src.width,i)]
        return np.pad(z,[(max(0,-v),max(0,j-src.height)),(max(0,-u),max(0,i-src.width))]+[(0,0)]*(arr.ndim-2),mode='edge')
    region=extract(edit)
    safe=extract(keep)
    # Pad and blur only the denoising mask. Never widen the user's write permission.
    noise=ndi.maximum_filter(region,size=2*pad+1) if pad else region.copy()
    noise=noise.astype('float32')
    if blur:noise=np.maximum(region,ndi.gaussian_filter(noise,blur/2))
    noise[safe]=0
    alpha=region.astype('float32')
    if cfg['feather']:
        dist=ndi.distance_transform_edt(np.pad(region,1))[1:-1,1:-1]
        u=np.minimum(1,dist/(cfg['feather']+1))
        alpha=(u*u*(3-2*u)).astype('float32')
    alpha*=extract(opacity)
    alpha[safe]=0
    win=Image.fromarray(extract(init)).resize((cfg['size'],)*2,Image.Resampling.LANCZOS)
    noise_img=Image.fromarray(noise).resize(win.size,Image.Resampling.BILINEAR)
    noise_arr=np.array(noise_img,dtype='float32')
    keep_small=np.asarray(Image.fromarray(safe.astype('uint8')).resize(win.size,Image.Resampling.NEAREST))>0
    noise_arr[keep_small]=0
    return dict(box=box,canvas=win,noise=noise_arr,write=region,guard=safe,alpha=alpha,allowed=edit,keep=keep,guide=guide,editbox=(x,y,r,b))

def paste(src,patch,p):
    # Quantise only changed pixels. Preserve original alpha and every byte outside the edit mask.
    w,h=src.size
    l,t,r,b=p['box']
    u,v,i,j=max(l,0),max(t,0),min(r,w),min(b,h)
    ix=np.s_[v-t:j-t,u-l:i-l]
    alpha=p['alpha'][ix][:,:,None]
    crop=np.asarray(patch.convert('RGB').resize((r-l,b-t),Image.Resampling.LANCZOS))[ix]
    out=np.array(src)
    original=out[v:j,u:i,:3]
    mixed=np.rint(original*(1-alpha)+crop*alpha).clip(0,255).astype('uint8')
    allowed=p['allowed'][v:j,u:i]
    changed=int(((original!=mixed).any(2)&allowed).sum())
    original[allowed]=mixed[allowed]
    if not np.array_equal(out[~p['allowed']],np.asarray(src)[~p['allowed']]):
        raise RuntimeError("保护区验证失败，已停止保存")
    return Image.fromarray(out),changed
