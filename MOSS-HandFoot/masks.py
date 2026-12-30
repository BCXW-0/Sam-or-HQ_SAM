"""PNG alpha transport and local trimap refinement. All radii are original pixels."""
import base64
import io
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

def unpack(value,size):
    if not isinstance(value,str) or len(value)>32000000:raise ValueError('请使用更小的遮罩')
    raw=base64.b64decode(value.split(',')[-1],validate=True)
    with Image.open(io.BytesIO(raw),formats=['PNG']) as png:
        if png.size!=size:raise ValueError('遮罩与原图尺寸不一致')
        return np.array(png.getchannel('A') if 'A' in png.getbands() else png.convert('L'))

def pack(mask):
    a=np.asarray(mask)
    if a.dtype==bool:a=a.astype('uint8')*255
    png=Image.new('RGBA',(a.shape[1],a.shape[0]),(250,114,97,255))
    png.putalpha(Image.fromarray(a.astype('uint8')))
    buf=io.BytesIO()
    png.save(buf,format='PNG',compress_level=3)
    return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode('ascii')

def refine(src,cfg):
    import cv2
    def val(key,default,limit=40):
        return max(0,min(limit,int(cfg.get(key,default))))
    base=unpack(cfg['mask'],src.size)
    if not base.any():raise ValueError('请先建立选区')
    def optional(k):
        return unpack(cfg[k],src.size)>127 if cfg.get(k) else None
    brush=optional('edge')
    other=optional('other')
    selected=base>=128
    if not selected.any():selected=base>0
    if cfg.get('fill'):selected=ndi.binary_fill_holes(selected)
    if cfg.get('dust'):
        labels,n=ndi.label(selected)
        sizes=np.bincount(labels.ravel())
        selected &= sizes[labels]>=val('dust',0,4096)
    def shift(a,r):
        if not r:return a.copy()
        kernel=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(abs(r)*2+1,)*2)
        return (cv2.dilate if r>0 else cv2.erode)(a.astype('uint8'),kernel).astype(bool)
    delta=max(-40,min(40,int(cfg.get('shift',0))))
    selected=shift(selected,delta)
    smooth=val('smooth',0,15)
    if smooth:
        soft=ndi.gaussian_filter(selected.astype('float32'),smooth*.5)>.5
        if cfg.get('thin'):soft|=selected & ~shift(shift(selected,-smooth),smooth)
        selected=soft
    if not selected.any():raise ValueError('选区已消失，请减小收缩量或平滑半径')
    alpha=selected.astype('float32') if any((delta,smooth,cfg.get('fill'),cfg.get('dust'))) else base.astype('float32')/255
    note='边缘已更新'
    if cfg.get('matte'):
        from pymatting import estimate_alpha_cf
        inner=shift(selected,-val('inside',3,24))
        outer=shift(selected,val('outside',5,24))
        if other is not None:
            overlap=(selected&other).sum()/max(1,(selected|other).sum())
            if overlap<.50:raise ValueError('两模型目标差异过大，请先选择一个结果，关闭双模型融合')
            inner&=other
            outer|=other
        if cfg.get('thin'):
            d=ndi.distance_transform_edt(selected)
            inner|=selected & (d==ndi.maximum_filter(d,3)) & (d>0) & (d<=val('inside',3,24))
        unknown=outer&~inner
        if brush is not None:unknown&=brush
        if not unknown.any():raise ValueError('没有待计算的边界。请在目标轮廓两侧涂抹或增加宽度')
        if not (selected & ~unknown).any() or not ((~selected)&~unknown).any():
            raise ValueError('缺少确定的前景或背景，请缩小边缘宽度')
        if unknown.sum()>480000:raise ValueError('待细化像素太多，请缩小边宽或用边缘笔局部处理')
        # Overlapping tiles bound memory use; preserve known pixels and limit writes to the requested band.
        tri=selected.astype('float64')
        tri[unknown]=.5
        a=selected.astype('float64')
        h,w=a.shape
        step=512
        for y in range(0,h,step):
            for x in range(0,w,step):
                if not unknown[y:y+step,x:x+step].any():continue
                u,v=max(0,x-36),max(0,y-36)
                r,b=min(w,x+step+36),min(h,y+step+36)
                tile=tri[v:b,u:r].copy()
                if not (tile==1).any() or not (tile==0).any():continue
                rgb=np.asarray(src.crop((u,v,r,b)).convert('RGB'),dtype='float64')/255
                out=estimate_alpha_cf(rgb,tile,cg_kwargs={'maxiter':600})
                a[y:y+step,x:x+step]=out[y-v:y-v+step,x-u:x-u+step]
        if not np.isfinite(a).all():raise ValueError('细化未收敛，请缩小边缘范围')
        strength=val('strength',100,100)*.01
        alpha[unknown]=alpha[unknown]*(1-strength)+a[unknown]*strength
        note='PyMatting · '+str(int(unknown.sum()))+' 个边界像素'
    radius=val('feather',0,20)
    if radius:alpha=ndi.gaussian_filter(alpha,radius*.5)
    contrast=val('contrast',0,100)
    if contrast:alpha=np.clip((alpha-.5)*(1+contrast/15)+.5,0,1)
    if cfg.get('lines'):
        gray=np.asarray(src.convert('L'))
        line=(gray<108)&(ndi.maximum_filter(gray,5).astype('int16')-gray>46)
        alpha[line]=base[line]/255
    if brush is not None:alpha[~brush]=base[~brush]/255
    return np.rint(alpha*255).astype('uint8'),note
