#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
	UPLOADS_DIR,
	ensureDataDirs,
	readDb,
	createTodo,
	updateTodo,
	deleteTodo,
	normalizeStatus,
	normalizeCategory,
	normalizePriority,
	normalizeDue,
	normalizeTags
} from '../server/store.js';

const API_BASE = process.env.DOIT_API_URL || `http://127.0.0.1:${process.env.PORT || 3218}`;

function parseArgs(argv) {
	const positionals = [];
	const flags = {};
	for (let i = 0; i < argv.length; i += 1) {
		const token = argv[i];
		if (token.startsWith('--')) {
			const key = token.slice(2);
			const next = argv[i + 1];
			if (next !== undefined && !next.startsWith('--')) {
				if (flags[key] === undefined) {
					flags[key] = next;
				} else if (Array.isArray(flags[key])) {
					flags[key].push(next);
				} else {
					flags[key] = [flags[key], next];
				}
				i += 1;
			} else {
				flags[key] = true;
			}
		} else {
			positionals.push(token);
		}
	}
	return { positionals, flags };
}

function toArray(val) {
	if (!val) {
		return [];
	}
	return Array.isArray(val) ? val : [val];
}

/**
 * 将本地图片文件复制到持久化 uploads 目录并返回相对路径对象
 */
function importLocalImages(imagePaths) {
	ensureDataDirs();
	const imported = [];
	for (const rawPath of imagePaths) {
		const absPath = path.resolve(rawPath);
		if (!fs.existsSync(absPath)) {
			throw new Error(`找不到本地图片文件: ${absPath}`);
		}
		const ext = path.extname(absPath).toLowerCase() || '.png';
		const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
		const filename = `${stamp}-${crypto.randomBytes(5).toString('hex')}${ext}`;
		const destPath = path.join(UPLOADS_DIR, filename);
		fs.copyFileSync(absPath, destPath);
		imported.push({
			id: `img_${crypto.randomBytes(6).toString('hex')}`,
			url: `/uploads/${filename}`,
			name: path.basename(absPath)
		});
	}
	return imported;
}

/**
 * 若本地 Web 服务正在运行，则走 HTTP API 确保 SSE 立即通知浏览器
 */
async function tryHttpRequest(method, urlPath, body) {
	try {
		const res = await fetch(`${API_BASE}${urlPath}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: body ? JSON.stringify(body) : undefined,
			signal: AbortSignal.timeout(1500)
		});
		if (!res.ok) {
			const errData = await res.json().catch(() => ({}));
			throw new Error(errData.error || `HTTP ${res.status}`);
		}
		return await res.json();
	} catch (err) {
		if (err.name === 'AbortError' || err.cause?.code === 'ECONNREFUSED' || err.code === 'ECONNREFUSED') {
			return null;
		}
		if (String(err.message || '').includes('fetch failed')) {
			return null;
		}
		throw err;
	}
}

function printUsage() {
	console.log(`12138 - DoIT CLI (支持由 Agent 或终端直接录入临时工作)

用法:
  node bin/doit.mjs add --title "任务标题" [--desc "详细描述"] [--status pending|in_progress|done] [--cat work|study|life|someday|inbox] [--priority P1|P2|P3|P4] [--due YYYY-MM-DD] [--tags "SPI,调试"] [--image "/path/to/a.png" ...]
  node bin/doit.mjs list [--status pending|in_progress|done]
  node bin/doit.mjs move <id> <in_progress|pending|done>
  node bin/doit.mjs delete <id>
`);
}

async function main() {
	const { positionals, flags } = parseArgs(process.argv.slice(2));
	const cmd = positionals[0];

	if (!cmd || cmd === 'help' || flags.help) {
		printUsage();
		return;
	}

	if (cmd === 'add') {
		const title = flags.title || positionals.slice(1).join(' ');
		if (!title) {
			throw new Error('缺少 --title 参数');
		}
		const rawDesc = typeof flags.desc === 'string' ? flags.desc : '';
		const status = normalizeStatus(flags.status || 'pending', 'pending');
		const category = normalizeCategory(flags.cat || flags.category || 'work', 'work');
		const priority = normalizePriority(flags.priority || 'P4', 'P4');
		const due = normalizeDue(flags.due || '');
		const tags = normalizeTags(flags.tags || '');
		const imagePaths = toArray(flags.image);
		const images = importLocalImages(imagePaths);
		const inlineImgMd = images.map((img) => `![${img.name}](${img.url})`).join('\n');
		const description = inlineImgMd
			? (rawDesc ? `${rawDesc}\n\n${inlineImgMd}` : inlineImgMd)
			: rawDesc;

		const payload = {
			title,
			description,
			status,
			category,
			priority,
			due,
			tags,
			source: 'agent',
			images
		};
		const apiResult = await tryHttpRequest('POST', '/api/todos', payload);
		const todo = apiResult?.todo || await createTodo(payload);
		console.log(JSON.stringify({ ok: true, todo }, null, '\t'));
		return;
	}

	if (cmd === 'list') {
		const statusFilter = flags.status ? normalizeStatus(flags.status, '') : '';
		const db = readDb();
		const items = statusFilter
			? db.todos.filter((t) => t.status === statusFilter)
			: db.todos;
		console.log(JSON.stringify(items, null, '\t'));
		return;
	}

	if (cmd === 'move') {
		const id = positionals[1];
		const target = positionals[2];
		if (!id || !target) {
			throw new Error('用法: doit move <id> <in_progress|pending|done>');
		}
		const status = normalizeStatus(target, 'pending');
		const apiResult = await tryHttpRequest('PATCH', `/api/todos/${id}`, { status });
		const todo = apiResult?.todo || await updateTodo(id, { status });
		if (!todo) {
			throw new Error(`未找到任务: ${id}`);
		}
		console.log(JSON.stringify({ ok: true, todo }, null, '\t'));
		return;
	}

	if (cmd === 'delete') {
		const id = positionals[1];
		if (!id) {
			throw new Error('用法: doit delete <id>');
		}
		const apiResult = await tryHttpRequest('DELETE', `/api/todos/${id}`);
		const deleted = apiResult ? true : await deleteTodo(id);
		if (!deleted) {
			throw new Error(`未找到任务: ${id}`);
		}
		console.log(JSON.stringify({ ok: true, id }, null, '\t'));
		return;
	}

	printUsage();
	process.exitCode = 1;
}

main().catch((err) => {
	console.error(`错误: ${err.message}`);
	process.exitCode = 1;
});
