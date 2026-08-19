# DeepSeek Harness Desktop

把 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`@deepseek-ai/dsh` 的 Web 界面）包装成一个 macOS 桌面应用：**双击打开、关窗退出**，不用再手动开浏览器、敲命令。

> 一句话说明：这是一个"套壳"项目——本体是 DeepSeek 官方的 Harness，本仓库只提供桌面外壳。每个用户装好后仍需使用自己的 DeepSeek 账号。

## 效果

- 双击 → 自动启动本地 Harness 服务 → 弹出原生窗口
- 如果本地服务已在运行，直接复用，不会重复启动
- 关闭窗口 → 自动停掉由本应用启动的服务

## 需要准备

- Node.js（建议 22+，在 v24 上测试通过）
- npm

## 本地运行

```bash
npm install
npm start
```

## 打包成 .app

```bash
npm run dist
```

产物在 `dist/mac-arm64/DeepSeek Harness.app`。

## 自测

```bash
node test-spawn.js 3099
```

## 已知限制

- 应用未做苹果代码签名，发给别人时对方需要「右键 → 打开」才能运行。
- 本仓库只包含"外壳"代码；Harness 本体（`@deepseek-ai/dsh`）通过 npm 安装，其版权归 DeepSeek 所有（MIT）。
- 本项目与 DeepSeek 官方无隶属关系。

## License

[MIT](LICENSE)
