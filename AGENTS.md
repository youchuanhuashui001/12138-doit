# 12138 - DoIT 项目与 Agent 协同录入规范

本仓库是本地部署的个人任务看板与技术成长月度总结系统（名称：`12138 - DoIT`）。

## 当用户直接口头告诉 Agent 临时任务时

如果用户在对话中要求记录临时工作（例如：“帮我记一下……”、“把这个截图加到待办里”），Agent 应直接通过本项目的 CLI 工具录入任务，无需让用户打开网页手动填写：

```bash
node bin/doit.mjs add --title "简短任务标题" --desc "详细描述文字" --status in_progress
```

参数说明：
- `--title`：任务标题（必填）
- `--desc`：任务详细描述（支持 Markdown 多行）
- `--status`：`pending`（待处理，默认）、`in_progress`（进行中）、`done`（已完成）
- `--cat`：任务分类（`work`、`study`、`life`、`someday`、`inbox`）
- `--priority`：优先级（`P1`、`P2`、`P3`、`P4`）
- `--due`：截止日期（`YYYY-MM-DD`）
- `--tags`：标签列表（逗号分隔，如 `"SPI,调试"`）
- `--image`：本地图片路径，可重复多次传入以附加多张图片

其他常用操作：
- 查看当前所有任务：`node bin/doit.mjs list`
- 切换任务状态：`node bin/doit.mjs move <todo_id> <in_progress|pending|done>`
- 删除任务：`node bin/doit.mjs delete <todo_id>`

## 编码规范
- 所有源码统一使用 TAB 缩进（TAB 宽度 8）。
- 仅使用同源相对路径 `/uploads/...` 引用上传图片，确保本机与局域网任意地址访问时正常渲染。
