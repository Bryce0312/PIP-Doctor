<h1 align="center"><img src="static/pip.svg" width="40" alt=""> Pip Doctor</h1>

<p align="center"><strong>忙的时候拍一下，有空再核对。</strong></p>
<p align="center">本地 AI 健康日记 · 手机拍照与眼镜回放 · 中英双语</p>

<p align="center">
  <a href="docs/screens/empty.png"><img src="docs/screens/empty.png" width="31%" alt="第一次打开个人日记，Pip 提示从拍照或随记开始"></a>
  <a href="docs/screens/meal.png"><img src="docs/screens/meal.png" width="31%" alt="本机模型列出炒饭、鸡肉和西兰花，实际份量留给用户"></a>
  <a href="docs/screens/long-bp.png"><img src="docs/screens/long-bp.png" width="31%" alt="90 天早晨血压趋势，可切换日期查看读数"></a>
</p>

<p align="center">初次使用　 · 　核对一餐　 · 　回看 90 天血压</p>

<p align="center">
  <a href="docs/mobile.md"><strong>手机大图</strong></a> · <a href="#screens">界面导览</a> · <a href="#architecture">技术架构</a> · <a href="#start">本机运行</a> · <a href="#future">未来实验</a>
</p>

Pip Doctor 帮你记录饮食、血糖、血压、用药和感受。拍照后，它先给出候选内容。你可以当场纠正，也可以在下一次回访时补充细节。查看趋势时，点一个数据点就能回到那条记录。

**当前是单人本地 Web 原型。** 图片识别、日记、检索和回顾可实际运行。眼镜回传使用内置样图模拟，尚未连接 Rokid 真机。此工具仅用于记录与回顾，不能用于诊断、调整用药或紧急监护。

<a id="screens"></a>
## 界面导览

### 一顿午餐，分两次记完

中午 12:34，你拍下餐盘。Pip 列出炒饭、鸡肉和西兰花。你核对了食物，暂时留空份量。饭后，首页出现一句“实际吃了多少？”点 **Half** 并保存，午餐就多了“吃了一半”这个细节，日记里仍然只有一顿午餐。

<p align="center">
  <a href="docs/screens/front.png"><img src="docs/screens/front.png" width="31%" alt="已有记录的 Today 首页，含日历、眼镜回传、手填和拍照入口"></a>
  <a href="docs/screens/followup.png"><img src="docs/screens/followup.png" width="31%" alt="对午餐回访选择 Half，只更新原来那一餐"></a>
  <a href="docs/screens/this-entry.png"><img src="docs/screens/this-entry.png" width="31%" alt="查看午餐当时的记录，并与此前同类饮食比较"></a>
</p>

**左 · Today** 选日期、看影像日记和待办。**中 · Check-in** 回答份量，是否评价提醒时间由你决定。**右 · This entry** 回到午餐发生的时刻，看之前记过几次类似餐食，下午新增的随记不会被算进这次回顾。

以下图片取自运行中的移动版网页，使用独立的虚构日记、合成读数和[公开样图](NOTICE.md)。手机边框、顶部摄像头和状态栏用于展示。展开分组后可点击单张图查看大图。

<details>
<summary><strong>01　从哪里开始　｜　语言、演练和首次引导</strong></summary>

右上角可以切换中英文。从个人日记进入 **Explore a 90-day sample journal**，可先用完整时间线体验产品。想自己试一次识别，可以在 **Add** 里选 **Try a sample photo or video**，它会切换到独立的演练库。头像里的 **Replay tips** 可重新查看引导。

<p align="center">
  <a href="docs/screens/front-zh.png"><img src="docs/screens/front-zh.png" width="31%" alt="中文首页与影像日记"></a>
  <a href="docs/screens/samples.png"><img src="docs/screens/samples.png" width="31%" alt="演练库中的合成仪表、短片与公开照片"></a>
  <a href="docs/screens/tour.png"><img src="docs/screens/tour.png" width="31%" alt="重看眼镜回放操作指引"></a>
</p>

</details>

<details>
<summary><strong>02　眼镜回传　｜　选画面、读血糖、读血压</strong></summary>

示例首页点 **Replay capture**，三张内置样图都经过本机识别。血糖画面把小数点、单位和进餐关系放在一起核对。血压画面分别列出收缩压、舒张压和脉搏。图里的 **5.6 mmol/L** 和 **124/78 mmHg** 来自合成仪表。

<p align="center">
  <a href="docs/screens/choose.png"><img src="docs/screens/choose.png" width="31%" alt="通过三张内置样图选择模拟眼镜拍摄对象"></a>
  <a href="docs/screens/glucose.png"><img src="docs/screens/glucose.png" width="31%" alt="识别血糖计的 5.6 mmol/L，人工选择餐前"></a>
  <a href="docs/screens/pressure.png"><img src="docs/screens/pressure.png" width="31%" alt="血压计识别为 124/78 mmHg，脉搏单列为 69 bpm"></a>
</p>

</details>

<details>
<summary><strong>03　忙时先放下　｜　待核对、恢复和纠错</strong></summary>

点 **Review later**，候选会出现在首页的待核对列表。重新打开时保留拍摄时间，可以改读数、确认或丢弃。只有确认后才计入日记和趋势。这个功能目前仅用于示例日记，最多暂存 20 条，24 小时后过期。

<p align="center">
  <a href="docs/screens/later.png"><img src="docs/screens/later.png" width="31%" alt="首页待核对入口与回访提醒，提示本次尚未记入日记"></a>
  <a href="docs/screens/pending.png"><img src="docs/screens/pending.png" width="31%" alt="重新打开待核对画面，显示拍摄时间及确认或丢弃选项"></a>
  <a href="docs/screens/correct.png"><img src="docs/screens/correct.png" width="31%" alt="校对读数与单位，修改后可再次预览"></a>
</p>

</details>

<details>
<summary><strong>04　手机补录　｜　新建、短片选帧和仪表校对</strong></summary>

**Add** 提供六类记录，**Scan** 直接进入图像录入。按设备能力拍照或上传文件。短片可以换帧，手动改过的字段会保留。若仪表读错一行，可用 **Select digits** 框住那行数字重新识别。保存前请对照仪器检查单位、小数点和实际测量时间。

<p align="center">
  <a href="docs/screens/add.png"><img src="docs/screens/add.png" width="31%" alt="六种新建入口，包括饮食、血糖、血压、用药、随记和短测"></a>
  <a href="docs/screens/clip.png"><img src="docs/screens/clip.png" width="31%" alt="短片的三个候选帧，仅识别选中画面"></a>
  <a href="docs/screens/scan.png"><img src="docs/screens/scan.png" width="31%" alt="手机输入模式下核对血压、脉搏和测量时间"></a>
</p>

</details>

<details>
<summary><strong>05　需要本人回答的事　｜　用药、随记和精力</strong></summary>

药盒照片只能提供包装文字。服用状态可以选“仅看到包装”“已服用”“未服用”或“不确定”。随记能带上发生时间和精力，也可以只在首页点一个表情，留下一次自评。

<p align="center">
  <a href="docs/screens/medication.png"><img src="docs/screens/medication.png" width="31%" alt="用药记录中选择不确定，药名和服用状态分开"></a>
  <a href="docs/screens/note.png"><img src="docs/screens/note.png" width="31%" alt="随记中填写餐后散步的感受，可带精力自评"></a>
  <a href="docs/screens/wheel.png"><img src="docs/screens/wheel.png" width="31%" alt="首页的精力自评轮盘，提供低、一般和充沛三个选项"></a>
</p>

</details>

<details>
<summary><strong>06　日记检索　｜　查今天吃了什么，找回原记录</strong></summary>

**Journal** 可检索、修订、删除或导出当前日记。点 **Today’s meals** 会列出匹配的早餐和午餐，点结果可定位到当天。示例日记还可从照片打开详情。个人上传的原片默认不保存，无法在个人历史中重新打开原图。

<p align="center">
  <a href="docs/screens/journal.png"><img src="docs/screens/journal.png" width="31%" alt="按时间查看健康记录，支持搜索、修订、删除和导出"></a>
  <a href="docs/screens/recall.png"><img src="docs/screens/recall.png" width="31%" alt="查询今天吃了什么，找到午餐和早餐两条证据"></a>
  <a href="docs/screens/source.png"><img src="docs/screens/source.png" width="31%" alt="示例日记的餐盘详情，可以打开本次回顾或修改记录"></a>
</p>

</details>

<details>
<summary><strong>07　看变化　｜　今天、近 7 天和近 90 天</strong></summary>

**Insights** 的日况把精力和当天事件放在一起。周况标出哪几天做过自评，空白日期不会被当成低精力。长期视图可以在精力、血压、血糖之间切换。选中某个读数后，用 **View entry** 返回原始记录。

<p align="center">
  <a href="docs/screens/day.png"><img src="docs/screens/day.png" width="31%" alt="今天的六项记录、精力自评和一条追问"></a>
  <a href="docs/screens/week.png"><img src="docs/screens/week.png" width="31%" alt="过去七天每日精力与缺测情况"></a>
  <a href="docs/screens/long.png"><img src="docs/screens/long.png" width="31%" alt="过去九十天的餐前血糖，按单位和时间关系筛选"></a>
</p>

</details>

<details>
<summary><strong>08　提醒设置与短测　｜　个人页、按键测试和回访预演</strong></summary>

在头像里切换日记空间、查看各类回访间隔。短测取五次按键的反应时中位数，可选的麦克风任务只估算低音量时段占比，不保存音频或判断说话条理。模拟回访可以切换安静和嘈杂场景，观察同一组变化如何影响提问。

<p align="center">
  <a href="docs/screens/profile.png"><img src="docs/screens/profile.png" width="31%" alt="个人设置中切换工作区、查看同类提醒间隔"></a>
  <a href="docs/screens/reaction.png"><img src="docs/screens/reaction.png" width="31%" alt="五轮按键短测，可选择进行十秒的语音停顿测试"></a>
  <a href="docs/screens/replay.png"><img src="docs/screens/replay.png" width="31%" alt="模拟环境中的回访问答与提醒时机反馈"></a>
</p>

</details>

<a id="architecture"></a>
## 技术架构

![Pip Doctor 的本机数据流。浏览器选帧或模拟眼镜回传，识别结果经本人核对后写入 SQLite，检索、回顾和可选回访共用同一条已确认记录。](docs/architecture.svg)

**一张照片如何变成一条记录**

| 环节 | 实现与限制 | 代码入口 |
| --- | --- | --- |
| 采集 | JPG、PNG、WebP 限 10 MB、2400 万像素。短片限 60 秒、80 MB。浏览器从不足 4 秒的短片抽 3 帧，其余抽 5 帧，按清晰度预选。每次只把选中的 JPEG 发给本机服务。 | [短片选帧](static/clips.js) · [眼镜回放](static/lens.js) |
| 识别 | RapidOCR 读取仪表和包装文字。程序检查标签、单位、历史模式及错误码。框选单行数字时可用七段码识别。Qwen3-VL-2B 负责食物候选，也能在部分仪表漏读时提供补充候选。 | [图像处理](vision.py) · [七段码](seven.py) |
| 核对 | `/api/photo` 和 `/api/preview` 不写入正式日记。提交 `/api/confirm` 时检查确认标记、时间、字段和重复项。示例库可单独暂存候选字段，确认时一并移出队列。 | [服务与事务](app.py) · [待核对队列](captures.py) |
| 记录 | SQLite 按发生时间保存事件、来源、修订号和回访状态。修订需匹配当前版本，避免旧页面覆盖刚改好的记录。 | [事件规则](agent.py) · [示例数据生成](showcase.py) |
| 找回 | `/api/ask` 用日期、类别和文字规则检索，最多返回 5 条可定位的结果。没有匹配记录时，Pip 会说明缺少记录。 | [检索](agent.py) · [日记视图](static/journal.js) |

### 本地模型如何参与回顾

`/api/brief` 先按时间和类别计算事实，页面可以先显示统计。生成回顾时，模型读取程序整理的事实句，选择最多三项重点并提出受限的追问。**这一步不会把随记全文、OCR 原文或整本日记放进提示词。** 程序校验所选事实的编号和追问，缺少权重、模型繁忙或输出无效时仍可读统计。

例如，用户把某次血糖从“餐前”改为“餐后”，下次回顾就按新分组计算。模型写过的摘要不会被存成一条新的健康事实。详见[回顾逻辑](reflections.py)、[回顾界面](static/brief.js)和[仪表图表](static/meters.js)。

<a id="memory"></a>
## 记忆与反馈

Pip 的记忆来自**用户确认过的事件**。每次回顾按需读取，四个入口各自回答一个问题。日期统一用 UTC+8。

| 入口 | 想知道什么 | 读取范围 |
| --- | --- | --- |
| 本次 | 这条记录发生时，我之前有类似记录吗？ | 截至当时的当天记录、此前 7 天、再往前 83 天 |
| 今天 | 今天记了什么，和过去几天有什么不同？ | 今天与此前 7 天 |
| 近 7 天 | 这一周哪些天有记录？ | 最近 7 天与前一个 7 天 |
| 近 90 天 | 长期变化有没有足够的数据支持？ | 最近 90 天与前一个 90 天，另分三个 30 天时段 |

血压按时段分组，血糖按单位和进餐关系分组。趋势图取每组每天最后一次读数，原始日记保留同一天的其他读数。缺测日期留空，数据不足时会说明无法比较。

**回访分两件事。** 选“吃了一半”会更新原来的午餐。选“下次晚点”才会影响提醒时机。程序查看同类最近 8 条有评价的记录，“晚点”比“有帮助”每多一次，下次就延后 10 分钟，最长 120 分钟。例如用餐默认 20 分钟，最近三次里两次选“晚点”、一次选“有帮助”，下次就在 30 分钟后回访。评价不会训练模型。

普通回访由用户选择，发生在 4 小时前或更早的补录、触发安全提示的记录不安排普通回访。页面关闭时没有系统推送，下次打开可查看待办。演练库把等待时间缩短到 8 秒。

<a id="start"></a>
## 本机运行

在 Windows 安装 Python 3.10 和 Git，使用有仓库访问权限的账号克隆项目。若已下载源码，直接在仓库根目录从创建虚拟环境开始。首次安装需要联网。

```powershell
git clone https://github.com/Bryce0312/PIP-Doctor.git
cd PIP-Doctor
py -3.10 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -B app.py
```

打开 [示例日记](http://127.0.0.1:8770/?showcase=1#today) 即可查看虚构时间线。想试一次完整回访，可从 **Add → Try a sample photo or video** 进入演练库，选血糖样图，核对后勾选回访并保存。返回 **Today** 等约 8 秒，再补充进餐关系。使用自己的数据前切回[个人日记](http://127.0.0.1:8770/#today)。

<details>
<summary><strong>启用本地视觉模型、后台启动和运行测试</strong></summary>

无需下载模型即可浏览示例、手动记录、使用基础 OCR 和查看统计。餐食识别和生成式回顾需要额外下载约 4.26 GB 的 Qwen3-VL-2B-Instruct。先按 Ctrl+C 停止前台服务，再执行以下命令。

```powershell
.\.venv\Scripts\python.exe fetch_model.py
.\.venv\Scripts\python.exe -B app.py
```

模型默认放在 `models/Qwen3-VL-2B-Instruct/`。使用 GPU 时请按本机环境安装匹配的 PyTorch 2.5.1 和 torchvision 0.20.1。原型曾在 Windows、RTX 4060 Laptop 8 GB 和 CUDA 版 PyTorch 上验证。首次加载可能较慢。

如需用 Windows 后台启动脚本，在同一个 PowerShell 窗口配置 Python 路径并启动。关闭后台服务用 `.\Stop.cmd`。

```powershell
$env:GLASS_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
.\Start.cmd
```

后端测试使用临时数据。最后一条模拟设备测试需要 Node.js。

```powershell
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -q
node tests/rokid-mock.mjs
```

</details>

### 隐私和设备边界

- 服务只监听本机 `127.0.0.1:8770`。手机样机展示的是网页在移动尺寸下的布局。另一台手机或眼镜无法通过这个地址直接访问电脑。
- `local/` 下的 `personal.sqlite3`、`demo.sqlite3`、`showcase.sqlite3` 分别保存个人、演练、示例日记。`X-Glass` 只负责选择工作区。当前没有多用户认证，数据库未加密，请勿直接开放到公网。
- 上传原片、麦克风录音和通用 OCR 原文默认不持久化。导出的 JSON 包含敏感记录，删除日记条目不会清除已导出的文件。

<a id="future"></a>
## 未来愿景与实验

**眼镜负责及时捕捉，手机留给安静回看。** 下一步最值得验证的是，用户能否在不拿出手机的情况下完成一次可靠的记录，并在有空时找回和修正它。以下是待验证的设想。

### 脑暴 · 走出餐厅后，只说一句话

> 用户　刚才那份饭，我只吃了一半。<br>
> Pip　补到 12:34 的炒饭里，记半份？<br>
> 用户　对，鸡肉都吃了。<br>
> Pip　已更新午餐。炒饭半份，鸡肉全吃完了。

这个场景需要把一句话对应到具体的一餐，再把份量分配到每种食物。若有两条可能匹配的记录，Pip 应先问清是哪一条。若环境嘈杂，就把这次补充留在待核对列表里。可以先用模拟对话验证误改率、确认次数和撤销体验，再做眼镜端语音接入。

### 四个值得优先验证的问题

| 想验证的问题 | 最小实验 | 看什么结果 |
| --- | --- | --- |
| 能否少掏一次手机？ | 在一副 Rokid 真机上接通主动拍照、简短读回和“确认／稍后／取消”，先只试餐盘。 | 无需解锁手机的完成率、误确认率、端到端耗时 |
| 什么时候值得追问？ | 对比固定时间回访和按用户反馈调整时间，只问仍缺的那一项。 | 份量补全率、跳过率、每天打扰次数 |
| 哪些读数应该请人重拍？ | 用获准使用的仪表样本对比正拍、反光、倾斜和历史模式。先测现有 OCR，再决定是否需要微调。 | 数字和单位同时正确的比例、错误候选被确认的比例 |
| 能否把 90 天回顾带去复诊？ | 让用户自选日期和类别，预览一页附来源的摘要，确认后才导出。 | 查回原记录所需时间、用户更正次数、误带入的无关信息 |

接入真实设备前，需要先验证配对授权、传输保护、本机访问控制、撤销授权与删除流程。当前[设备适配示例](examples/rokid-aiui.mjs)仅用于接口演练。

[产品走查与两类用户](Pip-product.md) · [眼镜接入方案](Glasses-first.md) · [接口与复测](research/api.md) · [记忆设计](research/memory.md) · [短测设计](research/signals.md) · [安全边界](research/safety.md) · [素材与模型许可](NOTICE.md)

