# 开发进度

## 微信尺寸菜单修复 1.0.1（2026-12-15）

用户在微信开发版发现只能使用默认 6×6，点击尺寸无法调整。原实现把 7 种尺寸一次传入 wx.showActionSheet，超过微信最多 6 项的限制；旧接口模拟未校验这个平台约束。

- 将尺寸菜单分为 4/6/8/10/12 和「更多尺寸（14 / 16）」两级，每级最多 6 项。取消菜单、选择当前尺寸或取消替换均保留进度；每日一题继续固定当天尺寸；打开失败显示可重试提示。存档键及结构保持兼容。
- 修复前先让接口模拟严格拒绝超过 6 项的菜单，原有打包入口尺寸测试随即失败，复现用户问题。新增全部 7 种尺寸切换/重启恢复、两级取消/替换确认、同尺寸不重置、每日题禁用及菜单失败的回归；浏览器模拟也执行同一平台限制，并通过真实 Canvas 点击两级菜单。
- `npm run check`：类型检查、23 项核心/共享状态测试通过；`npm run build:wechat`：38 道内置题重新审核通过；`npm run test:wechat`：12 项通过；`CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:wechat:browser`：通过，0 页面/资源错误。已查看 test-results/wechat-more-sizes.png 和 wechat-16x16.png。未修改核心算法和网页客户端。
- 工程配置、显示版本、构建/打包/测试路径与工作流升至 1.0.1。1.0.0 历史发布包不覆盖；修复包需重新导入并填写原小游戏 AppID，再上传新的微信开发版。此次验证为严格接口模拟及浏览器 Canvas，尚未在用户 AppID 下完成微信开发者工具或鸿蒙/iOS/Android 真机复测。

## 微信小游戏 1.0.0 工程包（2026-12-14）

用户要求提供微信版 1.0.0 下载包；采用原生 Canvas 小游戏工程，主入口与独立 Worker 预编译，包内含微信配置、使用说明、验收范围及文件摘要。没有 AppID，使用 touristappid 占位，不宣称已在微信发布。

- M1/M2 通过：原生触摸落子、线索锁定、整颗棋子返回/重做、黑白/01、七尺寸、后台生成/提示、UTC 每日题、本机进度与成绩、切后台暂停/保存/取消任务。复用纯核心及网页会话/详解函数，不改核心规则和现有网页行为。独立 Worker 不依赖主线程文件，不调用 wx API。
- `npm run check`：核心及共享状态/提示 23 项通过。`npm run build:wechat`：38 题重新审核唯一解、逻辑可完成与无答案数据；包体约 110 KiB（解压后的业务文件，不含 manifest）。`npm run test:wechat`：9 项通过，包含实际已打包入口启动、旧 JS 特性兼容、存档损坏保护、隐藏计时、真实 Worker 算法、取消/迟到响应、完成/幂等成绩及安全区布局。
- `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:wechat:browser`：通过。实际打包 game.js 在真实 Canvas 与浏览器 Worker 中启动，检查触摸返回/重做、恢复、换尺寸、4 阶合法完成弹窗/横幅、真实逻辑提示应用/滑动及 320×568、375×812、390×844、430×932 手机画面。无页面异常。已查看 test-results/wechat-home.png、wechat-hint.png、wechat-complete.png。测试发现默认计时器被对象调用绑定导致启动异常，已改为包装函数并在真实 Canvas 中回归。
- 新增 `WeChat package` CI：核心检查、原生打包、9 项接口测试、Canvas 浏览器回归后才生成 ZIP 与校验文件，并上传工程包和截图为工作流产物。
- 实现提交 aa16b20 的远端 [WeChat package run 49341367212](https://github.com/uau9/black-white-sudoku/actions/runs/49341367212) 全部成功；Node 22/24 的 core-check run 49341367386 及 Pages run 49341367413（含浏览器回归与部署）全部成功。Cloud 直传附件被上传域名的网络规则拒绝，增加手动 `Publish verified WeChat package` 工作流：只接收 main 上成功的微信包流水线，核对 ZIP、源提交及逐文件摘要后附到已准备的匹配草稿，不重建或替换未经验证的资产。
- M4 通过：[发布工作流 run 49342474204](https://github.com/uau9/black-white-sudoku/actions/runs/49342474204) 成功，于 2026-12-14 17:02 UTC 发布 [wechat-v1.0.0](https://github.com/uau9/black-white-sudoku/releases/tag/wechat-v1.0.0)。ZIP 为 31,409 字节；两个附件均为 uploaded，Release 非草稿，源提交 aa16b2088ed60d90810e8a2f2f266f1625d80bc1。通过公开下载链接重新下载 ZIP 和 .sha256，解压完整性通过，与本地/CI 的 SHA-256 一致：`4b509dbefde776e7e91fcb0828db8c48f37442caa21172b83651a730fcda98d1`。首次发布流程用 tag 接口查草稿返回 404，改为按发布列表查找匹配草稿后成功；没有更改网络规则或下载包内容。后续提交仅更新发布流程与文档，不改变已验收的源包。
- 尚未验证：微信开发者工具编译、微信 iOS/Android 真机预览、微信审核。需要 AppID 拥有者完成 M5；不能以接口模拟测试代替。已知限制为本机存档、不与网页互通、每日 31 题循环、大尺寸生成可耗时/可取消、无云同步。详见 [包内使用说明](../wechat/使用说明.md) 和 [验收范围](../wechat/验收说明.md)。

## 网页交互修正（2026-12-14）

用户反馈：返回应直接清空黑/白棋；提示需详解/图示且手机棋盘不离屏；完成反馈需要更醒目。

- 已实现整颗棋子的返回/重做，v1 存档验证迁移到 v2，保留现有盘面、计时、提示数与成绩。
- 已实现五种规则的三步说明、带坐标的真实格子图示、候选补全与反证展开；逻辑核心和题库没有修改。
- 手机采用上下固定提示布局，说明独立滚动，取消原 scrollIntoView。短屏优先显示答案图示；完成加入成绩弹窗、后续操作及持久完成横幅。
- 单元/性质测试 23 项通过；专门网页测试 7 项通过；构建对原 38 题重新审核通过。最终浏览器回归全部通过，0 页面异常和 0 请求错误：返回/重做、v1 存档迁移、完成弹窗/横幅/幂等计分、五类真实图示/反证、320×568/375×667/390×844/667×375/844×390/932×430 手机视口、16 阶提示、长文展开/滚动、常见手机首图完整可见，均有断言。截图已查看，位于 test-results/mobile-hint.png、mobile-proof.png、mobile-hint-16.png、completion.png。
- 已上线：实现提交 06885ed；[Pages run 49316540724](https://github.com/uau9/black-white-sudoku/actions/runs/49316540724) 的构建、浏览器测试与部署全部成功，2026-12-14 15:04:36 UTC 返回 `Reported success!`。Node 22/24 的 [core-check run 49316540770](https://github.com/uau9/black-white-sudoku/actions/runs/49316540770) 全部通过。
- 公网复核：version.json 为 6483f3d86ac8，与本地验收资产一致；app.mjs 包含新的 renderExplanation/showWin，session.mjs 为 v2 整颗棋子历史，抓取 0 错误。访问地址仍为 https://uau9.github.io/black-white-sudoku/ ，原有存档键保留。本次最后提交仅补充发布记录，使用 `[skip ci]`。
- 增加统一资产内容版本及 version.json，更新无需清空 localStorage。交互语义和回归矩阵见 web.md、acceptance.md。

## 网页阶段（2026-12-13，用户追加授权）

工作区迁入用户新建的 uau9/black-white-sudoku 仓库（/workspace/black-white-sudoku），保留初始提交作为父提交。迁入时为 private；用户自行设为 public 并启用 Pages 后，于 2026-12-13 完成上线。

- W1 通过：新会话模型与状态恢复，`npm run check` 共 20 项测试全部成功；核心算法保持独立。
- W2 通过：`npm run prepare:web-bank` 生成 7 道首屏练习与 31 道每日题；`npm run build:web` 对全部 38 题重新审核唯一性、逻辑完成、尺寸及无答案数据，并构建静态 site/。
- W3 通过：`CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser`（Playwright 1.58.2、系统 Chromium 156）；实际 /black-white-sudoku/ 子路径、资产请求、锁定线索、鼠标/键盘、撤销重做、黑白/01、存档恢复、终局与幂等计分、提示、后台出题与取消、每日题、320/375/768/1280 宽度、损坏/不可用存储均通过。0 页面异常、0 资源请求错误。截图输出 test-results/desktop.png 与 mobile.png。
- 浏览器测试发现并修复确认框 close 事件排队导致的快速取消/重开竞态，改为在 submit/cancel 时捕获选择；损坏存档备份失败时停止覆盖原数据。
- W4 已推送 main（实现 915fedc，兼容性修复 0791372）：远端 core-check 的 Node 22/24 类型检查、20 项测试、覆盖率硬门与题库命令均通过。Pages 构建首次在 ubuntu-latest（现为 26.04）安装 Playwright 依赖时失败，已固定受支持的 ubuntu-24.04，保留浏览器门；重跑的 build 已全部通过（含浏览器测试及 Pages 发布包上传）。
- W4 上线通过：此前 Pages 未启用，且集成管理接口为 403；用户完成公开仓库及 Pages 设置后，重跑 [run 49129024137](https://github.com/uau9/black-white-sudoku/actions/runs/49129024137) 的失败任务，Configure Pages 与 Deploy 全部成功，日志于 2026-12-13 16:42:39 UTC 返回 `Reported success!`，环境 URL 为 https://uau9.github.io/black-white-sudoku/ 。发布实现版本为 0791372，后续提交仅更新文档。
- 公网复核：通过独立网页抓取确认首页标题「黑白之间 · 黑白数独 Takuzu」及描述正确；app.mjs、styles.css、puzzles.json 均可从项目子路径读取，0 抓取错误。运行时交互与响应布局的验收来自成功的远端 Playwright 测试；没有把静态抓取当成公网浏览器交互测试。
- 远端 core-check [run 49129024283](https://github.com/uau9/black-white-sudoku/actions/runs/49129024283) 全部成功。本次最终提交仅追加验收记录，使用 `[skip ci]` 避免为文档变更重复运行相同验证。

网页支持本机自动保存和成绩、UTC 每日挑战（31 题循环）；不包含云同步。架构、操作和发布说明见 [web.md](web.md)。以下是第一阶段历史记录。

2026-12-13：空工作区新建 /workspace/takuzu；无既有仓库或代码需要迁移。

## 阶段状态

- A 已通过：需求、架构、棋盘与规则；`npm run check` 成功（2026-12-13）。
- B 已通过：`npm run check`；65,536 个完整棋盘独立穷举对照、72 个合法全盘、1,000 个混合部分棋盘、七尺寸搜索及预算测试。
- C 已通过：`npm run check` 12 项测试；五种规则真实用例、反证证明重放、3,000 个部分棋盘对所有兼容解的提示正确性检查、真实 easy/medium/hard 及未完成不评级。
- D 已通过：`npm run check` 15 项测试；七尺寸可复现、唯一解、逻辑完成、发布去答案、非法输入/篡改/预算拒绝。
- E 已通过：最终类型检查与覆盖率硬门、全尺寸完整挖空基线、题库 CLI 集成测试；CI 配置已提供（尚未在远程执行）。

## 最终验收证据（2026-12-13）

环境：Linux x64、Node v24.22.3、TypeScript 5.9.3；核心零运行时依赖。

- `npm run check`：阶段 A→B→C→D 依次通过；候选缓存优化后全量回归通过。
- `npm run typecheck && npm run test:coverage`：最终 16 项测试全部成功，0 失败、0 跳过，约 30.3 秒（含覆盖率采样，不含安装）。
- 核心 dist/*.js：行覆盖 98.67%、分支 95.63%、函数 100%；通过 95/90/95 的硬门。
- 规则独立真值：全体 65,536 个 4×4 全盘逐个比较；合法解共 72 个。
- 求解：1,000 个混合部分棋盘对独立完整解集计数；已找到一个解但预算耗尽仍为 unknown 的回归测试通过。
- 逻辑：3,000 个部分棋盘，每一落子对所有兼容真解一致；五类策略与反证子步骤可重放。
- 七尺寸生成单元测试：相同参数生成相同题目；答案经独立校验，唯一且逻辑可完成；发布数据不含答案。
- CLI 集成：生成 3 题、去重、重审、篡改拒绝，错误参数不覆盖已有文件。
- `npm run benchmark`：全部七尺寸完整一轮挖空及发布复核通过，默认预算均无耗尽。

## 性能基线

CPU：INTEL XEON PLATINUM 8573C，3 个可见逻辑 CPU。固定种子为 `100+size`，每尺寸 1 样本，同一进程顺序运行；原始证据见 [benchmark-baseline.json](benchmark-baseline.json)。时间为四舍五入毫秒，0 表示小于约 0.5ms。

| 尺寸 | 出题 ms | 唯一性复核 ms | 逻辑全解 ms | 线索数 | 推理等级 |
|---|---:|---:|---:|---:|---|
| 4 | 16 | 0 | 1 | 4 | easy |
| 6 | 70 | 0 | 5 | 8 | hard |
| 8 | 250 | 0 | 12 | 15 | hard |
| 10 | 881 | 1 | 205 | 21 | hard |
| 12 | 2104 | 1 | 57 | 34 | hard |
| 14 | 11378 | 26 | 376 | 42 | hard |
| 16 | 10189 | 3 | 89 | 59 | hard |

缓存优化保持相同种子内容/推理结果：七尺寸生成测试加其余测试从约 62 秒降至约 19 秒（无覆盖率，非严格受控比较）。缓存仅在单次逻辑操作内使用且限制为 1,024 项，避免题库生产时无限累积。

## 已知局限与后续工作

- 本次未开发正式 UI、会话/历史/计时/存档、每日挑战或个人统计；协议需求已经记录。
- 微信、网页与 iOS 的实际打包和设备性能尚未测试；不能用服务器基线代替手机验收。
- 难度为真实轨迹驱动的 v1 代理模型，尚未真人标定；不承诺指定难度命中。
- 逻辑规则不完备，允许 stalled；研究模式允许生成逻辑未解题，但发布门仍会拒绝。
- 搜索与生成可能耗尽预算；unknown 不发布。不保证任意尺寸/种子均成功，也不保证最少线索或对称外观。
- 当前去重只排除完全相同线索，未合并旋转/转置/黑白互换的等价题。
- 未做每尺寸 100 种子的统计批测；后续内容规模化前补充失败率、P95、内存及真人体验测试。
- 本地无现成 Git 仓库；已提供锁文件与 GitHub Actions 配置，未创建远程仓库、提交或部署。
