# 下载与校验模型

[models-v1 全部附件](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/tag/models-v1) · [清单](manifest.json) · [SHA-256](SHA256SUMS) · [第三方声明](MODEL_NOTICES.md) · [Apache 2.0 全文](Apache-2.0.txt)

## 选择权重

点击文件名可以直接从 GitHub 下载。最后一列指向原作者发布的固定版本，可查看原件和哈希。安装位置以你的模型根目录为起点。

| 模型 | 脚本 ID | 相对路径和下载链接 | 大小（MB） | 上游 |
| --- | --- | --- | ---: | --- |
| SAM 2 Hiera Small | `sam2-small` | [sam2/sam2_hiera_small.pt](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/sam2_hiera_small.pt) | 184.3 | [Meta](https://huggingface.co/facebook/sam2-hiera-small/blob/e080ada8afd19df5e165abe71b006edc7f4c3d4e/sam2_hiera_small.pt) |
| SAM 2.1 Hiera Large | `sam2.1-large` | [sam2/sam2.1_hiera_large.pt](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/sam2.1_hiera_large.pt) | 898.1 | [Meta](https://huggingface.co/facebook/sam2.1-hiera-large/blob/665f8e2ad61cf5f53d65644ff27c8ee525124610/sam2.1_hiera_large.pt) |
| HQ-SAM ViT-B | `hq-b` | [sam2/sam_hq_vit_b.pth](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/sam_hq_vit_b.pth) | 379.3 | [HQ-SAM](https://huggingface.co/lkeab/hq-sam/blob/09b02a333b37772133eff3997bdba997867374b7/sam_hq_vit_b.pth) |
| HQ-SAM ViT-L | `hq-l` | [sam2/sam_hq_vit_l.pth](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/sam_hq_vit_l.pth) | 1,254.9 | [HQ-SAM](https://huggingface.co/lkeab/hq-sam/blob/09b02a333b37772133eff3997bdba997867374b7/sam_hq_vit_l.pth) |
| Grounding DINO Swin-T OGC | `dino` | [grounding-dino/groundingdino_swint_ogc.pth](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/groundingdino_swint_ogc.pth) | 694.0 | [Grounding DINO](https://huggingface.co/ShilongLiu/GroundingDINO/blob/a94c9b567a2a374598f05c584e96798a170c56fb/groundingdino_swint_ogc.pth) |

SAM 2 Small 与 SAM 2.1 Large 的版本及架构不同，加载时请选对应配置。两份 HQ-SAM 权重属于原版 HQ-SAM 系列。表中的目录是本项目约定，其他加载器请按其要求放置文件。

## 下载工具

在仓库根目录运行下列命令。需要 Python 3.8 或更高版本，仅用标准库。若只下载附件，请把 `download.py` 和 `manifest.json` 放在同一目录，按实际位置调整脚本路径。

列出所有模型，或选择一个或多个 ID。示例选择 HQ-SAM ViT-B 与文字检测模型。

```sh
python models/download.py --list
python models/download.py --model hq-b dino --dest ./models
```

下载全部五个模型约需 3.41 GB 空间。已有文件只做校验，校验失败会报错并保留原件。脚本仅在临时文件的字节数和 SHA-256 均匹配后才安装文件。

```sh
python models/download.py --all --dest ./models
```

如果 GitHub 附件无法访问，可改用上游的固定版本。两种方式共用同一份哈希清单。

```sh
python models/download.py --model sam2.1-large --dest ./models --upstream
```

## 离线复核

只检查已选文件时加上 `--check`。缺失、大小错误或摘要不一致都会返回非零退出码。校验不加载模型，也不需要显卡。

```sh
python models/download.py --model hq-b dino --dest ./models --check
python models/download.py --all --dest ./models --check
```

如果手动下载了全部五个附件，并且尚未分到子目录，可将 `SHA256SUMS` 和五个原始文件放在同一目录，在该目录执行 `sha256sum -c SHA256SUMS`。Windows PowerShell 也可以用 `Get-FileHash -Algorithm SHA256 .\sam2_hiera_small.pt` 与清单逐项比对。

## 授权范围

五份权重均按 [Apache 2.0](Apache-2.0.txt) 原样再分发。请保留许可及[原作者声明](MODEL_NOTICES.md)。SAM 3 需要向 [Meta](https://huggingface.co/facebook/sam3) 申请访问，下载工具不包含该模型。
