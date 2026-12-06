import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_FILE = path.join(DATA_DIR, 'db.json');

export const VALID_STATUSES = ['in_progress', 'pending', 'done'];
export const VALID_SOURCES = ['web', 'agent'];
export const VALID_CATEGORIES = ['inbox', 'work', 'study', 'life', 'someday'];
export const VALID_PRIORITIES = ['P1', 'P2', 'P3', 'P4'];

let writeQueue = Promise.resolve();

/**
 * 确保数据目录、上传目录和数据库文件存在
 */
export function ensureDataDirs() {
	fs.mkdirSync(UPLOADS_DIR, { recursive: true });
	if (!fs.existsSync(DB_FILE)) {
		const initial = {
			todos: [],
			summaries: {}
		};
		atomicWriteJson(DB_FILE, initial);
	}
}

/**
 * 原子写入 JSON 文件，防止半写入损坏数据
 */
function atomicWriteJson(targetPath, data) {
	const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
	const serialized = `${JSON.stringify(data, null, '\t')}\n`;
	fs.writeFileSync(tmpPath, serialized, 'utf8');
	fs.renameSync(tmpPath, targetPath);
}

/**
 * 读取数据库快照
 */
export function readDb() {
	ensureDataDirs();
	const raw = fs.readFileSync(DB_FILE, 'utf8');
	const parsed = JSON.parse(raw);
	const rawTodos = Array.isArray(parsed.todos) ? parsed.todos : [];
	return {
		todos: rawTodos.map((t) => ({
			...t,
			category: normalizeCategory(t.category, 'work'),
			priority: normalizePriority(t.priority, 'P4'),
			due: normalizeDue(t.due),
			tags: normalizeTags(t.tags)
		})),
		summaries: parsed.summaries && typeof parsed.summaries === 'object' ? parsed.summaries : {}
	};
}

/**
 * 在串行队列中安全更新数据库
 */
export function updateDb(mutator) {
	const nextTask = writeQueue.then(() => {
		const db = readDb();
		const result = mutator(db);
		atomicWriteJson(DB_FILE, db);
		return result;
	});
	writeQueue = nextTask.catch(() => {});
	return nextTask;
}

/**
 * 生成短随机 ID
 */
export function makeId(prefix) {
	return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * 规范化任务状态
 */
export function normalizeStatus(status, fallback = 'pending') {
	if (typeof status !== 'string') {
		return fallback;
	}
	const s = status.trim().toLowerCase();
	if (s === 'in_progress' || s === 'doing' || s === '进行中') {
		return 'in_progress';
	}
	if (s === 'pending' || s === 'todo' || s === '未完成') {
		return 'pending';
	}
	if (s === 'done' || s === 'completed' || s === '已完成') {
		return 'done';
	}
	return VALID_STATUSES.includes(s) ? s : fallback;
}

/**
 * 规范化任务分类
 */
export function normalizeCategory(category, fallback = 'work') {
	if (typeof category !== 'string') {
		return fallback;
	}
	const c = category.trim().toLowerCase();
	const aliasMap = {
		inbox: 'inbox',
		'收件箱': 'inbox',
		work: 'work',
		'工作': 'work',
		study: 'study',
		'学习': 'study',
		life: 'life',
		'生活': 'life',
		someday: 'someday',
		future: 'someday',
		'未来': 'someday',
		'未来计划': 'someday'
	};
	return aliasMap[c] || (VALID_CATEGORIES.includes(c) ? c : fallback);
}

/**
 * 规范化优先级
 */
export function normalizePriority(priority, fallback = 'P4') {
	if (typeof priority !== 'string') {
		return fallback;
	}
	const p = priority.trim().toUpperCase();
	return VALID_PRIORITIES.includes(p) ? p : fallback;
}

/**
 * 规范化截止日期（YYYY-MM-DD）
 */
export function normalizeDue(due) {
	if (typeof due !== 'string') {
		return '';
	}
	const d = due.trim();
	return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
}

/**
 * 规范化标签列表
 */
export function normalizeTags(tags) {
	const rawList = Array.isArray(tags)
		? tags
		: typeof tags === 'string'
			? tags.split(/[,，]/)
			: [];
	const seen = new Set();
	const result = [];
	for (const item of rawList) {
		const clean = String(item || '').trim();
		if (clean && !seen.has(clean)) {
			seen.add(clean);
			result.push(clean);
		}
	}
	return result;
}

/**
 * 从 Markdown 文本中提取引用的同源上传图片路径
 */
export function extractUploadUrlsFromMarkdown(text) {
	if (typeof text !== 'string' || !text) {
		return [];
	}
	const matches = text.match(/\/uploads\/[^\s)"'>]+/g);
	return matches ? Array.from(new Set(matches)) : [];
}

/**
 * 清洗图片列表，保证路径为同源相对路径
 */
export function sanitizeImages(images) {
	if (!Array.isArray(images)) {
		return [];
	}
	return images
		.filter((item) => item && typeof item.url === 'string' && item.url.startsWith('/uploads/'))
		.map((item) => ({
			id: typeof item.id === 'string' && item.id ? item.id : makeId('img'),
			url: item.url,
			name: typeof item.name === 'string' && item.name ? item.name : path.basename(item.url)
		}));
}

/**
 * 删除已不再被任何任务引用的上传图片文件
 */
export function cleanupUnusedImages(db, removedUrls) {
	if (!removedUrls || removedUrls.length === 0) {
		return;
	}
	const activeUrls = new Set();
	for (const todo of db.todos) {
		for (const img of todo.images || []) {
			activeUrls.add(img.url);
		}
		for (const url of extractUploadUrlsFromMarkdown(todo.description)) {
			activeUrls.add(url);
		}
	}
	for (const url of removedUrls) {
		if (!activeUrls.has(url) && url.startsWith('/uploads/')) {
			const safeName = path.basename(url);
			const filePath = path.join(UPLOADS_DIR, safeName);
			if (fs.existsSync(filePath)) {
				try {
					fs.unlinkSync(filePath);
				} catch {
					// 忽略并发清理失败
				}
			}
		}
	}
}

/**
 * 创建一条新任务
 */
export async function createTodo({
	title,
	description = '',
	status = 'pending',
	category = 'work',
	priority = 'P4',
	due = '',
	tags = [],
	source = 'web',
	images = []
}) {
	const cleanTitle = typeof title === 'string' ? title.trim() : '';
	if (!cleanTitle) {
		throw new Error('任务标题不能为空');
	}
	const now = new Date().toISOString();
	const normalizedStatus = normalizeStatus(status, 'pending');
	const normalizedSource = VALID_SOURCES.includes(source) ? source : 'web';
	const todo = {
		id: makeId('todo'),
		title: cleanTitle,
		description: typeof description === 'string' ? description.trim() : '',
		status: normalizedStatus,
		category: normalizeCategory(category, 'work'),
		priority: normalizePriority(priority, 'P4'),
		due: normalizeDue(due),
		tags: normalizeTags(tags),
		source: normalizedSource,
		images: sanitizeImages(images),
		createdAt: now,
		updatedAt: now,
		completedAt: normalizedStatus === 'done' ? now : null
	};
	await updateDb((db) => {
		db.todos.unshift(todo);
	});
	return todo;
}

/**
 * 更新已有任务
 */
export async function updateTodo(id, patch) {
	let updatedTodo = null;
	await updateDb((db) => {
		const idx = db.todos.findIndex((item) => item.id === id);
		if (idx === -1) {
			return;
		}
		const current = db.todos[idx];
		const now = new Date().toISOString();
		const nextStatus = patch.status !== undefined
			? normalizeStatus(patch.status, current.status)
			: current.status;
		const nextTitle = patch.title !== undefined
			? String(patch.title).trim()
			: current.title;
		if (!nextTitle) {
			throw new Error('任务标题不能为空');
		}
		const nextImages = patch.images !== undefined
			? sanitizeImages(patch.images)
			: current.images || [];
		const nextDesc = patch.description !== undefined
			? String(patch.description).trim()
			: current.description;
		const prevUrls = [
			...(current.images || []).map((img) => img.url),
			...extractUploadUrlsFromMarkdown(current.description)
		];
		const nextUrlSet = new Set([
			...nextImages.map((img) => img.url),
			...extractUploadUrlsFromMarkdown(nextDesc)
		]);
		const removedUrls = prevUrls.filter((u) => !nextUrlSet.has(u));

		let nextCompletedAt = current.completedAt;
		if (nextStatus === 'done' && current.status !== 'done') {
			nextCompletedAt = now;
		} else if (nextStatus !== 'done') {
			nextCompletedAt = null;
		}

		updatedTodo = {
			...current,
			title: nextTitle,
			description: nextDesc,
			status: nextStatus,
			category: patch.category !== undefined
				? normalizeCategory(patch.category, current.category || 'work')
				: normalizeCategory(current.category, 'work'),
			priority: patch.priority !== undefined
				? normalizePriority(patch.priority, current.priority || 'P4')
				: normalizePriority(current.priority, 'P4'),
			due: patch.due !== undefined
				? normalizeDue(patch.due)
				: normalizeDue(current.due),
			tags: patch.tags !== undefined
				? normalizeTags(patch.tags)
				: normalizeTags(current.tags),
			images: nextImages,
			updatedAt: now,
			completedAt: nextCompletedAt
		};
		db.todos[idx] = updatedTodo;
		cleanupUnusedImages(db, removedUrls);
	});
	return updatedTodo;
}

/**
 * 删除任务并清理孤立图片
 */
export async function deleteTodo(id) {
	let deleted = false;
	await updateDb((db) => {
		const idx = db.todos.findIndex((item) => item.id === id);
		if (idx === -1) {
			return;
		}
		const [removed] = db.todos.splice(idx, 1);
		const removedUrls = [
			...(removed.images || []).map((img) => img.url),
			...extractUploadUrlsFromMarkdown(removed.description)
		];
		cleanupUnusedImages(db, removedUrls);
		deleted = true;
	});
	return deleted;
}

/**
 * 保存某个月份的手动月度总结（技术栈扩展路径）
 */
export async function saveMonthlySummary(month, payload) {
	if (!/^\d{4}-\d{2}$/.test(month)) {
		throw new Error('月份格式必须为 YYYY-MM');
	}
	const now = new Date().toISOString();
	const rawPath = Array.isArray(payload.stackPath) ? payload.stackPath : [];
	const cleanPath = rawPath
		.filter((node) => node && typeof node.name === 'string' && node.name.trim())
		.map((node) => ({
			id: typeof node.id === 'string' && node.id ? node.id : makeId('stack'),
			name: node.name.trim(),
			stage: typeof node.stage === 'string' && node.stage.trim() ? node.stage.trim() : '学习中',
			note: typeof node.note === 'string' ? node.note.trim() : '',
			addedAt: typeof node.addedAt === 'string' && node.addedAt ? node.addedAt : now
		}));

	const summary = {
		month,
		focus: typeof payload.focus === 'string' ? payload.focus.trim() : '',
		notes: typeof payload.notes === 'string' ? payload.notes : '',
		stackPath: cleanPath,
		updatedAt: now
	};

	await updateDb((db) => {
		db.summaries[month] = summary;
	});
	return summary;
}

/**
 * 删除某个月份的月度总结
 */
export async function deleteMonthlySummary(month) {
	if (!/^\d{4}-\d{2}$/.test(month)) {
		throw new Error('月份格式必须为 YYYY-MM');
	}
	let deleted = false;
	await updateDb((db) => {
		if (Object.prototype.hasOwnProperty.call(db.summaries, month)) {
			delete db.summaries[month];
			deleted = true;
		}
	});
	return deleted;
}
