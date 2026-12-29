const api = window.barqAPI;
const tasksMap = new Map();

const els = {
  navItems: Array.from(document.querySelectorAll('.nav-item')),
  views: Array.from(document.querySelectorAll('.view')),
  webview: document.getElementById('browser-webview'),
  urlInput: document.getElementById('url-input'),
  browserForm: document.getElementById('browser-form'),
  btnBack: document.getElementById('btn-back'),
  btnForward: document.getElementById('btn-forward'),
  btnReload: document.getElementById('btn-reload'),
  btnCapture: document.getElementById('btn-capture-url'),
  bookmarks: Array.from(document.querySelectorAll('.bookmark-btn')),
  directForm: document.getElementById('direct-download-form'),
  directInput: document.getElementById('direct-url-input'),
  downloadsList: document.getElementById('downloads-list'),
  downloadsEmpty: document.getElementById('downloads-empty'),
  installersList: document.getElementById('installers-list'),
  installersEmpty: document.getElementById('installers-empty'),
  totalSpeed: document.getElementById('total-speed-display'),
  dlCount: document.getElementById('nav-dl-count'),
  instCount: document.getElementById('nav-inst-count'),
  dirText: document.getElementById('download-dir-text'),
  btnPickFolder: document.getElementById('btn-pick-folder'),
  streamsRange: document.getElementById('streams-range'),
  streamsValue: document.getElementById('streams-value'),
  bindAllToggle: document.getElementById('bind-all-toggle'),
  interfacesList: document.getElementById('interfaces-list'),
  btnRefreshIfaces: document.getElementById('btn-refresh-ifaces'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3500);
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, i);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
}

function formatSpeed(bps) {
  if (!bps || bps <= 0) return '0 KB/s';
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
  return `${(bps / 1024).toFixed(0)} KB/s`;
}

function statusLabel(status) {
  switch (status) {
    case 'queued':
      return 'في الانتظار';
    case 'downloading':
      return 'جاري التنزيل';
    case 'paused':
      return 'متوقف مؤقتاً';
    case 'verifying':
      return 'التحقق من السلامة';
    case 'completed':
      return 'مكتمل';
    case 'error':
      return 'تعذر التنزيل';
    default:
      return status;
  }
}

function switchView(viewName) {
  els.navItems.forEach((btn) => btn.classList.toggle('active', btn.dataset.view === viewName));
  els.views.forEach((sec) => sec.classList.toggle('active', sec.id === `view-${viewName}`));
}

els.navItems.forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

function normalizeBrowserUrl(input) {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
}

els.browserForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const target = normalizeBrowserUrl(els.urlInput.value);
  if (target) {
    els.webview.loadURL(target);
  }
});

els.btnBack.addEventListener('click', () => {
  if (els.webview.canGoBack()) els.webview.goBack();
});
els.btnForward.addEventListener('click', () => {
  if (els.webview.canGoForward()) els.webview.goForward();
});
els.btnReload.addEventListener('click', () => els.webview.reload());

els.webview.addEventListener('did-navigate', (e) => {
  els.urlInput.value = e.url;
});
els.webview.addEventListener('did-navigate-in-page', (e) => {
  els.urlInput.value = e.url;
});

els.bookmarks.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.url;
    els.urlInput.value = target;
    els.webview.loadURL(target);
  });
});

els.btnCapture.addEventListener('click', async () => {
  const currentUrl = els.webview.getURL() || els.urlInput.value;
  if (!currentUrl) return;
  try {
    await api.addDownload({ url: currentUrl });
    showToast('تمت إضافة الرابط إلى محرك برق');
    switchView('downloads');
  } catch (err) {
    showToast(err.message || 'تعذر بدء التنزيل');
  }
});

els.directForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = els.directInput.value.trim();
  if (!url) return;
  try {
    await api.addDownload({ url });
    els.directInput.value = '';
    showToast('بدأ التنزيل متعدد المسارات');
  } catch (err) {
    showToast(err.message || 'تعذر بدء التنزيل');
  }
});

function createTaskElement(task, installerMode = false) {
  const card = document.createElement('div');
  card.className = 'task-card';

  const top = document.createElement('div');
  top.className = 'task-top';

  const info = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'task-name';
  title.textContent = task.fileName;

  const meta = document.createElement('div');
  meta.className = 'task-meta';
  const totalLabel = task.totalBytes > 0 ? formatBytes(task.totalBytes) : 'غير معروف';
  const parts = [
    statusLabel(task.status),
    `${formatBytes(task.downloadedBytes)} / ${totalLabel}`,
    `${task.streamsCount} مسار`,
  ];
  if (task.status === 'downloading') parts.push(formatSpeed(task.speedBytesPerSec));
  if (task.isInstaller) parts.push('مثبّت تطبيق');
  meta.textContent = parts.join(' · ');

  info.appendChild(title);
  info.appendChild(meta);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  if (task.status === 'downloading') {
    const pauseBtn = document.createElement('button');
    pauseBtn.className = 'btn-secondary';
    pauseBtn.textContent = 'إيقاف مؤقت';
    pauseBtn.onclick = () => api.pauseTask(task.id);
    actions.appendChild(pauseBtn);
  } else if (task.status === 'paused' || task.status === 'error') {
    const resumeBtn = document.createElement('button');
    resumeBtn.className = 'btn-primary';
    resumeBtn.textContent = 'استكمال';
    resumeBtn.onclick = () => api.resumeTask(task.id);
    actions.appendChild(resumeBtn);
  }

  if (task.status === 'completed') {
    if (task.isInstaller) {
      const installBtn = document.createElement('button');
      installBtn.className = 'btn-primary';
      installBtn.textContent = 'تشغيل المثبّت';
      installBtn.onclick = async () => {
        try {
          await api.runInstaller(task.savePath);
        } catch (err) {
          showToast(err.message || 'تعذر تشغيل المثبّت');
        }
      };
      actions.appendChild(installBtn);
    }
    const openBtn = document.createElement('button');
    openBtn.className = 'btn-secondary';
    openBtn.textContent = 'عرض في المجلد';
    openBtn.onclick = () => api.showInFolder(task.savePath);
    actions.appendChild(openBtn);
  }

  if (!installerMode) {
    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn-danger';
    removeBtn.textContent = 'حذف';
    removeBtn.onclick = async () => {
      await api.cancelTask(task.id, task.status !== 'completed');
      tasksMap.delete(task.id);
      render();
    };
    actions.appendChild(removeBtn);
  }

  top.appendChild(info);
  top.appendChild(actions);
  card.appendChild(top);

  const track = document.createElement('div');
  track.className = 'progress-track';
  const segments = task.segments && task.segments.length > 0 ? task.segments : [];
  for (const seg of segments) {
    const segLen = seg.end >= seg.start ? seg.end - seg.start + 1 : 0;
    const pct =
      task.status === 'completed'
        ? 100
        : segLen > 0
          ? Math.min(100, Math.round((seg.downloaded / segLen) * 100))
          : 0;
    const box = document.createElement('div');
    box.className = 'segment-bar';
    const fill = document.createElement('div');
    fill.className = `segment-fill ${task.status === 'completed' ? 'done' : ''}`;
    fill.style.width = `${pct}%`;
    box.appendChild(fill);
    track.appendChild(box);
  }
  card.appendChild(track);

  if (task.error) {
    const errLine = document.createElement('div');
    errLine.className = 'hash-line';
    errLine.style.color = '#b91c1c';
    errLine.textContent = `السبب: ${task.error}`;
    card.appendChild(errLine);
  }

  if (task.sha256) {
    const hash = document.createElement('div');
    hash.className = 'hash-line';
    hash.dir = 'ltr';
    hash.textContent = `SHA-256: ${task.sha256}`;
    card.appendChild(hash);
  }

  return card;
}

function render() {
  const all = Array.from(tasksMap.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const installers = all.filter((t) => t.isInstaller && t.status === 'completed');

  const totalSpeed = all
    .filter((t) => t.status === 'downloading')
    .reduce((sum, t) => sum + (t.speedBytesPerSec || 0), 0);

  els.totalSpeed.textContent = formatSpeed(totalSpeed);
  els.dlCount.textContent = all.length > 0 ? String(all.length) : '';
  els.instCount.textContent = installers.length > 0 ? String(installers.length) : '';

  els.downloadsList.replaceChildren();
  els.downloadsEmpty.hidden = all.length > 0;
  all.forEach((t) => els.downloadsList.appendChild(createTaskElement(t, false)));

  els.installersList.replaceChildren();
  els.installersEmpty.hidden = installers.length > 0;
  installers.forEach((t) => els.installersList.appendChild(createTaskElement(t, true)));
}

async function loadInterfaces() {
  const list = await api.getInterfaces();
  els.interfacesList.replaceChildren();
  if (!list || list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'iface-row';
    empty.textContent = 'لم يتم اكتشاف بطاقات شبكة خارجية نشطة حالياً.';
    els.interfacesList.appendChild(empty);
    return;
  }
  list.forEach((iface) => {
    const row = document.createElement('div');
    row.className = 'iface-row';
    const name = document.createElement('strong');
    name.textContent = iface.name;
    const detail = document.createElement('span');
    detail.dir = 'ltr';
    detail.textContent = `${iface.address} · ${iface.mac || ''}`;
    row.appendChild(name);
    row.appendChild(detail);
    els.interfacesList.appendChild(row);
  });
}

els.btnRefreshIfaces.addEventListener('click', loadInterfaces);

els.streamsRange.addEventListener('input', () => {
  els.streamsValue.textContent = els.streamsRange.value;
});
els.streamsRange.addEventListener('change', async () => {
  await api.updateSettings({ streamsCount: Number(els.streamsRange.value) });
  showToast(`تم ضبط عدد المسارات على ${els.streamsRange.value}`);
});

els.bindAllToggle.addEventListener('change', async () => {
  await api.updateSettings({ bindAllInterfaces: els.bindAllToggle.checked });
  showToast(
    els.bindAllToggle.checked
      ? 'تم تفعيل توزيع المسارات على جميع بطاقات الشبكة'
      : 'سيتم استخدام بطاقة الشبكة الافتراضية فقط'
  );
});

els.btnPickFolder.addEventListener('click', async () => {
  const dir = await api.pickFolder();
  els.dirText.textContent = dir;
});

async function bootstrap() {
  const settings = await api.getSettings();
  els.dirText.textContent = settings.downloadDir;
  els.streamsRange.value = String(settings.streamsCount);
  els.streamsValue.textContent = String(settings.streamsCount);
  els.bindAllToggle.checked = Boolean(settings.bindAllInterfaces);

  const existing = await api.listTasks();
  existing.forEach((t) => tasksMap.set(t.id, t));
  render();
  await loadInterfaces();

  api.onTaskUpdated((task) => {
    tasksMap.set(task.id, task);
    render();
  });

  api.onDownloadCaptured((task) => {
    tasksMap.set(task.id, task);
    render();
    switchView('downloads');
    showToast(`تم التقاط التنزيل تلقائياً: ${task.fileName}`);
  });

  api.onError((msg) => showToast(msg));
}

bootstrap();
