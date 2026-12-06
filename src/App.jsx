import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lightbox from './components/Lightbox.jsx';
import MonthlySummaryModal from './components/MonthlySummaryModal.jsx';
import MonthlySummaryView from './components/MonthlySummaryView.jsx';
import TaskDetailPage, { CATS, STATUSES } from './components/TaskDetailPage.jsx';
import { extractPlainSummary } from './utils/markdownSummary.js';

const VIEWS = {
	all: '全部任务',
	today: '今日任务',
	inbox: '收件箱',
	work: '工作',
	study: '学习',
	life: '生活',
	someday: '未来计划',
	summary: '月度总结'
};

const COLUMNS = [
	{ key: 'pending', statusClass: 'todo', label: '待处理' },
	{ key: 'in_progress', statusClass: 'doing', label: '进行中' },
	{ key: 'done', statusClass: 'done', label: '已完成' }
];

function getTodayStr() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCurrentMonth() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function Icon({ name }) {
	const paths = {
		inbox: (
			<>
				<path d="M4 4h16l2 10v5H2v-5L4 4Z" />
				<path d="M2 14h6l2 3h4l2-3h6" />
			</>
		),
		all: (
			<>
				<rect x="3" y="3" width="7" height="7" rx="1" />
				<rect x="14" y="3" width="7" height="7" rx="1" />
				<rect x="3" y="14" width="7" height="7" rx="1" />
				<rect x="14" y="14" width="7" height="7" rx="1" />
			</>
		),
		today: (
			<>
				<rect x="3" y="5" width="18" height="16" rx="2" />
				<path d="M16 3v4M8 3v4M3 10h18" />
			</>
		),
		clock: (
			<>
				<circle cx="12" cy="12" r="9" />
				<path d="M12 7v5l3 2" />
			</>
		),
		check: <path d="m5 12 4 4L19 6" />,
		circle: <circle cx="12" cy="12" r="9" />,
		plus: <path d="M12 5v14M5 12h14" />,
		search: (
			<>
				<circle cx="10.5" cy="10.5" r="6.5" />
				<path d="m16 16 4 4" />
			</>
		),
		board: (
			<>
				<rect x="3" y="4" width="18" height="16" rx="2" />
				<path d="M9 4v16M15 4v16" />
			</>
		),
		list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
		summary: <path d="M4 19h16M7 15v-4M12 15V7M17 15v-6" />,
		image: (
			<>
				<rect x="3" y="4" width="18" height="16" rx="2" />
				<circle cx="8.5" cy="9" r="1.5" />
				<path d="m21 16-5-5-6 6-2.5-2.5L3 19" />
			</>
		),
		close: <path d="M18 6 6 18M6 6l12 12" />
	};
	return (
		<svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
			{paths[name] || null}
		</svg>
	);
}

function countTodoImages(todo) {
	const urls = new Set();
	if (Array.isArray(todo.images)) {
		for (const img of todo.images) {
			if (img && img.url) {
				urls.add(img.url);
			}
		}
	}
	const desc = String(todo.description || '');
	const matches = desc.match(/!\[[^\]]*\]\(([^)]+)\)/g);
	if (matches) {
		for (const m of matches) {
			const url = m.slice(m.indexOf('](') + 2, -1).trim();
			if (url) {
				urls.add(url);
			}
		}
	}
	return urls.size;
}

function TaskCard({
	todo,
	layout,
	todayStr,
	isDragging,
	onOpen,
	onToggleDone,
	onDragStart,
	onDragEnd
}) {
	const catKey = CATS[todo.category] ? todo.category : 'work';
	const cat = CATS[catKey];
	const tags = Array.isArray(todo.tags) ? todo.tags.slice(0, 3) : [];
	const brief = extractPlainSummary(todo.description);
	const pri = todo.priority || 'P4';
	const isDone = todo.status === 'done';
	const imageCount = countTodoImages(todo);
	const dueClass =
		!isDone && todo.due
			? todo.due < todayStr
				? 'due-overdue'
				: todo.due === todayStr
					? 'due-today'
					: ''
			: '';

	return (
		<article
			className={`task pri-${pri.toLowerCase()} ${isDone ? 'is-done' : ''} ${isDragging ? 'dragging' : ''}`}
			tabIndex={0}
			role="button"
			aria-label={`查看 ${todo.title}`}
			draggable={layout === 'board'}
			onDragStart={(e) => layout === 'board' && onDragStart(e, todo.id)}
			onDragEnd={onDragEnd}
			onClick={() => onOpen(todo.id)}
			onKeyDown={(e) => {
				if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
					e.preventDefault();
					onOpen(todo.id);
				}
			}}
		>
			<div className="tasktitle">
				<button
					type="button"
					className={`check ${isDone ? 'done' : ''}`}
					aria-label={isDone ? '重新打开' : '完成任务'}
					onClick={(e) => {
						e.stopPropagation();
						onToggleDone(todo);
					}}
				>
					{isDone ? <Icon name="check" /> : null}
				</button>
				<span>{todo.title}</span>
			</div>

			<p>{brief || '暂无描述'}</p>

			<div className="tags">
				<span className={`tag ${catKey}`}>{cat.name}</span>
				{tags.map((tag) => (
					<span key={tag} className="tag">
						{tag}
					</span>
				))}
			</div>

			<div className="foot">
				<div className="foot-left">
					<span className={`pri ${pri.toLowerCase()}`}>⚑ {pri}</span>
					{imageCount > 0 && (
						<span className="img-badge" title={`包含 ${imageCount} 张附图`}>
							<Icon name="image" />
							{imageCount}
						</span>
					)}
				</div>
				<span className={dueClass}>
					{layout === 'list' ? `${STATUSES[todo.status] || '待处理'} · ` : ''}
					{todo.due ? todo.due : '无截止日期'}
				</span>
			</div>
		</article>
	);
}

export default function App() {
	const [todos, setTodos] = useState([]);
	const [summaries, setSummaries] = useState({});
	const [loading, setLoading] = useState(true);
	const [view, setView] = useState('all');
	const [layout, setLayout] = useState('board');
	const [statusFilter, setStatusFilter] = useState('');
	const [priorityFilter, setPriorityFilter] = useState('');
	const [query, setQuery] = useState('');
	const [quickTitle, setQuickTitle] = useState('');
	const [quickCat, setQuickCat] = useState('inbox');
	const [detailState, setDetailState] = useState(null);
	const [dragOverCol, setDragOverCol] = useState('');
	const [draggingId, setDraggingId] = useState('');
	const [toastMsg, setToastMsg] = useState('');

	const [summaryModalOpen, setSummaryModalOpen] = useState(false);
	const [editingSummaryMonth, setEditingSummaryMonth] = useState(getCurrentMonth());
	const [lightboxState, setLightboxState] = useState({ images: [], index: 0 });

	const toastTimerRef = useRef(null);
	const searchInputRef = useRef(null);
	const todayStr = getTodayStr();

	const toast = useCallback((msg) => {
		setToastMsg(msg);
		clearTimeout(toastTimerRef.current);
		toastTimerRef.current = setTimeout(() => setToastMsg(''), 2500);
	}, []);

	const fetchState = useCallback(async () => {
		try {
			const res = await fetch('/api/state', { cache: 'no-store' });
			if (!res.ok) {
				return;
			}
			const data = await res.json();
			setTodos(Array.isArray(data.todos) ? data.todos : []);
			setSummaries(data.summaries || {});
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
				setLoading(false);
			} catch {
				// 忽略解析异常
			}
		});

		function handleFocus() {
			fetchState();
		}
		window.addEventListener('focus', handleFocus);

		return () => {
			es.close();
			window.removeEventListener('focus', handleFocus);
		};
	}, [fetchState]);

	useEffect(() => {
		setQuickCat(CATS[view] ? view : 'inbox');
	}, [view]);

	useEffect(() => {
		function handleKeyDown(e) {
			const tag = document.activeElement?.tagName;
			const isTyping =
				tag === 'INPUT' ||
				tag === 'TEXTAREA' ||
				tag === 'SELECT' ||
				document.activeElement?.isContentEditable;
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				searchInputRef.current?.focus();
				searchInputRef.current?.select();
			} else if (e.key === '/' && !isTyping) {
				e.preventDefault();
				searchInputRef.current?.focus();
			}
		}
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	}, []);

	const navCounts = useMemo(() => {
		const counts = {
			all: 0,
			today: 0,
			inbox: 0,
			work: 0,
			study: 0,
			life: 0,
			someday: 0
		};
		for (const t of todos) {
			if (t.status === 'done') {
				continue;
			}
			counts.all += 1;
			if (t.due === todayStr) {
				counts.today += 1;
			}
			const cat = t.category || 'work';
			if (counts[cat] !== undefined) {
				counts[cat] += 1;
			}
		}
		return counts;
	}, [todos, todayStr]);

	const baseTodos = useMemo(() => {
		if (view === 'summary') {
			return [];
		}
		return todos.filter((t) => {
			if (view === 'all') {
				return true;
			}
			if (view === 'today') {
				return t.due === todayStr;
			}
			return (t.category || 'work') === view;
		});
	}, [todos, view, todayStr]);

	const filteredTodos = useMemo(() => {
		const q = query.trim().toLowerCase();
		return baseTodos.filter((t) => {
			if (statusFilter && t.status !== statusFilter) {
				return false;
			}
			if (priorityFilter && (t.priority || 'P4') !== priorityFilter) {
				return false;
			}
			if (q) {
				const haystack = [
					t.title,
					t.description,
					Array.isArray(t.tags) ? t.tags.join(' ') : ''
				]
					.join(' ')
					.toLowerCase();
				if (!haystack.includes(q)) {
					return false;
				}
			}
			return true;
		});
	}, [baseTodos, statusFilter, priorityFilter, query]);

	const grouped = useMemo(() => {
		const map = { pending: [], in_progress: [], done: [] };
		for (const t of filteredTodos) {
			if (map[t.status]) {
				map[t.status].push(t);
			}
		}
		return map;
	}, [filteredTodos]);

	const activeDetailTodo = useMemo(() => {
		if (!detailState || detailState.mode !== 'view') {
			return null;
		}
		return todos.find((t) => t.id === detailState.todoId) || null;
	}, [detailState, todos]);

	async function handleCreateTodo(payload) {
		const res = await fetch('/api/todos', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ ...payload, source: 'web' })
		});
		const data = await res.json();
		if (!res.ok) {
			throw new Error(data.error || '创建任务失败');
		}
		await fetchState();
		return data.todo;
	}

	async function handleUpdateTodo(id, payload) {
		const res = await fetch(`/api/todos/${id}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
		const data = await res.json();
		if (!res.ok) {
			throw new Error(data.error || '更新任务失败');
		}
		await fetchState();
		return data.todo;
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
			toast('任务已删除');
			return true;
		}
		return false;
	}

	async function handleToggleDone(todo) {
		const nextStatus = todo.status === 'done' ? 'pending' : 'done';
		await handleUpdateTodo(todo.id, { status: nextStatus });
		toast(nextStatus === 'done' ? '任务已完成' : '任务已重新打开');
	}

	async function handleQuickSubmit(e) {
		e.preventDefault();
		const clean = quickTitle.trim();
		if (!clean) {
			return;
		}
		try {
			await handleCreateTodo({
				title: clean,
				category: quickCat,
				status: 'pending',
				priority: 'P4',
				due: view === 'today' ? todayStr : ''
			});
			setQuickTitle('');
			toast('任务已记录');
		} catch (err) {
			toast(err.message || '记录失败');
		}
	}

	function handleDragStart(e, todoId) {
		e.dataTransfer.setData('text/plain', todoId);
		e.dataTransfer.effectAllowed = 'move';
		setDraggingId(todoId);
	}

	function handleDragEnd() {
		setDraggingId('');
		setDragOverCol('');
	}

	async function handleDropOnColumn(e, targetStatus) {
		e.preventDefault();
		setDragOverCol('');
		setDraggingId('');
		const todoId = e.dataTransfer.getData('text/plain');
		if (!todoId) {
			return;
		}
		const current = todos.find((t) => t.id === todoId);
		if (!current || current.status === targetStatus) {
			return;
		}
		await handleUpdateTodo(todoId, { status: targetStatus });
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

	async function handleDeleteSummary(month) {
		if (!window.confirm(`确定删除 ${month} 的月度技术总结吗？`)) {
			return;
		}
		const res = await fetch(`/api/summaries/${month}`, {
			method: 'DELETE'
		});
		if (res.ok) {
			await fetchState();
		}
	}

	function newTask(status = 'pending') {
		setDetailState({
			mode: 'new',
			defaultCategory: CATS[view] ? view : 'inbox',
			defaultStatus: status
		});
	}

	function renderNavItem(k, iconName) {
		const isActive = view === k && !detailState;
		return (
			<button
				key={k}
				type="button"
				className={`nav ${isActive ? 'active' : ''}`}
				onClick={() => {
					setView(k);
					setDetailState(null);
					setStatusFilter('');
				}}
			>
				{iconName ? (
					<Icon name={iconName} />
				) : (
					<span className="dot" style={{ background: CATS[k].color }} />
				)}
				<span>{VIEWS[k]}</span>
				{k !== 'summary' && <span className="num">{navCounts[k]}</span>}
			</button>
		);
	}

	const visibleColumns = statusFilter
		? COLUMNS.filter((c) => c.key === statusFilter)
		: COLUMNS;

	return (
		<>
			<div className="shell">
				<aside className="side" aria-label="主导航">
					<div className="brand">
						<div className="logo">✓</div>
						<div>
							<strong>12138 · DoIT</strong>
							<small>PERSONAL WORKSPACE</small>
						</div>
					</div>

					<div className="navtitle">任务视图</div>
					{renderNavItem('all', 'all')}
					{renderNavItem('today', 'today')}
					{renderNavItem('inbox', 'inbox')}

					<div className="navtitle">我的分类</div>
					{['work', 'study', 'life', 'someday'].map((k) => renderNavItem(k))}

					<div className="navtitle">成长回顾</div>
					{renderNavItem('summary', 'summary')}

					<div className="sidefoot">
						<strong>个人工作台</strong>
						实时同步 · 本地持久化
					</div>
				</aside>

				<main className="main">
					<header className="top">
						<span className="mobilebrand">12138 · DoIT</span>
						<span className="crumb">
							个人工作台 / <strong>{detailState ? '任务详情' : VIEWS[view]}</strong>
						</span>

						<div className="topright">
							<label className="search">
								<Icon name="search" />
								<input
									ref={searchInputRef}
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="搜索任务… (/)"
									aria-label="搜索任务"
								/>
								{query && (
									<button
										type="button"
										className="search-clear"
										aria-label="清空搜索"
										onClick={() => setQuery('')}
									>
										<Icon name="close" />
									</button>
								)}
							</label>
							<div className="avatar">12138</div>
						</div>
					</header>

					<div className="content">
						{loading ? (
							<p className="hint">正在加载任务数据…</p>
						) : detailState ? (
							<TaskDetailPage
								todo={activeDetailTodo}
								isNew={detailState.mode === 'new'}
								defaultCategory={detailState.defaultCategory}
								defaultStatus={detailState.defaultStatus}
								backLabel={VIEWS[view]}
								onBack={() => setDetailState(null)}
								onCreate={handleCreateTodo}
								onUpdate={handleUpdateTodo}
								onDelete={handleDeleteTodo}
								onOpenImage={(images, index) => setLightboxState({ images, index })}
								onNotify={toast}
							/>
						) : view === 'summary' ? (
							<>
								<section className="hero">
									<div>
										<div className="eyebrow">PERSONAL WORKSPACE</div>
										<h1>{VIEWS[view]}</h1>
										<p className="sub">回顾每月已完成的工作与技术栈成长路径。</p>
									</div>
									<button
										type="button"
										className="btn primary"
										onClick={() => {
											setEditingSummaryMonth(getCurrentMonth());
											setSummaryModalOpen(true);
										}}
									>
										<Icon name="plus" /> 添加月度总结
									</button>
								</section>
								<MonthlySummaryView
									summaries={summaries}
									todos={todos}
									onAddSummary={() => {
										setEditingSummaryMonth(getCurrentMonth());
										setSummaryModalOpen(true);
									}}
									onEditSummary={(month) => {
										setEditingSummaryMonth(month);
										setSummaryModalOpen(true);
									}}
									onDeleteSummary={handleDeleteSummary}
									onOpenImage={(images, index) => setLightboxState({ images, index })}
								/>
							</>
						) : (
							<>
								<section className="hero">
									<div>
										<div className="eyebrow">PERSONAL WORKSPACE</div>
										<h1>{VIEWS[view]}</h1>
										<p className="sub">把需要做的事情记录下来，专注于眼前的工作。</p>
									</div>
									<button
										type="button"
										className="btn primary"
										onClick={() => newTask('pending')}
									>
										<Icon name="plus" /> 新建任务
									</button>
								</section>

								<section className="stats">
									{COLUMNS.map((col) => {
										const count = baseTodos.filter((t) => t.status === col.key).length;
										const iconName =
											col.key === 'pending'
												? 'circle'
												: col.key === 'in_progress'
													? 'clock'
													: 'check';
										return (
											<button
												key={col.key}
												type="button"
												className={`stat ${statusFilter === col.key ? 'active' : ''}`}
												onClick={() =>
													setStatusFilter((prev) => (prev === col.key ? '' : col.key))
												}
											>
												<div>
													<label>{col.label}</label>
													<b>{count}</b>
												</div>
												<div className={`statIcon ${col.statusClass}`}>
													<Icon name={iconName} />
												</div>
											</button>
										);
									})}
								</section>

								<form className="quick" onSubmit={handleQuickSubmit}>
									<Icon name="plus" />
									<input
										value={quickTitle}
										onChange={(e) => setQuickTitle(e.target.value)}
										aria-label="任务标题"
										placeholder="快速记录一件需要做的事…"
										required
									/>
									<select
										value={quickCat}
										onChange={(e) => setQuickCat(e.target.value)}
										aria-label="任务分类"
									>
										{Object.entries(CATS).map(([k, c]) => (
											<option key={k} value={k}>
												{c.name}
											</option>
										))}
									</select>
									<button className="btn primary" type="submit">
										记录
									</button>
								</form>

								<div className="toolbar">
									<h2>
										任务列表 <span className="hint">{filteredTodos.length} 项</span>
										{(statusFilter || priorityFilter || query.trim()) && (
											<button
												type="button"
												className="filter-reset"
												onClick={() => {
													setStatusFilter('');
													setPriorityFilter('');
													setQuery('');
												}}
											>
												清除筛选
											</button>
										)}
									</h2>
									<div className="tools">
										<select
											value={priorityFilter}
											onChange={(e) => setPriorityFilter(e.target.value)}
											aria-label="优先级筛选"
										>
											<option value="">全部优先级</option>
											{['P1', 'P2', 'P3', 'P4'].map((p) => (
												<option key={p} value={p}>
													{p}
												</option>
											))}
										</select>

										<div className="seg">
											<button
												type="button"
												className={layout === 'board' ? 'active' : ''}
												onClick={() => setLayout('board')}
											>
												<Icon name="board" /> 看板
											</button>
											<button
												type="button"
												className={layout === 'list' ? 'active' : ''}
												onClick={() => setLayout('list')}
											>
												<Icon name="list" /> 列表
											</button>
										</div>
									</div>
								</div>

								{layout === 'board' ? (
									<div className={`board ${visibleColumns.length === 1 ? 'board-single' : ''}`}>
										{visibleColumns.map((col) => {
											const list = grouped[col.key];
											return (
												<section
													key={col.key}
													className={`column ${dragOverCol === col.key ? 'dragover' : ''}`}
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
													<div className="colhead">
														<span className={`statusdot ${col.statusClass}`} />
														{col.label}
														<span className="count">{list.length}</span>
														{col.key !== 'done' && (
															<button
																type="button"
																className="coladd"
																aria-label={`新建${col.label}任务`}
																onClick={() => newTask(col.key)}
															>
																+
															</button>
														)}
													</div>

													{list.length === 0 ? (
														<div className="empty">暂无任务</div>
													) : (
														list.map((todo) => (
															<TaskCard
																key={todo.id}
																todo={todo}
																layout="board"
																todayStr={todayStr}
																isDragging={draggingId === todo.id}
																onOpen={(id) => setDetailState({ mode: 'view', todoId: id })}
																onToggleDone={handleToggleDone}
																onDragStart={handleDragStart}
																onDragEnd={handleDragEnd}
															/>
														))
													)}
												</section>
											);
										})}
									</div>
								) : (
									<div className="list">
										{filteredTodos.length === 0 ? (
											<div className="empty">没有符合条件的任务</div>
										) : (
											filteredTodos.map((todo) => (
												<TaskCard
													key={todo.id}
													todo={todo}
													layout="list"
													todayStr={todayStr}
													isDragging={false}
													onOpen={(id) => setDetailState({ mode: 'view', todoId: id })}
													onToggleDone={handleToggleDone}
													onDragStart={handleDragStart}
													onDragEnd={handleDragEnd}
												/>
											))
										)}
									</div>
								)}
							</>
						)}
					</div>
				</main>
			</div>

			<div className={`toast ${toastMsg ? 'on' : ''}`} role="status">
				{toastMsg}
			</div>

			<MonthlySummaryModal
				isOpen={summaryModalOpen}
				summaries={summaries}
				initialMonth={editingSummaryMonth}
				onSaveSummary={handleSaveSummary}
				onClose={() => setSummaryModalOpen(false)}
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
