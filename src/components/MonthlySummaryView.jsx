import { useMemo } from 'react';
import MarkdownView from './MarkdownView.jsx';

function formatShortTime(iso) {
	if (!iso) {
		return '';
	}
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) {
		return '';
	}
	const pad = (n) => String(n).padStart(2, '0');
	return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 兼容早期保存的多字段格式，提取统一的 Markdown 总结文本
 */
function resolveSummaryMarkdown(item) {
	if (!item) {
		return '';
	}
	if (item.notes && item.notes.trim()) {
		return item.notes;
	}
	const parts = [];
	if (item.focus) {
		parts.push(`## 本月主线\n${item.focus}`);
	}
	if (Array.isArray(item.stackPath) && item.stackPath.length > 0) {
		const lines = item.stackPath.map(
			(n) => `- **${n.name}**（${n.stage}）${n.note ? `：${n.note}` : ''}`
		);
		parts.push(`## 技术栈扩展\n${lines.join('\n')}`);
	}
	return parts.join('\n\n');
}

/**
 * 月度总结列表主视图：依次展示所有已记录月份的总结内容，支持新增、编辑与删除
 */
export default function MonthlySummaryView({
	summaries,
	todos,
	onAddSummary,
	onEditSummary,
	onDeleteSummary,
	onOpenImage
}) {
	const summaryList = useMemo(() => {
		return Object.entries(summaries || {})
			.map(([month, item]) => ({
				month,
				updatedAt: item?.updatedAt || '',
				content: resolveSummaryMarkdown(item)
			}))
			.sort((a, b) => b.month.localeCompare(a.month));
	}, [summaries]);

	const doneCountByMonth = useMemo(() => {
		const map = {};
		for (const t of todos || []) {
			if (t.status === 'done' && typeof t.completedAt === 'string' && t.completedAt.length >= 7) {
				const m = t.completedAt.slice(0, 7);
				map[m] = (map[m] || 0) + 1;
			}
		}
		return map;
	}, [todos]);

	if (summaryList.length === 0) {
		return (
			<section className="summary-empty-card" aria-label="月度总结列表">
				<h2 className="column-title">暂无月度总结记录</h2>
				<p className="detail-empty" style={{ marginTop: '8px' }}>
					点击右上角「+ 添加月度总结」，按月份记录技术栈扩展路径与阶段复盘（支持 Markdown 与代码高亮）。
				</p>
				<div style={{ marginTop: '16px' }}>
					<button type="button" className="btn-primary" onClick={onAddSummary}>
						+ 添加本月总结
					</button>
				</div>
			</section>
		);
	}

	return (
		<section className="summary-feed" aria-label="月度总结列表">
			{summaryList.map((entry) => {
				const doneCount = doneCountByMonth[entry.month] || 0;
				return (
					<article key={entry.month} className="summary-feed-card">
						<div className="summary-feed-header">
							<div>
								<h2 className="summary-feed-month">{entry.month}</h2>
								<div className="todo-meta" style={{ marginTop: '4px' }}>
									<span>当月完成任务 {doneCount} 项</span>
									{entry.updatedAt && (
										<span>更新于 {formatShortTime(entry.updatedAt)}</span>
									)}
								</div>
							</div>

							<div className="todo-actions">
								<button
									type="button"
									className="btn-secondary"
									onClick={() => onEditSummary(entry.month)}
								>
									编辑
								</button>
								<button
									type="button"
									className="btn-text is-danger"
									onClick={() => onDeleteSummary(entry.month)}
								>
									删除
								</button>
							</div>
						</div>

						<div className="summary-feed-body">
							{entry.content.trim() ? (
								<MarkdownView
									content={entry.content}
									onOpenImage={onOpenImage}
								/>
							) : (
								<p className="detail-empty">该月尚未填写具体内容。</p>
							)}
						</div>
					</article>
				);
			})}
		</section>
	);
}
