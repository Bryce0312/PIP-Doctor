# 本地接口与实测记录

运行服务后只从本机调用。浏览器同源，每个 API 请求须附 `X-Glass` 请求头，值为 `demo`（演练）、`personal`（个人）或 `showcase`（示例日记）。它是工作区选择器，无鉴权作用。默认 API 根地址为 `http://127.0.0.1:8770/api`。图片请求直接发送文件字节，其余 POST 发送 JSON 对象。

| 路由 | 输入和输出 |
| --- | --- |
| GET /health，GET /state?offset=0 | 服务标识、模型文件就绪状态，或 UTC+8 时间、已确认记录分页、偏好和最近待办 |
| GET /week?start=YYYY-MM-DD | 从指定日期起连续 7 天的记录 |
| GET /captures，POST /captures，POST /captures/discard | 仅示例日记可列出、暂存和丢弃待核对的模拟眼镜画面，最长保留 24 小时。确认时通过 /confirm 提交 capture_id |
| POST /photo?kind=bp | 可用 bp、glucose、meal、med。传图片或选帧 JPEG 字节，返回 engine、rows、data、note、context。可传 field=sys、dia、pulse 或 value 识别单行裁图，裁图不返回 context。无保存动作 |
| POST /brief | span 取 now、day、week 或 long。now 可带 id、rev 锚定记录。sample 为 true 时只用合成时间线。generate 为 true 时尝试本机推理。返回覆盖天数、精力序列、事实、摘要引用、问题、引擎和模式，至多六条近期记录，不保存回顾 |
| POST /preview | kind、data，返回标题、安全提示和食物分类。无保存动作 |
| POST /confirm | kind、data、at、confirmed、remind、source。视频来源为 clip，非短测可填 data.energy 为偏低、一般、充沛之一。修订需提供 id、rev。signal 需 device 标识。返回 event 及普通提醒间隔 |
| POST /feedback | id、rev、rating。用 update 只补充信息，不评价时机。用 helpful、later 或 skip 表示有帮助、希望晚点或跳过。可附 outcome、portion、relation 或 status |
| POST /remove | id、rev。单条永久删除，包括其回访和偏好影响 |
| POST /ask | q 短句，最多五条精简证据 |
| POST /replay | scene 取 quiet、noisy 或 usual。可附 rating。十条虚拟历史加一次模拟，不写库 |
| GET /export | 当前空间完整确认记录。无图像、原始按键序列或音频 |

## 在应用目录复测

以下命令使用本机安装，不需要接入云端模型或真实医疗设备。测试使用临时数据库。benchmark 会加载视觉模型，建议不要与页面大模型识别并行，避免显存竞争。

```powershell
$py = if ($env:GLASS_PYTHON) { $env:GLASS_PYTHON } else { '.\.venv\Scripts\python.exe' }
& $py -B -m unittest discover -s tests -v
& $py -B simulator.py
& $py -B examples\benchmark.py
node tests\rokid-mock.mjs
```

接入原型时，先在演练库调用以下无写入示例。真机连接不可直接访问电脑的 127.0.0.1，当前没有提供远程桥接或身份认证。

```powershell
$h = @{'X-Glass'='demo'}
Invoke-RestMethod -Uri 'http://127.0.0.1:8770/api/photo?kind=bp' -Headers $h -Method Post -ContentType 'image/png' -InFile '.\static\bp.png'
Invoke-RestMethod -Uri 'http://127.0.0.1:8770/api/replay' -Headers $h -Method Post -ContentType 'application/json' -Body '{"scene":"quiet","rating":"later"}'
```

## 本机观察结果

2026-12-22。公开照片见 [NOTICE](../NOTICE.md)。每张仅一次工作流样例，非盲测，开发期间看过参考答案。速度包含部分冷启动和等待，单次样本不可外推。单独的视觉模型对照在同一进程中运行。

| 样例 | 观察结果 |
| --- | --- |
| 两张合成图 | RapidOCR 读出 124/78 mmHg、脉搏 69 和 5.6 mmol/L |
| 血压计实拍 | OCR 得到 SYS 158、DIA 99，脉搏单独一行，且有 MEM START 按钮。模型补读得到 158/99 和脉搏 80。冷启动约 43.5 秒 |
| 横置血糖仪实拍 | 通用 OCR 没读出数值。视觉模型候选 5.3 mmol/L，约 7.1 秒 |
| 餐食实拍 | 约 5.1 秒。候选为炒饭、鸡肉和西兰花。初版重复列出鸡丝与鸡片，已合并到鸡肉。可能漏菜、猜错食物，不估克重和热量 |
| 回访演练 | 浏览器确认 5.6 mmol/L 样图，选餐后，8 秒后回访。选下次晚点，普通偏好从 10 延至 20 分钟。重载后演练仍有记录，个人库 0 条 |
| 短测 | 合成数据验证基线、噪声过滤和连续重复抑制。麦克风、真机 IMU、实际佩戴和医学效度未验证 |

模型可能在原图没有清楚单位或标识时生成看似合理的候选，历史页也可能漏检。必须用原设备核对本人、时间、模式、单位及小数点。对于有疑问的候选直接取消或重拍。请以应用首页和安全备忘录的说明为准。

