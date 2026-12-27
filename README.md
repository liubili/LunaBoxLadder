# LunaBox 游戏天梯

[![最新版本](https://img.shields.io/github/v/release/liubili/LunaBoxLadder?color=4773ac)](https://github.com/liubili/LunaBoxLadder/releases/latest)
[![发布包总下载量](https://img.shields.io/github/downloads/liubili/LunaBoxLadder/total?color=27867c)](https://github.com/liubili/LunaBoxLadder/releases)
[![GitHub Stars](https://img.shields.io/github/stars/liubili/LunaBoxLadder?style=flat&color=e0a333)](https://github.com/liubili/LunaBoxLadder/stargazers)
[![许可证](https://img.shields.io/badge/license-AGPL--3.0--only-7160aa)](LICENSE)

把 [LunaBox](https://github.com/Saramanda9988/LunaBox) 游戏库里的作品拖到坐标图上，按单作或系列排出自己的榜单。你可以用左右两端表示「剧情」和「萌」，用高度表示喜好程度，也可以为每张榜单设置不同的方向名称、零点和颜色。

![同一张游戏天梯，左上为分栏引线，右下为小卡片](previews/cover.png)

*开发版预览 · 同一张榜单，左上用引线连接分栏卡片，右下直接在坐标上显示游戏封面。*

## 安装

适用于 LunaBox 2.2.0 至 3.0 之前的版本，桌面交互在 Windows 版 2.2.0 上验证。

1. 获取安装包 `LunaBox-Ladder.zip`。如果手里只有源码，按下方的[构建步骤](#构建与测试)生成安装包。
2. 在 LunaBox 打开「插件 → 我的插件 → 从 ZIP 安装」，选择安装包并启用「游戏天梯」。
3. 从左侧「游戏天梯」进入，鼠标移到底部游戏库，拖入第一部作品。新建榜单初始为空。

升级后如仍显示旧界面，在插件详情页点「重新加载」。`LunaBox-Ladder-source.zip` 是开发用源码包。

[全页天梯](previews/chart.png) · [完整卡片](previews/full.png) · [显示设置](previews/settings.png) · [展开底部游戏库](previews/library.png) · [底部为零](previews/bottomzero.png)

## 多张排行榜

点左上角的榜名可切换、新建、重命名、复制或删除排行榜。复制会带上作品、系列、位置、坐标轴和配色。各榜单独保存，卡片大小设置共用。删除前会再次确认，最后一张榜单会保留。

点右上角的调色板，选择左背景、右背景、轴线刻度或四个方向的文字，再点颜色。也可以输入六位色值，点「预览」后继续调其他颜色。背景浓度可以调到 8%～100%。点「应用」保存。修改方向名称和零点请点「坐标轴」。

[管理榜单](previews/boards.png) · [调整配色](previews/palette.png)

## 系列排行

点击图上或游戏库里的任一作品，选择「合并为系列」。给系列起名，搜索并勾选其他作品，点「保存系列」。同一个系列在当前榜只占一个名次，封面拼图最多展示三部。拖动图中系列或抽屉里的任何成员，都能移动整组。搜索系列名称可以找到组内成员。

点系列可查看成员、编辑、拆成单作或整组移出榜单。主作品在编辑时固定，取消勾选的其他作品会单独上榜。如果要让主作品也退出系列，可以先拆开再重组。想保留原来的单作位置，建议先复制一张榜单再合并。

[系列榜](previews/series.png) · [编辑系列](previews/members.png) · [拆分系列](previews/split.png)

## 排行

- 鼠标移到底部「游戏库」，抽屉会滑出。移开后自动收起。点击抽屉空白处、书签或「搜索和筛选」可以固定，右侧下箭头收起。固定后图会缩短，方便把游戏拖到榜尾。
- 从抽屉把封面拖到图中。预览会显示横纵坐标，出现「取消」时松手会保留原位置。越靠上排位越高。重复拖入同一款游戏会移动原来的卡片。
- 固定后可以用游戏名、别名或厂商搜索，筛选未上榜、已上榜、已通关或游玩中的游戏。点击翻页按钮，或在卡片上滚动鼠标滚轮翻页。
- 点图上的游戏可输入坐标或移出天梯。点标题旁的数量，打开按高度排列的榜单，重叠的游戏也能从这里选中。工具栏支持撤销本次访问中最近的 50 次修改。
- 右上角「显示设置」和插件设置页都能切换完整卡片、小卡片、仅标题。图中游戏可缩放至 60%～160%，抽屉卡片宽度可设为 80～170 像素。小窗口会按可用高度限制封面尺寸。设置自动保存，「恢复默认」会重置显示选项并保留排行。
- 点任意方向名称或「坐标轴」修改四个方向的文字。横轴零点可选左、居中或右，纵轴可选底部、居中或顶部。居中是 −100 到 100，底部为零时从 0 向上到 100。切换零点和调整窗口大小均保留相对位置。

## 数据与限制

游戏列表通过 LunaBox 的 `games.list` 读取。封面和厂商跟随游戏库，标记为 NSFW 的封面默认模糊。插件不修改游戏记录。多张排行榜保存在本机插件存储的 `boards.v2`，按游戏 ID 关联。首次打开时自动读取旧版 `board.v1`，第一次修改后保存为新格式，原有 `board.v1` 保留。缺失游戏保留位置，可以从榜单移出。

每张图最多 180 款游戏，系列内每一部都计入上限。图中超过 110 个排名项后会自动切换为标题，以控制页面节点数。密集位置可能重叠。LunaBox 2.2.0 提供相对拖动距离，插件按封面分区估算抓取点，拖动时在独立图层显示预览，松手后保存。放置时可能有少量偏差，需要精确定位时可点卡片输入坐标。

## 构建与测试

使用 Node.js 24 和 npm，在项目根目录执行以下命令。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
```

`verify` 会依次运行类型检查、构建、单元测试、插件严格检查和打包。生成的 `LunaBox-Ladder.zip` 位于项目根目录。宿主集成测试和安装包校验见[开发指南](CONTRIBUTING.md)。

## 许可证

游戏天梯采用 [GNU AGPL 第 3 版](LICENSE)（`AGPL-3.0-only`）。版权与许可声明见 [NOTICE](plugin/NOTICE)。LunaBox 及其 SDK 由各自的维护者提供。

## Star 趋势

<a href="https://www.star-history.com/#liubili/LunaBoxLadder&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=liubili/LunaBoxLadder&amp;type=Date&amp;theme=dark">
    <img alt="LunaBoxLadder 的 GitHub Star 数量变化" src="https://api.star-history.com/svg?repos=liubili/LunaBoxLadder&amp;type=Date" width="800">
  </picture>
</a>
