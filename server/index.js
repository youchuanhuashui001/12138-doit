import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import {
	ROOT_DIR,
	UPLOADS_DIR,
	DB_FILE,
	ensureDataDirs,
	readDb,
	createTodo,
	updateTodo,
	deleteTodo,
	saveMonthlySummary,
	deleteMonthlySummary
} from './store.js';

const PORT = Number(process.env.PORT) || 3218;
const HOST = process.env.HOST || '0.0.0.0';
const DIST_DIR = path.join(ROOT_DIR, 'dist');

ensureDataDirs();

const app = express();
app.use(express.json({ limit: '10mb' }));

// SSE 客户端集合
const sseClients = new Set();

/**
 * 向所有已连接的浏览器客户端广播最新状态
 */
function broadcastState() {
	if (sseClients.size === 0) {
		return;
	}
	try {
		const payload = JSON.stringify(readDb());
		for (const res of sseClients) {
			res.write(`event: sync\ndata: ${payload}\n\n`);
		}
	} catch {
		// 忽略瞬时读取异常
	}
}

// 监听本地数据库文件变更，支持 CLI 离线或外部写入后自动同步到页面
let watchTimer = null;
try {
	fs.watch(path.dirname(DB_FILE), (eventType, filename) => {
		if (filename === path.basename(DB_FILE)) {
			clearTimeout(watchTimer);
			watchTimer = setTimeout(() => {
				broadcastState();
			}, 120);
		}
	});
} catch {
	// 部分文件系统可能不支持 fs.watch，此时仍依赖 API 广播与前端焦点刷新
}

// 配置文件上传中间件
const storage = multer.diskStorage({
	destination: (_req, _file, cb) => {
		ensureDataDirs();
		cb(null, UPLOADS_DIR);
	},
	filename: (_req, file, cb) => {
		const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
		const safeExt = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '.png';
		const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
		const rand = crypto.randomBytes(5).toString('hex');
		cb(null, `${stamp}-${rand}${safeExt}`);
	}
});

const upload = multer({
	storage,
	limits: { fileSize: 20 * 1024 * 1024 },
	fileFilter: (_req, file, cb) => {
		if (file.mimetype && file.mimetype.startsWith('image/')) {
			cb(null, true);
		} else {
			cb(new Error('仅支持上传图片文件'));
		}
	}
});

// 同源托管上传图片与前端静态产物
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

if (fs.existsSync(DIST_DIR)) {
	app.use(express.static(DIST_DIR));
}

// SSE 实时同步接口
app.get('/api/events', (req, res) => {
	res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
	res.setHeader('Cache-Control', 'no-cache, no-transform');
	res.setHeader('Connection', 'keep-alive');
	res.flushHeaders?.();

	sseClients.add(res);
	res.write(`event: sync\ndata: ${JSON.stringify(readDb())}\n\n`);

	const heartbeat = setInterval(() => {
		res.write(': ping\n\n');
	}, 25000);

	req.on('close', () => {
		clearInterval(heartbeat);
		sseClients.delete(res);
	});
});

// 获取全量数据
app.get('/api/state', (_req, res) => {
	const db = readDb();
	res.json({
		...db,
		serverTime: new Date().toISOString()
	});
});

// 上传单张或多张图片
app.post('/api/upload', upload.array('files', 12), (req, res) => {
	const files = Array.isArray(req.files) ? req.files : [];
	if (files.length === 0) {
		return res.status(400).json({ error: '未收到图片文件' });
	}
	const uploaded = files.map((file) => ({
		id: `img_${crypto.randomBytes(6).toString('hex')}`,
		url: `/uploads/${file.filename}`,
		name: Buffer.from(file.originalname || file.filename, 'latin1').toString('utf8')
	}));
	res.status(201).json({ files: uploaded });
});

// 新建任务（供网页端和 Agent 调用）
app.post('/api/todos', async (req, res) => {
	try {
		const todo = await createTodo(req.body || {});
		broadcastState();
		res.status(201).json({ todo });
	} catch (err) {
		res.status(400).json({ error: err.message || '创建任务失败' });
	}
});

// 更新任务状态或内容
app.patch('/api/todos/:id', async (req, res) => {
	try {
		const todo = await updateTodo(req.params.id, req.body || {});
		if (!todo) {
			return res.status(404).json({ error: '未找到对应任务' });
		}
		broadcastState();
		res.json({ todo });
	} catch (err) {
		res.status(400).json({ error: err.message || '更新任务失败' });
	}
});

// 删除任务
app.delete('/api/todos/:id', async (req, res) => {
	const ok = await deleteTodo(req.params.id);
	if (!ok) {
		return res.status(404).json({ error: '未找到对应任务' });
	}
	broadcastState();
	res.json({ ok: true });
});

// 保存月度总结（手动填写技术栈扩展路径）
app.put('/api/summaries/:month', async (req, res) => {
	try {
		const summary = await saveMonthlySummary(req.params.month, req.body || {});
		broadcastState();
		res.json({ summary });
	} catch (err) {
		res.status(400).json({ error: err.message || '保存月度总结失败' });
	}
});

// 删除指定月份的月度总结
app.delete('/api/summaries/:month', async (req, res) => {
	try {
		const ok = await deleteMonthlySummary(req.params.month);
		if (!ok) {
			return res.status(404).json({ error: '未找到对应月份的总结' });
		}
		broadcastState();
		res.json({ ok: true });
	} catch (err) {
		res.status(400).json({ error: err.message || '删除月度总结失败' });
	}
});

// 错误处理
app.use((err, _req, res, _next) => {
	res.status(400).json({ error: err.message || '请求处理失败' });
});

// 前端路由兜底
app.get('/{*splat}', (req, res, next) => {
	if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
		return next();
	}
	const indexPath = path.join(DIST_DIR, 'index.html');
	if (fs.existsSync(indexPath)) {
		return res.sendFile(indexPath);
	}
	return res.status(200).send('12138 - DoIT API 服务运行中，请先执行 npm run build 生成前端静态文件。');
});

/**
 * 列出本机可用的访问地址（含 Tailscale CGNAT 网段提示）
 */
function getAccessUrls(port) {
	const urls = [`http://127.0.0.1:${port}`];
	const interfaces = os.networkInterfaces();
	for (const [name, addrs] of Object.entries(interfaces)) {
		if (!addrs) {
			continue;
		}
		for (const addr of addrs) {
			if (addr.family === 'IPv4' && !addr.internal) {
				const tag = name.toLowerCase().includes('tailscale') || addr.address.startsWith('100.')
					? ' [Tailscale]'
					: '';
				urls.push(`http://${addr.address}:${port}${tag}`);
			}
		}
	}
	return urls;
}

app.listen(PORT, HOST, () => {
	console.log(`12138 - DoIT 服务已启动 (监听 ${HOST}:${PORT})`);
	for (const u of getAccessUrls(PORT)) {
		console.log(`  访问地址: ${u}`);
	}
});
