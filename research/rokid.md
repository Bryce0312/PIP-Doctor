# Rokid 眼镜如何接入健康管家

2026-12-22 核对公开文档。以下是设备接入设计和验证计划，尚未在真机运行，未申请账号、上传项目或发送通知。

**首选有显示的 Rokid Glasses，用 AIUI 做拍摄、复核和回访，手机或后端保存记录并按约定时间提醒。** 用户对准血压计说“记一下”，眼前出现“待核对 128 / 78 mmHg，脉搏 72”，可以确认、重拍或取消。用户再说“这是我爸的”，系统就应取消写入本人的健康记录。这是比全天录像更适合首轮验证的用户旅程。

## 选设备和开发路径

| 设备或开发方式 | 官方文档可核实 | 项目决策 |
|---|---|---|
| [Rokid Glasses 与 Style](https://global.rokid.com/pages/faq) | 两款均有 1200 万像素相机。Glasses 有双目绿色显示、四麦克风和扬声器。Style 无显示 | 首选有屏款，数字和单位一起呈现。Style 可试手机复核，须另核软件兼容性。未核实镜腿震动接口，触觉提示可交给手机 |
| [Max 2 与 Station 2](https://global.rokid.com/blogs/max-2/does-the-rokid-max-2-support-spatial-computing) | Station 2 为 Max 2 提供空间计算 | 这套设备另行适配，不能用它的规格承诺 Glasses 的传感器 |
| [AIUI](https://open.rokid.com/aiui) | 支持智能体页面、交互、网页预览、打包和真机调试 | 从前台短任务起步。每项能力都要在目标地区、账号和固件上逐项验证 |
| [CXR-L、CXR-M 和裸机](https://developerdoc.rokid.com/sdk?lang=en) | CXR-L 对 Android/iOS 开放，经 Rokid AI App 调用影像、音频、显示和按键。CXR-M 为 Android 商务方案，提供实时音视频等能力，与 Rokid AI App 不能在同一设备上并用。眼镜端裸机 Android 开发可管理 IMU、相机和按键 | 希望在手机做本地 OCR 时优先试 CXR-L，未核实它可直接导出原始 IMU。需要底层传感器控制可评估裸机方案。CXR-M 须咨询 Glasses.BD@rokid.com |

## 从一次拍摄到一次回访

1. **只开当前需要的传感器。** 在 [app.json](https://open.rokid.com/aiui/framework/open-agent-format/app-json?lang=zh-CN&version=latest) 按需声明 `CAMERA`、`RECORD_AUDIO`、`INTERNET`，分别询问授权。拒绝时保留手动录入。保留取景确认和拍摄指示灯，避开旁人。
2. **仪表与餐食分开拍。** 根据 [媒体采集文档](https://open.rokid.com/aiui/api/media/media-capture?lang=zh-CN&version=0.21.0)，在前台获取视频轨道，用 `ImageCapture.takePhoto` 拍一张。仪表尝试 `telephoto`、高质量、系统预览，餐盘先用 `default` 保留全景。完成、取消或报错均释放轨道。算力允许时先在本地裁掉背景。数字、单位、测量人和时间均须确认。餐后再问实际吃了几成，药盒照片只代表看见了药盒。
3. **能从设备读数时增加独立核对。** [AIUI 蓝牙](https://open.rokid.com/aiui/guide/basic/device/bluetooth?lang=zh-CN&version=latest) 支持连接 BLE 外设。按 [Bluetooth SIG 编号](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Assigned_Numbers/out/en/index-en.html)，可优先验证[血压服务](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/BLS_v1.1.1/out/en/index-en.html) `1810 / 2A35` 和[指尖血糖服务](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/GLS_v1.0.1/out/en/index-en.html) `1808 / 2A18`。先核实型号、配对权限、单位、用户槽位、测量时间、序号及历史记录同步规则。私有协议或缺少授权时退回拍照。OCR 和蓝牙不一致就展示差异，禁止静默覆盖。
4. **确认后入账。** [语音识别](https://open.rokid.com/aiui/guide/basic/ai/asr?lang=zh-CN&version=latest) 只取最终转写，允许用户修改。在公共场合优先用简短屏显，[语音播报](https://open.rokid.com/aiui/guide/basic/ai/tts?lang=zh-CN&version=latest) 默认不读药名和数值。先核实语音处理是否涉及厂商云端以及地区和留存规则，再接触真实健康数据。
5. **独立计时并收回反馈。** [Agent Worker](https://open.rokid.com/aiui/framework/open-agent-format/agent-worker?lang=zh-CN&version=latest) 只支持打开触发及 `instant`、`foreground` 生命周期。手机或后端持久化待办。用户同意后，可通过 [AIUI Cloud 通知](https://open.rokid.com/aiui/cloud/notifications?lang=zh-CN&version=latest) 发送“有一条记录待确认”，点开再显示详情。所需 SK 仅留服务端，同时需已绑定设备的账号 ID、智能体 ID 和唯一消息 ID。区分提交成功、用户打开、确认完成和跳过。超时记“未知”，不据此判定漏药。

## 动作和言语的研究方案

先验证一个问题，**个人动作与表达变化能否帮助选择合适的回访时机，减少无效打扰？** 以下试验参数均为设计假设。仅在用户明确选择、静坐且环境安全时短时采集。行走、驾车或操作机器时不启动任务。用户可随时停止。默认只保留特征、时间和质量标记。

| 通道 | 任务与可测量项 | 误差处理 |
|---|---|---|
| 动作 | 看到提示轻点镜腿，同设备随机间隔做 5 次，取有效响应时间中位数。另可自愿轻点头，用[加速度计和陀螺仪](https://open.rokid.com/aiui/guide/basic/device/imu?lang=zh-CN&version=latest) 从 30 Hz 请求频率起步，记录真实时间戳、动作持续时间和峰值角速度 | 头部转动不代表全身动作。设备端统一计时，分开处理按键和点头。排除丢帧、抢答、镜架滑动。校验屏幕呈现与输入延迟，[更新界面命令和实际显示存在时差](https://open.rokid.com/aiui/guide/runtime/mechanism?lang=zh-CN&version=0.21.0)，[系统时延会改变反应时结果](https://pubmed.ncbi.nlm.nih.gov/32556295/) |
| 言语 | 佩戴者主动用惯用语言说 15 秒，描述“吃了什么、多少、何时”。提取起声时间、停顿占比、语速、三项信息覆盖率。只问缺失的记录字段 | 把“未听清”和“用户没说”分开。重叠说话、噪声、语言切换、转写不可靠时不评分。信息覆盖率仅表征记录完整度。[语音研究综述](https://www.frontiersin.org/journals/digital-health/articles/10.3389/fdgth.2026.1964389/full) 指出环境、语言和话题会干扰测量 |

**回访试验。** 先收集约两周的同人、同设备、同时段主动样本，记录本人对忙碌和疲惫的主观反馈。用历史中位数与中位绝对偏差描述变化，样本不足或波动尺度为零时不触发。固定时段提示和按本人反馈调整时机的提示交替比较，统计每周有用回访数、打扰率、延后率及有效记录率。只优化普通回访的时间和形式，用户可重置偏好。禁止自动调整药物、改变医疗阈值或压下安全提示。

**安全分流。** 设备信号无法确诊或排除疾病。用户或旁人明确报告突然言语困难、单侧无力等情况时，应直接提示立即联系当地急救服务，香港可拨 999，无需先做任务或等云端回复。[香港医管局](https://www.smartpatient.ha.org.hk/smart-patient-web/disease-management/disease-information/disease/Stroke) · [香港消防处](https://www.hkfsd.gov.hk/sc/fire_ambulance_services/fire_information.html)

## 首次真机验收

在 [AIUI Studio](https://open.rokid.com/aiui/guide/quickstart/quickstart?lang=zh-CN&version=stable) 预览合成数据，绑定自己的智能体，打包 AIX 并保存版本。用 Rokid AI App 的开发者选项更新资源包，再[真机唤起](https://open.rokid.com/aiui/guide/debug/real_device_debug?lang=zh-CN&version=0.21.0)。当前本机网页的 `127.0.0.1` 无法直接给眼镜使用。对接前需准备设备可达、带身份验证的 HTTPS 服务，或先开发手机端离线处理。不要直接公开本机测试服务。[AIUI 局域网说明](https://open.rokid.com/aiui/guide/basic/network/lan?lang=zh-CN&version=latest)

逐项记录机型、固件、App 版本、权限拒绝结果、断网重试是否重复入账、照片到复核的耗时、数字连单位整条正确率、传感器实际采样率、每十次记录的耗电和用户主动完成率。真机通过前保留手机入口。
