"""Local inference engines for interactive instance masks. No remote inference or automatic downloads."""
import gc
import importlib
import json
from pathlib import Path
import re
import sys
import threading
import time
import numpy as np
from PIL import Image
import torch
from torchvision.ops import nms

ROOT = Path(__file__).resolve().parent
FILES = {
    'small': 'sam2/sam2_hiera_small.pt',
    'large': 'sam2/sam2.1_hiera_large.pt',
    'hq': 'sam2/sam_hq_vit_b.pth',
    'hql': 'sam2/sam_hq_vit_l.pth',
    'dino': 'grounding-dino/groundingdino_swint_ogc.pth',
}
LOCK = threading.RLock()
_cache = {}
_timer = None

def translation_dir(models):
    local=ROOT/'translation/opus-mt-zh-en'
    return local if (local/'model.safetensors').is_file() else models/'translation/opus-mt-zh-en'

def capabilities(models):
    out = {key:(models / item).is_file() for key,item in FILES.items()}
    out['dino'] &= any((models / key / 'vocab.txt').exists() for key in ['bert-base-uncase','bert-base-uncased'])
    out['sam3'] = bool(sam3_file(models)) and (Path(sys.modules['folder_paths'].__file__).parent/'comfy_extras/nodes_sam3.py').exists() if 'folder_paths' in sys.modules else False
    out['translator'] = (translation_dir(models)/'model.safetensors').is_file()
    return out

def sam3_file(models):
    for folder in ['checkpoints','sam3','sam2']:
        for name in ['sam3.safetensors','sam3.pt','sam3.1.safetensors','sam3.1.pt']:
            p=models/folder/name
            if p.is_file():return p

def release():
    global _timer
    with LOCK:
        if _timer:_timer.cancel();_timer=None
        if _cache:
            _cache.clear()
            gc.collect()
            if torch.cuda.is_available():torch.cuda.empty_cache()

def expire():
    global _timer
    if _timer:_timer.cancel()
    _timer=threading.Timer(90,release)
    _timer.daemon=True
    _timer.start()

def device():
    if torch.cuda.is_available() and torch.cuda.mem_get_info()[0]>2900*1024**2:
        return 'cuda'
    return 'cpu'

def build(key,models,dev):
    file=models/FILES[key]
    if not file.is_file():raise ValueError('缺少模型 '+file.name)
    if key in ('small','large'):
        from sam2.build_sam import build_sam2
        from sam2.sam2_image_predictor import SAM2ImagePredictor
        config='configs/sam2/sam2_hiera_s.yaml' if key=='small' else 'configs/sam2.1/sam2.1_hiera_l.yaml'
        return SAM2ImagePredictor(build_sam2(config,str(file),device=dev,apply_postprocessing=False))
    if key in ('hq','hql'):
        whl=next((ROOT/'wheels').glob('segment_anything_hq*.whl'),None)
        if whl and str(whl) not in sys.path:sys.path.insert(0,str(whl))
        from segment_anything_hq import sam_model_registry, SamPredictor
        model=sam_model_registry['vit_b' if key=='hq' else 'vit_l']()
        model.load_state_dict(torch.load(file,map_location='cpu',weights_only=True),strict=True)
        return SamPredictor(model.eval().to(dev))
    raise ValueError('请选择有效的分割引擎')

def load_dino(models,dev):
    from transformers import GroundingDinoForObjectDetection,GroundingDinoImageProcessor,BertTokenizerFast
    from . import dino_map as mapping
    config=mapping.get_grounding_dino_config('tiny')
    config.disable_custom_kernels=True
    state=torch.load(models/FILES['dino'],map_location='cpu',weights_only=True)['model']
    state={k.removeprefix('module.'):v for k,v in state.items()}
    for src,dest in mapping.create_rename_keys(state,config):
        mapping.rename_key(state,src,dest)
    mapping.read_in_q_k_v_encoder(state,config)
    mapping.read_in_q_k_v_text_enhancer(state,config)
    mapping.read_in_q_k_v_decoder(state,config)
    model=GroundingDinoForObjectDetection(config)
    diff=model.load_state_dict(state,strict=False)
    missing=set(diff.missing_keys).intersection(dict(model.named_parameters()))
    if missing:raise RuntimeError('Grounding DINO 权重不匹配 '+str(sorted(missing)[:3]))
    folder=next((models/n for n in ('bert-base-uncase','bert-base-uncased') if (models/n/'vocab.txt').is_file()),None)
    if not folder:raise ValueError('需要本地 bert-base-uncased 词表')
    tok=BertTokenizerFast.from_pretrained(str(folder),local_files_only=True)
    return model.eval().to(dev),GroundingDinoImageProcessor(),tok

WORDS="""发箍=headband,水壶=kettle,蝴蝶结=hair bow,紫色的丝带=purple ribbon,丝带=ribbon,长发=long hair,雨衣=raincoat,窗台=windowsill,书店=bookstore,运动鞋=sneakers,白裙=white dress,发卡=hair clip,发夹=hair clip,发饰=hair ornament,发带=headband,辫子=braid,呆毛=hair strand,刘海=bangs,发丝=hair,头发=hair,头部=head,面部=face,脸=face,瞳孔=pupil,虹膜=iris,眼睛=eye,眼镜=glasses,睫毛=eyelashes,耳朵=ear,项链=necklace,嘴巴=mouth,鼻子=nose,眉毛=eyebrow,耳环=earring,手指=finger,手掌=hand,双手=hands,手部=hand,手=hand,脚趾=toe,脚部=foot,脚=foot,袜子=socks,袜=sock,鞋带=shoelace,鞋子=shoes,鞋=shoe,外套=jacket,开衫=cardigan,毛衣=sweater,裙子=skirt,连衣裙=dress,衣服=clothes,衬衫=shirt,衣领=collar,袖子=sleeve,袖口=cuff,帽子=hat,领结=bow tie,领带=tie,纽扣=button,背包=backpack,手提包=handbag,裙摆=skirt,围巾=scarf,人物=person,角色=person,女生=girl,女孩=girl,男孩=boy,动物=animal,猫=cat,狗=dog,植物=plant,盆栽=potted plant,花朵=flower,花=flower,雨伞=umbrella,伞=umbrella,书本=book,图书=book,书架=bookshelf,书=book,桌子=table,椅子=chair,茶杯=cup,杯子=cup,咖啡=coffee,手机=phone,天空=sky,云朵=cloud,建筑=building,背景=background,树木=tree,树=tree,剑=sword,汽车=car,窗户=window,帽=hat,地面=ground,红色=red,蓝色=blue,绿色=green,白色=white,黑色=black,金色=golden,粉色=pink,紫色=purple,棕色=brown,黄色=yellow,灰色=gray,橙色=orange,浅色=light,深色=dark,左侧=left,右侧=right,左边=left,右边=right,左=left,右=right,眼=eye,长=long,短=short"""
LEX=dict(s.split('=',1) for s in WORDS.split(','))
def translate(text,models):
    text=str(text or '').strip()[:180]
    if not text:raise ValueError('请输入目标名称，例如书本、红色雨伞或 hair bow')
    work=text
    for zh in sorted(LEX,key=len,reverse=True):
        work=work.replace(zh,' '+LEX[zh]+' ')
    work=re.sub('[上的一只个双两把]', ' ',work)
    work=re.sub('[和与及]', ' . ',work)
    if re.search('[一-龥]',work):
        folder=translation_dir(models)
        if not (folder/'config.json').exists():
            raise ValueError('离线词表暂未收录该描述。请简化为物体名，或输入英文。')
        from transformers import MarianMTModel,MarianTokenizer
        tok=MarianTokenizer.from_pretrained(str(folder),local_files_only=True)
        net=MarianMTModel.from_pretrained(str(folder),local_files_only=True,use_safetensors=True)
        work=tok.decode(net.generate(**tok(text,return_tensors='pt'),max_new_tokens=48)[0],skip_special_tokens=True)
    text=re.sub(r'\s+',' ',re.sub('[、，,;；。]',' . ',work)).strip(' .').lower()
    if not text:raise ValueError('请提供具体目标')
    return text

def detect(im,models,text,threshold,dev):
    net,proc,tok=load_dino(models,dev)
    inputs=proc(images=Image.fromarray(im),return_tensors='pt').to(dev)
    words=tok(text+' .',return_tensors='pt').to(dev)
    result=net(**inputs,**words)
    scores=result.logits[0].sigmoid().amax(-1)
    boxes=result.pred_boxes[0]
    center,half=boxes[:,:2],boxes[:,2:]*.5
    boxes=torch.cat([center-half,center+half],1).clamp(0,1)
    ids=nms(boxes.float(),scores.float(),.52).cpu().tolist()
    boxes=boxes.cpu().numpy()*np.array([im.shape[1],im.shape[0]]*2)
    return [(boxes[i].round().astype(int).tolist(),float(scores[i])) for i in ids[:12] if scores[i]>=threshold]

def sam3(im,models,text,box,points,threshold):
    path=sam3_file(models)
    if not path:raise ValueError('缺少已授权的 SAM 3 权重。可切换 Grounding DINO。')
    from comfy.sd import load_checkpoint_guess_config
    from comfy_extras.nodes_sam3 import SAM3_Detect
    model,clip,*_=load_checkpoint_guess_config(str(path),output_vae=False,output_clip=True)
    if model is None or not hasattr(model.model.diffusion_model,'forward_segment'):
        raise ValueError('SAM 3 权重与当前 ComfyUI 不兼容')
    cond=clip.encode_from_tokens_scheduled(clip.tokenize(text)) if text else None
    boxes=None if not box else dict(x=box[0],y=box[1],width=box[2]-box[0],height=box[3]-box[1])
    coords=lambda v:json.dumps([dict(x=p[0],y=p[1]) for p in points if p[2]==v])
    masks=SAM3_Detect.execute(model,torch.from_numpy(im.copy()).float()[None]/255,conditioning=cond,
        bboxes=boxes,positive_coords=coords(1),negative_coords=coords(0),threshold=threshold,individual_masks=True)[0]
    return [(m.detach().float().cpu().numpy().squeeze()>.5,1.,'SAM 3') for m in masks[:12] if m.any()]

def predict(im,models,key,box,points,tag,multiple=True):
    if key not in ('small','large','hq','hql'):raise ValueError('未知模型')
    if _cache.get('key')!=key:
        release()
        dev=device()
        predictor=build(key,models,dev)
        _cache.update(key=key,dev=dev,predictor=predictor)
    pred=_cache['predictor']
    if _cache.get('tag')!=tag:
        pred.set_image(np.ascontiguousarray(im))
        _cache['tag']=tag
    pts=np.asarray(points,dtype=np.float32)
    masks,scores,_=pred.predict(point_coords=pts[:,:2] if points else None,
        point_labels=pts[:,2].astype(np.int32) if points else None,
        box=np.asarray(box,dtype=np.float32) if box else None,multimask_output=multiple)
    return [(masks[i].squeeze()>0,float(scores[i]),key) for i in np.argsort(scores)[::-1] if masks[i].any()]

@torch.inference_mode()
def segment(image,cfg,models,tag):
    with LOCK:
        t=time.perf_counter()
        try:
            w,h=image.size
            im=np.array(image.convert('RGB'))
            pts=[[min(w-1,max(0,int(x))),min(h-1,max(0,int(y))),int(bool(v))] for x,y,v in cfg.get('points',[])[:96]]
            box=cfg.get('box')
            if box:
                box=[max(0,min(int(a),[w-1,h-1][j%2])) for j,a in enumerate(box)]
                if len(box)!=4 or min(box[2]-box[0],box[3]-box[1])<2:raise ValueError('请扩大框选区域')
            query=translate(cfg['text'],models) if cfg.get('text') else ''
            if not pts and not box and not query:raise ValueError('请点选前景、框选或输入文字')
            key=cfg.get('engine','large')
            threshold=min(.9,max(.05,float(cfg.get('threshold',.25))))
            dev=device()
            if key=='sam3':
                release()
                items=sam3(im,models,query,box,pts,threshold)
            else:
                targets=[(box,1.)]
                if query:
                    release()
                    targets=detect(im,models,query,threshold,device())
                    gc.collect()
                    if torch.cuda.is_available():torch.cuda.empty_cache()
                items=[]
                for j,(rect,score) in enumerate(targets):
                    crop=(0,0,w,h)
                    if cfg.get('zoom') and (rect or pts):
                        if rect:x,y,r,b=rect
                        else:
                            xx,yy=zip(*[p[:2] for p in pts]);x,y,r,b=min(xx),min(yy),max(xx),max(yy)
                        pad=max(56,int(.36*max(b-y,r-x)),int(.075*min(w,h)))
                        crop=(max(0,x-pad),max(0,y-pad),min(w,r+pad),min(h,b+pad))
                    l,t0,r,b=crop
                    localbox=None if not rect else [rect[0]-l,rect[1]-t0,rect[2]-l,rect[3]-t0]
                    ps=[[x-l,y-t0,v] for x,y,v in pts if l<=x<r and t0<=y<b]
                    for k in (['large','hq'] if key=='dual' else [key]):
                        results=predict(im[t0:b,l:r],models,k,localbox,ps,(tag,crop),not query)
                        for mask,confidence,label in results[:1 if query or key=='dual' else 3]:
                            full=np.zeros((h,w),bool)
                            full[t0:b,l:r]=mask
                            items.append((full,score if query else confidence,label+(' #'+str(j+1) if query else '')))
                            if len(items)>=12:break
                        if len(items)>=12:break
                    if len(items)>=12:break
                dev=_cache.get('dev',dev)
            if not items:raise ValueError('没有选中目标。可降低阈值、简化描述或改用框选。')
            return items,dict(device=dev,seconds=round(time.perf_counter()-t,2),query=query)
        except Exception:
            release()
            raise
        finally:
            if _cache:expire()
