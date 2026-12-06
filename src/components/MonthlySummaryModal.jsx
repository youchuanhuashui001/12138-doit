import { useEffect, useMemo, useState } from 'react';
import MarkdownView from './MarkdownView.jsx';

function formatShortTime(iso) {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) {
		return '';
	}
	const pad = (n) => String(n).padStart(2, '0');
	return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 简化版独立月度总结弹窗：按月份以单一 Markdown 文本记录技术栈扩展路径
 */
export default function MonthlySummaryModal({
	isOpen,
	summaries,
	todos,
	selectedMonth,
	onSelectMonth,
	onSaveSummary,
	onClose
}) {
	const existing = summaries[selectedMonth];
	const [notes, setNotes] = useState('');
	const [mode, setMode] = useState('edit');
	const [saving, setSaving] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [saveStatus, setSaveStatus] = useState('');

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		// 兼容旧结构：若之前保存过 focus 或 stackPath 且 notes 为空，则自动合并展示
		let initialNotes = existing?.notes || '';
		if (!initialNotes && existing) {
			const parts = [];
			if (existing.focus) {
				parts.push(`## 本月主线\n${existing.focus}`);
			}
			if (Array.isArray(existing.stackPath) && existing.stackPath.length > 0) {
				const lines = existing.stackPath.map(
					(n) => `- **${n.name}**（${n.stage}）${n.note ? `：${n.note}` : ''}`
				);
				parts.push(`## 技术栈扩展\n${lines.join('\n')}`);
			}
			initialNotes = parts.join('\n\n');
		}
		setNotes(initialNotes);
		setDirty(false);
		setSaveStatus(
			existing?.updatedAt
				? `上次保存于 ${formatShortTime(existing.updatedAt)}`
				: '尚未保存本月记录'
		);
	}, [isOpen, selectedMonth, existing]);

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

	const monthDoneCount = useMemo(() => {
		return todos.filter(
			(t) =>
				t.status === 'done' &&
				typeof t.completedAt === 'string' &&
				t.completedAt.startsWith(selectedMonth)
		).length;
	}, [todos, selectedMonth]);

	const savedMonths = useMemo(() => {
		const set = new Set(Object.keys(summaries || {}));
		set.add(selectedMonth);
		return Array.from(set).sort().reverse();
	}, [summaries, selectedMonth]);

	if (!isOpen) {
		return null;
	}

	async function handleSave() {
		setSaving(true);
		setSaveStatus('正在保存...');
		try {
			await onSaveSummary(selectedMonth, {
				notes
			});
			setDirty(false);
			setSaveStatus(`已保存于 ${formatShortTime(new Date().toISOString())}`);
		} catch (err) {
			setSaveStatus(err.message || '保存失败');
		} finally {
			setSaving(false);
		}
	}

	return (
		<div
			className="modal-backdrop"
			onClick={onClose}
			role="dialog"
			aria-modal="true"
			aria-label="月度总结"
		>
			<div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
				<div className="modal-header">
					<div>
						<h2 className="modal-title">月度总结：技术栈扩展路径</h2>
						<div className="todo-meta" style={{ marginTop: '4px' }}>
							<span>当月已完成任务 {monthDoneCount} 项</span>
						</div>
					</div>
					<button type="button" className="btn-text" onClick={onClose}>
						关闭
					</button>
				</div>

				<div className="summary-modal-controls">
					<div className="summary-month-bar">
						<select
							aria-label="选择已记录月份"
							className="month-input"
							value={selectedMonth}
							onChange={(e) => onSelectMonth(e.target.value)}
						>
							{savedMonths.map((m) => (
								<option key={m} value={m}>
									{m}
								</option>
							))}
						</select>
						<input
							aria-label="指定总结月份"
							className="month-input"
							type="month"
							value={selectedMonth}
							onChange={(e) => {
								if (e.target.value) {
									onSelectMonth(e.target.value);
								}
							}}
						/>
					</div>

					<div className="segmented" role="tablist" aria-label="总结模式">
						<button
							type="button"
							className={`segmented-btn ${mode === 'edit' ? 'is-active' : ''}`}
							onClick={() => setMode('edit')}
						>
							编写
						</button>
						<button
							type="button"
							className={`segmented-btn ${mode === 'preview' ? 'is-active' : ''}`}
							onClick={() => setMode('preview')}
						>
							预览
						</button>
					</div>
				</div>

				{mode === 'edit' ? (
					<textarea
						aria-label="月度技术栈扩展路径记录"
						className="text-area summary-textarea"
						placeholder="支持 Markdown：记录本月学习的新技术、扩展路径与简要总结..."
						value={notes}
						onChange={(e) => {
							setNotes(e.target.value);
							setDirty(true);
						}}
					/>
				) : (
					<div className="notes-preview summary-preview-box">
						{notes.trim() ? (
							<MarkdownView content={notes} />
						) : (
							<p className="detail-empty">暂无本月总结记录。</p>
						)}
					</div>
				)}

				<div className="summary-save-bar">
					<span className="save-hint">
						{dirty ? '有未保存的修改' : saveStatus}
					</span>
					<div className="modal-footer" style={{ marginTop: 0 }}>
						<button type="button" className="btn-secondary" onClick={onClose}>
							关闭
						</button>
						<button
							type="button"
							className="btn-primary"
							disabled={saving}
							onClick={handleSave}
						>
							{saving ? '保存中...' : '保存记录'}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
