import { useCallback, useEffect, useMemo, useState } from 'react';
import Lightbox from './components/Lightbox.jsx';
import TodoModal from './components/TodoModal.jsx';
import MonthlySummary from './components/MonthlySummary.jsx';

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
 * 将描述文本中的 http/https 链接转换为可点击超链接，其余保持纯文本换行
 */
function renderDescription(text) {
	if (!text) {
		return null;
	}
	const urlRegex = /(https?:\/\/[^\s]+)/g;
	const parts = text.split(urlRegex);
	return parts.map((part, idx) => {
		if (/^https?:\/\//.test(part)) {
			return (
				<a key={idx} href={part} target="_blank" rel="noreferrer">
					{part}
				</a>
			);
		}
		return <span key={idx}>{part}</span>;
	});
}

function TodoCard({ todo, onEdit, onDelete, onChangeStatus, onOpenImage, onDragStart }) {
	const images = Array.isArray(todo.images) ? todo.images : [];
	const imgCountClass =
		images.length === 1 ? 'count-1' : images.length === 2 ? 'count-2' : 'count-many';
	const sourceLabel = todo.source === 'agent' ? 'Agent 录入' : '网页录入';

	return (
		<article
			className={`todo-card ${todo.status === 'done' ? 'is-done' : ''}`}
			draggable
			onDragStart={(e) => onDragStart(e, todo.id)}
		>
			<div className="todo-card-top">
				<h3 className="todo-title" onClick={() => onEdit(todo)}>
					{todo.title}
				</h3>
			</div>

			<div className="todo-meta">
				<span>{sourceLabel}</span>
				<span>创建于 {formatDateTime(todo.createdAt)}</span>
				{todo.status === 'done' && todo.completedAt && (
					<span>完成于 {formatDateTime(todo.completedAt)}</span>
				)}
			</div>

			{todo.description && (
				<p className="todo-desc">{renderDescription(todo.description)}</p>
			)}

			{images.length > 0 && (
				<div className={`todo-images ${imgCountClass}`}>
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
			)}

			<div className="todo-footer">
				<select
					aria-label="切换任务状态"
					className="status-select"
					value={todo.status}
					onChange={(e) => onChangeStatus(todo.id, e.target.value)}
				>
					{COLUMNS.map((col) => (
						<option key={col.key} value={col.key}>
							{col.label}
						</option>
					))}
				</select>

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
	const [searchQuery, setSearchQuery] = useState('');
	const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);

	const [modalOpen, setModalOpen] = useState(false);
	const [editingTodo, setEditingTodo] = useState(null);
	const [defaultStatus, setDefaultStatus] = useState('pending');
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
			return;
		}
		const res = await fetch(`/api/todos/${todo.id}`, {
			method: 'DELETE'
		});
		if (res.ok) {
			await fetchState();
		}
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

						<div className="segmented" role="tablist" aria-label="视图模式">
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

						<a className="nav-anchor" href="#monthly-summary">
							月度总结
						</a>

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
				</div>

				{loading ? (
					<p className="save-hint">正在加载任务工作台...</p>
				) : viewMode === 'board' ? (
					<section className="board-grid" aria-label="任务看板">
						{COLUMNS.map((col) => {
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
									<div className="column-header">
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
													onEdit={openEditModal}
													onDelete={handleDeleteTodo}
													onChangeStatus={handleChangeStatus}
													onDragStart={handleDragStart}
													onOpenImage={(images, index) =>
														setLightboxState({ images, index })
													}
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
						{COLUMNS.map((col) => {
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
													onEdit={openEditModal}
													onDelete={handleDeleteTodo}
													onChangeStatus={handleChangeStatus}
													onDragStart={handleDragStart}
													onOpenImage={(images, index) =>
														setLightboxState({ images, index })
													}
												/>
											))}
										</div>
									)}
								</div>
							);
						})}
					</section>
				)}

				<MonthlySummary
					summaries={summaries}
					todos={todos}
					selectedMonth={selectedMonth}
					onSelectMonth={setSelectedMonth}
					onSaveSummary={handleSaveSummary}
				/>
			</main>

			<TodoModal
				isOpen={modalOpen}
				initialTodo={editingTodo}
				defaultStatus={defaultStatus}
				onClose={() => setModalOpen(false)}
				onSubmit={handleSaveTodo}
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
