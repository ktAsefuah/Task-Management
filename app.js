
class Task {
  /**
   * @param {Object} data
   * @param {string} [data.id]
   * @param {string}  data.title
   * @param {string} [data.description]
   * @param {'low'|'medium'|'high'} data.priority
   * @param {string}  data.category
   * @param {boolean} [data.completed]
   * @param {number}  [data.createdAt]
   */
  constructor({ id, title, description, priority, category, completed = false, createdAt = Date.now() }) {
    this.id          = id || crypto.randomUUID();
    this.title       = title.trim();
    this.description = description ? description.trim() : '';
    this.priority    = priority;
    this.category    = category;
    this.completed   = completed;
    this.createdAt   = createdAt;
  }

  /** Mark this task as complete */
  complete() { this.completed = true; }

  /** Reopen a completed task */
  reopen() { this.completed = false; }

  /** Toggle completion state */
  toggleComplete() { this.completed = !this.completed; }

  /**
   * Update editable fields (only provided keys are changed)
   * @param {Partial<{title, description, priority, category}>} data
   */
  update({ title, description, priority, category }) {
    if (title       !== undefined) this.title       = title.trim();
    if (description !== undefined) this.description = description.trim();
    if (priority    !== undefined) this.priority    = priority;
    if (category    !== undefined) this.category    = category;
  }

  /** Serialize to a plain object for localStorage */
  toJSON() {
    return {
      id:          this.id,
      title:       this.title,
      description: this.description,
      priority:    this.priority,
      category:    this.category,
      completed:   this.completed,
      createdAt:   this.createdAt,
    };
  }
}


/* TaskManager Class  */

class TaskManager {
  constructor() {
    this.tasks = [];
    this._load();
  }

  /** Persist tasks to localStorage */
  _save() {
    localStorage.setItem('taskflow_tasks', JSON.stringify(this.tasks.map(t => t.toJSON())));
  }

  /** Restore tasks from localStorage */
  _load() {
    try {
      const raw = localStorage.getItem('taskflow_tasks');
      if (raw) this.tasks = JSON.parse(raw).map(d => new Task(d));
    } catch {
      this.tasks = [];
    }
  }

  /**
   * Add a new task
   * @param {Object} data - Task fields
   * @returns {Task}
   */
  add(data) {
    const task = new Task(data);
    this.tasks.unshift(task);
    this._save();
    return task;
  }

  /**
   * Update an existing task by id
   * @param {string} id
   * @param {Object} data
   * @returns {Task|null}
   */
  update(id, data) {
    const task = this.getById(id);
    if (!task) return null;
    task.update(data);
    this._save();
    return task;
  }

  /**
   * Delete a task by id
   * @param {string} id
   * @returns {boolean}
   */
  delete(id) {
    const idx = this.tasks.findIndex(t => t.id === id);
    if (idx === -1) return false;
    this.tasks.splice(idx, 1);
    this._save();
    return true;
  }

  /**
   * Toggle completion state of a task
   * @param {string} id
   * @returns {Task|null}
   */
  toggleComplete(id) {
    const task = this.getById(id);
    if (!task) return null;
    task.toggleComplete();
    this._save();
    return task;
  }

  /**
   * Get a single task by id
   * @param {string} id
   * @returns {Task|null}
   */
  getById(id) {
    return this.tasks.find(t => t.id === id) || null;
  }

  /** Return a shallow copy of all tasks */
  getAll() {
    return [...this.tasks];
  }

  /**
   * Filter and sort tasks
   * @param {Object} options
   * @param {'active'|'completed'|null} options.status
   * @param {string|null} options.category
   * @param {string}      options.search
   * @param {'newest'|'oldest'|'priority'|'title'} options.sort
   * @returns {Task[]}
   */
  filter({ status, category, search, sort }) {
    let list = [...this.tasks];

    // Status filter
    if (status === 'active')    list = list.filter(t => !t.completed);
    if (status === 'completed') list = list.filter(t =>  t.completed);

    // Category filter
    if (category) list = list.filter(t => t.category === category);

    // Search filter
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(t =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    }

    // Sort
    const priOrder = { high: 0, medium: 1, low: 2 };
    if      (sort === 'priority') list.sort((a, b) => priOrder[a.priority] - priOrder[b.priority]);
    else if (sort === 'title')    list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'oldest')   list.sort((a, b) => a.createdAt - b.createdAt);
    else                          list.sort((a, b) => b.createdAt - a.createdAt); // newest

    return list;
  }

  /**
   * Return counts for sidebar badges and stats cards
   * @returns {Object}
   */
  counts() {
    return {
      all:       this.tasks.length,
      active:    this.tasks.filter(t => !t.completed).length,
      completed: this.tasks.filter(t =>  t.completed).length,
      high:      this.tasks.filter(t => t.priority === 'high').length,
      Personal:  this.tasks.filter(t => t.category === 'Personal').length,
      Work:      this.tasks.filter(t => t.category === 'Work').length,
      Urgent:    this.tasks.filter(t => t.category === 'Urgent').length,
      Other:     this.tasks.filter(t => t.category === 'Other').length,
    };
  }
}


/* NotificationSystem Class  */

class NotificationSystem {
  /**
   * @param {HTMLElement} container - Element to append notifications to
   */
  constructor(container) {
    this.container = container;
  }

  /**
   * Display an on-screen notification for ~4 seconds
   * @param {string} title
   * @param {string} message
   * @param {'info'|'success'|'high'} type
   */
  show(title, message, type = 'info') {
    const el = document.createElement('div');
    el.className = `notif${type === 'high' ? ' high' : ''}`;

    const icon = type === 'high' ? '🔴' : type === 'success' ? '✅' : 'ℹ️';
    el.innerHTML = `
      <div class="notif-icon">${icon}</div>
      <div class="notif-body">
        <div class="notif-title">${this._esc(title)}</div>
        <div class="notif-msg">${this._esc(message)}</div>
      </div>`;

    this.container.appendChild(el);

    // Auto-dismiss after 3.8 seconds
    setTimeout(() => {
      el.style.animation = 'notifOut 0.25s ease forwards';
      setTimeout(() => el.remove(), 260);
    }, 3800);
  }

  /** Escape HTML to prevent XSS in notification content */
  _esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}


/* Rendering Helpers */

/** Escape HTML for safe DOM injection */
function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Build the HTML string for a single task card
 * @param {Task} t
 * @returns {string}
 */
function taskCard(t) {
  const priBadge  = `<span class="badge badge-${t.priority}">${t.priority}</span>`;
  const catBadge  = `<span class="badge badge-cat">${esc(t.category)}</span>`;
  const doneBadge = t.completed ? `<span class="badge badge-done">done</span>` : '';

  return `
    <div class="task-card priority-${t.priority}${t.completed ? ' completed' : ''}" data-id="${t.id}">
      <button class="task-check${t.completed ? ' checked' : ''}"
              data-action="toggle" data-id="${t.id}"
              title="Mark ${t.completed ? 'active' : 'complete'}">
        ${t.completed ? '✓' : ''}
      </button>
      <div class="task-body">
        <div class="task-header">
          <div class="task-title">${esc(t.title)}</div>
        </div>
        ${t.description ? `<div class="task-desc">${esc(t.description)}</div>` : ''}
        <div class="task-meta">${priBadge}${catBadge}${doneBadge}</div>
      </div>
      <div class="task-actions">
        <button class="icon-btn edit"   data-action="edit"   data-id="${t.id}" title="Edit">✎</button>
        <button class="icon-btn delete" data-action="delete" data-id="${t.id}" title="Delete">✕</button>
      </div>
    </div>`;
}

/** Re-render the task list and update all counts/stats */
function render() {
  const search = document.getElementById('search-input').value;
  const sort   = document.getElementById('sort-select').value;

  let status = null, category = null;
  if      (currentFilter === 'active')              status   = 'active';
  else if (currentFilter === 'completed')           status   = 'completed';
  else if (currentFilter.startsWith('cat-'))        category = currentFilter.slice(4);

  const tasks = mgr.filter({ status, category, search, sort });
  const list  = document.getElementById('task-list');

  if (tasks.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="icon">◈</div>
        <p>No tasks found</p>
        <small>${search
          ? 'Try a different search term.'
          : 'Click <strong>+ New Task</strong> to get started.'
        }</small>
      </div>`;
  } else {
    list.innerHTML = tasks.map(taskCard).join('');
  }

  updateCounts();
  updateStats();
}

/** Update all sidebar count badges */
function updateCounts() {
  const c = mgr.counts();
  document.getElementById('cnt-all').textContent       = c.all;
  document.getElementById('cnt-active').textContent    = c.active;
  document.getElementById('cnt-completed').textContent = c.completed;
  document.getElementById('cnt-Personal').textContent  = c.Personal;
  document.getElementById('cnt-Work').textContent      = c.Work;
  document.getElementById('cnt-Urgent').textContent    = c.Urgent;
  document.getElementById('cnt-Other').textContent     = c.Other;
}

/** Update the four stats cards at the top of the main area */
function updateStats() {
  const c = mgr.counts();
  document.getElementById('stat-total').textContent  = c.all;
  document.getElementById('stat-high').textContent   = c.high;
  document.getElementById('stat-done').textContent   = c.completed;
  document.getElementById('stat-active').textContent = c.active;
}

/** Show an inline validation error */
function showError(errId, inputId, msg) {
  const err = document.getElementById(errId);
  const inp = document.getElementById(inputId);
  err.textContent = msg;
  err.classList.add('visible');
  inp.classList.add('error');
}

/** Clear all inline validation errors */
function clearErrors() {
  document.querySelectorAll('.form-error')
    .forEach(e => e.classList.remove('visible'));
  document.querySelectorAll('.form-input, .form-textarea')
    .forEach(e => e.classList.remove('error'));
}

/** Open the task modal */
function openModal() {
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('f-title').focus();
}

/** Close the task modal and reset state */
function closeModal() {
  document.getElementById('modal').classList.add('hidden');
  document.getElementById('task-form').reset();
  editingId = null;
  clearErrors();
}

/** Apply light or dark theme */
function applyTheme(dark) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  document.getElementById('theme-btn').classList.toggle('on', dark);
  document.getElementById('theme-label').textContent = dark ? 'Dark mode' : 'Light mode';
  localStorage.setItem('taskflow_theme', dark ? 'dark' : 'light');
}


/* App Init & Event Listeners  */

// Instantiate core objects
const mgr    = new TaskManager();
const notifs = new NotificationSystem(document.getElementById('notif-container'));

// App state
let currentFilter = 'all';
let editingId     = null;

// Sidebar view title map
const VIEW_TITLES = {
  all:            'All Tasks',
  active:         'Active Tasks',
  completed:      'Completed Tasks',
  'cat-Personal': 'Personal',
  'cat-Work':     'Work',
  'cat-Urgent':   'Urgent',
  'cat-Other':    'Other',
};

// ── Seed data 
if (mgr.getAll().length === 0) {
  mgr.add({ title: 'Review project proposal',    description: 'Go through the Q3 proposal deck and leave feedback before Thursday.', priority: 'high',   category: 'Work' });
  mgr.add({ title: 'Buy groceries',              description: 'Milk, eggs, bread, olive oil, pasta.',                                 priority: 'low',    category: 'Personal' });
  mgr.add({ title: 'Fix production bug',         description: 'Auth token expiry is causing 401s in the mobile client.',             priority: 'high',   category: 'Urgent' });
  mgr.add({ title: 'Schedule dentist appointment', description: '',                                                                   priority: 'medium', category: 'Personal' });
  mgr.add({ title: 'Prepare sprint retrospective', description: 'Gather team feedback and prepare slides for Friday\'s retro meeting.', priority: 'medium', category: 'Work' });
  mgr.add({ title: 'Renew car insurance',           description: 'Policy expires end of the month — compare quotes before renewing.',   priority: 'high',   category: 'Urgent' });
}

// Sidebar navigation 
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    document.getElementById('view-title').textContent = VIEW_TITLES[currentFilter] || currentFilter;
    render();
  });
});

// ── Search & sort ─────────────────────────────────────────────────────────
document.getElementById('search-input').addEventListener('input', render);
document.getElementById('sort-select').addEventListener('change', render);

// ── Task list actions (event delegation) ──────────────────────────────────
document.getElementById('task-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const id     = btn.dataset.id;
  const action = btn.dataset.action;

  if (action === 'toggle') {
    const task = mgr.toggleComplete(id);
    if (task && task.priority === 'high') {
      notifs.show(
        'High-priority task updated',
        `"${task.title}" marked as ${task.completed ? 'complete' : 'active'}.`,
        task.completed ? 'success' : 'high'
      );
    }
    render();
  }

  if (action === 'edit') {
    const task = mgr.getById(id);
    if (!task) return;
    editingId = id;
    document.getElementById('modal-title').textContent  = 'Edit Task';
    document.getElementById('modal-submit').textContent = 'Save Changes';
    document.getElementById('f-title').value            = task.title;
    document.getElementById('f-desc').value             = task.description;
    document.getElementById('f-priority').value         = task.priority;
    document.getElementById('f-category').value         = task.category;
    clearErrors();
    openModal();
  }

  if (action === 'delete') {
    const task = mgr.getById(id);
    const name = task ? task.title : 'Task';
    mgr.delete(id);
    notifs.show('Task deleted', `"${name}" was removed.`, 'info');
    render();
  }
});

// Modal open/close 
document.getElementById('open-add-btn').addEventListener('click', () => {
  editingId = null;
  document.getElementById('modal-title').textContent  = 'New Task';
  document.getElementById('modal-submit').textContent = 'Add Task';
  document.getElementById('task-form').reset();
  clearErrors();
  openModal();
});

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-cancel').addEventListener('click', closeModal);

// Close on backdrop click
document.getElementById('modal').addEventListener('click', e => {
  if (e.target === document.getElementById('modal')) closeModal();
});

// Form submission (add / update) 
document.getElementById('task-form').addEventListener('submit', e => {
  e.preventDefault();

  const title       = document.getElementById('f-title').value.trim();
  const description = document.getElementById('f-desc').value.trim();
  const priority    = document.getElementById('f-priority').value;
  const category    = document.getElementById('f-category').value;

  // Validation
  clearErrors();
  let valid = true;

  if (!title) {
    showError('err-title', 'f-title', 'Title is required.');
    valid = false;
  } else if (title.length < 2) {
    showError('err-title', 'f-title', 'Title must be at least 2 characters.');
    valid = false;
  }

  if (!valid) return;

  if (editingId) {
    // Update existing task
    const task = mgr.update(editingId, { title, description, priority, category });
    if (task && task.priority === 'high') {
      notifs.show('High-priority task updated', `"${task.title}" has been updated.`, 'high');
    } else if (task) {
      notifs.show('Task updated', `"${task.title}" has been saved.`, 'info');
    }
  } else {
    // Create new task
    const task = mgr.add({ title, description, priority, category });
    if (task.priority === 'high') {
      notifs.show('High-priority task added', `"${task.title}" requires your attention.`, 'high');
    } else {
      notifs.show('Task created', `"${task.title}" was added successfully.`, 'success');
    }
  }

  closeModal();
  render();
});

// Light/Dark Theme toggle 
document.getElementById('theme-btn').addEventListener('click', () => {
  applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark');
});

// Restore saved theme (or respect system preference)
const savedTheme = localStorage.getItem('taskflow_theme');
if (savedTheme === 'dark' || (!savedTheme && matchMedia('(prefers-color-scheme: dark)').matches)) {
  applyTheme(true);
}

// Initial render
render();