# 项目协作规范

- 第一阶段算法已完成；当前用户授权开发可玩的 GitHub Pages 网页版并发布到 uau9/black-white-sudoku。后续发布不改变仓库私有/公开设置。
- 用户追加微信小游戏 1.0.0 工程下载包。原生客户端在 wechat/，不得用网页壳代替；构建包必须含 game.js/game.json/project.config.json 和独立 Worker。没有 AppID 时使用占位配置并明确真机/平台验收未完成，不虚报正式发布。
- 微信修改运行 npm run check、npm run build:wechat、npm run test:wechat 及 Canvas 浏览器测试；打包后校验 ZIP 和 SHA-256。src/ 保持平台独立。
- 网页在 web/；核心 src/ 继续保持平台独立。部署资产使用相对路径，必须验证 /black-white-sudoku/ 子路径。
- 网页修改运行 npm run check、npm run test:web、npm run build:web；发布前完成浏览器交互及手机布局测试。
- 先阅读 README.md、docs/requirements.md、docs/architecture.md、docs/progress.md。
- 按 docs/roadmap.md 的阶段门推进；阶段测试未通过，不得标记完成。
- 核心 src/ 不引用 Node、DOM、微信、网络、文件、时钟或大模型 API。
- 随机行为必须显式传入种子、算法版本；预算耗尽不得解释为无解或唯一解。
- 所有发布题目必须重新确认唯一解，所有完整棋盘必须通过规则校验。
- 提示必须包含规则、目标、依据和解释；不得把搜索答案冒充逻辑提示。
- 难度必须来自逻辑引擎的实际推理记录；未逻辑解完的题不得强行评级。
- 修改后运行 npm run check；算法修改增加回归、穷举或性质测试。
- 更新 docs/progress.md，记录测试命令、结果、已知局限，不虚报覆盖率或性能。
- 不为测试通过而降低规则约束或把测试固定为实现结果。
