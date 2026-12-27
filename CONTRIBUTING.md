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
git clone --depth 1 --branch v2.2.0 --filter=blob:none --sparse https://github.com/Saramanda9988/LunaBox.git .lunabox
git -C .lunabox sparse-checkout set --no-cone /packages/backend/plugin/sdk_runtime.go
npm run test:host
```

已有本地源码时，设置环境变量 `LUNABOX_SOURCE` 指向 LunaBox 源码根目录即可。CI 固定使用提交 `30c6417bd4e8294a294af0edc939270da1df8383`。

集成测试用内存游戏库模拟拖动、搜索、榜单操作和重载。修改界面后，请另用 LunaBox 桌面版检查缩放、悬停、拖放和弹窗。

## 提交变更

- 使用 UTF-8 和 LF，遵循仓库中的 EditorConfig 和 Prettier 配置。
- 修改文案时同步更新 `plugin/locales` 里的中英文资源。修改存储格式时保留旧版读取路径，并补充迁移测试。
- 提交前运行 `git diff --cached --check`。请勿提交个人游戏库、日志、访问令牌、安装包或生成的 JavaScript 文件。界面截图请使用演示数据。

## 发布检查

1. 对齐 `plugin/plugin.json` 和 `package.json` 的版本，更新依赖锁文件及变更记录。
2. 在干净的同一提交上运行 `npm run verify` 和 `npm run test:host`，通过 PowerShell 7 运行 `./tests/check-package.ps1` 校验安装包。
3. 运行 `git archive --format=zip --prefix=LunaBoxLadder/ --output=LunaBox-Ladder-source.zip HEAD`，从该提交导出源码。
4. 将安装包和对应源码包放在同一发布页供下载，保留许可文件和版权声明。
