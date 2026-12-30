# Third-party checkpoint notices · 第三方模型声明

The five checkpoints in [models-v1](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/tag/models-v1) are redistributed unchanged under the [Apache License, Version 2.0](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/Apache-2.0.txt). Each filename, byte count and SHA-256 matches the upstream file recorded in [manifest.json](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/download/models-v1/manifest.json). The links below point to the upstream revisions used for verification.

本版本保留五个上游权重的原始字节与文件名。转发模型时请一并提供 Apache 2.0 许可全文并保留相关声明。这里的许可范围限于列出的权重。数据集、推理代码和其他模型请分别查阅各自条款。

## SAM 2 and SAM 2.1

Copyright (c) Meta Platforms, Inc. and affiliates.

Nikhila Ravi et al., [SAM 2: Segment Anything in Images and Videos](https://arxiv.org/abs/2408.00714). The [upstream license section](https://github.com/facebookresearch/sam2/blob/2b90b9f5ceec907a1c18123530e92e794ad901a4/README.md#license) explicitly covers model checkpoints. [License text](https://github.com/facebookresearch/sam2/blob/2b90b9f5ceec907a1c18123530e92e794ad901a4/LICENSE).

- [sam2_hiera_small.pt](https://huggingface.co/facebook/sam2-hiera-small/blob/e080ada8afd19df5e165abe71b006edc7f4c3d4e/sam2_hiera_small.pt) · [model card](https://huggingface.co/facebook/sam2-hiera-small/blob/e080ada8afd19df5e165abe71b006edc7f4c3d4e/README.md)
- [sam2.1_hiera_large.pt](https://huggingface.co/facebook/sam2.1-hiera-large/blob/665f8e2ad61cf5f53d65644ff27c8ee525124610/sam2.1_hiera_large.pt) · [model card](https://huggingface.co/facebook/sam2.1-hiera-large/blob/665f8e2ad61cf5f53d65644ff27c8ee525124610/README.md)

## HQ-SAM

Lei Ke, Mingqiao Ye, Martin Danelljan, Yifan Liu, Yu-Wing Tai, Chi-Keung Tang and Fisher Yu, [Segment Anything in High Quality](https://arxiv.org/abs/2306.01567). HQ-SAM builds on [Segment Anything](https://github.com/facebookresearch/segment-anything) by Meta AI.

The [SysCV project](https://github.com/SysCV/sam-hq/blob/e696978d60352dc9a26b12631cd91781502c6546/README.md#model-checkpoints) links the authors’ Hugging Face repository. Its [model card](https://huggingface.co/lkeab/hq-sam/blob/09b02a333b37772133eff3997bdba997867374b7/README.md) specifies Apache-2.0. [Project license](https://github.com/SysCV/sam-hq/blob/e696978d60352dc9a26b12631cd91781502c6546/LICENSE).

- [sam_hq_vit_b.pth](https://huggingface.co/lkeab/hq-sam/blob/09b02a333b37772133eff3997bdba997867374b7/sam_hq_vit_b.pth)
- [sam_hq_vit_l.pth](https://huggingface.co/lkeab/hq-sam/blob/09b02a333b37772133eff3997bdba997867374b7/sam_hq_vit_l.pth)

## Grounding DINO

Copyright 2023 - present, IDEA Research.

Shilong Liu et al., [Grounding DINO: Marrying DINO with Grounded Pre-Training for Open-Set Object Detection](https://arxiv.org/abs/2303.05499). The [author-published model card](https://huggingface.co/ShilongLiu/GroundingDINO/blob/a94c9b567a2a374598f05c584e96798a170c56fb/README.md) specifies Apache-2.0. [Project license and copyright notice](https://github.com/IDEA-Research/GroundingDINO/blob/856dde20aee659246248e20734ef9ba5214f5e44/LICENSE).

- [groundingdino_swint_ogc.pth](https://huggingface.co/ShilongLiu/GroundingDINO/blob/a94c9b567a2a374598f05c584e96798a170c56fb/groundingdino_swint_ogc.pth) · [original GitHub asset](https://github.com/IDEA-Research/GroundingDINO/releases/download/v0.1.0-alpha/groundingdino_swint_ogc.pth)

## Scope

The original authors retain their rights. This mirror is independent of the upstream projects. SAM 3 is excluded. For its terms and access request, see [Meta’s official SAM 3 page](https://huggingface.co/facebook/sam3).
