# 技术决策

<a id="bb-f22386d7f7223d78"></a>
## 创建 0xBB2B/dusk-bell-garden 公开仓库，通过 GitHub Actions 发布 GitHub Pages。

用户决策 · 2026-12-25 发布请求和仓库选项答复

使用 GitHub 的仓库、Actions 和 Pages。公开网页提供游戏，仓库供查看源码和项目资源。

<a id="bb-0051ba03460a40a8"></a>
## 按明确的项目文件范围导入，保持原游戏行为与离线体验。网页只发布游戏运行文件。

Agent 决策 · 原始项目目录、入口资源路径和构建脚本

同步游戏源码、测试、打包工具、说明、项目美术及预览。排除隐藏配置、原有工作日志、凭据和系统文件。Pages 上传独立目录，保留相对资源路径。

<a id="bb-9156bcc929d0fa92"></a>
## 用项目现有 Node.js 和 GitHub 官方 Actions 构建，首次发布限定当前分支的创建事件，后续由 main 更新或手动发布。

Agent 决策 · 仓库发布与审核范围、GitHub Pages 返回地址和官方稳定版本

Node.js 26 LTS 与本地大版本一致，使用 GitHub 托管 Linux 环境和官方 checkout v7.0.1、setup-node v7.2.0、upload-pages-artifact v5.0.1、deploy-pages v5.0.1。工作流按完整提交号固定，部署只授予 pages 和 id-token 写权限。站点使用账号已验证域名下的 /dusk-bell-garden/，新仓库开启 HTTPS。
