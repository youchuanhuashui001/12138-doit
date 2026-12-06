import { useEffect, useMemo, useState } from 'react';

const STAGE_OPTIONS = ['探索中', '已实践', '已掌握'];

function makeNodeId() {
	return `stack_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * 底部月度总结模块：完全由用户手动输入与维护，重点记录技术栈扩展路径
 */
export default function MonthlySummary({
	summaries,
	todos,
	selectedMonth,
	onSelectMonth,
	onSaveSummary
}) {
	const existing = summaries[selectedMonth];

	const [focus, setFocus] = useState('');
	const [notes, setNotes] = useState('');
	const [stackPath, setStackPath] = useState([]);
	const [noteMode, setNoteMode] = useState('edit');

	const [nodeName, setNodeName] = useState('');
	const [nodeStage, setNodeStage] = useState('探索中');
	const [nodeNote, setNodeNote] = useState('');

	const [saving, setSaving] = useState(false);
	const [saveStatus, setSaveStatus] = useState('');
	const [dirty, setDirty] = useState(false);

	useEffect(() => {
		setFocus(existing?.focus || '');
		setNotes(existing?.notes || '');
		setStackPath(Array.isArray(existing?.stackPath) ? existing.stackPath : []);
		setDirty(false);
		setSaveStatus(existing?.updatedAt ? `上次保存于 ${formatShortTime(existing.updatedAt)}` : '尚未保存本月记录');
	}, [selectedMonth, existing]);

	// 统计所选月份内已完成的任务数量，仅作辅助参考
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

	async function persist(nextFocus, nextNotes, nextStackPath) {
		setSaving(true);
		setSaveStatus('正在保存...');
		try {
			await onSaveSummary(selectedMonth, {
				focus: nextFocus,
				notes: nextNotes,
				stackPath: nextStackPath
			});
			setDirty(false);
			setSaveStatus(`已保存于 ${formatShortTime(new Date().toISOString())}`);
		} catch (err) {
			setSaveStatus(err.message || '保存失败');
		} finally {
			setSaving(false);
		}
	}

	function handleAddNode(e) {
		e.preventDefault();
		if (!nodeName.trim()) {
			return;
		}
		const newNode = {
			id: makeNodeId(),
			name: nodeName.trim(),
			stage: nodeStage,
			note: nodeNote.trim(),
			addedAt: new Date().toISOString()
		};
		const nextPath = [...stackPath, newNode];
		setStackPath(nextPath);
		setNodeName('');
		setNodeNote('');
		setDirty(true);
		persist(focus, notes, nextPath);
	}

	function handleRemoveNode(nodeId) {
		const nextPath = stackPath.filter((n) => n.id !== nodeId);
		setStackPath(nextPath);
		setDirty(true);
		persist(focus, notes, nextPath);
	}

	function handleCycleStage(nodeId) {
		const nextPath = stackPath.map((node) => {
			if (node.id !== nodeId) {
				return node;
			}
			const idx = STAGE_OPTIONS.indexOf(node.stage);
			const nextStage = STAGE_OPTIONS[(idx + 1) % STAGE_OPTIONS.length];
			return { ...node, stage: nextStage };
		});
		setStackPath(nextPath);
		setDirty(true);
		persist(focus, notes, nextPath);
	}

	return (
		<section id="monthly-summary" className="summary-section">
			<div className="summary-header">
				<div>
					<h2 className="summary-heading">月度总结：技术栈扩展路径</h2>
					<p className="summary-sub">
						手动记录本月探索的新技术、落地实践轨迹与阶段性技术复盘（当月已完成任务 {monthDoneCount} 项）。
					</p>
				</div>

				<div className="summary-month-bar">
					<select
						aria-label="选择历史月份"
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
			</div>

			<div className="summary-grid">
				<div className="summary-panel">
					<div className="panel-head">
						<h3 className="panel-title">技术栈扩展节点</h3>
						<span className="save-hint">{stackPath.length} 个节点</span>
					</div>

					<form className="stack-add-form" onSubmit={handleAddNode}>
						<input
							className="text-input"
							type="text"
							placeholder="技术名称，如 Rust / Tailscale"
							value={nodeName}
							onChange={(e) => setNodeName(e.target.value)}
						/>
						<select
							className="text-input"
							value={nodeStage}
							onChange={(e) => setNodeStage(e.target.value)}
						>
							{STAGE_OPTIONS.map((stage) => (
								<option key={stage} value={stage}>
									{stage}
								</option>
							))}
						</select>
						<div className="stack-add-note">
							<input
								className="text-input"
								type="text"
								placeholder="用途、切入场景或扩展动机（可选）"
								value={nodeNote}
								onChange={(e) => setNodeNote(e.target.value)}
							/>
							<button type="submit" className="btn-secondary" style={{ whiteSpace: 'nowrap' }}>
								添加节点
							</button>
						</div>
					</form>

					{stackPath.length === 0 ? (
						<p className="save-hint" style={{ margin: '18px 0 4px' }}>
							本月尚未添加技术栈扩展节点，上方输入后点击「添加节点」即可串联技术路径。
						</p>
					) : (
						<div className="stack-timeline">
							{stackPath.map((node) => (
								<div key={node.id} className="stack-node">
									<div className="stack-node-head">
										<span className="stack-node-name">{node.name}</span>
										<span className="stack-node-stage">{node.stage}</span>
									</div>
									{node.note && <p className="stack-node-note">{node.note}</p>}
									<div className="stack-node-actions">
										<button
											type="button"
											className="btn-text"
											onClick={() => handleCycleStage(node.id)}
										>
											切换阶段
										</button>
										<button
											type="button"
											className="btn-text is-danger"
											onClick={() => handleRemoveNode(node.id)}
										>
											删除
										</button>
									</div>
								</div>
							))}
						</div>
					)}
				</div>

				<div className="summary-panel">
					<div className="panel-head">
						<h3 className="panel-title">技术复盘与路径笔记</h3>
						<div className="segmented" role="tablist" aria-label="笔记模式">
							<button
								type="button"
								className={`segmented-btn ${noteMode === 'edit' ? 'is-active' : ''}`}
								onClick={() => setNoteMode('edit')}
							>
								编辑
							</button>
							<button
								type="button"
								className={`segmented-btn ${noteMode === 'preview' ? 'is-active' : ''}`}
								onClick={() => setNoteMode('preview')}
							>
								预览
							</button>
						</div>
					</div>

					<div className="field-group">
						<label className="field-label" htmlFor="summary-focus-input">
							本月主线方向
						</label>
						<input
							id="summary-focus-input"
							className="text-input"
							type="text"
							placeholder="例如：从前端工程向本地全栈与内网工具链延伸"
							value={focus}
							onChange={(e) => {
								setFocus(e.target.value);
								setDirty(true);
							}}
						/>
					</div>

					<div className="field-group">
						<label className="field-label" htmlFor="summary-notes-input">
							详细总结正文（手动填写）
						</label>
						{noteMode === 'edit' ? (
							<textarea
								id="summary-notes-input"
								className="text-area"
								placeholder="记录本月学了哪些新技术、踩了什么坑、下一步技术栈准备往哪延展..."
								value={notes}
								onChange={(e) => {
									setNotes(e.target.value);
									setDirty(true);
								}}
							/>
						) : (
							<div className="notes-preview">
								{notes.trim() ? notes : '暂无复盘正文内容。'}
							</div>
						)}
					</div>

					<div className="summary-save-bar">
						<span className="save-hint">
							{dirty ? '有未保存的修改' : saveStatus}
						</span>
						<button
							type="button"
							className="btn-primary"
							disabled={saving}
							onClick={() => persist(focus, notes, stackPath)}
						>
							{saving ? '保存中...' : '保存月度总结'}
						</button>
					</div>
				</div>
			</div>
		</section>
	);
}

function formatShortTime(iso) {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) {
		return '';
	}
	const pad = (n) => String(n).padStart(2, '0');
	return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
