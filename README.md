# 中文宝宝起名（chinese-baby-naming）

一个 Claude Code skill，用于中文宝宝起名、成人改名与字辈分析。结合古典文学（《诗经》《楚辞》、唐宋诗词、成语、自然意象）为每个候选名提供**真实出处**（篇章名 + 原文）与寓意，并可选叠加八字喜用神、五格三才、81 数理、生肖纳音神煞、音律等命理维度（按康熙/繁体笔画计算）。

> 命理内容（八字 / 五格 / 生肖 / 神煞）属传统文化视角，输出仅供娱乐参考，不作科学预测。

> **这是 skill，不是 npm 包**：主要在 **Claude Code** 里使用——在对话中说「给宝宝起名 / 成人改名」，skill 会引导走完整流程（收集信息 → 排盘 → 出方案）。`scripts/` 下的脚本是 skill 内部调用的命理计算工具，也可以单独手动运行做快速核验。安装方式见下方[安装](#安装)。

## 功能特性

- **出处硬规则**：每个候选字/名必须给出真实出处，格式 `《篇章名》"原文"`；查不到就明说，严禁编造。
- **命理定盘**：五格三才、81 数理、生肖宜忌、纳音神煞，全部按康熙字典笔画计算。
- **预产期区间预算方案**：未出生、仅知预产期区间时，逐日排盘 + 五格锁死 + 喜用神分档初判。
- **字辈多轨**：固定字辈 / 不固定字辈 / 两套并行对比。
- **离线确定性脚本**：可复跑核验，结论可回溯。
- **信息卡交互收集**：字数 / 风格 / 期望 / 字辈 / 避讳逐项收集，不跳过不默认。

## 目录结构

```
chinese-baby-naming/
├── SKILL.md                      # skill 主文件（工作流 + 硬规则）
├── package.json                  # 依赖声明
├── scripts/
│   ├── score.mjs                 # 五格三才评分 + --best 最佳五格模型
│   ├── generate.mjs              # 批量候选生成（按最佳模型分组 + 全局名次）
│   ├── bazi-range.mjs            # 预产期区间逐日排盘（缺时柱初判）
│   └── pool.mjs                  # 精选字库 + 网红字黑名单
└── references/
    ├── dictionaries/             # 命理字典（81数理/三才125/纳音/神煞/康熙笔画/五行字库/生肖…）
    ├── sources/name-sources.md   # 出处种子库
    └── taboo-pitfalls.md         # 用字红线与避讳
```

## 安装

### 前置要求

- **Claude Code**（作为 skill 使用时必需）
- **Node.js**（建议 18 或更高；脚本为 ESM `.mjs`，使用现代语法）
- 可选：**git**（用于克隆仓库）

> 关于 npm：本 skill **暂未发布到 npm**，不能 `npm install chinese-baby-naming`。下面的 `npm install` 只是安装脚本依赖的两个库，**不会把 skill 装进 Claude Code**。

### 方式一：作为 Claude Code skill 安装（推荐）

把仓库克隆到 Claude Code 的 skills 目录，再安装依赖：

```bash
mkdir -p ~/.claude/skills
git clone https://github.com/shaolin-wang/chinese-baby-naming.git ~/.claude/skills/chinese-baby-naming
cd ~/.claude/skills/chinese-baby-naming
npm install
```

> Windows 用户：`~` 即 `C:\Users\<你的用户名>`（等价于 `%USERPROFILE%`），上面的 `~/.claude/skills` 对应 `%USERPROFILE%\.claude\skills`。

装好后重启 Claude Code，直接说「帮我给宝宝起名」「成人改名」即可触发；也可用 `/chinese-baby-naming` 显式调用。

### 方式二：只跑脚本（不进 Claude Code）

如果你只是想单独跑命理计算脚本（不需要 Claude Code），克隆到任意目录并装依赖即可：

```bash
git clone https://github.com/shaolin-wang/chinese-baby-naming.git
cd chinese-baby-naming
npm install
```

### 依赖说明

`npm install` 安装两个**纯本地离线库**（不联网、不上传任何数据）：

| 包 | 作用 |
|---|---|
| `shunshi-kangxi-core` | 康熙字典笔画引擎（按繁体笔画计算） |
| `shunshi-naming-core` | 姓名学引擎：五格三才、81 数理、生肖宜忌 |

## 使用

所有脚本都在 `scripts/` 下，用 `node scripts/<脚本>.mjs <参数>` 运行。**所有笔画均按康熙（繁体）字典计算**，与简体字的笔画数可能不同。

### 1. 单个名字评分 —— `score.mjs`

对任意「姓 + 名」打分，输出五格、三才、凶数格与生肖宜忌：

```bash
node scripts/score.mjs 孔 彦瑾
```

输出示例（真实运行结果）：

```
孔彦瑾  (康熙笔画: 孔=4 彦=9 瑾=16)
五格: 天5(大吉) 人13(大吉) 地25(吉) 外17(吉) 总29(大吉)
三才: 土火土(大吉)
凶数格: 0  |  生肖(鼠): 彦(宜) 瑾(宜)
```

- 双字名：`node scripts/score.mjs <姓> <名>`
- 三字名（含字辈扩展公式）：`node scripts/score.mjs 孔 明德文`
- 第三个参数可指定生肖（默认「鼠」）：`node scripts/score.mjs 孔 彦瑾 龙`

### 2. 枚举某姓的最佳五格模型 —— `score.mjs --best`

列出「本姓 + 生肖」下所有「五格全吉/吉 + 三才吉」的模型，并给出每个格子可落的具体字：

```bash
node scripts/score.mjs --best 孔 鼠
```

输出（节选）：

```
=== 孔姓（康熙4画 · 天格5）五格全吉/吉 + 三才吉 可用模型与落字 ===
共 185 个可用模型（按可落字数降序）：

【1】天5 人15(大吉) 地21(大吉) 外11(大吉) 总25(吉)  三才土土木(吉)
    首字需 11 画（精选库 9 字 / 康熙常用字库约 524 字）：康(木) 茂(木·男) 启(木·男) …
    次字需 10 画（精选库 14 字 / 康熙常用字库约 501 字）：家(木) 起(木·男) …
```

### 3. 批量生成候选名 —— `generate.mjs`

按最佳模型分组，批量产出**合格名**（五格无凶/大凶 + 三才吉/大吉 + 生肖非忌），按综合评分降序：

```bash
node scripts/generate.mjs 孔 鼠 m      # 自由取名 · 男名（双字）
node scripts/generate.mjs 孔 鼠 f 某   # 固定字辈「某X」轨 · 女名
```

参数：

| 位置 | 参数 | 说明 | 取值示例 |
|---|---|---|---|
| 1 | 姓 | 单姓 | 孔 |
| 2 | 生肖 | 十二生肖之一 | 鼠 牛 虎 兔 龙 蛇 马 羊 猴 鸡 狗 猪 |
| 3 | 性别 | `m`=男，`f`=女 | m / f |
| 4（可选） | 字辈 | 固定字辈字，生成「字辈X」轨 | 某 |

> 提示：候选字来自内置「精选库」（`scripts/pool.mjs`），覆盖的字有限；笔画较多的姓氏可能组合不出合格名、返回「合格名共 0 个」。此时请改用 `--best` 看模型再人工配字，或到 `pool.mjs` 扩充字库。

### 4. 预产期区间逐日排盘 —— `bazi-range.mjs`

未出生、仅知预产期区间时，逐日排出年/月/日柱与日主五行（缺时柱，喜用神仅可初判）：

```bash
node scripts/bazi-range.mjs 2027-03-01 2027-03-15
```

输出（节选）：

```
区间 2027-03-01 ~ 2027-03-15  共 15 天
年柱 丁未（生肖 羊）· 月柱 壬寅（跨节气请复核）

| 日期 | 年 | 月 | 日柱 | 日主五行 | 阴阳 |
| 2027-03-01 | 丁未 | 壬寅 | 己卯 | 土 | 阴 |
| 2027-03-02 | 丁未 | 壬寅 | 庚辰 | 金 | 阳 |
```

### 参数速查

| 脚本 | 命令 | 作用 |
|---|---|---|
| score.mjs | `node scripts/score.mjs <姓> <名> [生肖]` | 单个名字评分 |
| score.mjs | `node scripts/score.mjs --best <姓> [生肖]` | 枚举全吉五格模型 |
| generate.mjs | `node scripts/generate.mjs <姓> <生肖> <m/f> [字辈]` | 批量生成合格名 |
| bazi-range.mjs | `node scripts/bazi-range.mjs <起> <止>` | 预产期区间排盘 |

## 免责声明

本项目所有命理计算与结论均为传统民俗视角，不构成任何医疗、法律或科学建议；起名请以家庭意愿与实名登记要求为准。

## License

[MIT](./LICENSE)
