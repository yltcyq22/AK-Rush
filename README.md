# AK Rush

当前版本的手感更接近《无畏契约》。这是一个以瞄准和急停训练为核心的项目。

[下载版本](https://github.com/yltcyq22/AK-Rush/releases) · [版本与时间索引](versions/README.md)

本项目自有代码（包括 source 和 versions）采用 [PolyForm Noncommercial License 1.0.0](LICENSE.md)，禁止商用。Copyright (c) 2026 yltcyq22。第三方组件遵循各自许可，详见 [Third-party.txt](Third-party.txt) 和各归档内的说明。

[English](#english)

## 中文完整说明

# AK RUSH · 01 号仓库 · 10.26.2 版

主界面顶部切换「对枪训练」「专项训练」「背闪训练」和「点球训练」。常规对枪可选 3、4 或 5 名机器人，默认 5 名。敌人使用 AK。主武器可选 AK-47 或 AWP，副武器固定为沙鹰。难度有热身、标准、挑战三档。暂停时改选其中一项将开启新回合。最快清场时间按武器、人数、难度、打法和仅爆头开关分别保存。

## 10.26.2 训练计时、死亡重练和复盘修复

- 常规计划和智能训练的倒计时统一显示分、秒。准备和暂停仍不扣时。计划最后一局阵亡后可按 K 回放，暂停再继续会回到原来的回放位置。退出回放后按 T 返回自由训练。
- 切割枪线要清掉两人才算成功。只完成单独首杀时，死亡复盘会提示第二人未清。首杀没有隔开和双线暴露超过 60 ms 各有对应的改进建议。
- 错题本按 B 重练死亡片段或预瞄本侧后，Enter 或自动切题仍按原来的间隔排题。B 重练不计入两局间隔、不写入战绩，按 Y 可以直接重练完整题目。
- B 重练沿用当前生效的无限子弹和后坐力设置。原设置不变时仍恢复当时的弹量和武器计时。切到新的无限训练再手动开局，累计击杀、开火等数据从零开始。

## 10.26.1 错题复习、训练判定与输入修复

- 错题本切换到下一题时清除上题的死亡快照，避免准备阶段按 B 把上题的人机带入新模式。完成最后一题后按 Enter 重练，如果再次失误，该题重新进入复习队列。自定义布点题的间隔练习改用架点，避免连续重出完全相同的站位。
- 切割枪线按头部中心和两侧判断第二条枪线是否能看到你。累计暴露恰好 60 ms 可以通过，超过 60 ms 判失败。仍要先单独击杀一人并清完两人。跟进补枪会立刻提示过早出角，未跟进的击杀不计作有效补枪。
- 每日挑战和训练计划会在获得输入控制后开始。网页端鼠标锁定失败后，可重试、选窗口试玩或取消。取消后普通训练仍按主菜单设置开始。
- 智能训练显示的优先项目和实际课程使用同一份去重结果，指定方向的急停会显示左拉或右拉。最后一个专项结束时显示计划完成。
- 极限生存单列场均击杀。汇总胜率排除生存局，对已有档案同样生效。敌人补位时保持名称，死亡回放跨越重生时不再插值穿过地图。补枪时蓝方队友不会影响安全掩体点的判定。

## 10.26 智能训练、战术专项和挑战中心

### 智能训练

打开「训练计划 → 智能训练」，选 5、15 或 30 分钟。分别分成 2/2/1、8/4/3、15/9/6 分钟三段。只计实练时间，当前回合结束再换项，暂停不扣时间。常规计划仍保留。

智能训练在本机使用最近 40 局有记录的战斗样本。每项至少观察三次，再按未成功次数除以尝试次数加三的结果排序，减少小样本的影响。面板显示各项成功次数与尝试次数。左右横拉不足会指定急停方向，近远首发不足安排相应距离的布点训练。其他项目包括初见头线、甩枪、补枪、切割、架点、预瞄走位、背闪及转火等。选出至多三个不同项目，其余时长由基础项目补齐。没有明确弱项时先做急停、预瞄、对枪，训练完再打开查看。新指标从本版开始采集。

### 对枪与专项

- **残血残局**。27–40 HP，随机 1–3 名敌人。敌方 AK 身体命中在 15 米内扣 25，屋内更远扣 20。可以扛一次直接身体命中，第二次会阵亡，爆头 87。AK 起始 4–14 发，AWP 1–4 发，主武器一份备用弹匣，沙鹰 7 发。该玩法暂时关闭无限子弹与仅爆头，退出后沿用原设置。
- **极限生存**。三个对手持续补位。击杀回 12 HP，上限 100。有限弹药时每三杀补一份主武器备用弹匣，上限三份。每十杀提升一阶，优先提升对手档位，逐阶缩短首次反应时间。击杀后约 650 ms 在 7 米外重新选点，优先有遮挡的位置，阵亡结算。
- **切割枪线**。利用角箱先把一条线隔开。首杀时只露给一名对手，累计双线暴露不超过 60 ms，再击杀第二人。与手撕双架分别计分。
- **跟进补枪**。蓝方 ACE 先出角。等他接敌后再跟进，提前单拉不计通过。队友 50 HP，会用 AK 掩护，最后一击由玩家完成。结算显示接敌间隔与跟进距离，若队友倒地，记录倒地至击杀的用时。
- **听声辨位**。建议使用立体声耳机。听对手从左侧或右侧跑动，预判他会直接拉出、急停再拉、静步出角还是假回头。出角时记录是否预架了正确的一侧。按 Y 可以重复同一局。

### 挑战中心

- **每日挑战**。每天 UTC 零点更新布局，标准难度，每侧五人，AK 开局。按往返预瞄通关用时比较，保留当日本机最快时间。
- **挑战码**。复制今日或最近一次支持的对局码，另一位玩家用相同版本粘贴后开始。编码包含种子、规则和布点。玩家行动会影响敌人后续反应。点球、连续回拉、站桩、无限闯关和死亡片段重练不生成对局码。
- **错题本**。保留最近 40 道未通过的不同题目，极限生存不作为失败题。可逐题或连续复习。复习时失败的题目间隔两局再出现，没有其他题目时用新场景间隔。通过后移出。间隔局不新增错题。
- **自定义布点**。点仓库空地添加 1–5 人，点编号选中再改朝向、姿态与出场延迟（0–10 秒），也能移除。蓝色 P 是玩家起点，红方离起点至少 3 米。玩家占住出场点时先让开。可直接试打或复制布点码。
- 历史、错题、成绩与训练建议保存在本机该应用或浏览器的存储中。不同端不会自动同步，没有联网排行榜。浏览器限制剪贴板时，选中挑战码后按 ⌘C 或 Ctrl+C。

### 复盘与档案

- 「档案」选择预瞄或全部训练，查看初见时准星相对头线的七档高度热力图，中心带为 ±10 cm。近点为小于 15 米，远点为 15 米及以上。
- 水平甩枪按初见至第一枪的实际转向与目标方位估算，排除明显预开枪和极小转向。甩过头线记过瞄，尚未到位记欠瞄，水平误差 14 cm 以内记到位。甩狙使用首次甩动和枪响时的目标角度。分析用于训练参考。
- 阵亡后按 K 播放最近约两秒，空格暂停，J 切视角。暂停左侧小地图显示蓝色走位轨迹、青色反向急停点、黄色开火点和红色敌方枪线，拖动时间轴查看不同时间点。原始走位轨迹只留在当前回放内。

## 10.25.1 专项训练修复

- 手撕双架中，同一发子弹穿透并击杀两人记为一枪双杀。两次击杀都保留，这发子弹不参与转火耗时和转火首枪命中率统计。训练档案单独统计从本版开始的一枪双杀占比，既有汇总不重算。
- 防补枪中，头部中心与两侧均离开第二人预计枪线并持续 40 ms，才记为已回掩体。再次露头会打断未完成的计时。达标后提示再次出角，接敌后隐藏回掩体提示。
- 回放覆盖到第二人尚未出场的片段时，暂用玩家视角。第二人出场后恢复选中的视角。拖动回放和 J 切换同样遵守该规则。新专项的暂停小地图会显示当时在场且存活的敌人。
- 架点中，鼠标转向与击杀落在同一物理步时也保留初见预留距离。对手尚未露面时的开枪归为预开枪。三个专项逐点核对头部中心及两侧的遮挡和视角范围，包括 AWP 瞄准镜边缘。

## 10.25 架点、防补枪和手撕双架

在「专项训练」中选择项目。三个项目都支持三档难度、AK-47 和 AWP、仅爆头、快速循环或同组循环。按 Y 重练同一布局，T 换边换组，H 暂停或恢复自动切局。阵亡后按 K 回放，J 切换双方视角。三项各有独立的本地训练记录。

- 手撕双架。站在己方角箱后，根据提示用 A 或 D 向内侧横拉。内外两名敌人开局就已架枪，各自发现你、瞄准并开火。两人的远近会换，先打谁都可以。结算看首发、两条视线同时无遮挡的时长，以及首杀到下一次命中另一人的时间。
- 防补枪。先击杀第一人，回掩体再接第二人。第二人在首杀后随机等待 140 至 690 ms，再从远端箱后横拉。回掩体要求第二人发现你之前，离开其最终枪线至少 40 ms。
- 架点。面对远端箱边，等待小拉、大拉、蹲拉或骗枪。结算显示初见预留距离和首发偏差，正预留表示准星位于出箱方向。根据对手横拉方向和开火时准星相对头部的位置给出调整建议。

常规对枪和预瞄通关时也会显示最后一名对手本次接敌的视野时间差。三个新专项的视野时间差按本地模拟中的首见时刻计算，检查视角、开镜范围和掩体对头部中心与两侧的遮挡。未互相看见时不计算差值。战绩中「平均视野落后」只取落后的时长，先看见或同时看见记为 0。视野计时不含人机开枪前的反应延迟，也不代表屏幕显示或网络延迟。

## 10.24.3 长局性能、输入与预瞄复盘

- Mac 与网页的击杀提示最多保留最近 5 条。Mac 会移除已淡出的提示，精简界面下两端跳过提示创建。累计击杀和战绩独立保存。
- 修复 Mac 左右 Ctrl 或 Shift 交错松开后仍蹲着或慢走的问题。按下 Command 使用快捷键时会释放游戏中的方向键、C 和 Tab，松开快捷键后重新按方向键即可继续移动。
- 浏览器原始鼠标输入中，反向移动合并为零后，接着到来的普通鼠标移动仍然有效。焦点在人数选择框时按 Enter 只操作选项。
- 预瞄训练将跳起暴露及空中开火单独记入复盘与训练建议。跳起未受伤、落地精度恢复后才发生的对枪阵亡不再归咎于上一次跳跃。旧战绩保持原样。
- 角色移动先筛选附近掩体，再按原有顺序做碰撞判定。保留 1000 Hz 物理更新和原有的急停、空中加速、伤害与弹道。

## 10.24.2 定位修复与性能优化

- 定位训练中按 P 暂停后，可以调整同屏人数再继续。保留本局计时、击杀、命中率和留下的目标位置。人数在恢复时一次生效。倒计时中调整人数也会保留倒计时进度。
- 命中背墙的 − / + 方格后，AK 的下一枪仍可计为首发，AWP 在只剩一发时也能保留开镜。调人数不会消耗弹药或改变下一枪的散布序列。打偏仍按普通射击处理。
- 站桩目标共用静止姿势，受击时单独更新头部动作。补位时复用每个活靶相对玩家的方位和视角宽度。预瞄训练跳过固定守卫相互之间的推挤检查，保留玩家与守卫的碰撞。物理步长仍为 1 毫秒。

## 10.24.1 全难度随机预瞄与靶场人数控制

- 「专项训练 → 预瞄」的热身、标准、挑战都在本侧安全可站立的地面随机布防。难度继续影响守卫反应和枪法。每侧可选 4、5 或 6 名守卫。保留两侧出生保护，已清过的路不补人。B 重练阵亡一侧，Y 重练当前布局，T 换一组。选择同组循环会复用本组站位。
- 「专项训练 → 定位」的同屏目标可调至 1–10 人。菜单里可直接选人数，或转身射击出生点背墙的两个方格。左边的 − 减一人，右边的 + 加一人。上方每格蓝灯代表一人。按住开火命中方格后，要松开再按才会继续调节。
- 命中方格保留本轮进度，不扣弹药，不计入开枪数和命中率。仅爆头模式也能调。有限目标接近完成时，实际存活人数最多等于待完成的击杀数。暂停继续、下一局和同组重练沿用最近选择的人数。

## 10.24 站桩定位与随机预瞄（历史版本）

### 专项训练 → 定位

在 01 号仓库的开阔靶场练习从一个头位快速移到下一个头位。红方站定、不还击，沿用对枪的人物受击区域、枪械手感与伤害。主武器可选 AK-47 或 AWP，按 2 切沙鹰。在设置里勾选「仅爆头」可专项练头线。

- 默认 5 人无限练习，也可选 1 人或 3 人。击杀后约 0.15 秒随机补人，避开刚才的准星方向与现有目标，其他人保持原位。选 1 人练单次定位，多人练连续转移。
- 玩家可以在蓝线内小范围移动、急停或蹲下。以出生点为圆心，地面弧线依次标出 10、15、20 和 25 米。
- 无限模式按 Enter 结算，再按 Enter 开新局。30 杀或 100 杀模式会在最后一组逐渐减少剩余目标，达标自动结算。可以选快速循环或同组循环。Y 重练本组，T 换组。重练保留初始站位，后续补位也会参考击杀顺序和玩家位置。
- 按 Tab 查看统计。定位档案单独记录命中率、首发命中率、爆头率与每分钟击杀。没有开枪的回合不写入档案，定位数据不影响对枪胜率或训练建议。

### 专项训练 → 预瞄 → 挑战

- 去程、回程分别在本侧可站立的地面连续随机选点。路中、箱边、缝内、角箱正面、侧面与后通道都有机会刷人。每侧人数仍可选 4、5 或 6。热身和标准继续按区域分配守卫。
- 出生点与换边入口保持掩护。守卫距本侧起点至少 7 米，相互至少间隔 1.85 米。排除会卡进掩体、出现在出生点身后、直架出生区或本侧无法射及的位置。两侧开局时一次布置完毕，已清过的路线不会补人。
- 死亡复盘和回放照常。按 B 重练刚才那侧，Y 重练整趟，T 换组。菜单图仅演示布点范围。

## 10.23.3 鼠标响应与渲染优化

- 训练时按 P，暂停标题旁显示上次使用的输入方式。点击可直接查看原始输入开关，改动在继续训练时生效。原始输入仍默认开启。
- Mac 的 Metal 渲染在取得可用帧缓冲后读取最新输入。系统鼠标位移和原始输入都按接收顺序直接进入渲染队列，省去系统输入的 500 Hz 转发定时器。游戏仍保留每次位移的时间和开枪顺序。
- Mac、Windows 和网页共用索引绘制，保留 01 号仓库的贴箱位、队伍颜色和人物动作。点球模式只上传背景、地面和球用到的变换矩阵。纯性能模式也跳过不需要的特效矩阵。

## 10.23.2 浏览器鼠标修复

- 独立 HTML 默认优先请求原始输入。浏览器不接受时，自动尝试锁定鼠标并使用系统输入。两种方式都能连续转身。按 P 暂停，打开设置，在「原始输入」旁看上次实际使用的方式。
- 两种锁定都失败时，页面会停在菜单或暂停界面。点「重新锁定」再次尝试，或选「仅锁定鼠标 · 系统输入」。后者只对本次生效，不修改原始输入偏好。
- 选择「窗口试玩」后，指针受窗口边界限制。移到边缘不会自动转向。按住 G 把指针挪回中间，松开后继续瞄准，AWP 右键仍用于开镜。要重新锁定，按 P 再点继续训练。
- 修正浏览器从高频鼠标事件切换到普通移动事件后视角可能卡住的问题。灵敏度、开镜倍率、急停和弹道保持不变。

## 10.23.1 循环与预瞄修正

- 快速循环的急停和预瞄轮换左右起手。无限预瞄在下一波或阵亡重开时也会换侧。同组循环沿用整趟的原布局。T 换组，Y 重练本组，B 仍可重练阵亡的那一侧。
- 清完本侧会松开射击，换边时保留血量、武器和弹量。回程需要重新按下左键。换弹期间按住左键，没有实际出弹就不会记为移动中开枪。
- 快速循环和同组循环显示下一次自动开始的倒计时。H 停在结算页、K 看回放时，暂停游戏再继续可回到原来的复盘。自动续局期间按住 Tab 可连续查看战绩。
- 无限闯关中途按 T 或 Y，当前挑战从头开始，但本次训练的最高击杀、最高波次和累计击杀保留。重试不会重复计入，回主菜单或更换训练配置会结束本次统计。无限模式不写入常规档案。
- 预瞄复用守卫与玩家之间的视线判定，位置或视线高度改变时重新检测。

## 10.23 循环训练与预瞄布点

在「开始训练」左边选择循环方式。首次打开默认为常规回合。对枪、预瞄、其他专项、背闪和点球分别保存选择。暂停时切换会重新开局。

- 常规回合沿用准备时间和自动下一局设置。训练计划仍按原计划进行。
- 快速循环在每局结束后自动换组。同组循环重复相同开局，适合重练一套站位或一组球。首局按设置倒数，后续自动接续时跳过准备。结算时按 H 暂停或恢复计时，按 Enter 立即继续。T 换组，Y 重练。两种循环都会自动继续，预瞄阵亡仍保留 8 秒复盘。
- 无限闯关适用于对枪和预瞄。每次击杀回复 25 HP，上限 100 HP。清完一波保留血量，下一波从出生点开始，武器与弹药重新配发。对枪清场算一波，预瞄完成两侧往返算一波。按 Tab 查看波次和累计击杀。阵亡后自动从第一波开始，T、Y 和 B 不延续之前的连杀。
- 无限点球适用于静态和急停。正计时，不限时长，Enter 结算，再按 Enter 开始新一局。保留原先的点球判定。两种无限玩法只在本次训练中统计，不写入常规战绩和 30 秒点球纪录。
- 预瞄每侧 4 人分别守箱外贴边、箱缝、路中和远端角箱。5 人增加第二条箱缝，6 人再补路侧或斜箱边。角箱正面、走廊侧与后通道都会出现守卫。每趟左右起手随机，四角轮换使用。
- 双方站位在整趟开始前确定。去程、回程各自的起点身后均不布点。清掉的守卫不会补回，换边只启用事先分配到另一侧的人。旧配置里的「首段全向随机」不再生效。阵亡复盘、K 回放和 B 本侧重练保留。

## 10.22 预瞄自由清点

- 专项训练 → 预瞄。每侧默认 4 名守卫，可选 5 或 6 名。两边的人机在开局同时布好，持 AK 站定架枪。三档难度继续影响反应、瞄准与连射。中路、箱缝与边角都可能有人。去回程出生区都有掩体遮挡。
- 先清本侧，清点顺序自由。守卫可以同时开火，击杀后不会在本侧补人。清完到对面出生区绿圈，再沿后场换边到另一个绿圈。另一侧独立隔离，换边后转身打回来，血量和弹药保留。全程没有强制站停点。
- 阵亡复盘显示击杀者、距离、致命一枪、剩余血量、近两秒内的受击来源数量及当时暴露的枪线。红线指向击杀者，橙线表示其他未被掩体挡住的方向。有瞄准样本时提供偏差和反应反馈。
- K 回放，J 切换视角，B 满血重练本侧且不计入档案，Y 重练整趟相同布点，T 换组。下方旧版的单段刷新、强制路线和单段重练说明仅适用于当时版本。
- 急停点球修正提前点击后已经停稳却仍提示移动的问题。抵达边界时会提示反向移动。密集补球限制随机重试次数，保留原有静态和急停计分规则。

## 10.21 自由移动点球与预瞄出生保护

- **急停点球**　在空白浅色地面用 WASD 自由移动。以中心为起点，左右各 8 米，前后各 2.5 米，也可斜向移动。移动相对于准星朝向，沿用 AK 的加速和摩擦。
- 移动速度超过 AK 的稳定阈值后，松键或反向制动。合成地速回到 73.1 u/s 及以下就能得分，底部显示「可点击」。停稳期间每次单击都有效，瞄偏仍算脱靶。开局站桩、直接撞边停下、移动过快时点球都无效。重新提速后需要再次停稳。静态点球仍可直接单击。
- 已取消急停点球的 100 ms 时限和每次急停只能点一次的限制。档案里的「停稳至首点」只看每次停稳后的第一次有效点击。原有记录和最高分保留，旧版计分规则见下方版本历史。专项训练中的急停首发和急停连射规则不变。
- **预瞄**　去程与回程都从箱后开始。首名 AK 对手与起点中心相距至少 7 米，生成时检查出生区到对手的视线。开启全向随机也要有掩体遮挡。后续路段的对手离进段位置至少 4 米。出箱接敌后仍按热身、标准或挑战难度正常还击，阵亡后再复盘。
- 本版保留 Y 同组重练、T 换组和预瞄 B 单段重练。下方旧版本中的点球时限和出生点说明只适用于对应历史版本。

## 10.20 预瞄实战与阵亡复盘

- 在「专项训练 → 预瞄」选择热身、标准或挑战。每段一名 100 HP 的 AK 人机，使用和对枪相同的反应、瞄准、移动交火、连射与伤害规则。对手在随机点位守角，接敌后会横移并还击。玩家的剩余血量带到下一段。
- 黄圈、站蹲和平滑移动是建议。漏停、跳跃和跑打不会直接扣血或拦截射击。击杀后到达绿圈即可继续，去程四段，在对面出生区换边，再打四段。
- 只在阵亡后复盘本段的走位与交火。有可用样本时显示初见偏差和首枪时机，并给出下一次的调整建议。没有走位记录的阵亡单独归为对枪落败。有限弹药耗尽仍会结束训练，单独记为弹药耗尽。
- K 回看最后约两秒，J 切换视角，B 单练刚才的路段，Y 重走相同的八个点，T 更换路线。下方历史版本中的旧预瞄判负规则仅适用于当时版本。

## 10.19 点球档案与急停反馈

- 从点球菜单打开「训练档案」，默认查看当前玩法、球数和大小，选「全部规格」可跨规格查看。支持 7 天、30 天和全部记录。七天最佳与历史单日最佳分开显示。
- 每轮完成 30 秒且至少点击一次才写入档案。按本地日期保存汇总，记录场均得分、总命中率、每分钟命中数、最高连中和场均脱靶。中途重开和全程无点击不计。旧版最高分继续沿用，旧版未记录的逐日数据不补算。
- 急停点球结算单列过早、过晚、重复点击和未急停次数。一次反向急停中，停稳后 0 至 100 ms 内的首次点击为时机合格，此时瞄偏计脱靶。档案里「停稳至点击」取时机合格样本的平均延迟。点球不会改变对枪胜率、首发命中率或近 20 局弱项推荐。
- 连续急停时，新一轮的减速和可点击提示优先于上一次的失误提示。Mac 原生版刷新纪录后在结算时同步本机设置。

## 10.18.1 点球界面

- 主菜单使用仓库同款立体模型。左右拖动旋转，双击复位，也能切换俯视图。切换急停时，模型会标出横移区。球数和大小随选项更新。
- 点球时左上角显示回合与模式，顶部中央显示准备时间或剩余时间，右上角显示每分钟命中数。左下角显示命中数、点击数和命中率。右下角显示得分与最高分，有历史纪录时蓝条表示当前得分占纪录的比例。
- 急停点球沿用对枪的 A/D 按键和速度条，出现「可点击」时才能得分。可以用设置中的急停提示开关隐藏速度条。极简显示保留倒计时和操作提示。按住 Tab 可看本次训练统计。
- 白底蓝球、30 秒时长、急停判定和计分规则沿用 10.18。

## 10.18 点球训练

主界面选「点球训练」。两种玩法都是白底蓝球，每轮 30 秒，默认同时显示 3 个中球。可选 1、3、5 个球和小、中、大三档。球固定在空间中，点中一个就立即补一个，其他球保持原位。沿用你的灵敏度、原始输入、画面比例与准星。4:3 拉伸下，瞄准区域与球的显示宽度同步校正。

- **静态点球**　位置固定，移动鼠标瞄准，左键单击。按住左键不会连续点击。没有枪械后坐、散布或换弹。
- **急停点球**　用 A 或 D 横移，超过 AK 的移动精度阈值后按反方向键减速。进入停稳区间的 0 至 100 毫秒内，保持低速并点中蓝球才计命中。每次急停只有一次点击机会。站桩、只松键滑停、早按、晚按和未点中都会计入失误。底部会提示急停方向与开火时机，命中后的毫秒数表示停稳到点击的时间。
- **计分**　命中加 100 分，失误扣 25 分，总分最低显示 0 分。命中率按有效命中数除以总点击数计算。每分钟命中数按当前速度折算。结算区分脱靶和急停失误，最高分按玩法、球数和大小在本机分开保存，不影响对枪战绩和弱项推荐。
- **按键**　T 换组，Y 用同一随机种子重练，Tab 看战绩，Esc 暂停。准备时间与自动下一局沿用设置，准备期不计入 30 秒。开启自动下一局时，结算停留 5 秒，可按 H 暂停或继续倒计时。

## 10.17.3 重练、计划与训练统计修复

- 进阶背闪自动换局后，在准备期按 B 会同时恢复上一局的机器人和人数。单闪与双闪互换后也能重练。
- 最后一段计时结束后，可以打完当前回合再看总成绩。此时直接按 T 会返回自由训练，跳过的回合不计胜负。
- B 重练准备期内新切换的武器可以正常完成拔枪，AWP 开镜后照常用 100 ms 恢复精度。未主动切换或开镜时，保留死亡重练起点的武器状态。
- 背闪回正后即使提前锁定对手，仍会在回正满 80 ms 后首次能有效观察目标时评级。若对手已被击杀且没有有效样本，保留击杀和锁定成绩，不补算评级。
- 预瞄耗尽全部弹药时，弱项推荐会单独显示「弹药耗尽」。已完成的路段照常计分。这次修复从新记录开始生效，旧记录没有保留足够的信息来区分路线错误和弹药耗尽。

## 10.17.2 复盘与弱项推荐修正

- 双方各自连续失去视野超过 280 ms 后，再见面会重新计时。死亡回放优先定格在这次交火对击杀者开的第一枪。没有开枪时，定格在本次看见对手的时刻。两者都不可用时定格在阵亡时刻。结算中的「本次可见」表示再次接敌时的回合时间。
- 对枪回放的绿点表示此前实际踩过、在关键时刻能挡住所有在场存活对手直视的位置。计算使用当时的眼位和姿态，不计朝向和穿射，也不保证之后的安全。找不到就不标绿点。
- 弱项推荐按已通过段数和实际尝试段数统计预瞄。例如，清完七段后第八段失误计 7/8，第一段失误计 0/1。选中预瞄时还会显示最常出错的路段和类型。单段重练不计入。旧版整局记录保留，最近 20 局中出现新版预瞄分段记录后只用分段数据评估预瞄。训练档案的整局通关率不变。

## 10.17.1 阵营配色

己方为蓝色，对手为红色。第一人称手套和袖口、人物服装、弹道曳光、击杀栏和位置标记随角色身份配色。回放按 J 换到对手视角时，看到的自己仍是蓝色。绿色表示推进目标或复盘参考位置，黄色表示站停要求或复盘头部框。准星沿用个人设置，低血量仍有警示。

## 10.17 训练计划与关键帧复盘

### 训练计划

主界面场地预览下方按「训练计划」，选时长直接开始。默认安排如下。

| 计划 | 练习顺序与分钟数 |
| --- | --- |
| 5 分钟热身 | 急停 1、转火 1、对枪 3 |
| 15 分钟基础 | 急停 3、预瞄 5、背闪 3、对枪 4 |
| 30 分钟强化 | 急停 4、预瞄 8、连续回拉 3、背闪 4、转火 4、对枪 7 |

- 每一段单独计时。准备、暂停、结算、回放和 B 重练都不计时。时间到后保留当前交火，下一局切换。关闭自动下一局时按 T 继续。最后一局结束后显示局数和胜局数，按 T 回到自由训练。Esc 后选「返回主界面」可提前退出。计划进度不跨启动保留。
- 本地额外保存最近 20 局的动作成功数与尝试数，不记录鼠标轨迹。急停看时机，预瞄看分段通过率，背闪看躲闪，连续回拉看回正，对枪、转火和甩狙看首发命中。单项至少 3 次且有失误才参与推荐。排序用（成功数 + 1）除以（尝试数 + 2），降低小样本影响。开启「优先练弱项」后，得分最低的项目排第一，至少分配 40% 的时间。时长按钮会预览实际顺序。
- 计划中的背闪采用随机出闪。急停采用首发，甩狙固定 AWP。返回主菜单恢复自由训练设置。普通拉枪保留骗枪、二次拉出、宽拉和队友配合，增加在移动中下蹲的出角方式。

### 预瞄和复盘

- 默认去程、回程各自的首个敌人都在该程起点前方，可打开「首段全向随机」恢复原抽点范围。其余路段继续随机。无提示预瞄隐藏地面圈、路线和走法引导，走位判定相同，结算恢复路线图。极简 HUD 独立开关，保留血量、准星、开镜、倒计时、必要训练反馈与结算。
- 预瞄漏停显示圈内最长一次连续站停及距 80 ms 的差值。失误后在结算或回放按 **B**，从进段时的位置、朝向和蹲姿单练同一目标，使用新一轮装备。单段可重复，不计入档案或整趟纪录。**Y** 重走八段，**T** 换路线。
- **K** 进入或退出回放。关键点按本次交火定位，预瞄走位错误定格在判负时刻。默认自动定格。**空格** 播放或暂停，结尾按空格从头再播。**← / →** 逐个切换约 20 ms 间隔的位置采样，按住左键横拖调进度。**J** 切换可用视角，**L** 变速并取消本次自动定格。回放是插值画面，不能精确还原每一帧。
- 暂停时黄框标出可见头部。地图蓝点代表自己，红色代表对手。预瞄绿点是路线目标。对枪绿点是关键时刻能挡住所有在场对手视线的历史位置，仍可能被穿射。
- 背闪保留原有通过条件。回正后 80 ms，连续回拉以出口水平方向和站姿头线为参考，有人时取此后首次无遮挡、余闪未完全盖住视野时的对手眼位。水平和俯仰角偏差合并后，S 不超过 2°，A 不超过 5°，B 不超过 10°，其余为 C。没有有效样本时不评级。
- 档案显示最近七个自然日的表现和当前项目历史单日最佳。预瞄新增左右、高低占比和带方向的平均偏移。旧版没有保存方向的数据不参与方向统计。设置 → 训练配置支持 JSON 迁移，保留本机个人最佳和自选枪声。旧配置没有的三个新开关默认关闭。

## 10.16 往返预瞄与走位复盘

### 怎样跑完一趟

选择「专项训练 → 预瞄」。开局随机选左侧或右侧，从己方出生区出发。每一段只出现一个静止对手，命中一次即可清掉，开启仅爆头时需命中头部。先走位或先清人都可以。完成规定走法、清掉对手、到达绿圈后才进入下一段。地图中线有空气墙。到对面出生区后，沿后场横走到另一侧的绿圈，再转身打回己方。每侧四段，往返共八段。

对手在当段可站立的地面上随机出现，覆盖走廊中央、箱边、缝口和后场。地图碰撞和出生安全距离会排除不合适的点位。小地图用蓝点和短线表示你的位置与朝向，青线是最近的足迹。黄圈要求站停，绿圈指示下一处推进点。中途找不到对手时，完成当前走位后按画面上方的方向提示搜点。

| 路段 | 练习动作 | 目的 |
| --- | --- | --- |
| 出生箱外沿 | 朝走廊站姿平滑横拉，先清箱边，再往前走 | 避免贴着箱子斜冲，来不及处理侧面 |
| 近箱侧口 | 进入黄圈，站姿减速到 32 u/s 以下并保持 80 ms，再站姿出角 | 先处理近角，再打开下一条枪线 |
| 中间横缝 | 在黄圈站停 80 ms，再按住 Ctrl 或 C，蹲稳后穿过中缝 | 再次出角时练习改变头线 |
| 对面出生区 | 站姿平滑推进，遇敌先停稳再开枪 | 减少无目标时在开阔枪线上的停留 |

平滑段允许见人急停。空枪线内低于 32 u/s 持续 320 ms、过早下蹲、漏停、站着穿出中缝、跳过清点区或移动精度尚未恢复就开枪，都会触发训练判负。错误发生时立即阵亡，结算显示所在区、错误动作、地速和下一次的改法。图上带白边的蓝点表示阵亡位置，红点表示目标位置。这些是本仓库的教学规则，其他地图的站蹲决策还要结合对手位置和掩体。

- 按 **K** 查看本段最后约两秒，按 **Y** 从相同一侧、相同八个点重新挑战，按 **T** 重新抽点。按 **H** 暂停或恢复结算倒计时。
- 初见距头记录目标眼位首次进入无遮挡视野时的准星偏差。首枪命中且最大视角修正不超过 0.25° 算直接命中。通关后指出修正幅度最大的一段。档案增加场均清点、走位失误率、漏停及站蹲错误占比、水平和高度偏差。
- 独立压枪训练已移除。旧配置中的该选项对应新版预瞄。普通对枪保留 AK 后坐、弹着点和可关闭的回合复盘。

### 背闪、对手和回放

- **背闪训练 → 连续回拉** 每组五闪，不出人。首次出闪仍可选进走廊或开局随机。出闪后转开至少 70°，爆闪后 1.2 秒内将视线拉回爆点方向左右 20°、俯仰约 20° 以内。挡闪、提前背身和回正超时分开显示。Y 保持原来的出口顺序。
- **进阶背闪** 与连续回拉互斥。假闪出现至对手拉出前，视线与爆点的夹角比出闪时增加至少 35° 计为受骗。档案按实际出现的假闪次数计算受骗率。真闪记录转开 5° 的反应时间、超出 90° 的角度以及左右半区的表现。
- **正常拉枪** 对手记住本回合近期看见过的重复出角位置。看到 AWP 开火时可能短距离前压。生命值不高于 40 且附近有能挡视线的掩体时，可以撤回掩体。主动前压、原地架点沿用原打法。
- **死亡回放** 结算按 K 进入或退出，J 切换本人和对手视角，L 在 0.5 倍和 0.25 倍之间切换。普通阵亡可按 B 返回死亡前重练。走位判负可按 Y 重走原路线。回放仅在内存中保留最近约 2 秒，每 20 ms 采样并插值，不含原声和逐帧特效。双方首次发现的时间差按游戏内可见与人机感知判定计算。
- **实战监控** 开启帧时间图后可查看 GPU 执行耗时。Mac 读取最近完成的 Metal 命令，WebGL 在支持计时扩展时异步采样。无法获取可靠数据时显示「GPU —」。此数据只代表图形命令耗时，不代表输入到显示的总延迟。

## 历史版本记录

以下条目描述各版本发布时的功能。当前教学项目和操作以 10.17 和 10.16 说明为准。

## 10.15.1 判定与计时修复

- **AWP 急停**　开镜、切倍与退镜继续跟踪同一次急停。开镜后速度门槛由 68 降到 34 单位每秒，若仍在移动，重新判断停稳时刻。开枪后的自动退镜不会改写上一枪的判定。开镜恢复仍为 100 毫秒。
- **横拉专项**　首发和连射都要求用 A 或 D 横移，再用反方向键制动。W/S 前后急停不再计入专项成绩。普通对枪的移动方式保持不变。
- **转火**　按照这局实际开过火的枪分为 AK-47、AWP、沙鹰和混用。切枪但没开火不改变分类。每类按难度和仅爆头选项独立记录最佳成绩。主菜单列出已有成绩，档案可按用枪筛选。「转火」总计包含旧版历史。旧版没有记录实际开火武器，原始纪录保留，分枪最佳从本版开始。
- **甩狙回拉**　按收到的鼠标位移事件分析，保留两次绘图采样之间的转折。同一物理步内的多次移动也能识别。仍忽略小于 0.25° 的抖动，复盘图最多保留 192 个点。
- **甩狙入镜**　总成绩继续从目标出场计时。额外记录从出场到首次入镜、从入镜到首个开镜射击的用时。入镜以目标眼位进入当前镜内圆形视野且无遮挡为准。没有入镜的盲狙不计入这些平均值。
- **双闪**　两个出口分别显示背闪结果和击杀或阵亡情况，回正和锁定用时按出口顺序列出。若第一个出口就阵亡，第二个出口显示未开始。
- **有限弹药**　急停连射用完 120 发会结算，最后一枪满足条件仍算成功。其他专项在可用枪械都没子弹时也能结束。按 Y 同点重练，按 T 重新开局，无限子弹默认仍开启。
- **首枪反应**　看到对手之前已按住开火的首次交火单独记为预开枪。首次可见和按下开火发生在同一毫秒时单列为同刻开火。两者都不参与平均反应时间。旧档案缺少逐次按键时间，无法回溯拆分，首枪反应均值仅统计新版可区分的样本。

## 10.15 更新

- 主菜单改用浅色布局。左侧选武器、人数和难度，右侧预览 01 号仓库。红色表示对手或专项目标，蓝色表示自己，背闪模式下橙色标记表示出闪位置。示意图随项目、人数和半区变化，不显示下一局的实际随机出生点或路线。
- 在场地预览上横向拖动可旋转模型，双击恢复初始视角。下方两个图标切换立体与俯视。小窗口优先显示训练选项。
- 用 Tab 聚焦一组按钮后，可以按左右方向键切换选项，Home 和 End 分别选第一项和最后一项。菜单中的滑动、按压和视角切换会跟随系统的「减少动态效果」偏好。
- 「训练设置」增加分组和搜索。试试「鼠标」「准星」「帧时间」。按 Esc 先清空搜索，再按一次关闭面板。
- 初始预热结束后，主菜单停止持续绘制被遮挡的 3D 场景。场地预览只在内容、视角或尺寸发生变化时重绘。实战 HUD、武器参数、移动、机器人逻辑和地图碰撞保持不变。

## 10.14 更新

### 快速开始

- 打开「专项训练 → 急停」，可以切换「急停连射」。打开「背闪训练」，可以切换「进阶背闪」。这两个选项默认关闭，小窗口下也能从设置切换。
- 在「设置 → 回合准备时间」选择 0、1、2 或 3 秒。默认 3 秒。选 0 秒会立即开打，自动开下一局时没有额外的准备期，想重练上局可在结算时按 H 暂停倒计时。
- 右上角的「档案」按训练项目和本机日期汇总已完成的回合。近 7 天和近 30 天均包含今天，分别与此前等长时段对照。比率差值用百分点表示。「全部」显示累计成绩，训练量图最多画最近 30 个有记录的训练日。
- 档案从这个版本开始积累，保存在当前应用或浏览器的本地存储里。设备和不同运行环境之间不自动同步。档案只存每日合计，不存鼠标轨迹。死亡重练和压枪专项不写入档案。
- 地图、移动速度、枪声、默认 0.50 倍 AK 后坐力和 AWP 的 100 毫秒开镜恢复保持原样。压枪专项、评分、弹道和原有压枪复盘保持不变。

### 急停、转火与甩狙

- 急停按横拉方向分别统计。单次横移达到 1 米归为大身位，方向交替且两次反向减速间隔不超过 550 毫秒时也计入连续 AD。档案中可查看开火早晚分布，停稳后的 0 至 100 毫秒为训练窗口。
- 用不含随机散布的枪口指向检查瞄点。掩体会挡住这条检查射线，开启仅爆头时只认头部。可分别看到停稳但瞄偏、瞄准但时机不对、停稳瞄准仍未中。实际命中和伤害仍按真实射击结果结算。
- 急停连射固定使用 AK。反向急停后在训练窗口内打出首发，连续最多 6 发，至少命中 3 发。相邻两枪间隔不得超过 130 毫秒。移动过快、落地恢复期间的命中不计入合格命中。未完成时重新横拉。
- 转火从 4 个基础位置的 24 种顺序里随机选择，横向最多偏移 21 厘米，纵向最多偏移 26 厘米。击中后，热身、标准、挑战分别间隔 85、60、35 毫秒出下一个目标。按 Y 可按原顺序重练。
- 甩狙从目标出现开始计时，准备时间和随机等待不计入。对手横拉中会随机刹停或反向。击杀时按开镜和盲狙分别记最佳，转火与甩狙均启用新纪录栏，不和旧规则的成绩混排。
- 甩狙结算显示出现至首枪、首次命中、开镜至开火的用时。黄线是目标轨迹，青线是鼠标轨迹，图中保留最后一枪前最多 192 个采样点。横向过甩按首次明显反向前超过移动目标的最大角度计算，回拉忽略小于 0.25° 的抖动。

### 背闪与对枪

- 经典背闪仍为一次真闪和一名对手。进阶模式随机出现真闪、假闪、直接干拉、延迟拉出或两个不同出口连续出闪。先击杀第一名才会出现第二名。真闪须完成主动背闪并击杀，假闪和干拉只需击杀。进阶模式单独统计，不参与经典最快纪录。
- 回正从成功背闪的爆闪时刻开始，视线回到爆点方向左右 20° 内、俯仰接近水平时结束。锁定从掩体不再挡住敌人开始，到瞄准对方上身附近为止。两者独立计时。档案还统计背闪角度、余闪时间和爆闪至击杀用时。
- 正常拉枪的机器人会沿最后看见的位置和高度短暂预瞄。可能在小身位试探后退回再大拉，也可能与另一名已经交火的队友从两侧同时横拉。待命增援仍要满足原来的触发条件。
- 死亡复盘只把一枪计入一个对手的首枪反应。优先使用实际击中目标，未命中时只考虑准星附近的可见对手。穿射造成的多目标伤害照常计算。

### 帧时间与输入

- 「帧时间图」每 30 帧显示一次物理、AI、渲染和输入处理的平均 CPU 用时，单位为毫秒。输入处理中补算的模拟时间单独归入物理和 AI。渲染项统计游戏侧生成或提交绘制指令的时间，不含 GPU 执行和屏幕显示耗时。
- 「输入耗时」保留平均等待与提交用时，并列出最近最多 256 个有效帧样本的 P95 和 P99。每帧取最后一次有效鼠标移动。样本不足 20 或 100 个时，相应分位显示横线。这些数据不能代表鼠标到屏幕的完整延迟。
- Mac 版用可复用的输入缓冲区，每批最多传递 256 条移动事件。逐条保留时间戳与方向，先处理点击或切枪之前的移动，避免同帧回拉改写开火方向。

## 10.13 更新

### 专项训练

顶部点「专项训练」后选择项目。目标不还击，准备时间仍为 3 秒。切回对枪训练时恢复原来选的主武器和人数。

| 项目 | 练法 | 完成条件 |
| --- | --- | --- |
| 急停 | 从箱边横拉，按相反方向刹停 | 回到精度地速后 0 到 100 毫秒内首发命中。提前、超时或没命中时重新横拉 |
| 压枪 | 固定相距约 21.95 米，锁定 AK，可蹲下 | 共打 30 发。整组共用一个原点，复盘显示三组十发的平均指向偏差和命中数。此项不计最快清场 |
| 转火 | 四个位置依次出人，每次一个目标 | 命中四个目标。热身、标准、挑战的出人间隔分别是 180、105、60 毫秒 |
| 甩狙 | 固定 AWP，对手随机延迟、变速横拉，按右键或 V 开镜 | 击杀横拉目标。按 Y 可以重练同一开局 |

### 对枪与死亡复盘

- 正常拉枪加入小身位骗枪、大身位横拉和急停反打，减少直接前压。失去视野后短暂架住最后看见的位置。附近队友可能在约 240 至 620 毫秒后补枪，未触发的增援继续等待。
- 死亡结算显示击杀者、距离、对其造成的伤害、最近一次接触的可见时刻和首发反应。可见时刻按回合开始后的时间、掩体、镜头范围和强闪遮挡计算。它表示目标能进入画面，并不测量眼睛看向哪里。
- 「首发距头」记录扣扳机当时准星相对头部中心的水平和垂直距离，单位为厘米。它不含本发随机散布。能测得急停时刻时也会显示开火早晚。下方给出移动开火、预瞄偏低等提示。没有视野或没有开火时不推测准星偏差。
- 落败结算或自动进入下一回合的准备期内按 B，回到上次死亡前约两秒，原局不足两秒时从开局重练。每 100 毫秒记录一次局面，只在内存保留近期状态。重练保留血量、位置、弹药、后坐力、对手状态和随机序列，重新给 3 秒准备。重练不计战绩和纪录。Y 从原出生点重新开始整局，H 暂停结算倒计时。

### 输入、配置和性能

- 在设置里填鼠标 DPI 和游戏灵敏度，即时换算 eDPI 和腰射转一圈的厘米数。eDPI 等于 DPI 乘灵敏度。厘米数等于 360 × 2.54 ÷ (0.022 × eDPI)。本项不更改鼠标硬件。原始输入默认开启。
- 展开「训练配置」，输入名称保存当前设置。选中已存配置再点「应用」会开始新训练。最多保存 32 套，同名保存会更新。可将当前设置导出为 JSON，导入时同名自动加序号，文件上限 64 KiB。个人最佳和自选枪声不写入配置，导入和应用时保留。
- 「输入耗时」跟踪每帧最后一次有效鼠标移动，显示到处理和到提交的耗时，单位为毫秒。它不包含完整的鼠标硬件和屏幕链路。AWP 以点击前的开镜状态和方向记录首发，同帧后续回拉不会改变这一枪。开镜精度恢复仍为 100 毫秒，AK 默认后坐力仍为 0.50。
- 「帧时间图」显示最近 120 帧，单帧耗时达到 25 毫秒时标记卡顿，保留累计次数和最近三次耗时。0.1% Low 取最近最多 4096 帧中最慢 0.1% 的平均耗时换算帧率，不足 1000 帧先显示横线。切换游戏状态时重新采样。
- Mac 渲染线程等待可用画面缓冲期间，鼠标与键盘事件按时间顺序暂存。拿到缓冲后先读取这些事件再计算这一帧，减少事件等到下一帧才处理的情况。
- 保留 1000 Hz 物理模拟和抗锯齿选项。渲染按视野跳过完全不可见的人物和对应阴影，复用帧时间、对手瞄准和回放缓存。掩体判定、穿射和命中逻辑保持独立。

## 10.12.1 更新

- 主动背闪的成功线由 90° 调至 70°。以起爆时视线和爆点方向的三维夹角为准。转开得越多，闪屏越淡、持续越短，耳鸣声也越轻。
- 按训练场的衰减曲线，正面最长 1.5 秒，70° 时峰值遮挡约 29%，约 126 毫秒内消退。80° 时约 19 毫秒。90° 及以上没有闪屏。暗色闪光使用同一条曲线。
- 成功后结算会显示余闪毫秒数。提前量从最后一次转过 70° 算起，爆前回头过早仍会中闪。躲进箱后或出闪前一直背身不计主动背闪。

## 10.12 更新

### 背闪训练

选左区或右区，点「开始训练」。沿用 1.5 白箱地图的原始尺寸和箱位。中线有空气墙，玩家和机器人都无法越界。只启用所选半区内的出生点，停用会让角色碰撞体跨线的中路点。每局面对一名持 AK 的对手。对手随机从中箱外沿、边箱内侧、边箱靠墙的外侧三个出口之一打出弧线闪，随后从对应的出口拉出。

开局保留 3 秒准备时间。出闪时机有两种选择。

- **进走廊**为默认选项。向外拉进有视野的侧道，随机等待 0.30 至 0.92 秒后出闪。出生在后排时要绕过边箱。只转视角或只切枪不会触发。一旦触发，退回掩体不会重置计时。
- **开局随机**在准备结束后 0.85 至 2.35 秒出闪，即使你没出掩体也会继续。后排出生时要尽快拉出来。

听到出闪声或看到橙色闪球后转开视角，爆闪后立刻转回来击杀。起爆时间 0.5 秒，正面最长致盲 1.5 秒，时序参考 [Riot 5.01 更新说明](https://playvalorant.com/en-us/news/game-updates/valorant-patch-notes-5-01/)。弧线、角度衰减、出人时机和计分规则按本训练场设计。设置中的「暗色闪光」可用深色遮挡代替亮色闪屏，判定和恢复时间相同。

- 爆闪时按视线与爆点方向的夹角判定。近正面中闪时间最长，侧身时效果减弱。从 10.12.1 起，飞行期间曾面向爆点（夹角小于 70°），起爆时夹角至少 70°，且视线无遮挡，计为主动背闪。提前背身和掩体挡闪单独记录。
- 主动背闪并击杀才算赢。只击杀会显示「击杀未背闪」。Tab 查看背闪成功率和背闪击杀数。「仅爆头」对该模式也生效。
- 「提前」是爆闪前最后一次转到安全角度后保持的时间。「回拉」从爆闪计至视线回到人机大致方向，水平偏差小于 20° 且俯仰在水平上下约 20° 内。「击杀」从爆闪计至击杀。最佳成绩只记成功回合，按半区、出闪时机、主武器、难度、仅爆头分别保存。平均击杀用时从爆闪开始，包含只击杀的回合。
- 按 Y 重练相同出生点、出口和延迟，按 T 更换出生点重新抽取出口和延迟。选「进走廊」时，你的移动会影响具体出闪时刻。按 H 可暂停结算倒计时。切回「对枪训练」会恢复选过的人数和机器人打法。

### 对枪与诊断

- 正常拉枪时，人机会随机改变探出距离。落败结算增加对手、距离、你对该对手造成的伤害，以及对手进入视野后你首次开火的间隔。没有记录时显示横线。
- AK 连续扫射超过十发时，压枪复盘增加每 10 发的平均偏差，末组按实际发数统计。单独看转火前后两段时，偏差按各段的起点重新计算。
- 「输入耗时」默认关闭。开启后显示每帧最后一条输入到游戏开始处理、到 CPU 提交该帧的两段累计用时，每约 250 毫秒汇总一次。浏览器从事件时间戳起算，Mac 原生版从本地输入进入渲染队列起算。数据不含完整设备链路、GPU 排队及屏幕显示时间。

## 10.11.1 更新

F 键留空。单按、长按或按住 Ctrl 蹲下时再按 F，均不会切换全屏或触发检视。要切换全屏，在主菜单或暂停界面点击右上角的全屏按钮。Mac 上仍可使用系统快捷键 Control + Command + F。

## 10.11 更新

- 新增「原始输入」开关，默认开启。暂停后进入设置，可以查看上次训练实际采用的输入方式。
- 右后角与右侧前排换用已有的隐蔽增援点，保留原箱位、两侧守卫与 3 秒准备时间。
- 连续点射或扫射中出现新的急停，首个停稳开火事件也会提示。AK 后坐力默认仍为 0.50，反向急停不会重置弹序。
- 选「中心等速」后，AWP 过渡期间按当前视野计算准星附近的位移，开镜恢复仍为 100 毫秒。弹量下方有一条青色拉栓进度线，拉栓完成后消失。
- 旋转跳支持分段提示，AK 支持按转火位置分段复盘。T 切换出生点，Y 保留相同开局。
- 滚轮下跳支持锁定鼠标后按 Ctrl 蹲跳。未实际按下 Ctrl 的浏览器缩放手势不会触发跳跃。
- 开启仅爆头并关闭无限子弹时，主副武器都没有子弹和备弹后结算「弹药耗尽」。最后一枪清场仍计为胜利。其他模式保留匕首。
- 固定 1000 Hz 物理步长。仅复用输入完全一致的复杂箱角碰撞结果，视线与寻路会先排除不相交的掩体。保留抗锯齿选项。

## 运行

在 Windows 上完整解压对应架构的压缩包，再双击 `AK Rush.exe`。Intel 和 AMD 电脑用 x64，Windows on Arm 用 ARM64。程序内含运行环境，未做商业数字签名。Apple 芯片 Mac 可直接打开 `AK Rush.app`。桌面浏览器可以打开独立的 `AK Rush.html`。三个版本均可离线使用。桌面版默认帧率上限为 360，实际帧率受设备、系统和驱动影响。

点击「开始训练」。默认准备 3 秒，准备期间可以转视角、切枪、开镜。倒计时结束后双方才能移动和开火。清掉全部机器人或玩家阵亡后结算。在设置里可以关闭自动进入下一局。

## 原始输入

在「设置 → 鼠标灵敏度」下方可以切换「原始输入」。旧配置没有这一项时默认开启。手动关闭后会记住选择，恢复默认设置后重新开启。开始或继续训练时生效，不影响灵敏度数值、开镜倍率、准星大小或开火按键。

- **开启**　优先读取未经系统指针加速的鼠标位移。进入训练后，按 P 暂停并打开设置，绿色文字表示上次训练使用了原始输入。
- **关闭**　使用系统提供的鼠标位移。只在游戏内切换，不更改系统鼠标设置。
- **黄色提示**　可用的原始输入设备或浏览器支持不足时，游戏会改用系统输入或标明浏览器没有确认。开关仍保留个人偏好，下次开始训练会再尝试。

Mac 原生版用 [Apple 的 GCMouseInput](https://developer.apple.com/documentation/gamecontroller/gcmouseinput) 读取鼠标位移，切换设备时会清空待处理的旧位移。插着外接鼠标时若要使用触控板，可以手动关闭。Windows 和浏览器版使用 [Pointer Lock 的 unadjustedMovement 选项](https://www.w3.org/TR/pointerlock-2/)。网页预览若无法锁定鼠标，建议直接用 Mac 或 Windows 版，或用 Chrome 打开独立的离线 HTML。

## 武器

| 武器 | 弹匣 | 操作和直击伤害 |
| --- | --- | --- |
| AK-47 | 30 发 | 按住左键扫射，打身体 27，头部 108 |
| AWP | 10 发 | 单击发射。右键或 V 在第一档、第二档和腰射间循环。躯干一枪击杀，腿部 85 |
| 沙鹰 | 7 发 | 单击发射，头部 154。胸部距离小于 18 米时 51，其余距离 44。腹部 60，腿部 37 |
| 匕首 | — | 按住左键挥刀，近距离每次 40 |

默认开启「设置 → 无限子弹」。开枪不扣弹，右下角的 ∞ 表示不用换弹。AK 连射超过 30 发会延续后段的横向后坐力。射速、散布、急停恢复和 AWP 拉栓时间照常计算。机器人仍会换弹。关闭后主副武器各有 3 个备用弹匣，切枪会打断换弹并保留弹量。

按住 Ctrl 蹲下时，左键开火，右键只切换 AWP 倍率。AWP 两档瞄准镜的横竖实线都在正中心交叉。开镜、切换倍率及自动回镜均在 100 毫秒后消除开镜散布。移动、空中、落地恢复和开镜恢复都会让十字线变软。站稳时最精准，射击后拉栓约 1.46 秒，尚有弹药时自动恢复原来的倍率。切换武器会退出瞄准镜。各项数值为本训练场设定。

## 旋转跳

1. 找一条空侧道，按住 W 助跑，按空格起跳后松开 W。
2. 向右拐时按住 D，鼠标平滑右转。向左用 A 配合左转。可以在半空换边转出 S 形。只转视角会保留原来的飞行方向。
3. 观察速度条上方的「右旋」或「左旋」。角度来自实际移动方向，速度差以起跳为基准。明显换向后显示最近两段转角，细微抖动不会另起一段。转向超过约 10° 时显示，落地后保留 0.68 秒。设置中可单独关闭旋转跳提示，也可开启「滚轮下跳」。滚轮只在地面触发，默认关闭。

训练场每毫秒计算一次移动。侧向加速只限制沿按键方向的速度分量，保留垂直于该方向的速度。空中加速系数取 12，分量上限为 30 u/s，重力为 800 u/s²，起跳速度约 302 u/s。落地后超出跑速的部分靠摩擦减速。为避免连续起跳无限叠速，本训练场将再次起跳时的水平速度限制在当前武器跑速的 110%。参数参考 [CS2 控制台变量](https://github.com/SteamTracking/GameTracking-CS2/blob/master/DumpSource2/convars.txt#L9982-L9985)，方向投影参考 [Valve 公开的 Source 移动代码](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/shared/gamemovement.cpp#L1585-L1620)。

## AWP 甩狙

「设置 → AWP 开镜灵敏度」可分别调整一档和二档的倍率，范围为 0.01 至 3.00。默认两档均为 1.000，保留原有灵敏度。点「中心等速」切换到约 0.819 和 0.787，让准心附近的小幅移动接近腰射时的屏幕位移。大角度甩枪仍会受到视野变化的影响。

开镜、换倍率和射击后退镜时，灵敏度随视野连续变化。射击按左键按下时的方向判定，随后的回拉只影响下一次瞄准。镜内十字与散布前的射线对齐，受击时也保持一致。没有自动吸附。开镜精度恢复仍为 100 毫秒，空中和落地惩罚独立计算。

## 穿射

AK、沙鹰和 AWP 能穿过箱角，也能一枪命中排成一线的多个敌人。开启「命中提示」后，准星下方会短暂显示穿射伤害，击杀栏也会标记穿射。命中多人只计一次命中，击杀单独计算。直击仍用上表的训练伤害。机器人需要先看到你才会开火。

### 数据来源

下表与本地 CS2 1.42.0.1 的武器文件核对过。伤害基数用于计算穿射，距离保留比例按每 500 个游戏单位（12.7 米）计算。[CS2 武器数据](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata)

| 武器 | 穿透力 | 伤害基数 | 每 12.7 米保留 | 有甲伤害比例 | 爆头倍率 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AK-47 | 2.0 | 36 | 98% | 77.5% | 4 |
| 沙鹰 | 2.0 | 53 | 85% | 93.2% | 3.9 |
| AWP | 2.5 | 115 | 99% | 97.5% | 4 |

1.5 白箱的主面是混凝土，包边是金属。按当前模型的射入面与射出面取平均穿透系数。混凝土为 0.5，金属为 0.4，人物为 0.9。斜穿会增加路径长度。场地外壳、正面整箱会挡住子弹，匕首不能穿箱。[CS2 材质数据](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/surfaceproperties_game.txt)

### 计算与限制

每段路程按武器的距离保留比例做指数衰减，穿过每层时扣掉当前伤害的 16%，再扣除 (11.25 ÷ 穿透力 + 厚度² ÷ 24) ÷ 平均穿透系数。厚度沿弹道测量，单位为英寸。通过人物时只累计命中体积内的长度，重叠部分只算一次。最多穿过四层，剩余伤害不足 1 时停止。最后按部位及满甲头盔折算血量伤害，腿部不计护甲。[距离和护甲换算](https://fpstools.net/cs2/weapons/deagle)

穿射损失公式为近似计算，参考[官方旧版穿射说明](https://steamcommunity.com/sharedfiles/filedetails/?id=275573090)和[旧版公开计算模型](https://github.com/rollraw/qo0-csgo/blob/master/base/features/autowall.cpp#L230-L276)。Valve 在 2025 年更新过穿射模拟。现有资料未说明当前引擎的完整计算顺序，本版也未在同一位置用 CS2 客户端逐枪对照。[Valve 更新说明](https://store.steampowered.com/news/posts/?appids=730&enddate=1761258727&feed=steam_community_announcements)

## 枪声与本地音频

在「设置 → 枪声」里分别试听 AWP、AK-47 与沙鹰。三把枪默认使用提供的录音。保留 AK 和 AWP 的立体声、沙鹰的单声道。AK 的回声做了衰减以免扫射时过量叠加。AWP 拉栓声跟随枪机动作，切枪时取消。敌人使用同一套 AK 声音，按方向和距离调整左右声道、音量和高频。

点「导入」选择你有权使用的单发 WAV、MP3 或其他系统支持的音频。每个文件最多 12 MB。程序在前 15 秒内寻找起音，去除开头静音，最多保留 5 秒，转成单声道并调整音量。自定义 AWP 音频会替代内置拉栓声。点对应的「还原」可恢复该枪的内置声音。导入音频仅保存在当前设备的应用或浏览器存储中。限制本地存储的浏览器可能只保留到页面关闭。

## 场地与机器人

1.5 白箱按本地工坊文件中白箱场地的测量结果重建，三轴统一采用每单位 0.0254 米。外框最宽约 25.60 米、最长约 32.51 米。两侧和底线中段的斜墙向内收，四角留有绕行空间。两组箱子在中场的最近纵向间隔约 2.67 米。

| 掩体 | 宽 × 深 × 高 |
| --- | --- |
| 靠出生点的大箱 | 2.77 × 2.78 × 2.44 米 |
| 靠中场的小箱 | 2.13 × 2.12 × 2.44 米 |
| 两端的边箱 | 2.44 × 2.44 × 2.44 米 |

四组斜箱均保留轻微的位置差异。纵向窄口约 0.38 米，能对枪，人物无法穿过。两排之间有可横穿的通道。边箱距后墙及侧墙均约 2.03 米。

对枪训练首局使用玩家中路点，之后每轮从启用的六个起点中选择。机器人从对面九个有效点位按左、中、右分配，人数少时保留中路和两侧。中路两条出生线相距 21.95 米，后侧两条出生线相距 30.89 米。双方横向有小幅错位，开局需自行瞄准。人物一开始就站在地面。

三人局保留两侧守卫和一名中路机器人。四人局随机加一侧增援，五人局两侧都有增援。增援通常会在你横拉出对应箱边约半秒后露肩。机器人未见玩家时，向前推进的目标速度降至原来的 68%。对枪时以横移和停枪为主，离玩家过近时会尝试拉开距离。其 AK 头部伤害为 87，身体在 15 米内每枪 25，更远时每枪 20。

本训练场使用独立绘制的纯色几何体，根据提供的截图、本地工坊关卡的尺寸、间隔与启用的出生点绘制，屋顶、灯具与墙面细节作了简化。运行无需 Steam 或外置盘。视频参考 [Aim_Rush 录像](https://www.bilibili.com/video/BV1VN4y1876D/)。[工坊原作](https://steamcommunity.com/sharedfiles/filedetails/?id=3105821815) 由 JoeyyBiden$$ 制作。

## 抗锯齿

在「设置 → 渲染分辨率」下方可切换抗锯齿。默认开启 4× MSAA。低分辨率建议先试 720p 和 4×，可减轻箱边、枪口、远处人影和斜线的锯齿。若更看重帧率，可切到 2× 或关闭。硬件无法提供指定采样数时会使用可用档位。选项保存在本机。此开关不改变视角、准星大小、后坐力、命中或移动判定。

## 操作

| 按键 | 操作 |
| --- | --- |
| WASD / Shift / 空格 | 移动、静步、跳跃 |
| Ctrl 或 C | 蹲下。浏览器建议用 C，避免 Ctrl + W 关闭标签 |
| 左键 / 右键或 V | 开火或挥刀 / AWP 切换倍率 |
| 1 / 2 / 3 / Q | 主武器、沙鹰、匕首、上一把 |
| R / T | 换弹（关闭无限子弹时）、换出生点重开 |
| B | 落败结算或下一局自动准备期内，回到死亡前约两秒重练 |
| Y / H | 同点重练、暂停或恢复结算倒计时 |
| ← / → | 结算时翻看各组 AK 弹着点，翻页后自动暂停计时 |
| ↑ 或 ↓ / R | 结算时开启或微调转火分段、还原本页 |
| Tab | 查看战绩 |
| Esc 或 P / Enter | 暂停、开始或继续 |

## 急停和蹲扫

松开 A，短按 D，反向同理。速度条变绿表示已经落地，地速在当前武器精度区间内，且没有开镜与落地惩罚。急停时会延续当前弹序，基础散布、后坐力和落地惩罚仍会生效。持 AK 按住蹲键约 0.16 秒，出现「蹲姿稳定」后，平地蹲走最高 73.1 u/s，移动蹲扫与原地蹲扫精度相同。

默认 AK 后坐力为 0.50 倍。可以设置为 0.25 至 1.00 倍，也可以开启准星跟随后坐力。子弹命中即时判定，曳光只作显示。默认将 4:3 的场景拉伸至 16:9，准星使用屏幕坐标，横纵长度可联动或分别调整。

## 训练方式

- 默认使用正常拉枪。玩家实际移出出生掩体进入侧道后，相应增援才开始计时。两侧守卫与中路机器人独立行动。玩家进入场内、击杀两侧守卫、打中待命机器人也会引起反应。
- 主动前压会加快机器人接近和交火推进。原地架点会让机器人守住出生位置，能瞄准反击。仅爆头对双方生效，身体命中与刀击无伤害。切换打法或仅爆头会开始新训练。
- 按 Y 保留本局的出生点、初始路线与随机序列重新练习。视野、脚步声与命中仍能改变机器人的后续反应。自动进入下一局后的准备期内按 Y 可以重练刚结束的一局。对枪训练首局从中间开始，按 T 从其余五个位置中随机选一个重开。结算时按 H 可暂停或恢复自动进入下一局的计时。
- 结算图默认打开最长的一组 AK 扫射，每组以首发时的瞄准方向为原点。每页最多 30 发。按左右方向键切换分组、查看 30 发以后的落点。为限制无限子弹长时间训练时的内存使用，每回合保留最近 120 页。黄线为不移动鼠标的理论弹道，青线为补偿后的枪口指向，白点、绿点分别表示未命中与命中的实际射线方向。平均偏差是补偿后相对首发方向的平均角距离，转火也会计入。偏差和命中数按当前页计算，设置里可以关闭复盘。
- 本页至少 4 发时，按 ↑ 或 ↓ 开启转火分段。优先选择首次换目标的命中位置，无法判断时从页中间开始。↑ 把切分点向后移一发，↓ 向前移一发，每段至少保留两发。青线表示前段，紫线表示后段。两段分别以各自第一发的补偿后枪口方向为原点，随机散布仍会显示。分段平均偏差按各段发数加权。分段后按 R 还原本页，H 恢复自动计时。分段仅用于分析，不改变命中、统计或弹道。
- 穿射提示的厘米数是子弹沿射线穿过的箱体总厚度。损失表示本次伤害相对同距离、同部位直击少了多少。仅穿人时会标记为穿人。开启命中提示后，结算可看最后一次穿射。
- AWP 两档视角按 4:3 水平视野 40° 和 10° 换算，画面过渡 50 毫秒。使用默认倍率时，鼠标角度增益随当前视野线性缩放。参照 [武器数据](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata#L1484-L1498)。开镜恢复时间、10 发弹匣和 AK 后坐力采用训练设定。
- 各武器精度地速上限取对应移动速度的 34%。AK 为 73.1 u/s，沙鹰为 78.2 u/s，AWP 腰射为 68 u/s，开镜为 34 u/s。越过上限时增加的移动散布按实时速度计算。反向急停后继续扫射会保留后坐力和当前弹序。
- 急停时间提示以越过地速阈值为零点。开枪过早时等实际停稳后再显示时间差。急停成功率统计反向减速时的第一枪，在停稳后 0 到 100 毫秒内开枪且没有开镜与落地惩罚算成功。这是训练评分窗口，不影响子弹判定。末次急停的开火时间差也会在结算中显示。停稳率统计首发时地速合格、双脚在地面且无开镜和落地惩罚的比例。
- 首发命中率统计 AK 后坐力回正后的首发，单发武器每枪均计。对枪训练的平均击杀用时按开局至首杀、相邻两次击杀之间的时长求平均，不含准备时间。场均击杀只统计已结束的回合。
- 打开纯性能模式会省略枪焰、弹孔、曳光、人物阴影及箱底阴影的绘制。抗锯齿与物理步长保持不变。左下角的平均帧率与帧时间约每半秒更新，1% Low 为最近最多 4096 帧中最慢 1% 的平均帧时间对应的帧率。

## 重新构建

在解压后的 `AK-Rush` 目录内执行以下命令。建议使用 Node.js 22.12 或更高版本。首次安装依赖需要连接 npm 软件源。输出位于解压目录下的 `outputs`。

```sh
cd source
npm ci
npm test
npm run build
```

运行 `npm run windows` 可生成 x64 和 ARM64 两个 Windows ZIP。若只构建一种架构，使用 `npm run windows -- x64` 或 `npm run windows -- arm64`。首次构建会下载 Electron 45.8.2 并校验 SHA-256，之后可复用 `build/cache` 里的运行环境。Windows 和 Mac 构建机需有 tar，Linux 需要 unzip。程序采用本地文件和独立进程渲染，预加载接口处理全屏、窗口状态和本地配置导出。Windows 完整包内含 Electron 和 Chromium 的许可文件。

在 Apple 芯片 Mac 上安装了 Xcode 命令行工具时，可另行运行 `npm run mac`，构建离线 HTML 和本机签名的应用。菜单使用 WebKit，对局使用 JavaScriptCore 和 Metal。着色器在运行时编译，文字由系统字体生成。原生音频由 AVAudioEngine 和一个本地混音器生成。

可用 `npm run test:browser` 在安装了 Chrome 的构建机上跑界面回归。Windows 版可在程序目录执行 `"AK Rush.exe" --verify-training`，它会用临时会话检查 WebGL 2、主菜单、专项、背闪和 1 对 5，完成后自行退出，成功退出码为 0。

## 常用修改位置

- `src/analysis.js` 处理急停分类、甩狙采样和射击归属，`src/diary.js` 管理本地档案与周期比较。`tests/diary.mjs` 和 `tests/diary-browser.mjs` 覆盖这些功能。
- `src/practice.js` 定义四个专项、死亡复盘、重练快照和补枪。`src/profiles.js` 处理灵敏度换算和配置导入导出。
- `tests/quality.mjs` 和 `tests/quality-browser.mjs` 检查输入、移动、训练逻辑和本地配置。

- `src/flash.js` 定义半区、出口、弧线、爆闪及回拉计时。`tests/flash.mjs` 和 `tests/flash-browser.mjs` 检查判定与画面。
- `src/trails.js` 生成双方的曳光，和场景共用深度缓冲。
- `src/view.js` 定义画面拉伸和准星投影倍率。两端采用相同的场景与跟随准星换算。
- `src/arena.js` 包含房间尺寸、方箱、出生点、推进路径、障碍物检测和寻路。
- `src/physics.js` 包含步进、速度、急停、蹲跳、枪械、命中盒和直击伤害。
- `src/ballistics.js` 包含武器与材质系数、穿射计算和距离衰减。
- `src/match.js` 包含难度、机器人视线与反应、点射、回合和统计。
- `src/flat.js` 用同一套顶点与变换绘制各个版本。场景无贴图。Windows 和网页端使用 `src/display.js`，Mac 端使用 `mac/Renderer.swift`。
- `src/native.js` 和 `src/nativeHUD.js` 连接 Mac 游戏循环与界面。增加新的中文提示时，同步更新 `mac/Glyph.swift` 里的字符列表并运行 `swift mac/Glyph.swift`。
- `npm run test:browser` 使用已安装的 Chrome 无头测试鼠标锁定、开火、换弹、急停及胜负。Mac 可执行 `npm run test:metal` 做离屏速度测试，结果不包含显示器等待。

# English

The current version's feel is closer to VALORANT.

[Releases](https://github.com/yltcyq22/AK-Rush/releases) · [Version index](versions/README.md)

Project-owned code is licensed under [PolyForm Noncommercial License 1.0.0](LICENSE.md). Third-party components have their own licenses; see [Third-party.txt](Third-party.txt).


## Warehouse 01 · v10.26.2

[Download this release](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.26.2)

Open the standalone HTML in a desktop browser, launch the Apple Silicon app on macOS, or extract the entire Windows archive and run `AK Rush.exe`. Choose x64 for Intel or AMD and arm64 for Windows on Arm.

Use WASD to move and the mouse to aim. Left-click to shoot. Press T for a new setup, Y to repeat the same seed, Tab for statistics and Esc to pause.

### Changes since 10.11.1

- [**10.26.2**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.26.2) Adds randomized pre-aim routes, endless runs, stationary targets, double peeks, low-health and survival drills, angle isolation, trading, sound cues, smart plans, daily challenges and spaced retries. Fixes the plan clock, replay resume and angle-isolation feedback.

- [**10.18.1**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.18.1) Ball drills now use the warehouse miniature, round clock, accuracy and score counters, and the A/D speed display. Target placement, scoring and timing are unchanged.
- [**10.18**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.18) Adds two 30-second drills with blue balls on white. Select one, three or five targets and three sizes. Click once per target. In counter-strafe mode, use A or D, brake with the opposite key and hit within 100 ms of stabilizing. Hits earn 100 points and mistakes cost 25.
- [**10.17.3**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.17.3) Fixes retry state, end-of-plan transitions, flash recovery grading and ammunition-related recommendations.
- [**10.17.2**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.17.2) Improves timing after lost contact, cover markers in replays and recommendations based on failed sections.
- [**10.17.1**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.17.1) The player stays blue and opponents stay red, including when viewing a replay from an opponent’s perspective.
- [**10.17**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.17) Choose a 5, 15 or 30 minute plan. Review key moments and retry individual sections of the pre-aim route.
- [**10.16**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.16) Adds an eight-section out-and-back pre-aim route with movement feedback. The route replaces the standalone spray drill.
- [**10.15.1**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.15.1) Tracks the same braking attempt across scope changes, requires lateral movement in counter-strafe drills and separates transfer records by weapon.
- [**10.15**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.15) Introduces a light menu and a rotating miniature of the warehouse. Drag to rotate, double-click to reset or switch to an overhead view.
- [**10.14**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.14) Updates counter-strafe, target transfer and AWP drills, with more detailed timing and input feedback.
- [**10.13**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.13) Adds dedicated drills, death reviews, input feedback and portable settings profiles.
- [**10.12.1**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.12.1) A turn of 70° now qualifies as a dodge. The remaining flash and ringing decrease with the angle turned.
- [**10.12**](https://github.com/yltcyq22/AK-Rush/releases/tag/v10.12) Practice turning away from flashes on one side of the warehouse, then reacquire the opponent. Review the angle and timing after each round.

## Archived English guide

The following manual describes 10.11.1. For later changes, see the release notes above.

# AK RUSH · Warehouse 01 · Version 10.11.1

The main menu lets you select 3, 4, or 5 bots, with 5 selected by default. Enemies use AKs. You can choose between the AK-47 and AWP as your primary weapon. The Desert Eagle is your fixed secondary weapon. There are three difficulty levels, Warm-up, Standard, and Challenge. Changing any of these options while paused starts a new round. The fastest clear time is saved separately for each combination of weapon, bot count, difficulty, bot behavior, and Headshots Only setting.

## 10.11.1 Update

The F key is unbound. Pressing F, holding F, or pressing F while holding Ctrl to crouch will neither toggle fullscreen nor trigger weapon inspection. To toggle fullscreen, click the fullscreen button in the upper-right corner of the main menu or pause screen. On Mac, the system shortcut Control + Command + F remains available.

## 10.11 Update

- Added a Raw Input toggle, enabled by default. Pause the game and open Settings to see which input method was actually used during your last training session.
- The rear-right corner and front-right positions now use existing concealed reinforcement spawn points. The original crate positions, guards on both sides, and 3-second preparation period remain unchanged.
- When you perform another counter-strafe while continuously tapping or spraying, the first shot fired after regaining stability also triggers feedback. The default AK recoil remains at 0.50, and counter-strafing does not reset the spray sequence.
- With Match Center Speed selected, movement near the crosshair during AWP scope transitions is calculated using the current field of view. Scope accuracy recovery remains at 100 milliseconds. A cyan bolt-cycle progress bar appears below the ammunition counter and disappears when the bolt cycle is complete.
- Air strafing now supports segmented feedback, and AK spray reviews can be split at the point where you transfer between targets. T changes your spawn point, while Y preserves the same opening setup.
- Mouse Wheel Down Jump now supports crouch jumping with Ctrl while the mouse is locked. Browser zoom gestures that do not involve physically pressing Ctrl will not trigger a jump.
- When Headshots Only is enabled and Infinite Ammo is disabled, the round ends with an “Out of Ammo” result once both primary and secondary weapons have exhausted all loaded and reserve ammunition. Clearing the arena with the final shot still counts as a victory. The knife remains available in other modes.
- Fixed 1000 Hz physics timestep. Complex crate-corner collision results are reused only when the inputs are identical. Line-of-sight and pathfinding calculations first eliminate cover that does not intersect the relevant paths. Anti-aliasing options remain available.

## Running the Game

On Windows, fully extract the ZIP archive for your system architecture, then double-click `AK Rush.exe`. Use x64 for Intel and AMD computers and ARM64 for Windows on Arm. The runtime is included, and the application does not have a commercial digital signature. On Apple silicon Macs, open `AK Rush.app` directly. Desktop browsers can open the standalone `AK Rush.html` file. All three versions work offline. The desktop versions have a default frame rate limit of 360 FPS. Actual frame rates depend on your hardware, operating system, and drivers.

Click “Start Training.” During the initial 3 seconds, you can look around, switch weapons, and scope in. Neither side can move or fire until the countdown ends. The round ends when all bots are eliminated or the player dies. Automatic progression to the next round can be disabled in Settings.

## Raw Input

The Raw Input toggle is located below “Settings → Mouse Sensitivity.” It is enabled by default when loading an older configuration that does not contain this option. Manually disabling it saves your preference. Restoring the default settings enables it again. Changes take effect when starting or resuming training and do not affect sensitivity values, scope multipliers, crosshair size, or firing controls.

- **Enabled**　Prioritizes mouse movement data unaffected by system pointer acceleration. After entering training, press P to pause and open Settings. Green text indicates that raw input was used during the last training session.
- **Disabled**　Uses mouse movement data provided by the operating system. Switching this setting only affects the game and does not change system mouse settings.
- **Yellow indicator**　When a compatible raw input device is unavailable or browser support is insufficient, the game switches to system input or indicates that the browser has not confirmed raw input. Your toggle preference is preserved, and the game will try again the next time you start training.

The native Mac version uses [Apple’s GCMouseInput](https://developer.apple.com/documentation/gamecontroller/gcmouseinput) to read mouse movement and clears pending movement data from the previous device when switching devices. If you want to use the trackpad while an external mouse is connected, you can manually disable Raw Input. The Windows and browser versions use the [unadjustedMovement option in Pointer Lock](https://www.w3.org/TR/pointerlock-2/). If the web preview cannot lock the mouse, use the Mac or Windows version directly, or open the standalone offline HTML file in Chrome.

## Weapons

| Weapon | Magazine | Controls and Direct-Hit Damage |
| --- | --- | --- |
| AK-47 | 30 rounds | Hold the left mouse button to spray. Body damage 27, head damage 108 |
| AWP | 10 rounds | Click to fire. Right-click or press V to cycle through the first zoom level, second zoom level, and hip fire. One-shot kill to the torso, leg damage 85 |
| Desert Eagle | 7 rounds | Click to fire. Head damage 154. Chest damage 51 at distances under 18 meters and 44 at all other distances. Stomach damage 60, leg damage 37 |
| Knife | — | Hold the left mouse button to slash. Each close-range hit deals 40 damage |

“Settings → Infinite Ammo” is enabled by default. Firing does not consume ammunition, and the ∞ symbol in the bottom-right corner means reloading is unnecessary. Firing more than 30 consecutive AK rounds continues the horizontal recoil pattern from the later part of the spray. Fire rate, spread, counter-strafe recovery, and AWP bolt-cycle time are calculated normally. Bots still reload. When Infinite Ammo is disabled, the primary and secondary weapons each have 3 reserve magazines. Switching weapons interrupts reloading and preserves the current ammunition count.

While holding Ctrl to crouch, the left mouse button fires, and the right mouse button only changes the AWP zoom level. At both AWP zoom levels, the solid horizontal and vertical scope lines intersect at the exact center. The additional spread caused by scoping in, switching zoom levels, or automatically re-scoping disappears after 100 milliseconds. Movement, being airborne, landing recovery, and scope recovery all soften the scope crosshair. Accuracy is highest when stationary. Cycling the bolt after firing takes approximately 1.46 seconds, after which the previous zoom level is automatically restored if ammunition remains. Switching weapons exits the scope. All values are specific to this training arena.

## Air Strafing

1. Find an empty side lane, hold W to build up speed, press Space to jump, then release W.
2. To turn right, hold D and smoothly move the mouse to the right. To turn left, hold A and move the mouse to the left. You can switch sides in midair to perform an S-shaped turn. Turning the camera alone preserves your original direction of travel.
3. Watch the “Right Strafe” or “Left Strafe” indicator above the speed bar. The angle is based on your actual direction of movement, and the speed difference is measured relative to your takeoff speed. After a significant change in direction, the last two turning segments are displayed. Minor jitter does not start a new segment. The indicator appears when the turn exceeds approximately 10° and remains visible for 0.68 seconds after landing. Air-strafe feedback can be disabled independently in Settings. You can also enable Mouse Wheel Down Jump. Mouse wheel jumping only triggers while grounded and is disabled by default.

The training arena calculates movement once every millisecond. Lateral acceleration only limits the velocity component along the direction of the movement input, preserving the velocity component perpendicular to that direction. The air acceleration coefficient is 12, the velocity component limit is 30 u/s, gravity is 800 u/s², and takeoff velocity is approximately 302 u/s. After landing, friction reduces any speed above the running speed. To prevent unlimited speed accumulation through repeated jumps, the training arena caps horizontal velocity on subsequent takeoffs at 110% of the current weapon’s running speed. The parameters are based on [CS2 console variables](https://github.com/SteamTracking/GameTracking-CS2/blob/master/DumpSource2/convars.txt#L9982-L9985), and directional projection is based on [Valve’s public Source movement code](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/shared/gamemovement.cpp#L1585-L1620).

## AWP Flick Shots

“Settings → AWP Scope Sensitivity” allows you to adjust the sensitivity multipliers for the first and second zoom levels independently, ranging from 0.01 to 3.00. Both default to 1.000, preserving the original sensitivity. Click “Match Center Speed” to switch to approximately 0.819 and 0.787, making small movements near the crosshair produce screen displacement similar to hip fire. Large-angle flicks are still affected by changes in field of view.

Sensitivity changes continuously with the field of view while scoping in, switching zoom levels, and unscoping after firing. Shot direction is determined at the instant the left mouse button is pressed. Any subsequent mouse movement back toward the original position only affects the next aim adjustment. The scope crosshair aligns with the shot ray before spread is applied and remains aligned even when taking damage. There is no automatic aim snapping. Scope accuracy recovery remains at 100 milliseconds. Airborne and landing penalties are calculated independently.

## Bullet Penetration

The AK, Desert Eagle, and AWP can penetrate crate corners and hit multiple enemies lined up behind one another with a single shot. When Hit Feedback is enabled, penetration damage briefly appears below the crosshair, and penetration kills are marked in the kill feed. Hitting multiple enemies with one shot counts as a single hit, while kills are counted individually. Direct hits still use the training damage values listed in the weapon table above. Bots must see you before opening fire.

### Data Sources

The following table was checked against the weapon files from the local installation of CS2 1.42.0.1. Base damage is used for penetration calculations. The distance retention factor is calculated for every 500 game units (12.7 meters). [CS2 weapon data](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata)

| Weapon | Penetration Power | Base Damage | Damage Retained per 12.7 Meters | Damage Ratio Against Armor | Headshot Multiplier |
| --- | ---: | ---: | ---: | ---: | ---: |
| AK-47 | 2.0 | 36 | 98% | 77.5% | 4 |
| Desert Eagle | 2.0 | 53 | 85% | 93.2% | 3.9 |
| AWP | 2.5 | 115 | 99% | 97.5% | 4 |

The main surfaces of the 1.5 white crates are concrete, and the edges are metal. The current model averages the penetration coefficients of the entry and exit surfaces. Concrete has a coefficient of 0.5, metal 0.4, and players 0.9. Penetrating at an angle increases the distance traveled through the material. The arena shell and the full thickness of crates when hit head-on block bullets. The knife cannot penetrate crates. [CS2 material data](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/surfaceproperties_game.txt)

### Calculations and Limitations

Damage decays exponentially over each segment of travel according to the weapon’s distance retention factor. When penetrating each layer, 16% of the current damage is deducted, followed by an additional deduction of (11.25 ÷ penetration power + thickness² ÷ 24) ÷ average penetration coefficient. Thickness is measured along the bullet trajectory in inches. When penetrating a player, only the distance traveled inside the hit volumes is accumulated, and overlapping sections are counted once. Bullets can penetrate up to four layers and stop when the remaining damage falls below 1. Health damage is then calculated according to the body part hit, assuming full armor and a helmet. Leg hits ignore armor. [Distance and armor calculations](https://fpstools.net/cs2/weapons/deagle)

The penetration damage loss formula is an approximation based on the [official legacy penetration documentation](https://steamcommunity.com/sharedfiles/filedetails/?id=275573090) and an [older publicly available calculation model](https://github.com/rollraw/qo0-csgo/blob/master/base/features/autowall.cpp#L230-L276). Valve updated its penetration simulation in 2025. The available documentation does not describe the complete calculation order used by the current engine, and this version has not been compared shot by shot against the CS2 client from identical positions. [Valve update notes](https://store.steampowered.com/news/posts/?appids=730&enddate=1761258727&feed=steam_community_announcements)

## Gunshots and Local Audio

Go to “Settings → Gunshots” to preview the AWP, AK-47, and Desert Eagle sounds individually. All three weapons use the supplied recordings by default. The AK and AWP recordings retain their stereo channels, while the Desert Eagle recording remains mono. The AK’s echo has been attenuated to prevent excessive buildup during sustained fire. The AWP bolt sound follows the bolt action and is canceled when switching weapons. Enemies use the same AK sounds, with left and right channel levels, volume, and high frequencies adjusted according to direction and distance.

Click “Import” to select a single-shot WAV, MP3, or another system-supported audio file that you have permission to use. Each file can be up to 12 MB. The program searches for the sound onset within the first 15 seconds, removes leading silence, retains up to 5 seconds of audio, converts it to mono, and adjusts the volume. Custom AWP audio replaces the built-in bolt sound. Click the corresponding “Restore” button to restore that weapon’s built-in sound. Imported audio is stored only in the application or browser storage on the current device. Browsers that restrict local storage may retain the audio only until the page is closed.

## Arena and Bots

The 1.5 White Crate arena was reconstructed from measurements of the white crate arena in the local Workshop files, using a uniform scale of 0.0254 meters per unit across all three axes. The outer boundary measures approximately 25.60 meters at its widest and 32.51 meters at its longest. Angled walls taper inward along both sides and the central sections of the end walls, leaving room to move around all four corners. The minimum longitudinal gap between the two groups of crates at midfield is approximately 2.67 meters.

| Cover | Width × Depth × Height |
| --- | --- |
| Large crates near the spawn points | 2.77 × 2.78 × 2.44 meters |
| Small crates near midfield | 2.13 × 2.12 × 2.44 meters |
| Side crates at both ends | 2.44 × 2.44 × 2.44 meters |

All four groups of angled crates retain slight differences in positioning. The narrow longitudinal openings are approximately 0.38 meters wide, allowing players to exchange fire but preventing them from passing through. A passage between the two rows allows lateral movement across the arena. The side crates are approximately 2.03 meters away from both the rear wall and the side walls.

The first round uses the player’s central spawn point. Each subsequent round selects from six enabled starting positions. Bots are distributed across nine valid positions on the opposite side, divided into left, center, and right. With fewer bots, the center and both sides remain occupied. The central spawn lines are 21.95 meters apart, and the rear spawn lines are 30.89 meters apart. The two sides have a slight lateral offset, requiring manual aiming at the start of each round. Characters start directly on the ground.

A three-bot round includes guards on both sides and one central bot. A four-bot round randomly adds a reinforcement on one side, while a five-bot round includes reinforcements on both sides. Reinforcements typically expose their shoulders approximately half a second after you strafe past the corresponding crate edge. When bots have not seen the player, their target forward movement speed is reduced to 68% of its original value. During engagements, bots primarily strafe and stop to shoot. They attempt to create distance when they get too close to the player. Their AKs deal 87 damage to the head, 25 damage per body shot within 15 meters, and 20 damage per body shot at greater distances.

This training arena uses independently created solid-color geometry based on the supplied screenshots and the dimensions, spacing, and enabled spawn points of the local Workshop level. Roof, lighting fixture, and wall details have been simplified. Steam and an external drive are not required to run the game. Video reference [Aim_Rush footage](https://www.bilibili.com/video/BV1VN4y1876D/). The [original Workshop map](https://steamcommunity.com/sharedfiles/filedetails/?id=3105821815) was created by JoeyyBiden$$.

## Anti-Aliasing

Anti-aliasing can be adjusted below “Settings → Render Resolution.” 4× MSAA is enabled by default. At lower resolutions, try 720p with 4× MSAA first to reduce jagged edges on crates, weapon muzzles, distant character silhouettes, and diagonal lines. If frame rate is a higher priority, switch to 2× or disable anti-aliasing. When the hardware does not support the requested sample count, an available setting is used instead. The option is saved locally. This setting does not affect the field of view, crosshair size, recoil, hit detection, or movement calculations.

## Controls

| Key | Action |
| --- | --- |
| WASD / Shift / Space | Move, walk silently, jump |
| Ctrl or C | Crouch. In browsers, C is recommended to prevent Ctrl + W from closing the tab |
| Left mouse button / Right mouse button or V | Fire or slash / Cycle AWP zoom levels |
| 1 / 2 / 3 / Q | Primary weapon, Desert Eagle, knife, previous weapon |
| R / T | Reload when Infinite Ammo is disabled, restart at a different spawn point |
| Y / H | Retry the same spawn, pause or resume the end-of-round countdown |
| ← / → | Browse AK spray groups and impact points at the end of a round. Changing pages automatically pauses the countdown |
| ↑ or ↓ / R | Enable or adjust spray transfer segmentation at the end of a round, restore the current page |
| Tab | View statistics |
| Esc or P / Enter | Pause, start or resume |

## Counter-Strafing and Crouch Spraying

Release A and briefly tap D, or do the reverse. A green speed bar indicates that you are grounded, your ground speed is within the current weapon’s accuracy threshold, and neither scope nor landing penalties are active. Counter-strafing preserves the current spray sequence. Base spread, recoil, and landing penalties still apply. While holding an AK, hold the crouch key for approximately 0.16 seconds. Once “Crouch Stable” appears, your maximum crouch-walking speed on level ground is 73.1 u/s, and spraying while crouch-walking has the same accuracy as spraying while crouched and stationary.

The default AK recoil multiplier is 0.50. It can be adjusted from 0.25 to 1.00, and Follow Recoil can also be enabled for the crosshair. Bullet hits are calculated instantly. Tracers are purely visual. By default, the 4:3 scene is stretched to 16:9. The crosshair uses screen coordinates, and its horizontal and vertical lengths can be linked or adjusted independently.

## Training Modes

- Normal Peeking is enabled by default. The corresponding reinforcement timer starts only after the player actually moves out from behind spawn cover and enters the side lane. The guards on both sides and the central bot act independently. Entering the arena, killing the side guards, or hitting a standby bot can also trigger a reaction.
- Aggressive Push makes bots close the distance and advance during engagements more quickly. Hold Position keeps bots at their spawn locations while allowing them to aim and return fire. Headshots Only applies to both sides. Body hits and knife attacks deal no damage. Changing bot behavior or the Headshots Only setting starts a new training session.
- Press Y to retry the current round with the same spawn point, initial routes, and random sequence. Line of sight, footsteps, and hits can still affect subsequent bot reactions. Pressing Y during the preparation period after automatically advancing to the next round lets you retry the round that just ended. The first round starts in the center. Press T to restart at a randomly selected position from the other five locations. At the end of a round, press H to pause or resume the automatic countdown to the next round.
- The end-of-round review chart opens the longest AK spray group by default. Each group uses the aiming direction of its first shot as the origin. Each page contains up to 30 shots. Use the left and right arrow keys to switch groups and view impact points beyond the first 30 shots. To limit memory usage during extended Infinite Ammo training sessions, only the latest 120 pages are retained per round. The yellow line represents the theoretical spray pattern without mouse movement. The cyan line represents the compensated muzzle direction. White and green dots represent the actual shot ray directions of misses and hits, respectively. Average deviation is the mean angular distance from the first shot’s direction after recoil compensation. Target transfers are included. Deviation and hit counts are calculated for the current page. Spray reviews can be disabled in Settings.
- When the current page contains at least 4 shots, press ↑ or ↓ to enable spray transfer segmentation. The first hit on a different target is preferred as the split point. If a target change cannot be determined, the split starts in the middle of the page. ↑ moves the split point one shot later, and ↓ moves it one shot earlier. Each segment must retain at least two shots. The cyan line represents the first segment, and the purple line represents the second. Each segment uses the compensated muzzle direction of its own first shot as the origin. Random spread remains visible. The segmented average deviation is weighted by the number of shots in each segment. After splitting, press R to restore the current page and H to resume the automatic countdown. Segmentation is for analysis only and does not affect hits, statistics, or bullet trajectories.
- The centimeter value in penetration feedback represents the total thickness of the crates traversed by the bullet along its ray. Damage loss indicates how much less damage the shot dealt compared with a direct hit at the same distance and body part. Shots that penetrate only players are marked as player penetration. When Hit Feedback is enabled, the last penetration event can be viewed at the end of the round.
- The two AWP zoom levels are calculated using 4:3 horizontal fields of view of 40° and 10°, with a visual transition lasting 50 milliseconds. With the default sensitivity multipliers, mouse angular gain scales linearly with the current field of view. Refer to the [weapon data](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata#L1484-L1498). Scope recovery time, the 10-round magazine, and AK recoil use training-specific settings.
- The maximum ground speed for maintaining accuracy is 34% of each weapon’s corresponding movement speed. This is 73.1 u/s for the AK, 78.2 u/s for the Desert Eagle, 68 u/s for the unscoped AWP, and 34 u/s for the scoped AWP. Additional movement spread above the threshold is calculated using real-time speed. Continuing to spray after counter-strafing preserves recoil and the current spray sequence.
- Counter-strafe timing feedback uses the moment you cross the ground speed threshold as time zero. If you fire too early, the timing difference is displayed after you actually regain stability. The counter-strafe success rate evaluates the first shot during opposite-direction deceleration. A shot counts as successful if fired within 0 to 100 milliseconds after regaining stability, with no active scope or landing penalties. This is a training scoring window and does not affect hit detection. The firing time difference of the last counter-strafe is also displayed at the end of the round. The stability rate measures the percentage of opening shots fired while within the ground speed threshold, with both feet on the ground and no scope or landing penalties.
- First-shot accuracy counts the first AK shot after recoil has fully recovered. Every shot from a single-shot weapon is counted. Average time to kill is calculated by averaging the time from the start of the round to the first kill and the intervals between consecutive kills, excluding preparation time. Average kills per round only includes completed rounds.
- Enabling Pure Performance Mode skips rendering muzzle flashes, bullet holes, tracers, character shadows, and shadows beneath crates. Anti-aliasing and the physics timestep remain unchanged. The average frame rate and frame time in the bottom-left corner update approximately every half second. 1% Low is the frame rate corresponding to the average frame time of the slowest 1% of the most recent 1024 frames or fewer.

## Rebuilding

Run the following commands inside the extracted `AK-Rush` directory. Node.js 22.12 or later is recommended. Installing dependencies for the first time requires a connection to the npm registry. Build output is placed in the `outputs` directory under the extracted folder.

```sh
cd source
npm ci
npm test
npm run build
```

Run `npm run windows` to generate Windows ZIP archives for both x64 and ARM64. To build only one architecture, use `npm run windows -- x64` or `npm run windows -- arm64`. The first build downloads Electron 45.8.2 and verifies its SHA-256 checksum. Subsequent builds can reuse the runtime stored in `build/cache`. Windows and Mac build machines require tar, while Linux requires unzip. The application uses local files and rendering in a separate process. The preload interface only handles fullscreen and window state. The complete Windows packages include Electron and Chromium license files.

On an Apple silicon Mac with the Xcode Command Line Tools installed, you can additionally run `npm run mac` to build the offline HTML file and a locally signed application. The menus use WebKit, while gameplay uses JavaScriptCore and Metal. Shaders are compiled at runtime, and text is generated using system fonts. Native audio is generated by AVAudioEngine and a local audio mixer.

## Common Modification Locations

- `src/trails.js` generates tracers for both sides and shares the scene’s depth buffer.
- `src/view.js` defines screen stretching and crosshair projection scaling. Both implementations use the same scene and recoil-following crosshair calculations.
- `src/arena.js` contains room dimensions, crates, spawn points, advance routes, obstacle detection, and pathfinding.
- `src/physics.js` contains simulation stepping, speed, counter-strafing, crouch jumping, weapons, hitboxes, and direct-hit damage.
- `src/ballistics.js` contains weapon and material coefficients, penetration calculations, and distance-based damage falloff.
- `src/match.js` contains difficulty settings, bot line of sight and reactions, burst firing, rounds, and statistics.
- `src/flat.js` uses the same vertices and transformations to render every version. The scene uses no textures. The Windows and web versions use `src/display.js`, while the Mac version uses `mac/Renderer.swift`.
- `src/native.js` and `src/nativeHUD.js` connect the Mac game loop to the user interface. When adding new Chinese prompts, also update the character list in `mac/Glyph.swift` and run `swift mac/Glyph.swift`.
- `npm run test:browser` uses an installed copy of Chrome in headless mode to test pointer locking, firing, reloading, counter-strafing, and round victory and defeat. On Mac, run `npm run test:metal` to perform an offscreen performance test. The results exclude display wait time.
