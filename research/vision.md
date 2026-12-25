# 眼镜拍照记录血压、血糖与饮食

下面是工程选型与验证计划。文中数字来自外部研究或作者自测，原型在真实眼镜上的表现仍待测量。

## 仪表先识别屏幕，再核对整条记录

1. 用户说“记血压”或“记血糖”后触发短连拍。先在本地选清晰、无反光、包含单位和边框的画面，做透视校正。屏幕太小或数字截断时提示靠近重拍。首版可用手机或上传照片替代硬件。
2. [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) 的 [PP-OCRv5 移动检测](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det)和[文字识别](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec)适合试读印刷标签与单位。液晶数字另做阈值分割、连通域、七段亮暗判别。固定单行可用 [ssocr](https://github.com/auerswal/ssocr) 对照，分发前核对 GPL-3.0 条款。多行设备优先让用户首次框定位置，按型号保存布局，不保存历史数字作识别提示。
3. 血压按 SYS、DIA、PUL 与区域对应，明示 mmHg 或其他原单位，排除时钟、日期和历史平均页。血糖保留原始字符串、小数点及 mg/dL 或 mmol/L。缺单位、字段冲突、多帧不一致时留空，禁止按数值大小猜单位、补小数点或自动交换上下压。[英国 MHRA](https://www.gov.uk/government/publications/adverse-incidents-in-vitro-diagnostic-ivd-blood-glucose-meters/device-specific-vigilance-guidance-in-vitro-diagnostic-ivd-blood-glucose-monitors-covering-point-of-care-testing-and-home-use)将显示缺段和单位错误列为风险。
4. `HI`、`LO` 可能代表超出量程，应立即提示核对原仪表、遵循设备说明及既有医疗方案，紧急时直接求助。与 `Err` 分开保存，三者都禁止转成数字。[FDA 血糖仪使用说明](https://www.fda.gov/consumers/consumer-updates/how-safely-use-glucose-meters-and-test-strips-diabetes)
5. 并排展示局部原图与可编辑草稿，核对测量人、时间、读数和单位后才纳入趋势。拍摄时间与测量时间分开。默认丢弃原图，需另行授权才保留纠错样本。模型输出不触发给药或剂量调整。

**实证依据**　[牛津大学项目与数据入口](https://eng.ox.ac.uk/lcmt/resources/resources-seven-segment)报告真实单数字准确率 93%，血糖、血压的数字定位 F1 分别为 0.87、0.80。[BP Log](https://github.com/chakib-belgaid/bp-tracker) 在合成数字上训练约一万参数的 CNN，作者报告单数字测试准确率 99.5%，但全套 55 张照片的三项全对率为 91%。[数据卡](https://huggingface.co/datasets/chakibmed/bp-monitor-seven-segment)说明仅一人一机，整条结果包含开发集。首要验证点是换机型后还能否正确定位每一行。

## 饮食先认菜，再确认吃了多少

- 先用本机 [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) 做候选食物列表。[Ollama](https://ollama.com/library/qwen3-vl/tags) 的 4B、8B 版本约 3.3 GB、6.2 GB，运行还需图像编码和上下文内存。通过[图像接口](https://docs.ollama.com/capabilities/vision)和[结构化输出](https://docs.ollama.com/capabilities/structured-outputs)限定字段，允许空列表、未知和遮挡。无模型时允许口述或手填。
- 拍到一碗饭只能记录上桌内容。回访问“这碗你吃了多少，有没有添饭？”接受餐后照片或用户自报。共享菜、酱汁和油量不明时保留未知。有可靠份量与食物匹配才按每百克成分换算，标注估算、来源和范围。商业原型可优先试 [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) 的 CC0 数据，另建获授权的本地菜谱。香港[食安中心 NIIS](https://www.cfs.gov.hk/english/nutrient/index.php?fromSource=WEB)说明限个人非商业参考。
- [2026 年大学食堂实测](https://www.mdpi.com/2072-6643/18/21/3582)及[配套数据](https://github.com/Metabolic-Intelligence-Lab/vlm-food-benchmark)有 200 张照片、870 项称重食物。在同一批已匹配食物上，模型份量平均绝对误差为 35–54 克，典型份量基线为 33–39 克。可加入 Qwen2.5-VL-7B 做菜名对照。[Nutrition5k](https://github.com/google-research-datasets/Nutrition5k)另有多视角和称重数据，专用扫描架与眼镜视角差异需单独测试。

## 最小验证实验与训练优先级

| 问题 | 试验与指标 |
| --- | --- |
| 照片比手填省事吗 | 同一人交叉比较手填、手机、眼镜。按机型和人隔离测试集，连拍不跨组。报告整条含单位全对率、拒识率、给出候选时的错误率、确认后残余错误率与耗时。主动覆盖反光、缺段、错位、小数点、历史页和超量程。 |
| 一次追问有用吗 | 餐前后称重作为参考，比较单图、个人常用餐具份量、单图加一次追问。报告漏菜和虚构率、摄入克数绝对误差、完成率与打扰度。另测中式混合菜、多人合餐。 |
| 需要训练吗 | 先固定测试集和上述基线。常见错行先改定位和布局，缺段再用合成数字加授权样本训练小 CNN。若确认有 48 GB 可用显存，先实测 4B 与 8B 延迟、显存峰值。若本地菜名仍持续混淆，再用[量化低秩微调](https://huggingface.co/docs/peft/developer_guides/quantization)做小规模对照。实际 GPU 型号和配额未核实。 |

值得优先验证的个人化功能是记住用户明确校准的设备布局、常用饭碗和可接受的询问方式。后续纠错只调整这些设置，保留撤销入口。即使用户常吃同样的菜或读数接近，也逐次核对本次事实。
