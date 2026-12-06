import { useEffect } from 'react';
import MarkdownView from './MarkdownView.jsx';

const STATUS_OPTIONS = [
	{ value: 'in_progress', label: '进行中' },
	{ value: 'pending', label: '未完成' },
	{ value: 'done', label: '已完成' }
];

function formatDateTime(iso) {
	if (!iso) {
		return '';
	}
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) {
		return '';
	}
	const pad = (n) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 任务详情弹窗：点击任务卡片后展示完整的 Markdown 正文、代码高亮与图片附件
 */
export default function TodoDetailModal({
	todo,
	onClose,
	onEdit,
	onDelete,
	onChangeStatus,
	onOpenImage
}) {
	useEffect(() => {
		if (!todo) {
			return undefined;
		}
		function handleKey(e) {
			if (e.key === 'Escape') {
				onClose();
			}
		}
		window.addEventListener('keydown', handleKey);
		return () => window.removeEventListener('keydown', handleKey);
	}, [todo, onClose]);

	if (!todo) {
		return null;
	}

	const images = Array.isArray(todo.images) ? todo.images : [];
	const sourceLabel = todo.source === 'agent' ? 'Agent 录入' : '网页录入';

	return (
		<div
			className="modal-backdrop"
			onClick={onClose}
			role="dialog"
			aria-modal="true"
			aria-label={todo.title}
		>
			<div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
				<div className="detail-header">
					<div className="detail-title-block">
						<h2 className="detail-title">{todo.title}</h2>
						<div className="todo-meta">
							<span>{sourceLabel}</span>
							<span>创建于 {formatDateTime(todo.createdAt)}</span>
							{todo.status === 'done' && todo.completedAt && (
								<span>完成于 {formatDateTime(todo.completedAt)}</span>
							)}
						</div>
					</div>
					<button type="button" className="btn-text" onClick={onClose}>
						关闭
					</button>
				</div>

				<div className="detail-toolbar">
					<div className="segmented" role="radiogroup" aria-label="调整任务状态">
						{STATUS_OPTIONS.map((opt) => (
							<button
								key={opt.value}
								type="button"
								className={`segmented-btn ${
									todo.status === opt.value ? 'is-active' : ''
								}`}
								onClick={() => onChangeStatus(todo.id, opt.value)}
							>
								{opt.label}
							</button>
						))}
					</div>

					<div className="todo-actions">
						<button
							type="button"
							className="btn-secondary"
							onClick={() => {
								onClose();
								onEdit(todo);
							}}
						>
							编辑内容
						</button>
						<button
							type="button"
							className="btn-text is-danger"
							onClick={async () => {
								const deleted = await onDelete(todo);
								if (deleted) {
									onClose();
								}
							}}
						>
							删除
						</button>
					</div>
				</div>

				<div className="detail-body">
					{todo.description && todo.description.trim() ? (
						<MarkdownView
							content={todo.description}
							onOpenImage={onOpenImage}
						/>
					) : (
						<p className="detail-empty">暂无详细描述文字。</p>
					)}

					{images.length > 0 && (
						<div className="detail-attachments">
							<h3 className="detail-section-label">
								附件图片（{images.length}）
							</h3>
							<div className="detail-image-grid">
								{images.map((img, idx) => (
									<button
										key={img.id || img.url}
										type="button"
										className="todo-thumb-btn"
										onClick={() => onOpenImage(images, idx)}
										aria-label={`查看大图：${img.name || '任务图片'}`}
									>
										<img
											className="todo-thumb-img"
											src={img.url}
											alt={img.name || '任务图片'}
											loading="lazy"
										/>
									</button>
								))}
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
