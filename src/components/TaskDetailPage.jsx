import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MarkdownView from './MarkdownView.jsx';

export const CATS = {
	inbox: { name: '收件箱', color: '#a5adb9' },
	work: { name: '工作', color: '#7393bc' },
	study: { name: '学习', color: '#a58abe' },
	life: { name: '生活', color: '#6a9a83' },
	someday: { name: '未来计划', color: '#c5a36a' }
};

export const STATUSES = {
	pending: '待处理',
	in_progress: '进行中',
	done: '已完成'
};

const PRIORITIES = ['P1', 'P2', 'P3', 'P4'];

function formatSaveTime(date) {
	const pad = (n) => String(n).padStart(2, '0');
	return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function parseTagsInput(str) {
	return String(str || '')
		.split(/[,，]/)
		.map((s) => s.trim())
		.filter(Boolean);
}

/**
 * 独立任务详情大页面：1:1 对齐原型布局，支持 Markdown 编辑/预览、正文插图、显式保存与自动保存
 */
export default function TaskDetailPage({
	todo,
	isNew,
	defaultCategory = 'work',
	defaultStatus = 'pending',
	backLabel = '全部任务',
	onBack,
	onCreate,
	onUpdate,
	onDelete,
	onOpenImage,
	onNotify
}) {
	const [currentId, setCurrentId] = useState(isNew ? null : todo?.id || null);
	const [title, setTitle] = useState(isNew ? '' : todo?.title || '');
	const [description, setDescription] = useState(isNew ? '' : todo?.description || '');
	const [category, setCategory] = useState(
		isNew ? defaultCategory : todo?.category || 'work'
	);
	const [status, setStatus] = useState(
		isNew ? defaultStatus : todo?.status || 'pending'
	);
	const [priority, setPriority] = useState(isNew ? 'P4' : todo?.priority || 'P4');
	const [due, setDue] = useState(isNew ? '' : todo?.due || '');
	const [tagsInput, setTagsInput] = useState(
		isNew ? '' : Array.isArray(todo?.tags) ? todo.tags.join(', ') : ''
	);
	const [editMode, setEditMode] = useState(isNew || !todo?.description);
	const [uploading, setUploading] = useState(false);
	const [saveState, setSaveState] = useState(isNew ? '未保存' : '已同步');

	const textareaRef = useRef(null);
	const fileInputRef = useRef(null);
	const autoSaveTimerRef = useRef(null);
	const savingRef = useRef(false);
	const lastSavedJsonRef = useRef('');

	useEffect(() => {
		const nextId = isNew ? null : todo?.id || null;
		setCurrentId(nextId);
		const initTitle = isNew ? '' : todo?.title || '';
		const initDesc = isNew ? '' : todo?.description || '';
		const initCat = isNew ? defaultCategory : todo?.category || 'work';
		const initStatus = isNew ? defaultStatus : todo?.status || 'pending';
		const initPri = isNew ? 'P4' : todo?.priority || 'P4';
		const initDue = isNew ? '' : todo?.due || '';
		const initTags = isNew
			? ''
			: Array.isArray(todo?.tags)
				? todo.tags.join(', ')
				: '';

		setTitle(initTitle);
		setDescription(initDesc);
		setCategory(initCat);
		setStatus(initStatus);
		setPriority(initPri);
		setDue(initDue);
		setTagsInput(initTags);
		setEditMode(isNew);
		setSaveState(isNew ? '未保存' : '已同步');

		lastSavedJsonRef.current = JSON.stringify({
			title: initTitle.trim(),
			description: initDesc.trim(),
			category: initCat,
			status: initStatus,
			priority: initPri,
			due: initDue,
			tags: parseTagsInput(initTags)
		});
	}, [todo?.id, isNew, defaultCategory, defaultStatus]);

	const buildPayload = useCallback(
		() => ({
			title: title.trim(),
			description: description.trim(),
			category,
			status,
			priority,
			due,
			tags: parseTagsInput(tagsInput)
		}),
		[title, description, category, status, priority, due, tagsInput]
	);

	const performSave = useCallback(
		async ({ explicit = false, overrideStatus } = {}) => {
			const payload = buildPayload();
			if (overrideStatus) {
				payload.status = overrideStatus;
			}
			if (!payload.title) {
				if (explicit) {
					onNotify?.('请输入任务标题');
				}
				return null;
			}

			const snapshot = JSON.stringify(payload);
			if (!explicit && snapshot === lastSavedJsonRef.current) {
				return currentId;
			}
			if (savingRef.current) {
				return currentId;
			}

			savingRef.current = true;
			setSaveState('保存中…');
			try {
				if (currentId) {
					await onUpdate(currentId, payload);
					lastSavedJsonRef.current = snapshot;
					setSaveState(`已自动保存 ${formatSaveTime(new Date())}`);
					if (explicit) {
						onNotify?.('任务已保存');
					}
					return currentId;
				}
				const created = await onCreate(payload);
				if (created?.id) {
					setCurrentId(created.id);
					lastSavedJsonRef.current = snapshot;
					setSaveState(`已自动保存 ${formatSaveTime(new Date())}`);
					if (explicit) {
						onNotify?.('任务已保存');
					}
					return created.id;
				}
			} catch (err) {
				setSaveState('保存失败');
				if (explicit) {
					onNotify?.(err.message || '保存失败');
				}
			} finally {
				savingRef.current = false;
			}
			return null;
		},
		[buildPayload, currentId, onCreate, onNotify, onUpdate]
	);

	useEffect(() => {
		const payload = buildPayload();
		if (!payload.title) {
			return undefined;
		}
		const snapshot = JSON.stringify(payload);
		if (snapshot === lastSavedJsonRef.current) {
			return undefined;
		}

		setSaveState('有未保存更改…');
		clearTimeout(autoSaveTimerRef.current);
		autoSaveTimerRef.current = setTimeout(() => {
			performSave({ explicit: false });
		}, 800);

		return () => clearTimeout(autoSaveTimerRef.current);
	}, [buildPayload, performSave]);

	function insertTextAtCursor(snippet) {
		const el = textareaRef.current;
		if (!el) {
			setDescription((prev) => (prev ? `${prev}\n${snippet}` : snippet));
			return;
		}
		const start = el.selectionStart ?? description.length;
		const end = el.selectionEnd ?? description.length;
		const before = description.slice(0, start);
		const after = description.slice(end);
		const needLeadingNewline = before && !before.endsWith('\n') ? '\n' : '';
		const needTrailingNewline = after && !after.startsWith('\n') ? '\n' : '';
		const inserted = `${needLeadingNewline}${snippet}${needTrailingNewline}`;
		const nextText = `${before}${inserted}${after}`;
		setDescription(nextText);
		requestAnimationFrame(() => {
			el.focus();
			const nextPos = before.length + inserted.length;
			el.setSelectionRange(nextPos, nextPos);
		});
	}

	async function uploadAndInsertFiles(fileList) {
		const files = Array.from(fileList || []).filter(
			(f) => f.type && f.type.startsWith('image/')
		);
		if (files.length === 0) {
			return;
		}
		setUploading(true);
		try {
			const formData = new FormData();
			for (const file of files) {
				formData.append('files', file);
			}
			const res = await fetch('/api/upload', {
				method: 'POST',
				body: formData
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || '图片上传失败');
			}
			const mdLines = (data.files || [])
				.map((f) => `![${f.name || '截图'}](${f.url})`)
				.join('\n');
			if (mdLines) {
				insertTextAtCursor(mdLines);
				onNotify?.(`已插入 ${data.files.length} 张图片`);
			}
		} catch (err) {
			onNotify?.(err.message || '图片上传失败');
		} finally {
			setUploading(false);
		}
	}

	function handlePaste(e) {
		const items = Array.from(e.clipboardData?.items || []);
		const imageFiles = items
			.filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
			.map((item) => item.getAsFile())
			.filter(Boolean);
		if (imageFiles.length > 0) {
			e.preventDefault();
			uploadAndInsertFiles(imageFiles);
		}
	}

	function handleDrop(e) {
		const files = e.dataTransfer?.files;
		if (files && files.length > 0) {
			const hasImg = Array.from(files).some((f) => f.type?.startsWith('image/'));
			if (hasImg) {
				e.preventDefault();
				uploadAndInsertFiles(files);
			}
		}
	}

	async function handleToggleComplete() {
		const nextStatus = status === 'done' ? 'pending' : 'done';
		setStatus(nextStatus);
		await performSave({ explicit: true, overrideStatus: nextStatus });
	}

	async function handleBackClick() {
		clearTimeout(autoSaveTimerRef.current);
		if (title.trim()) {
			await performSave({ explicit: false });
		}
		onBack();
	}

	const legacyImages = useMemo(() => {
		const imgs = Array.isArray(todo?.images) ? todo.images : [];
		return imgs.filter((img) => img?.url && !description.includes(img.url));
	}, [todo?.images, description]);

	const catInfo = CATS[category] || CATS.work;

	return (
		<div className="detail">
			<div className="detailtop">
				<button type="button" className="back" onClick={handleBackClick}>
					<svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
						<path d="m12 5-7 7 7 7M5 12h14" />
					</svg>
					返回{backLabel}
				</button>
				<span className="hint">{saveState}</span>
			</div>

			<div className="detailhead">
				<div>
					<div className="eyebrow">TASK DETAIL</div>
					<h1>{!currentId && !title.trim() ? '新建任务' : title.trim() || '新建任务'}</h1>
					<span className={`tag ${category}`}>{catInfo.name}</span>{' '}
					<span className="hint">{STATUSES[status] || '待处理'}</span>
				</div>
				<div className="detailactions">
					{currentId && (
						<button type="button" className="btn" onClick={handleToggleComplete}>
							<svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
								<path d="m5 12 4 4L19 6" />
							</svg>
							{status === 'done' ? '重新打开' : '标记完成'}
						</button>
					)}
					<button
						type="button"
						className="btn primary"
						onClick={() => {
							clearTimeout(autoSaveTimerRef.current);
							performSave({ explicit: true });
						}}
					>
						保存任务
					</button>
				</div>
			</div>

			<div className="detailgrid">
				<section className="panel">
					<div className="field">
						<label htmlFor="detail-title">任务标题</label>
						<input
							id="detail-title"
							value={title}
							onChange={(e) => setTitle(e.target.value)}
							placeholder="需要完成什么？"
						/>
					</div>

					<div className="detailbar">
						<h2 style={{ margin: 0 }}>任务描述 / 调试记录</h2>
						<div className="seg">
							<button
								type="button"
								className={!editMode ? 'active' : ''}
								onClick={() => setEditMode(false)}
							>
								Markdown 预览
							</button>
							<button
								type="button"
								className={editMode ? 'active' : ''}
								onClick={() => setEditMode(true)}
							>
								编辑
							</button>
						</div>
					</div>

					{editMode ? (
						<>
							<div className="field">
								<textarea
									ref={textareaRef}
									value={description}
									onChange={(e) => setDescription(e.target.value)}
									onPaste={handlePaste}
									onDrop={handleDrop}
									onDragOver={(e) => e.preventDefault()}
									placeholder="支持标题、列表、代码块、图片…"
								/>
							</div>
							<button
								type="button"
								className="btn"
								disabled={uploading}
								onClick={() => fileInputRef.current?.click()}
							>
								{uploading ? '上传中…' : '＋ 插入图片'}
							</button>
							<input
								ref={fileInputRef}
								type="file"
								accept="image/*"
								multiple
								className="hidden"
								onChange={(e) => {
									uploadAndInsertFiles(e.target.files);
									e.target.value = '';
								}}
							/>
							<p className="hint">
								支持 Markdown 基础语法；图片可从本地选择或粘贴到编辑区。
							</p>
						</>
					) : (
						<div className="preview">
							{description.trim() ? (
								<MarkdownView content={description} onOpenImage={onOpenImage} />
							) : (
								<p className="hint">暂无描述。点击编辑添加调试记录、命令、截图或备注。</p>
							)}

							{legacyImages.length > 0 && (
								<div className="legacy-gallery">
									<h3>历史附件图片</h3>
									<div className="legacy-grid">
										{legacyImages.map((img, idx) => (
											<button
												key={img.id || img.url}
												type="button"
												className="legacy-thumb"
												onClick={() => onOpenImage?.(legacyImages, idx)}
											>
												<img src={img.url} alt={img.name || '附图'} loading="lazy" />
											</button>
										))}
									</div>
								</div>
							)}
						</div>
					)}
				</section>

				<aside className="panel detail-aside">
					<h2>任务属性</h2>

					<div className="field">
						<label htmlFor="detail-cat">分类</label>
						<select
							id="detail-cat"
							value={category}
							onChange={(e) => setCategory(e.target.value)}
						>
							{Object.entries(CATS).map(([k, c]) => (
								<option key={k} value={k}>
									{c.name}
								</option>
							))}
						</select>
					</div>

					<div className="field">
						<label htmlFor="detail-status">状态</label>
						<select
							id="detail-status"
							value={status}
							onChange={(e) => setStatus(e.target.value)}
						>
							{Object.entries(STATUSES).map(([k, n]) => (
								<option key={k} value={k}>
									{n}
								</option>
							))}
						</select>
					</div>

					<div className="field">
						<label htmlFor="detail-pri">优先级</label>
						<select
							id="detail-pri"
							value={priority}
							onChange={(e) => setPriority(e.target.value)}
						>
							{PRIORITIES.map((p) => (
								<option key={p} value={p}>
									{p}
								</option>
							))}
						</select>
					</div>

					<div className="field">
						<label htmlFor="detail-due">截止日期（可选）</label>
						<input
							id="detail-due"
							type="date"
							value={due}
							onChange={(e) => setDue(e.target.value)}
						/>
					</div>

					<div className="field">
						<label htmlFor="detail-tags">标签（逗号分隔）</label>
						<input
							id="detail-tags"
							value={tagsInput}
							onChange={(e) => setTagsInput(e.target.value)}
							placeholder="例如 Linux, SPI"
						/>
					</div>

					{currentId && (
						<button
							type="button"
							className="danger"
							onClick={async () => {
								clearTimeout(autoSaveTimerRef.current);
								const ok = await onDelete({ id: currentId, title: title || '该任务' });
								if (ok) {
									onBack();
								}
							}}
						>
							删除任务
						</button>
					)}
				</aside>
			</div>
		</div>
	);
}
