import { useCallback, useEffect, useMemo, useState } from 'react';
import Lightbox from './components/Lightbox.jsx';
import TodoModal from './components/TodoModal.jsx';
import TodoDetailModal from './components/TodoDetailModal.jsx';
import MonthlySummaryModal from './components/MonthlySummaryModal.jsx';
import { extractPlainSummary } from './utils/markdownSummary.js';

const COLUMNS = [
	{ key: 'in_progress', label: '进行中' },
	{ key: 'pending', label: '未完成' },
	{ key: 'done', label: '已完成' }
];

function getCurrentMonth() {
	const d = new Date();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	return `${y}-${m}`;
}

function formatDateTime(iso) {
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
 * 看板卡片：仅展示标题、简要说明与轻量流转操作，点击打开完整详情
 */
function TodoCard({ todo, onOpenDetail, onEdit, onDelete, onChangeStatus, onDragStart }) {
	const images = Array.isArray(todo.images) ? todo.images : [];
	const sourceLabel = todo.source === 'agent' ? 'Agent 录入' : '网页录入';
	const brief = extractPlainSummary(todo.description);

	return (
		<article
			className={`todo-card ${todo.status === 'done' ? 'is-done' : ''}`}
			draggable
			onDragStart={(e) => onDragStart(e, todo.id)}
		>
			<div
				className="todo-card-clickable"
				onClick={() => onOpenDetail(todo)}
				role="button"
				tabIndex={0}
				onKeyDown={(e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						onOpenDetail(todo);
					}
				}}
			>
				<h3 className="todo-title">{todo.title}</h3>

				{brief ? (
					<p className="todo-brief">{brief}</p>
				) : images.length > 0 ? (
					<p className="todo-brief is-muted">包含 {images.length} 张附图，点击查看详情</p>
				) : null}

				<div className="todo-meta">
					<span>{sourceLabel}</span>
					<span>{formatDateTime(todo.createdAt)}</span>
					{images.length > 0 && <span>附图 {images.length}</span>}
					{todo.status === 'done' && todo.completedAt && (
						<span>完成于 {formatDateTime(todo.completedAt)}</span>
					)}
				</div>
			</div>

			<div className="todo-footer">
				<div className="quick-flow">
					{todo.status !== 'in_progress' && (
						<button
							type="button"
							className="btn-text is-accent"
							onClick={() => onChangeStatus(todo.id, 'in_progress')}
						>
							设为进行中
						</button>
					)}
					{todo.status !== 'pending' && (
						<button
							type="button"
							className="btn-text"
							onClick={() => onChangeStatus(todo.id, 'pending')}
						>
							移入未完成
						</button>
					)}
					{todo.status !== 'done' && (
						<button
							type="button"
							className="btn-text is-done-action"
							onClick={() => onChangeStatus(todo.id, 'done')}
						>
							标为完成
						</button>
					)}
				</div>

				<div className="todo-actions">
					<button
						type="button"
						className="btn-text"
						onClick={() => onEdit(todo)}
					>
						编辑
					</button>
					<button
						type="button"
						className="btn-text is-danger"
						onClick={() => onDelete(todo)}
					>
						删除
					</button>
				</div>
			</div>
		</article>
	);
}

export default function App() {
	const [todos, setTodos] = useState([]);
	const [summaries, setSummaries] = useState({});
	const [loading, setLoading] = useState(true);
	const [syncLabel, setSyncLabel] = useState('连接中');

	const [viewMode, setViewMode] = useState('board');
	const [mobileFilter, setMobileFilter] = useState('all');
	const [searchQuery, setSearchQuery] = useState('');
	const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);

	const [modalOpen, setModalOpen] = useState(false);
	const [editingTodo, setEditingTodo] = useState(null);
	const [defaultStatus, setDefaultStatus] = useState('pending');
	const [detailTodoId, setDetailTodoId] = useState(null);
	const [summaryOpen, setSummaryOpen] = useState(false);
	const [dragOverCol, setDragOverCol] = useState('');

	const [lightboxState, setLightboxState] = useState({ images: [], index: 0 });

	const fetchState = useCallback(async () => {
		try {
			const res = await fetch('/api/state');
			if (!res.ok) {
				throw new Error('加载失败');
			}
			const data = await res.json();
			setTodos(Array.isArray(data.todos) ? data.todos : []);
			setSummaries(data.summaries || {});
			setSyncLabel('已同步');
		} catch {
			setSyncLabel('离线或重连中');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		fetchState();

		const es = new EventSource('/api/events');
		es.addEventListener('sync', (event) => {
			try {
				const data = JSON.parse(event.data);
				setTodos(Array.isArray(data.todos) ? data.todos : []);
				setSummaries(data.summaries || {});
				setSyncLabel('实时同步中');
				setLoading(false);
			} catch {
				// 忽略格式异常
			}
		});
		es.onerror = () => {
			setSyncLabel('重连中');
		};

		const onFocus = () => fetchState();
		window.addEventListener('focus', onFocus);

		return () => {
			es.close();
			window.removeEventListener('focus', onFocus);
		};
	}, [fetchState]);

	const filteredTodos = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) {
			return todos;
		}
		return todos.filter(
			(t) =>
				(t.title || '').toLowerCase().includes(q) ||
				(t.description || '').toLowerCase().includes(q)
		);
	}, [todos, searchQuery]);

	const grouped = useMemo(() => {
		const map = {
			in_progress: [],
			pending: [],
			done: []
		};
		for (const item of filteredTodos) {
			if (map[item.status]) {
				map[item.status].push(item);
			} else {
				map.pending.push(item);
			}
		}
		return map;
	}, [filteredTodos]);

	const activeDetailTodo = useMemo(() => {
		if (!detailTodoId) {
			return null;
		}
		return todos.find((t) => t.id === detailTodoId) || null;
	}, [todos, detailTodoId]);

	const visibleColumns = useMemo(() => {
		if (mobileFilter === 'all') {
			return COLUMNS;
		}
		return COLUMNS.filter((c) => c.key === mobileFilter);
	}, [mobileFilter]);

	function openCreateModal(status = 'pending') {
		setEditingTodo(null);
		setDefaultStatus(status);
		setModalOpen(true);
	}

	function openEditModal(todo) {
		setEditingTodo(todo);
		setDefaultStatus(todo.status || 'pending');
		setModalOpen(true);
	}

	async function handleSaveTodo(payload) {
		if (payload.id) {
			const res = await fetch(`/api/todos/${payload.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: payload.title,
					description: payload.description,
					status: payload.status,
					images: payload.images
				})
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || '更新失败');
			}
		} else {
			const res = await fetch('/api/todos', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: payload.title,
					description: payload.description,
					status: payload.status,
					source: 'web',
					images: payload.images
				})
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.error || '录入失败');
			}
		}
		await fetchState();
	}

	async function handleChangeStatus(id, nextStatus) {
		const res = await fetch(`/api/todos/${id}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ status: nextStatus })
		});
		if (res.ok) {
			await fetchState();
		}
	}

	async function handleDeleteTodo(todo) {
		if (!window.confirm(`确定删除任务「${todo.title}」吗？`)) {
			return false;
		}
		const res = await fetch(`/api/todos/${todo.id}`, {
			method: 'DELETE'
		});
		if (res.ok) {
			await fetchState();
			return true;
		}
		return false;
	}

	async function handleSaveSummary(month, payload) {
		const res = await fetch(`/api/summaries/${month}`, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
		const data = await res.json();
		if (!res.ok) {
			throw new Error(data.error || '保存月度总结失败');
		}
		await fetchState();
	}

	function handleDragStart(e, todoId) {
		e.dataTransfer.setData('text/plain', todoId);
		e.dataTransfer.effectAllowed = 'move';
	}

	function handleDropOnColumn(e, targetStatus) {
		e.preventDefault();
		setDragOverCol('');
		const todoId = e.dataTransfer.getData('text/plain');
		if (!todoId) {
			return;
		}
		const existing = todos.find((t) => t.id === todoId);
		if (existing && existing.status !== targetStatus) {
			handleChangeStatus(todoId, targetStatus);
		}
	}

	return (
		<>
			<header className="topbar">
				<div className="topbar-inner">
					<div className="brand-group">
						<h1 className="brand-wordmark">12138 - DoIT</h1>
						<span className="sync-status">{syncLabel}</span>
					</div>

					<div className="topbar-controls">
						<input
							aria-label="搜索任务"
							className="search-input"
							type="search"
							placeholder="搜索标题或描述..."
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
						/>

						<div className="segmented desktop-only" role="tablist" aria-label="视图模式">
							<button
								type="button"
								className={`segmented-btn ${viewMode === 'board' ? 'is-active' : ''}`}
								onClick={() => setViewMode('board')}
							>
								三栏看板
							</button>
							<button
								type="button"
								className={`segmented-btn ${viewMode === 'list' ? 'is-active' : ''}`}
								onClick={() => setViewMode('list')}
							>
								聚焦列表
							</button>
						</div>

						<button
							type="button"
							className="btn-secondary"
							onClick={() => setSummaryOpen(true)}
						>
							月度总结
						</button>

						<button
							type="button"
							className="btn-primary"
							onClick={() => openCreateModal('pending')}
						>
							+ 录入任务
						</button>
					</div>
				</div>
			</header>

			<main className="workspace">
				<div className="workspace-bar">
					<div className="workspace-metrics">
						<span>
							进行中 <strong>{grouped.in_progress.length}</strong>
						</span>
						<span>
							未完成 <strong>{grouped.pending.length}</strong>
						</span>
						<span>
							已完成 <strong>{grouped.done.length}</strong>
						</span>
						<span>
							总计 <strong>{filteredTodos.length}</strong>
						</span>
					</div>

					<div className="segmented mobile-filter" role="tablist" aria-label="筛选状态">
						<button
							type="button"
							className={`segmented-btn ${mobileFilter === 'all' ? 'is-active' : ''}`}
							onClick={() => setMobileFilter('all')}
						>
							全部
						</button>
						{COLUMNS.map((col) => (
							<button
								key={col.key}
								type="button"
								className={`segmented-btn ${mobileFilter === col.key ? 'is-active' : ''}`}
								onClick={() => setMobileFilter(col.key)}
							>
								{col.label}
							</button>
						))}
					</div>
				</div>

				{loading ? (
					<p className="save-hint">正在加载任务工作台...</p>
				) : viewMode === 'board' ? (
					<section className="board-grid" aria-label="任务看板">
						{visibleColumns.map((col) => {
							const list = grouped[col.key];
							return (
								<div
									key={col.key}
									className={`board-column ${dragOverCol === col.key ? 'is-drag-over' : ''}`}
									onDragOver={(e) => {
										e.preventDefault();
										if (dragOverCol !== col.key) {
											setDragOverCol(col.key);
										}
									}}
									onDragLeave={() => {
										if (dragOverCol === col.key) {
											setDragOverCol('');
										}
									}}
									onDrop={(e) => handleDropOnColumn(e, col.key)}
								>
									<div className={`column-accent is-${col.key}`} />
									<div className="column-header">
										<div className="column-title-wrap">
											<h2 className="column-title">{col.label}</h2>
											<span className="column-count">{list.length}</span>
										</div>
										<button
											type="button"
											className="column-add"
											onClick={() => openCreateModal(col.key)}
										>
											+ 新增
										</button>
									</div>

									{list.length === 0 ? (
										<div className="empty-column">
											暂无{col.label}任务
										</div>
									) : (
										<div className="card-stack">
											{list.map((todo) => (
												<TodoCard
													key={todo.id}
													todo={todo}
													onOpenDetail={(item) => setDetailTodoId(item.id)}
													onEdit={openEditModal}
													onDelete={handleDeleteTodo}
													onChangeStatus={handleChangeStatus}
													onDragStart={handleDragStart}
												/>
											))}
										</div>
									)}
								</div>
							);
						})}
					</section>
				) : (
					<section className="list-view" aria-label="聚焦任务列表">
						{visibleColumns.map((col) => {
							const list = grouped[col.key];
							return (
								<div key={col.key} className="list-section">
									<div className="list-section-header">
										<div className="column-title-wrap">
											<span className={`status-bar is-${col.key}`} />
											<h2 className="column-title">{col.label}</h2>
											<span className="column-count">{list.length}</span>
										</div>
										<button
											type="button"
											className="column-add"
											onClick={() => openCreateModal(col.key)}
										>
											+ 新增到{col.label}
										</button>
									</div>

									{list.length === 0 ? (
										<div className="empty-column">
											暂无{col.label}任务
										</div>
									) : (
										<div className="list-items">
											{list.map((todo) => (
												<TodoCard
													key={todo.id}
													todo={todo}
													onOpenDetail={(item) => setDetailTodoId(item.id)}
													onEdit={openEditModal}
													onDelete={handleDeleteTodo}
													onChangeStatus={handleChangeStatus}
													onDragStart={handleDragStart}
												/>
											))}
										</div>
									)}
								</div>
							);
						})}
					</section>
				)}
			</main>

			<TodoDetailModal
				todo={activeDetailTodo}
				onClose={() => setDetailTodoId(null)}
				onEdit={openEditModal}
				onDelete={handleDeleteTodo}
				onChangeStatus={handleChangeStatus}
				onOpenImage={(images, index) => setLightboxState({ images, index })}
			/>

			<TodoModal
				isOpen={modalOpen}
				initialTodo={editingTodo}
				defaultStatus={defaultStatus}
				onClose={() => setModalOpen(false)}
				onSubmit={handleSaveTodo}
			/>

			<MonthlySummaryModal
				isOpen={summaryOpen}
				summaries={summaries}
				todos={todos}
				selectedMonth={selectedMonth}
				onSelectMonth={setSelectedMonth}
				onSaveSummary={handleSaveSummary}
				onClose={() => setSummaryOpen(false)}
			/>

			<Lightbox
				images={lightboxState.images}
				index={lightboxState.index}
				onClose={() => setLightboxState({ images: [], index: 0 })}
				onChangeIndex={(nextIdx) =>
					setLightboxState((prev) => ({ ...prev, index: nextIdx }))
				}
			/>
		</>
	);
}
