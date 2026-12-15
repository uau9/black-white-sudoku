# 黑白数独 Takuzu

微信小游戏优先的逻辑益智项目。算法核心、GitHub Pages 网页版及微信小游戏工程已实现。核心 TypeScript，零运行时依赖，不使用大模型 API。

## 微信小游戏（当前源码 1.0.2）

[此前发布的 1.0.0 工程包与 SHA-256 校验文件](https://github.com/uau9/black-white-sudoku/releases/tag/wechat-v1.0.0)。当前源码为 1.0.2，采用居中棋盘、精简顶栏、行列编号与图标工具栏，完成时显示黑白棋子主题的 Canvas 成绩卡；同时保留 1.0.1 的尺寸菜单修复。请使用新版工程包或按下列命令重新构建。工程包是预编译的原生 Canvas 小游戏工程，解压后可导入微信开发者工具；需要配置你自己的**小游戏 AppID**。导入步骤见包内「使用说明.md」或 [微信版说明](wechat/使用说明.md)。

支持七种尺寸、后台出题和唯一解复核、详解图示提示、整颗棋子返回/重做、黑白/01、计时和本机存档、每日挑战及本机成绩。手机提示面板独立滚动，完成时弹出成绩。内置 38 题全部重新审核，不含答案字段。

```sh
npm ci --ignore-scripts
npm run check
npm run build:wechat
npm run test:wechat
npm run test:wechat:browser # 首次执行前 npx playwright install chromium
npm run package:wechat
```

输出 `artifacts/black-white-sudoku-wechat-1.0.2.zip` 和 `.zip.sha256`；构建时可设置 `WECHAT_APPID`。已通过工程、wx 接口模拟及 Canvas 浏览器测试；微信开发者工具和 iOS/Android 真机验收尚待 AppID 拥有者完成，详见 [验收范围](wechat/验收说明.md)。本 ZIP 不是已发布体验版二维码。

## 网页版

在线游玩：**[黑白之间 · 黑白数独](https://uau9.github.io/black-white-sudoku/)**。

原生 HTML/CSS/JavaScript，无第三方字体、追踪脚本或 CDN。支持 4～16 偶数阶棋盘、黑白/01 显示、撤销/重做、计时、自动保存、逐步逻辑提示、每日一题和本机成绩。出题及复杂提示使用 Web Worker，支持取消；题库发布数据不包含答案。

↶「返回」会直接清空最近落子的格子；同一格换过颜色也只需返回一次，↷ 可恢复原棋色。逻辑提示提供三步详解、实际格子图示和可展开的反证过程；手机提示模式固定显示上方棋盘，下方说明独立滚动。解完会弹出成绩卡，关闭后仍有完成横幅。

```sh
npm ci --ignore-scripts
npm run build:web
npm run serve:web
```

打开本地 `http://localhost:3000/`。`site/` 是静态发布目录，所有资源均使用相对路径，支持 `/black-white-sudoku/` 项目子路径。

首次发布：仓库 **Settings → Pages → Build and deployment → Source → GitHub Actions**。主分支推送后，`Deploy GitHub Pages` 工作流依次运行核心/状态测试、题库复核、浏览器测试，再部署。私有仓库的 Pages 支持取决于 GitHub 套餐；此项目不会自动改变仓库可见性。部署详情与限制见 [网页版说明](docs/web.md)。

浏览器回归测试：

```sh
npx playwright install chromium
npm run test:browser
# 使用系统 Chromium 时：CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser
```

每日题库固定 31 题，按 UTC 日期循环，不承诺每天永久不重复。成绩与当前一局仅保存在当前浏览器；切换题目会先确认替换已有落子。无账号、云同步或排行榜。

## 开始

需要 Node ≥22.18（建议 24 LTS）与 npm。

```sh
cd black-white-sudoku
npm ci --ignore-scripts
npm run check
npm run test:coverage
npm run benchmark
```

`npm run build` 生成 `dist/` 的 ESM 和 `.d.ts`。核心独立于 Node/DOM/微信平台；微信客户端通过 esbuild 单独打包。Playwright 仅为开发测试依赖，不进入客户端。

## 使用核心

```ts
import { generatePuzzle, publishPuzzle, nextHint, solve, validate } from './dist/index.js';

const authored = generatePuzzle(8, { seed: 20261213 });
const publicPuzzle = publishPuzzle(authored); // 再审唯一解与逻辑完成，不包含答案
const step = nextHint(publicPuzzle.clues);
if (step.status === 'hint') {
  // 交给应用层展示 step.hint.explanation、evidence、target 和 value。
}
const checked = solve(publicPuzzle.clues);
if (checked.status === 'unique') {
  validate(checked.solutions[0]!, 'complete');
}
```

`generatePuzzle` 为离线编题入口，其 `solution` 仅供编题审核，不应发送到客户端。运行中的玩家棋盘应由应用层另行维护。下一步提示针对当前传入棋盘推理，不知道玩家此前是否填错；错误导致全局无解而尚无局部矛盾时，逻辑引擎也可能继续提示或卡住。需要完整可解性诊断时调用精确求解器。

## 题库命令

```sh
npm run bank -- --size 8 --count 3 --seed 42 --out artifacts/bank.json
npm run bank -- --verify artifacts/bank.json
```

生成时按递增 uint32 种子尝试，逐题精确复核、逻辑验收并按完整线索内容去重；候选不足则失败，不写出不完整题库。`--verify` 不能与其他参数组合。大尺寸出题可能耗时，应离线执行。这里只消除完全相同的题目，旋转、转置、黑白互换视为不同题；可在内容策划阶段增加等价去重。

## 数据与 API

- `Board = { size, cells }`：4～16 的偶数阶；按行排列；-1 空、0 白、1 黑。黑白/01 仅是显示选择。
- `createBoard`、`setCell` 返回独立数组；TypeScript 的只读限制不是运行时冻结，跨信任边界始终重新检查。
- `validate(board, 'partial'|'complete')` 返回冲突与坐标；结构错误抛异常；局部合法不等于有解。
- `solve(board, { maxNodes?, maxWork?, seed? })` 返回 none/unique/multiple/unknown、最多两个解与工作统计；unknown 可能已找到一个解，但未证明唯一。
- `nextHint` 返回 hint/solved/stalled/contradiction。`solveLogic` 返回步骤、最终棋盘及 solved/stalled/contradiction/limit。反证仅一层，可通过 `allowContradiction:false` 禁用。
- `rateDifficulty` 从实际推理轨迹评级，输出规则分布、步数、分数、反证信息与版本。未解完为 ungraded。
- `generatePuzzle(size, { seed, maxRemovals?, requireLogic?, maxNodes?, maxWork? })` 默认仅接受逻辑可解题；maxRemovals 是尝试删线索的次数，不是指定难度或空格数。
- `auditPuzzle`、`publishPuzzle`、`verifyPublished` 构成发布门。预算耗尽、多解、无解、逻辑未完成、答案/元数据不一致均拒绝。

搜索默认预算为 100,000 节点、20,000,000 工作单位/次；逻辑默认最多填 256 格，每个反证分支最多 256 个基础步骤。预算是确定性的计数，不是毫秒时限。高阶同步计算需在未来客户端使用 worker 或分帧。

## 文档与状态

- [需求与范围](docs/requirements.md)
- [技术选型及算法架构](docs/architecture.md)
- [验收标准与测试说明](docs/acceptance.md)
- [项目路线图](docs/roadmap.md)
- [开发进度与测量记录](docs/progress.md)
- [协作规范](AGENTS.md)

已实现规则、精确求解、解释性逻辑、确定性出题、发布复核、本地题库工具、可玩的网页版及微信小游戏工程。微信真机验收、平台发布与 iOS 适配仍待后续。难度是待真人标定的 v1 模型，不保证最少线索、视觉对称、指定等级命中或任意种子均在预算内完成。
