# 12138 - DoIT

个人任务看板与技术栈月度总结系统，支持本地部署并通过 Tailscale 跨设备访问。

## 功能概览

- **三栏看板与聚焦列表**：默认以「进行中」「未完成」「已完成」三栏呈现，支持跨列拖拽、一键流转及关键词检索，可随时切换为纵向聚焦列表。
- **富文本描述与图片渲染**：支持网页端录入、拖拽上传与剪贴板 `Ctrl+V` 直接粘贴截图，点击缩略图可打开高清灯箱浏览。
- **Agent 协同录入**：临时工作可直接告诉 Agent，由 Agent 通过 `bin/doit.mjs` 或本地 REST API 录入，网页端通过 SSE 实时同步显示。
- **月度技术栈总结**：位于页面底部，按月手动记录技术栈扩展路径节点与学习复盘正文。

---

## 迁移到新电脑完整部署指南

### 1. 拉取仓库并安装构建
在目标部署电脑上执行（要求 Node.js `>= 20`）：

```bash
git clone https://github.com/youchuanhuashui001/12138-doit.git
cd 12138-doit
npm install
npm run build
```

> 若目标机器位于国内网络，可使用镜像安装依赖：
> `npm install --registry=https://registry.npmmirror.com`

### 2. 启动服务（二选一）

**方式 A：直接前台运行验证**
```bash
npm start
```
默认监听 `0.0.0.0:3218`，可通过环境变量 `PORT=其他端口 npm start` 修改端口。

**方式 B：一键注册 Linux 后台常驻服务（推荐）**
```bash
bash bin/setup-service.sh
```
脚本会自动识别新电脑上的项目目录与 `node` 路径，安装并启动 `systemd --user` 服务（如需指定端口可传参，如 `bash bin/setup-service.sh 8080`）。若希望服务器重启后无人登录时也自动拉起，请执行一次：
```bash
sudo loginctl enable-linger $USER
```

### 3. 通过 Tailscale 从其他电脑访问

1. 确保部署机与访问端电脑均已登录同一 Tailscale 账号并在线。
2. 在部署机查看 Tailscale IP：
   ```bash
   tailscale ip -4
   ```
3. 在其他电脑或手机浏览器中打开：
   ```text
   http://<部署机Tailscale-IP>:3218
   ```
   所有图片均采用同源相对路径 `/uploads/...`，可直接在 Tailscale 内网正常加载与上传。

### 4. 数据备份与多机迁移说明

- 所有任务记录与月度总结均保存在本地 `data/db.json`，上传图片保存在 `data/uploads/`。
- `.gitignore` 已忽略 `data/`、`dist/` 与 `node_modules/`，后续在各设备拉取代码更新（`git pull && npm run build`）不会覆盖业务数据。
- 如需迁移历史数据，只需将原电脑的 `data/` 整个目录复制到新电脑项目根目录下并重启服务即可。

---

## Agent CLI 用法

```bash
node bin/doit.mjs add --title "修复内网证书配置" --desc "检查本地端口转发" --status in_progress --image ./screenshot.png
node bin/doit.mjs list
node bin/doit.mjs move <todo_id> done
node bin/doit.mjs delete <todo_id>
```
