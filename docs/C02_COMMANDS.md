# C02 官方指令目录核对

核对日期：2026-10-08。DSH 指 DeepSeek Harness；本轮静态目录采用官方 Web 界面的七项核心指令名称，说明改用中文概述。本地原型仅检索、填入及保存展示，不连接官方 command registry 执行。

官方 [Human Commands](https://deepseek-harness.github.io/deepseek-harness/en/reference/subsystems/commands) 说明候选由已装配插件注册，按具体 Agent 的作用域取得。因此目录随部署／插件组合变化，本静态目录不声称覆盖每个安装环境的动态插件或 Skill 指令。

| 指令 | 中文说明 | 官方注册源码 |
| --- | --- | --- |
| `/compact` | 压缩会话上下文 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/compaction/command-compact/src/index.ts) |
| `/goal` | 设置或查看任务目标 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/goal/command-goal/src/index.ts) |
| `/plan` | 进入或退出计划模式 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/plan/plan-mode/src/index.ts) |
| `/permission` | 切换权限预设 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/interaction/permission-presets/src/index.ts) |
| `/feedback` | 记录会话反馈 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/feedback/command-feedback/src/index.ts) |
| `/export` | 下载会话记录归档 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/session-query/session-log-export/src/index.ts) |
| `/model` | 选择会话模型 | [注册位置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-model-selection/src/client/index.ts) |

## 核对边界

- 区分 UI 斜杠指令与 Termux shell 的 `dsh web`／`dsh plugin` 等启动管理命令。
- `plan:policy` 是系统提示分区名，并不是该源码注册的斜杠指令，不放进候选。
- 不编造 Skill 名称；目录外插件的动态候选需后续连接官方 registry 才能反映当前安装。
- 中文描述不是官方逐字译文；指令名称保持源码原样。

检索交互也参考官方 [ui-input-trigger](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-input-trigger/README.md) 与 [ui-commands](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-commands/README.md) 的触发／候选／输入法语义。本轮没有移植这些依赖或宣称与官方执行端已经接通。

## 取回源码的 SHA-256

以下用于复核本次取回的 master 内容；后续 master 变化不改写本轮记录。

| 源码 | SHA-256 |
| --- | --- |
| `packages/compaction/command-compact/src/index.ts` | `fc3be3d7e672a15ec9521148d17ca66466ace34fe7b4ac1ba96aab89dc51730a` |
| `packages/goal/command-goal/src/index.ts` | `848444ac23f6a4c1f992fc5b10c1ba11d43106f9ce9a9fcc047973c512c3ce1f` |
| `packages/plan/plan-mode/src/index.ts` | `c8f1b027ea55a133dfaaed8026e2f7b38768a374c04d5171a6d1639288faa86b` |
| `packages/interaction/permission-presets/src/index.ts` | `74cde09ca3f6cd08283ba66c384e1c06dae164f1b92ec90dd3884ab94e177c38` |
| `packages/feedback/command-feedback/src/index.ts` | `03b5729262b3d8813c32f3a5b8f22b12f647ab430f9d1e70f2f2cf86fcb88f98` |
| `packages/session-query/session-log-export/src/index.ts` | `cdf779cb9fffca84365a4fe5af0efd1d196c1331c0dd309c942a9a235109b085` |
| `packages/client/ui-model-selection/src/client/index.ts` | `e91a027a6313af53186b99816316bdb3e4a7e24e910dca621c975df8de045951` |
