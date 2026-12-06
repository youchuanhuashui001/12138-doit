import { useEffect, useRef, useState } from 'react';
import MarkdownView from './MarkdownView.jsx';

const STATUS_OPTIONS = [
	{ value: 'in_progress', label: '进行中' },
	{ value: 'pending', label: '未完成' },
	{ value: 'done', label: '已完成' }
];

/**
 * 新建与编辑任务弹窗，支持 Markdown 编写/预览、拖拽及 Ctrl+V 粘贴截图
 */
export default function TodoModal({
	isOpen,
	initialTodo,
	defaultStatus,
	onClose,
	onSubmit
}) {
	const [title, setTitle] = useState('');
	const [description, setDescription] = useState('');
	const [status, setStatus] = useState('pending');
	const [images, setImages] = useState([]);
	const [descMode, setDescMode] = useState('edit');
	const [uploading, setUploading] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [dragOver, setDragOver] = useState(false);
	const [errorMsg, setErrorMsg] = useState('');

	const fileInputRef = useRef(null);
	const titleInputRef = useRef(null);
	const descInputRef = useRef(null);

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		if (initialTodo) {
			setTitle(initialTodo.title || '');
			setDescription(initialTodo.description || '');
			setStatus(initialTodo.status || 'pending');
			setImages(Array.isArray(initialTodo.images) ? initialTodo.images : []);
		} else {
			setTitle('');
			setDescription('');
			setStatus(defaultStatus || 'pending');
			setImages([]);
		}
		setDescMode('edit');
		setErrorMsg('');
		setUploading(false);
		setSubmitting(false);
		setTimeout(() => {
			titleInputRef.current?.focus();
		}, 30);
	}, [isOpen, initialTodo, defaultStatus]);

	useEffect(() => {
		if (!isOpen) {
			return undefined;
		}
		function handleKey(e) {
			if (e.key === 'Escape') {
				onClose();
			}
		}
		window.addEventListener('keydown', handleKey);
		return () => window.removeEventListener('keydown', handleKey);
	}, [isOpen, onClose]);

	if (!isOpen) {
		return null;
	}

	async function uploadFiles(fileList) {
		const validFiles = Array.from(fileList || []).filter(
			(f) => f && f.type && f.type.startsWith('image/')
		);
		if (validFiles.length === 0) {
			return;
		}
		setUploading(true);
		setErrorMsg('');
		try {
			const formData = new FormData();
			for (const file of validFiles) {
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
			setImages((prev) => [...prev, ...(data.files || [])]);
		} catch (err) {
			setErrorMsg(err.message || '图片上传失败');
		} finally {
			setUploading(false);
		}
	}

	function insertImageMarkdown(img) {
		const snippet = `![${img.name || '图片'}](${img.url})`;
		setDescription((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${snippet}\n` : `${snippet}\n`));
		setDescMode('edit');
	}

	function handlePaste(e) {
		const items = e.clipboardData?.items;
		if (!items) {
			return;
		}
		const pastedImages = [];
		for (const item of items) {
			if (item.type && item.type.startsWith('image/')) {
				const file = item.getAsFile();
				if (file) {
					pastedImages.push(file);
				}
			}
		}
		if (pastedImages.length > 0) {
			e.preventDefault();
			uploadFiles(pastedImages);
		}
	}

	function handleDrop(e) {
		e.preventDefault();
		setDragOver(false);
		if (e.dataTransfer?.files?.length) {
			uploadFiles(e.dataTransfer.files);
		}
	}

	async function handleFormSubmit(e) {
		e.preventDefault();
		if (!title.trim()) {
			setErrorMsg('请填写任务标题');
			return;
		}
		setSubmitting(true);
		setErrorMsg('');
		try {
			await onSubmit({
				id: initialTodo?.id,
				title: title.trim(),
				description,
				status,
				images
			});
			onClose();
		} catch (err) {
			setErrorMsg(err.message || '保存任务失败');
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<div
			className="modal-backdrop"
			onClick={onClose}
			onPaste={handlePaste}
			role="dialog"
			aria-modal="true"
			aria-label={initialTodo ? '编辑任务' : '录入任务'}
		>
			<div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
				<div className="modal-header">
					<h2 className="modal-title">
						{initialTodo ? '编辑任务' : '录入新任务'}
					</h2>
					<button type="button" className="btn-text" onClick={onClose}>
						关闭
					</button>
				</div>

				<form onSubmit={handleFormSubmit}>
					<div className="field-group">
						<label className="field-label" htmlFor="todo-title-input">
							任务标题
						</label>
						<input
							id="todo-title-input"
							ref={titleInputRef}
							className="text-input"
							type="text"
							placeholder="例如：Virgo_NRE SARADC：排查低温读数异常"
							value={title}
							onChange={(e) => setTitle(e.target.value)}
						/>
					</div>

					<div className="field-group">
						<span className="field-label">当前状态</span>
						<div className="segmented" role="radiogroup" aria-label="任务状态">
							{STATUS_OPTIONS.map((opt) => (
								<button
									key={opt.value}
									type="button"
									className={`segmented-btn ${
										status === opt.value ? 'is-active' : ''
									}`}
									onClick={() => setStatus(opt.value)}
								>
									{opt.label}
								</button>
							))}
						</div>
					</div>

					<div className="field-group">
						<div className="field-label-row">
							<label className="field-label" htmlFor="todo-desc-input">
								详细描述（支持 Markdown、代码块高亮与图片嵌入）
							</label>
							<div className="segmented" role="tablist" aria-label="描述模式">
								<button
									type="button"
									className={`segmented-btn ${descMode === 'edit' ? 'is-active' : ''}`}
									onClick={() => setDescMode('edit')}
								>
									编写
								</button>
								<button
									type="button"
									className={`segmented-btn ${descMode === 'preview' ? 'is-active' : ''}`}
									onClick={() => setDescMode('preview')}
								>
									预览
								</button>
							</div>
						</div>

						{descMode === 'edit' ? (
							<textarea
								id="todo-desc-input"
								ref={descInputRef}
								className="text-area"
								style={{ minHeight: '190px' }}
								placeholder="支持 Markdown（如 ### 小标题、```c 代码块）、链接，或直接 Ctrl+V 粘贴截图"
								value={description}
								onChange={(e) => setDescription(e.target.value)}
							/>
						) : (
							<div className="notes-preview" style={{ minHeight: '190px' }}>
								{description.trim() ? (
									<MarkdownView content={description} />
								) : (
									<p className="detail-empty">暂无描述内容。</p>
								)}
							</div>
						)}
					</div>

					<div className="field-group">
						<span className="field-label">附件图片</span>
						<div
							className={`dropzone ${dragOver ? 'is-over' : ''}`}
							onDragOver={(e) => {
								e.preventDefault();
								setDragOver(true);
							}}
							onDragLeave={() => setDragOver(false)}
							onDrop={handleDrop}
						>
							<input
								ref={fileInputRef}
								type="file"
								accept="image/*"
								multiple
								style={{ display: 'none' }}
								onChange={(e) => {
									uploadFiles(e.target.files);
									e.target.value = '';
								}}
							/>
							<div>
								{uploading
									? '正在上传图片...'
									: '拖拽图片到此处、直接 Ctrl+V 粘贴截图，或 '}
								{!uploading && (
									<button
										type="button"
										className="btn-text"
										style={{ color: 'var(--accent)', padding: '2px 4px' }}
										onClick={() => fileInputRef.current?.click()}
									>
										点击选择文件
									</button>
								)}
							</div>
						</div>

						{images.length > 0 && (
							<div className="preview-grid">
								{images.map((img, idx) => (
									<div key={img.id || img.url} className="preview-item">
										<img src={img.url} alt={img.name || '已上传图片'} />
										<div className="preview-actions">
											<button
												type="button"
												className="preview-action-btn"
												onClick={() => insertImageMarkdown(img)}
												title="将此图片插入到 Markdown 描述正文"
											>
												插入正文
											</button>
											<button
												type="button"
												className="preview-action-btn is-danger"
												onClick={() =>
													setImages((prev) =>
														prev.filter((_, i) => i !== idx)
													)
												}
											>
												移除
											</button>
										</div>
									</div>
								))}
							</div>
						)}
					</div>

					{errorMsg && (
						<p style={{ color: 'var(--danger)', fontSize: 'var(--text-sm)', margin: '8px 0 0' }}>
							{errorMsg}
						</p>
					)}

					<div className="modal-footer">
						<button type="button" className="btn-secondary" onClick={onClose}>
							取消
						</button>
						<button
							type="submit"
							className="btn-primary"
							disabled={submitting || uploading}
						>
							{submitting ? '保存中...' : initialTodo ? '保存修改' : '确认录入'}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}
