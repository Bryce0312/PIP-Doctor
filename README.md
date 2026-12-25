# Pip Doctor

Pip Doctor 是一款本地运行的中英文 AI 健康日记。用照片或短片记录一餐、一次仪表读数，也可以手动记下用药和感受。核对后再记入日记，回顾时能从图表返回原始记录。

[产品走查](Pip-product.md) · [眼镜接入方案](Glasses-first.md) · [Agent 工作方式](research/agent-today.md) · [记忆与反馈](research/memory.md) · [素材来源](NOTICE.md)

<p>
  <img src="review/pip-meal-en.png" width="35%" alt="模拟眼镜拍摄餐盘，核对食物并补充份量">
  <img src="review/pip-end.png" width="35%" alt="示例日记中的 90 天血糖记录和回顾">
</p>

## 在新电脑上运行

在 Windows 安装 Python 3.10，进入仓库根目录，在 PowerShell 执行以下命令。首次安装需要联网。若使用 GPU，可先在虚拟环境中安装与本机匹配的 PyTorch 2.5.1 和 torchvision 0.20.1。

```powershell
py -3.10 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -B app.py
```

浏览器打开 [示例日记](http://127.0.0.1:8770/?showcase=1#today)，点 **Replay capture** 体验模拟眼镜回传，或在 **Insights** 查看 7 天和 90 天趋势。示例数据由代码生成，与[个人日记](http://127.0.0.1:8770/#today)分开。按 Ctrl+C 停止前台服务。

仓库不含模型权重。若要启用本地视觉模型和生成式回顾，先运行 `.\.venv\Scripts\python.exe fetch_model.py` 下载 Qwen3-VL-2B-Instruct（约 4.26 GB），然后重新启动应用。无需下载权重即可查看示例日记、手动记录和使用基础 OCR。

运行测试用 `.\.venv\Scripts\python.exe -B -m unittest discover -s tests -q`。已安装 Node.js 时可另运行 `node tests/rokid-mock.mjs` 验证模拟设备接口。

在「试用示例」里点「血糖短片」。也可以选餐食、血压、血糖或用药后拖入浏览器能解码的短片，限 60 秒、80 MB。浏览器抽 3 或 5 帧，只送出选中的单张 JPEG 到本地后端，换帧会覆盖待核对字段。发生时间默认当前时间，补录请改为实际时间。确认后可看本次反馈。精力为可选的本人自评，与自动识别分开。

**一张照片或一次短测，生成一条可复核的记录。用户决定是否回访，反馈只调整普通提醒。** 这是单人本地研究原型，无需云端密钥。没有接入真实眼镜、医疗设备、短信、系统推送或急救中心。请勿依赖它监护、诊断、决定药量或判断是否需要求助。

## 三分钟体验

1. 打开[今天](http://127.0.0.1:8770/#today)，可从右上角切到中文。若偏好后台运行，在 PowerShell 设置 `$env:GLASS_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path`，再运行 `.\Start.cmd`，停止用 `.\Stop.cmd`。
2. 点「试用示例」，先用血糖样图，或试试横置的真实血糖仪。核实读数、小数点、单位和发生时间。实拍图的本地模型第一次载入可能需约 40 秒，之后通常更快。切换类别、移除图片或换空间会清空未保存输入。
3. 勾选确认，保留「稍后回访」。在演练区等 8 秒，打开回访，填餐前或餐后，选择「下次晚点」。在「健康记录」输入「上次血糖是多少？」即可查到记录。演练与个人记录分库，页面刷新默认打开个人空间。预览库和原版的记录彼此隔离。
4. 试「餐盘实拍」，审核食物名，先留空实际份量。回访时补填吃下多少、是否剩菜。餐食名称分组使用关键词，未知和重复需要核对。没有称重和成分证据时不会输出精确热量。
5. 点右上角头像，再点「模拟眼镜回访」，切换安静、嘈杂、接近平时三种情况，尝试反馈。独立模拟不会保存。首页「状态短测」是真实按键任务，可选浏览器麦克风短测。只在坐稳、身体舒适时进行。按键和不同输入设备的延迟会混入结果。静音占比只按低音量帧估算。
6. 个人区可上传 JPG、PNG、WebP，限制 10 MB、2400 万像素。正面拍摄并保留标签与单位。需要时旋转并重读，或选字段后用「框数字」紧框一行浅底深字七段码。未读出时请按原表手填。不要把测试图片记为本人数据。
7. 用药只根据用户选择记录，照片只提包装文字。可在「健康记录」查最近记录、修订或删除。修订重置关联回访与偏好，短测只能删除后重测。导出 JSON 包含敏感健康记录，请妥善保管。

## 运行范围和数据

- 后端 FastAPI + SQLite，仅监听 127.0.0.1 的 8770 端口。应用内识别在本机完成，确认前不落库。页面关闭后不主动提醒，下次打开显示待办。UTC+8，超过 4 小时的历史补录不自动发起普通回访。
- 个人记录在 `local/personal.sqlite3`，演练在 `local/demo.sqlite3`，示例日记在 `local/showcase.sqlite3`。数据库未加密，无多用户登录，本机其他有权限的进程可读取。请勿将服务直接暴露到公网。默认不持久化上传图片、麦克风音频或通用 OCR 原文。删除记录不会清理已导出文件。
- 危急表现请立即联系当地急救，不等待本工具。记录提示仅覆盖少量情况，未提示不代表安全。请对照[安全与研究方案](research/safety.md)。
- 本机测试为 Windows、Python 3.10.19、RTX 4060 Laptop 8 GB，torch 2.5.1+cu121。新机器请在独立环境安装匹配的 PyTorch/torchvision 以及 requirements.txt 依赖，设置 GLASS_PYTHON 指向 python.exe。vendor 是当前 Windows CPython 3.10 的二进制依赖，在其他平台应单独重建。缺少视觉权重时可运行 `python fetch_model.py` 下载约 4.26 GB 公开权重。模型加载约 105 秒无请求后尝试释放显存。首次下载需要联网，常规运行不依赖联网。

## 工程入口

| 文件 | 作用 |
| --- | --- |
| [产品与验证方案](research/product.md) | 闭环、个人记忆、技术和创业试验 |
| [Rokid 调研](research/rokid.md) · [短测设计](research/signals.md) | 接入路径、设备区别与基线规则 |
| [图像方案](research/vision.md) · [样图来源](NOTICE.md) | OCR、模型升级候选、评估数据 |
| app.py · agent.py | HTTP API、数据库、确认和修订、回访与查找 |
| vision.py · seven.py | 本地 OCR、数码管和视觉模型 |
| signals.py · simulator.py | 局部特征、本人比较、合成回放 |
| examples/rokid-aiui.mjs | 待真机联调的拍照和短时陀螺仪适配片段，无联网动作 |
| [接口和复测](research/api.md) | 请求格式、运行测试和已知局限 |

