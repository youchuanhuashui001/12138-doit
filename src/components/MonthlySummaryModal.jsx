import { useEffect, useState } from 'react';
import MarkdownView from './MarkdownView.jsx';

function resolveInitialMarkdown(existing) {
	if (!existing) {
		return '';
	}
	if (existing.notes && existing.notes.trim()) {
		return existing.notes;
	}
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
	return parts.join('\n\n');
}

/**
 * 添加与编辑月度总结弹窗，支持切换月份、Markdown 编写与实时预览
 */
export default function MonthlySummaryModal({
	isOpen,
	summaries,
	initialMonth,
	onSaveSummary,
	onClose
}) {
	const [month, setMonth] = useState(initialMonth);
	const [notes, setNotes] = useState('');
	const [mode, setMode] = useState('edit');
	const [saving, setSaving] = useState(false);
	const [errorMsg, setErrorMsg] = useState('');

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		setMonth(initialMonth);
		setMode('edit');
		setErrorMsg('');
		setSaving(false);
	}, [isOpen, initialMonth]);

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		setNotes(resolveInitialMarkdown(summaries[month]));
	}, [isOpen, month, summaries]);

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

	async function handleSave(e) {
		e.preventDefault();
		if (!/^\d{4}-\d{2}$/.test(month)) {
			setErrorMsg('请选择有效月份');
			return;
		}
		setSaving(true);
		setErrorMsg('');
		try {
			await onSaveSummary(month, { notes });
			onClose();
		} catch (err) {
			setErrorMsg(err.message || '保存失败');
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
			aria-label="编辑月度总结"
		>
			<div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
				<div className="modal-header">
					<h2 className="modal-title">
						{summaries[month] ? `编辑 ${month} 月度总结` : '添加月度总结'}
					</h2>
					<button type="button" className="btn-text" onClick={onClose}>
						关闭
					</button>
				</div>

				<form onSubmit={handleSave}>
					<div className="summary-modal-controls">
						<div className="summary-month-bar">
							<label className="field-label" htmlFor="summary-month-picker">
								目标月份
							</label>
							<input
								id="summary-month-picker"
								className="month-input"
								type="month"
								value={month}
								onChange={(e) => {
									if (e.target.value) {
										setMonth(e.target.value);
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
							onChange={(e) => setNotes(e.target.value)}
						/>
					) : (
						<div className="notes-preview summary-preview-box">
							{notes.trim() ? (
								<MarkdownView content={notes} />
							) : (
								<p className="detail-empty">暂无总结内容。</p>
							)}
						</div>
					)}

					{errorMsg && (
						<p style={{ color: 'var(--danger)', fontSize: 'var(--text-sm)', margin: '8px 0 0' }}>
							{errorMsg}
						</p>
					)}

					<div className="modal-footer">
						<button type="button" className="btn-secondary" onClick={onClose}>
							取消
						</button>
						<button type="submit" className="btn-primary" disabled={saving}>
							{saving ? '保存中...' : '保存月度总结'}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}
