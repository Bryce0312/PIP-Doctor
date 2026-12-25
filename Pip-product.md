# Pip Doctor · 产品走查与下一步验证

**产品承诺**　忙的时候拍一下，有空时再核对。用户随时能问「上次是多少」「当时是什么时候」，并回到那条记录。Pip 的工作是记清楚、帮忙找、在少了关键信息时轻轻问一句。眼镜、手机和将来的其他传感器都只是入口。

[在本机看示例](http://127.0.0.1:8770/?showcase=1#today)　·　[个人日记](http://127.0.0.1:8770/#today)　·　[真机接入与验收方案](./Glasses-first.md)

### 本地运行实测

[手机布局 · 今天](./review/pip-live.png)　·　[餐盘识别](./review/pip-meal-en.png)　·　[90 天血糖回顾](./review/pip-end.png)

2026 年 12 月 25 日，香港时间 16 时段。独立示例库有 492 条虚构记录，今天 6 条，近 7 天共 29 条，近 90 天 353 条、覆盖 80 天。预置样例按时间出现，稍后看到的总数可能增加。

在 8770 预览服务对随附样图各跑一次，RapidOCR 读到 5.6 mmol/L 和 124/78 mmHg、脉搏每分钟 69 次。Qwen3-VL 2B 给出炒饭、鸡肉、西兰花，未填摄入量。首次生成长期回顾耗时约 42 秒，期间仍能操作图表。以上只验证样例链路，不代表识别准确率、线上性能或医学结论。71 项后端测试通过，保存与丢弃操作在独立临时库测试。

## 两个假设用户

下列人物用于设计走查。所有任务和目标均待用户验证，不能作为访谈或市场研究结论。

### Maya，29 岁，赶着吃饭去开会

她一手拿托盘，一手找座位。她愿意在眼镜上确认「拍到了」，却无法在吃之前说自己会吃几成。离开餐厅后她才知道，米饭只吃了一半。

- **先拍。** 模拟眼镜拍到餐盘，Pip 给出可修改的食物名称。正常时只要一次确认。地点嘈杂、镜头模糊或手上忙，都可以选「稍后核对」。未确认的候选单独保留，不计入饮食。
- **补上。** 已记下食物但没填份量时，示例日记的午餐回访能直接选「一半」。修改同一餐，不重复记账。评价提醒的时间可以留空。若还没确认过这顿饭，则去「待核对」一起完成食物和份量确认。
- **去掉的摩擦。** 不要求先回答提醒是否有帮助，不要求拍照后立刻填长表，不根据盘子大小推算吃下的热量。若只核对画面且不愿回答摄入量，保留未知。
- **待验证。** 让测试者一手持物完成一餐，分别观察在哪里停下、是否想取出手机、能否说清目前这顿饭属于「待核对」还是「已记下，份量未知」。若两者容易混淆，先改状态说明，再增加入口。

### Alex，51 岁，晚间在手机上核对记录

他今天用过血压计，还帮家人拍过一次。晚饭后他想知道最新一条是否属于自己、当时有无记错单位，以及最近几次是不是同一时段。

- **找一条。** 「日记 → 上次血压」只查已确认日记。点结果直接滚到当天对应的一条。带示例画面的条目可以打开照片。未授权保存的个人原片不会出现在这里。
- **看一段。** 「回顾 → 近 7 天 / 近 90 天 → 血压」选时段，点图或用方向键选择日期，查看原值和时间，再回到原记录。血糖按空腹、餐前、餐后与原单位分开，时点不明确的读数仍可在日记找到。
- **保留控制权。** 可以丢弃不属于本人的待核对画面，在日记中修订或删除已确认的误记。一次空白不代表没有测量，看到药盒也不代表吃了药。「今日用药」只显示本人记录的状态。
- **待验证。** 让测试者在包含缺失日、不同单位及不同归属的虚构记录里，找到指定读数并解释它来自哪一天。测试能否识别空白日，能否在不改错记录的情况下修订。若读图有疑惑，优先补上下文说明。

## 这一版保留什么

| 情境 | 本版行为 | 产品判断 |
| --- | --- | --- |
| 当场确认 | 读数加原单位，显示原图，确认或修改 | 数字必须能核对 |
| 当场没空 | 从拍摄时算起，样图可暂存 24 小时，最多 20 条。主动丢弃要再次确认 | 关闭只保留原草稿，放弃和以后再看含义不同 |
| 身边没有眼镜 | 触屏布局保留拍照、选图、视频选帧和手填 | 设备不应决定用户能不能使用日记 |
| 提醒时机不合适 | 单独评价「下次晚点」，只补充内容不会被算作好评 | 避免把填写行为误读成提醒偏好 |
| 需要解释 | 最近七天和九十天用同一组确认数据，点图看原值 | 保留证据优先于给出一个总分 |
| 暂不做 | 常开摄像头、默认上传录音、推断已服药、自动诊断或改变剂量 | 不能靠传感器替用户做出这些确认 |

## 数据和接口边界

1. `POST /api/photo` 只给识别候选。内置画面重放和用户上传共用本机识别服务。识别时不会写入已确认日记。
2. 仅示例空间开放 `GET/POST /api/captures` 与 `POST /api/captures/discard`。只暂存样图类别、原时刻、有限字段与随机标识，画面来自内置资源。到期后不可确认，下一次成功访问队列时清理，关闭标识用于拒绝迟到的重试。此机制不负责保管真实用户照片。
3. `POST /api/confirm` 仅在确认后写入。恢复待核对记录须匹配原时刻和类别。取出草稿与写入日记在同一事务中完成。修订和回访携带原记录 ID 和版本号，旧版本提交会被拒绝。
4. `POST /api/feedback` 可用 `update` 补字段，无须评价。模型不直接改动日记。短期反馈看当天、此前 7 天及再往前 83 天，周况和长期比较相邻两段。统计先算，本地模型只从限定证据中挑选重点及追问。
5. `POST /api/ask` 是受限查找，最多返回最近 5 条。`GET /api/week` 提供日历记录。`POST /api/brief` 在周况和长期返回各组每日最后一次有效读数，不插值、不做跨单位计算。自然语言问题目前无法进行任意医疗推理。

## 交互取舍与验证

换日、查看照片、选精力与保存提示使用 120–170 毫秒的轻微反馈，动画不阻塞下一步。用户开启减少动态效果后，仍能读到完整状态。交互参考 [Apple 反馈动效](https://developer.apple.com/design/human-interface-guidelines/motion)、[W3C 减少动态效果](https://www.w3.org/WAI/WCAG22/Techniques/css/C39) 和 [键盘焦点可见性](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)。

- **已用模拟环境核对**　不同尺寸页面、两种语言、原图、暂存后刷新、修正、确认、丢弃、回访无评价、快速查询和跨日期定位，以及周况和 90 天读数。触屏模拟采用文件选择器输入已知样图。
- **待真机验证**　眼镜上的拍摄、确认、语音、锁屏传输、耗电和断网恢复。下一次只接通单张图片到确认回执，记录每次取出手机的原因。在至少 40 次预设清晰场景中，以 36 次不取手机为试点目标。该目标尚未实测。
- **上线前**　手机访问仍需正式部署或配对通道。当前仅电脑本机可用，三个数据库为功能隔离，不能替代身份认证和存储加密。正式发布前还需核对产品名和医疗表述。

## 资产记录

主角使用内置 imagegen 在原插画上去掉眼镜，资源为 [pip-stroll.png](static/pip-stroll.png)。回访时的小头像为项目内 [pip.svg](static/pip.svg)，页头沿用叶芽标志。原图仍保留。

<details><summary>本次插画编辑提示词</summary>

Edit target: the attached original transparent 2:1 horizontal cartoon illustration for a consumer health companion named Pip. Make ONE local change only: remove the entire black circular eyeglasses from the yellow-green pear character's face, including rims, bridge and temples. Reconstruct a smooth plain yellow-green face, keeping the two simple dark vertical oval eyes with no outlines around them, blush circles and smiling mouth in precisely the same places, same small friendly scale. Pip has NO eyewear and NO accessories on the face. Keep the character, top leaf and stem, white shoes, orange satchel, the little orange dachshund, leash, distant hills and trees, sun, two birds, foreground meadow with flowers and winding path just like the original. Retain the original flat contemporary illustration quality, line thickness, clean simple colors, friendly minimal shapes and full wide landscape composition. Transparent open sky and transparent outside of the meadow, with a clean alpha edge as in the original. Fill the 2:1 canvas to the sides leaving the full leaf and grass visibly inside picture. No new objects, no labels, no text, no symbols, no lettering, no glasses, no background rectangle, no glow or drop shadow.

</details>
