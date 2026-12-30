# 智能局部精修 P1.2

工作区包含智能点选与框选、正负提示、快速选择笔、矩形与椭圆、多边形和磁性套索、魔棒、边缘调整笔、灰度遮罩导入导出、保护区、上下文与草图。可将同一张图上的多个实例分别存为选区，逐个修复。手足专项保留七种姿态和结构预设。

## 安装

1. 在已支持 MOSS Image 和 FLUX.2 VAE 的 ComfyUI 环境中，将仓库的 `MOSS-HandFoot` 文件夹放到 `custom_nodes` 下。保留目录名称。使用白名单启动时加入该目录以及实际使用的依赖。
2. 在 ComfyUI 的同一 Python 环境中安装 [依赖](MOSS-HandFoot/requirements.txt)。先检查已有版本，尤其注意同一环境中的 Transformers 依赖。参考环境为 Python 3.12、PyTorch 2.8、Transformers 4.53.0、PyMatting 1.1.14。另按 [SAM 2 官方说明](https://github.com/facebookresearch/sam2) 安装支持 2.1 的 sam2 包。HQ-SAM 使用 [segment-anything-hq](https://github.com/SysCV/sam-hq)。
3. 按 [模型安装指南](models/README.md) 把要使用的模型放入 ComfyUI 的 models 目录。快速模式用 SAM 2 Small，标准模式用 SAM 2.1 Large，精细模式用 HQ-SAM ViT-B 或 ViT-L。双模型对照会依次调用 Large 与 ViT-B。初始建议先准备 Large，显存紧张时可改用 Small。
4. 文字定位需 Grounding DINO Swin-T 及 [BERT 英文词表](https://huggingface.co/google-bert/bert-base-uncased)。执行 `python optional_language.py <ComfyUI的models路径>` 下载词表。内置常用中文词表可直接定位物件，加 `--translate` 可从 [Helsinki-NLP](https://huggingface.co/Helsinki-NLP/opus-mt-zh-en) 下载额外的离线翻译模型。翻译可能不准确，见状态栏的实际英文查询。推理过程不上传图片或提示词。
5. 若要生成图像，请安装 [LanPaint](https://github.com/scraed/LanPaint)，需要 LanPaint_ImageEncode、LanPaint_KSampler、LanPaint_ImageDecode 三个节点。准备 MOSS BF16 扩散模型、与之匹配的文本编码器及 FLUX.2 VAE，在加载器内选择你的文件。可选的颜色匹配依赖 KJNodes 的 ColorMatchV2，RTX VSR 依赖 RTXVideoSuperResolution。两项均默认关闭。
6. 重启 ComfyUI 并刷新网页，打开 [五节点示例](examples/SmartSelection.json)。点击精修卡片进入工作区。示例两组输入共用基础模型和编码器，五个字符串输入接同一个空字符串。可以另接自己的 LoRA、触发词或主提示词。示例默认关闭画风继承，仅在具备 MOSSOneApply、画风插件及对应配置时开启。

## 操作

- W 进入智能点选，左键添加前景，右键排除。智能框选后可继续点选。Shift W 沿目标涂抹，Alt 涂抹排除。文字查找可使用“书本”“红色雨伞”等名称，点击候选查看，勾选多个可合并或分别存储。
- Shift 加选，Alt 减选，两键同时按取交集。Ctrl A 全选，Ctrl D 清除，Ctrl Shift I 反选。B 画笔，E 橡皮，M 矩形，Shift M 椭圆，L 自由套索，Shift L 多边形，双击或 Enter 闭合。Q 切换黑白蒙版，Ctrl Z 撤销，Ctrl Shift Z 重做。选区 PNG 需和原图等大，白色表示选中，带透明区域时使用透明度。
- 选择并遮住支持硬边、智能边缘、PyMatting。R 只涂需要调整的轮廓，先预览再应用。对照模式可用两个模型的差异构建三值区域。遮罩差距过大时需人工择一。局部放大分割将先裁片后送模型。细化可能改变写回边界，检查后再生成。
- 红色可以写回，绿色强制保留，蓝色只扩大模型参考区域。草图改变初始图。点击重绘设置填写局部描述，再检查遮罩。确认后才会写成品 PNG。接着修下一处会保存当前选择，以上一轮的图为底图，清空当前笔迹，并保留已存选区。重新载入结果 PNG 需保留对应的本地原图。
- 智能分割缓存单张图像的特征，可手动释放。分割切换模型、开始重绘或闲置约 90 秒时会释放插件缓存。首次 PyMatting 可能有较长的编译等待。实时交互中建议一次只处理一个目标。

## 兼容性

已在 Windows RTX 4060 Laptop 实测 SAM 2 Small、SAM 2.1 Large、HQ-SAM B/L、Grounding DINO Swin-T 及 PyMatting。示例使用本地 MOSS 工作流接口。选区工具可以先单独使用，生成依赖完整的模型与采样节点。

SAM 3 为可选实验接口，要求带 SAM3_Detect 的 ComfyUI 版本及通过 [Meta 官方授权](https://huggingface.co/facebook/sam3) 获得的原生兼容检查点。可把兼容的 sam3.pt 放到 models/checkpoints。缺少权重时选项自动禁用。未在授权的 SAM 3 权重上完成实测，文字查找可使用上面的 Grounding DINO 路线。

[第三方代码说明](NOTICE) · [模型出处](models/MODEL_NOTICES.md)
