# Sam-or-HQ_SAM

[模型下载](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/tag/models-v1) · [安装和校验](models/README.md) · [模型来源与许可](models/MODEL_NOTICES.md)

本次发布提供五个原始权重和下载工具。SAM 2 和 HQ-SAM 用于生成掩码，Grounding DINO 用于根据文字定位目标。项目推理源码将单独发布。

按需下载即可。下面的命令把较小的 SAM 2 权重放到当前目录下的 `models/sam2/`，并校验 SHA-256。

```sh
python models/download.py --model sam2-small --dest ./models
```

使用其他模型目录时，将 `--dest` 改为实际的 `models` 目录。已有权重可用 `--check` 离线核验。五个模型合计 3,410,591,812 字节，均作为 Release 附件提供，克隆仓库不会下载权重。

SAM 3 请通过 [Meta 官方页面](https://huggingface.co/facebook/sam3)申请访问。本项目不分发其权重。
