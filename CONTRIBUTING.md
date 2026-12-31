# 开发与验证

使用 Node.js 24、npm 和 Git。校验安装包还需要 PowerShell 7。构建和自动测试都可以在独立目录完成，无需访问个人游戏库。

## 本地开发

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
```

- `npm run typecheck` 检查 TypeScript 类型。
- `npm run build` 从 `plugin/src/index.tsx` 编译出 `plugin/main.js`。
- `npm test` 检查类型、构建插件，并测试坐标换算、系列、多榜单、旧数据读取和中英文文案。
- `npm run doctor` 对构建结果执行 LunaBox 2.2.0 严格检查。
- `npm run pack` 重新构建，附上许可文件，生成 `LunaBox-Ladder.zip`。

## 宿主集成测试

测试会在 Node.js 中执行所选 LunaBox 源码里的 JavaScript 运行时，请使用可信源码。以下命令只检出测试需要的文件。

```sh
git clone --depth 1 --branch v2.3.0 --filter=blob:none --sparse https://github.com/Saramanda9988/LunaBox.git .lunabox
git -C .lunabox sparse-checkout set --no-cone /packages/backend/plugin/sdk_runtime.js
npm run test:host
```

已有本地源码时，设置环境变量 `LUNABOX_SOURCE` 指向 LunaBox 源码根目录即可。CI 分别验证 2.3.0 的容器布局回调和 2.2.0 的网格测量。单独测试 2.2.0 时，请检出该版本的 `packages/backend/plugin/sdk_runtime.go`。

集成测试用内存游戏库模拟拖动、搜索、榜单操作和重载。修改界面后，请另用 LunaBox 桌面版检查缩放、悬停、拖放和弹窗。

## 提交变更

- 使用 UTF-8 和 LF，遵循仓库中的 EditorConfig 和 Prettier 配置。
- 修改文案时同步更新 `plugin/locales` 里的中英文资源。修改存储格式时保留旧版读取路径，并补充迁移测试。
- 提交前运行 `git diff --cached --check`。请勿提交个人游戏库、日志、访问令牌、安装包或生成的 JavaScript 文件。界面截图请使用演示数据。

## 发布检查

1. 对齐 `plugin/plugin.json` 和 `package.json` 的版本，更新依赖锁文件及变更记录。
2. 在干净的同一提交上运行 `npm run verify` 和 `npm run test:host`，通过 PowerShell 7 运行 `./tests/check-package.ps1` 校验安装包。
3. 运行 `git archive --format=zip --prefix=LunaBoxLadder/ --output=LunaBox-Ladder-source.zip HEAD`，从该提交导出源码。
4. 运行 `node --test tests/release.mjs`，用本地安装包和模拟接口验证发布规则。测试不需要令牌。
5. 在 GitHub 创建 Release 草稿，标签采用 `v主版本.次版本.修订号`，例如 `v1.6.0`。选择已合入 `main` 的提交，写好更新说明，附上 `LunaBox-Ladder.zip` 和 `LunaBox-Ladder-source.zip`，保留许可文件和版权声明。确认附件上传完成后再发布。

## 同步到 LunaBox 插件市场

推送分支、创建标签、运行 CI、保存草稿都不会同步市场。测试版本请勾选 **Set as a pre-release**，标签可用 `v1.6.0-beta.1`。预发布和带后缀的版本都会跳过上传。请从 GitHub 发布页或用个人账号登录的 `gh release create` 发布正式版。其他工作流用默认 `GITHUB_TOKEN` 创建的 Release [不会触发后续工作流](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)。

正式发布后，`Ladder release` 记录发布信息，`Sync Ladder to Umbra` 在默认分支核对 Release、标签、提交、原始附件、SHA-256 和包内清单。验证通过后，将安装包和 Release 正文提交给游戏天梯（`game-ladder`，编号 17）。源码包留在 GitHub。可在 Actions 任务摘要中查看发布或待审状态。

按 [LunaBox 官方示例](https://github.com/Saramanda9988/LunaBox-plugins#umbra-setup) 配置 GitHub 的 `umbra` 环境，仅允许 `main` 分支部署。环境变量 `UMBRA_API_URL` 填 `https://api.umbrae.cc`。在 [Umbra](https://app.umbrae.cc/market/dev/tokens) 创建仅限游戏天梯的发布令牌，保存为该环境的密钥 `UMBRA_PUBLISH_TOKEN`。

上传超时时先核对市场版本记录。如果市场尚未收到版本，可在 14 天内重新运行失败的同步任务。缺少附件或原包被替换时，需用新版本发布。编辑 Release 正文不会再次上传。
