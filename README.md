# 12138 - DoIT

个人任务看板与技术栈月度总结系统，支持本地部署与局域网跨设备访问。

## 功能概览

- **多视图看板与列表**：左侧支持按「全部任务」「今日任务」「收件箱」与「工作 / 学习 / 生活 / 未来计划」分类浏览；主区域支持「待处理」「进行中」「已完成」三栏看板拖拽流转，也可切换为列表视图并按状态、优先级、关键词快速筛选。
- **独立任务详情大页面**：支持 Markdown 编辑/实时预览、代码高亮、本地选图 / 拖拽上传 / `Ctrl+V` 直接粘贴截图（支持 PNG/JPG/WebP/SVG 等），以及自动保存与高清灯箱查看。
- **Agent 协同录入**：临时工作可直接口头告诉 Agent，由 Agent 通过 `bin/doit.mjs` 或本地 REST API 录入，网页端通过 SSE 实时同步显示。
- **月度技术栈总结**：在侧边栏「成长回顾 → 月度总结」中按月记录技术栈扩展路径节点与学习复盘正文。

---

## 迁移到新电脑部署指南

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

### 3. 本地与局域网访问

- 本机浏览器访问：`http://localhost:3218`
- 同一局域网其他设备访问：`http://<部署机局域网IP>:3218`
- 所有上传图片均采用同源相对路径 `/uploads/...`，在任意主机名或端口下均可正常加载。

### 4. 数据备份与多机迁移说明

- 所有任务记录与月度总结均保存在本地 `data/db.json`，上传图片保存在 `data/uploads/`。
- `.gitignore` 已忽略 `data/`、`dist/` 与 `node_modules/`，后续在各设备拉取代码更新（`git pull && npm run build`）不会覆盖业务数据。
- 如需迁移历史数据，只需将原电脑的 `data/` 整个目录复制到新电脑项目根目录下并重启服务即可。

---

## Agent CLI 用法

```bash
node bin/doit.mjs add --title "修复驱动低温读数异常" --desc "检查采样轮数与除数" --status in_progress --cat work --priority P2 --due 2026-12-10 --tags "SARADC,驱动" --image ./screenshot.png
node bin/doit.mjs list [--status pending|in_progress|done]
node bin/doit.mjs move <todo_id> done
node bin/doit.mjs delete <todo_id>
```
