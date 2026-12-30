"""Stateless masks. Image embeddings are cached for one local source at a time."""
import asyncio
from pathlib import Path
import numpy as np
from aiohttp import web
import folder_paths
from server import PromptServer
from .geometry import read_source
from . import engines
from .masks import pack,refine

server=PromptServer.instance
models=Path(folder_paths.models_dir)
limit=asyncio.Semaphore(1)

def run(cfg):
    op=cfg['action']
    if op=='release':
        engines.release()
        return dict(released=True)
    src=read_source(Path(folder_paths.get_input_directory()),cfg)
    if op=='edge':
        mask,note=refine(src,cfg)
        return dict(mask=pack(mask),note=note)
    if op!='segment':raise ValueError('未知选区工具')
    path=Path(folder_paths.get_input_directory())/cfg['source']
    ident=(cfg['source'],path.stat().st_mtime_ns,src.size)
    items,detail=engines.segment(src,cfg,models,ident)
    masks=[]
    for m,score,engine in items:
        masks.append(dict(mask=pack(m),score=round(float(score),3),label=engine,pixels=int(m.sum())))
    return dict(items=masks,**detail)

@server.routes.get('/moss-hf/v2/tools')
async def available(request):
    return web.json_response(engines.capabilities(models))

@server.routes.post('/moss-hf/v2/select')
async def select(request):
    if request.content_type!='application/json' or (request.content_length or 0)>64000000:
        return web.json_response(dict(error='请求过大或格式错误'),status=400)
    try:
        data=await request.json()
        async with limit:
            return web.json_response(await asyncio.to_thread(run,data))
    except Exception as err:
        import logging
        logging.getLogger(__name__).warning('Selection error: %s',type(err).__name__)
        if isinstance(err,ValueError):msg=str(err)[:210]
        elif isinstance(err,ImportError):msg='缺少依赖或组件不兼容 '+str(getattr(err,'name',''))
        elif 'out of memory' in str(err).lower():msg='显存不足，请释放缓存或切换 SAM 2 Small'
        else:msg=type(err).__name__+' · '+str(err)[:128]
        return web.json_response(dict(error=msg),status=400)
