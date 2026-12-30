# Sam-or-HQ_SAM · ComfyUI 智能局部精修

**[安装指南](INSTALL.md)** · **[五节点示例](examples/SmartSelection.json)** · [下载源码 ZIP](https://github.com/BCXW-0/Sam-or-HQ_SAM/archive/refs/heads/main.zip) · [下载模型](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/tag/models-v1) · [模型校验](models/README.md)

在 ComfyUI 的一张精修卡片里选中目标、调整边缘、保护不想改动的区域，再用 MOSS 生成局部重绘候选。可以只做选区并导出蒙版，也可以保存多个选区，依次修复同一张图。

## 从五节点示例开始

1. 下载并解压上方 **源码 ZIP**，按 [INSTALL.md](INSTALL.md) 将 `MOSS-HandFoot` 整个文件夹放入 ComfyUI 的 `custom_nodes/`。保留文件夹名称。在 ComfyUI 使用的 Python 环境中安装[依赖](MOSS-HandFoot/requirements.txt)。使用 SAM 2 时，另按[官方说明](https://github.com/facebookresearch/sam2)安装支持 2.1 的实现。
2. 按下表选择模型。只想试点选或框选时，可先下载 SAM 2 Small。重启 ComfyUI 并刷新浏览器。
3. 将 [SmartSelection.json](https://raw.githubusercontent.com/BCXW-0/Sam-or-HQ_SAM/main/examples/SmartSelection.json) 拖入 ComfyUI，点击 **打开精修台 → 载入原图**。按 `W` 后左键标记前景，右键排除背景。也可以先框选，再用点选修正边界。
4. 如需重绘，先在三个加载器中选好本机的扩散模型、文本编码器和 VAE。填写局部描述，依次点击 **检查遮罩 → 生成候选 → 确认保存**。选择 **接着修下一处** 时，已确认的图会成为下一轮底图。

示例由扩散模型加载器、文本编码器加载器、VAE 加载器、共享空字符串和智能局部精修节点组成。两组模型输入共用相同的模型和编码器。空字符串连接两路触发词、画风档案、全局负面词和主正面词，共 **5 个字符串端口**。示例不含原图，首次运行请先载入自己的图片。

## 按功能准备模型

| 使用场景 | 需要的模型或组件 | 下载工具 ID |
| --- | --- | --- |
| 快速点选与框选 | SAM 2 Hiera Small | `sam2-small` |
| 标准分割 | SAM 2.1 Hiera Large | `sam2.1-large` |
| 精细分割 | HQ-SAM ViT-B 或 ViT-L，配合 [HQ-SAM](https://github.com/SysCV/sam-hq) | `hq-b` 或 `hq-l` |
| 双模型对照 | SAM 2.1 Large 与 HQ-SAM ViT-B，依次运行 | `sam2.1-large hq-b` |
| 按文字查找 | Grounding DINO Swin-T、BERT 英文词表及一个分割模型 | `dino` 加所选分割模型 ID |
| 局部重绘 | MOSS Image BF16、匹配的文本编码器、FLUX.2 VAE、DifferentialDiffusion 和 [LanPaint](https://github.com/scraed/LanPaint) | 另行准备 |

在仓库根目录执行以下命令。将 `/path/to/ComfyUI/models` 替换为实际的模型目录。第一行安装快速分割模型，第二行可离线复核已有文件。

```sh
python models/download.py --model sam2-small --dest "/path/to/ComfyUI/models"
python models/download.py --model sam2-small --dest "/path/to/ComfyUI/models" --check
```

如需按文字查找，在已有分割模型的基础上执行以下两行。内置常用中文词表支持“书本”“红色雨伞”等名称。需要扩展中文翻译时，给第二行加上 `--translate`。

```sh
python models/download.py --model dino --dest "/path/to/ComfyUI/models"
python optional_language.py "/path/to/ComfyUI/models"
```

[语言资源脚本](optional_language.py)从 [Google BERT](https://huggingface.co/google-bert/bert-base-uncased) 获取分词文件，按需从 [Helsinki-NLP](https://huggingface.co/Helsinki-NLP/opus-mt-zh-en) 获取离线中英翻译模型。点选和框选无需这些语言资源。请在安装前核对 ComfyUI 环境中的依赖版本，尤其是 `transformers==4.53.0`。

[models-v1](https://github.com/BCXW-0/Sam-or-HQ_SAM/releases/tag/models-v1) 提供五个分割和检测权重，共约 3.41 GB。源码 ZIP 不含权重。请从本页顶部下载当前源码，模型发布页自动生成的源码压缩包对应早期模型清单版本。

## 选区与重绘

- **建立选区**　支持正负点、框选、快速选择笔、魔棒、矩形、椭圆和多种套索。文字定位返回的多个实例可以合并，或分别保存。
- **调整边缘**　支持硬边、智能边缘、PyMatting、局部放大分割和灰度蒙版导入导出。可对照两个模型的结果，再决定写回边界。
- **控制写回**　红色标记可修改区域，绿色保护原图，蓝色扩大参考范围。可用草图引导结构，也可以选择七种手足修复预设。
- **比较候选**　按种子依次生成结果，确认后保存 PNG。启用 ComfyUI 元数据时，结果可能包含提示词和工作流，分享前请检查。

## 已测范围与限制

| 项目 | 验证情况 |
| --- | --- |
| 分割与边缘处理 | Windows、RTX 4060 Laptop 环境已测试 SAM 2 Small、SAM 2.1 Large、HQ-SAM B/L、Grounding DINO Swin-T 和 PyMatting。两张本地插画分别完成了书和伞的分割。 |
| MOSS BF16 重绘 | RTX 4060 上已跑通处理边长 **512、5 步** 的局部重绘。示例默认值为 **768、18 步**。如需复现已测参数，请在重绘设置里修改处理边长和步数。 |
| 可选功能 | 画风继承、颜色匹配和 RTX VSR 需要对应的额外节点，示例默认关闭。其他硬件、分辨率和依赖组合尚未全面验证。 |
| SAM 3 | 仅提供实验接口。需要含 `SAM3_Detect` 的兼容 ComfyUI 和 [Meta 官方授权权重](https://huggingface.co/facebook/sam3)。尚未用授权权重实测，本仓库不分发该权重。 |

## 来源与许可

[第三方代码声明](NOTICE) · [Apache License 2.0 全文](models/Apache-2.0.txt) · [模型来源与许可](models/MODEL_NOTICES.md) · [固定版本清单](models/manifest.json) · [SHA-256](models/SHA256SUMS)

Grounding DINO 的本地权重键名转换模块改编自 Hugging Face Transformers，来源和修改说明见 [NOTICE](NOTICE)。五个再分发的权重沿用上游 Apache-2.0 许可。其他模型和组件请查阅各自的授权条款。
