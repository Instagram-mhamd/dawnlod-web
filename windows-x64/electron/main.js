const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');
const { BarqDownloadEngine, listActiveInterfaces } = require('./engine');

// رفع كفاءة الشبكة وعدد الاتصالات المتوازية داخل Chromium المدمج
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('enable-quic');
app.commandLine.appendSwitch('max-connections-per-server', '32');

// التأكد من تشغيل نسخة واحدة فقط من التطبيق
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let engine = null;
let defaultStreamsCount = 16;
let bindAllInterfaces = true;

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#F6F7F9',
    title: 'برق — متصفح ومدير تنزيل ويندوز 64-بت',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));

  // التقاط جميع التنزيلات من المتصفح المدمج تلقائياً وتحويلها إلى محرك برق متعدد المسارات
  const attachDownloadInterceptor = (ses) => {
    ses.on('will-download', async (event, item) => {
      const url = item.getURL();
      const fileName = item.getFilename();
      if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
        return;
      }

      // إلغاء تنزيل المتصفح البطيء (مسار واحد) وتحويله فوراً لمحرك برق
      event.preventDefault();

      try {
        const cookies = await ses.cookies.get({ url });
        const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
        const headers = {};
        if (cookieHeader) headers.Cookie = cookieHeader;

        const task = await engine.addDownload({
          url,
          fileName,
          streamsCount: defaultStreamsCount,
          bindAllInterfaces,
          headers,
          autoStart: true,
        });

        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('barq:download-captured', task);
        }
      } catch (err) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('barq:error', err.message || 'تعذر التقاط رابط التنزيل');
        }
      }
    });
  };

  attachDownloadInterceptor(session.defaultSession);
  attachDownloadInterceptor(session.fromPartition('persist:barq-browser'));

  // رفع أولوية العملية في ويندوز لتخصيص أداء أعلى للتنزيلات
  try {
    os.setPriority(process.pid, os.constants.priority.PRIORITY_HIGH);
  } catch {
    // تجاهل إذا منع النظام رفع الأولوية
  }
}

app.whenReady().then(() => {
  const defaultDir = path.join(app.getPath('downloads'), 'BarqDownloads');
  fs.mkdirSync(defaultDir, { recursive: true });

  engine = new BarqDownloadEngine((task) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('barq:task-updated', task);
    }
  }, defaultDir);

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (engine) engine.destroy();
  if (process.platform !== 'darwin') app.quit();
});

// ========== IPC Handlers ==========
ipcMain.handle('barq:list-tasks', () => engine.listTasks());
ipcMain.handle('barq:get-interfaces', () => listActiveInterfaces());
ipcMain.handle('barq:get-settings', () => ({
  downloadDir: engine.downloadDir,
  streamsCount: defaultStreamsCount,
  bindAllInterfaces,
}));

ipcMain.handle('barq:update-settings', (_e, next) => {
  if (next && typeof next.streamsCount === 'number') {
    defaultStreamsCount = Math.max(1, Math.min(32, next.streamsCount));
  }
  if (next && typeof next.bindAllInterfaces === 'boolean') {
    bindAllInterfaces = next.bindAllInterfaces;
  }
  if (next && typeof next.downloadDir === 'string' && fs.existsSync(next.downloadDir)) {
    engine.setDownloadDir(next.downloadDir);
  }
  return {
    downloadDir: engine.downloadDir,
    streamsCount: defaultStreamsCount,
    bindAllInterfaces,
  };
});

ipcMain.handle('barq:pick-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'اختر مجلد التنزيلات',
  });
  if (!res.canceled && res.filePaths[0]) {
    engine.setDownloadDir(res.filePaths[0]);
    return res.filePaths[0];
  }
  return engine.downloadDir;
});

ipcMain.handle('barq:add-download', async (_e, payload) => {
  if (!payload || typeof payload.url !== 'string') {
    throw new Error('يرجى إدخال رابط تنزيل صالح');
  }
  return engine.addDownload({
    url: payload.url.trim(),
    fileName: payload.fileName,
    streamsCount: payload.streamsCount || defaultStreamsCount,
    bindAllInterfaces:
      typeof payload.bindAllInterfaces === 'boolean'
        ? payload.bindAllInterfaces
        : bindAllInterfaces,
    autoStart: true,
  });
});

ipcMain.handle('barq:probe-url', (_e, rawUrl) => engine.probeUrl(rawUrl));
ipcMain.handle('barq:pause-task', (_e, taskId) => engine.pauseTask(taskId));
ipcMain.handle('barq:resume-task', (_e, taskId) => engine.resumeTask(taskId));
ipcMain.handle('barq:cancel-task', (_e, taskId, removeFile) => engine.cancelTask(taskId, Boolean(removeFile)));

ipcMain.handle('barq:show-in-folder', (_e, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return true;
  }
  return false;
});

// تشغيل مُثبّت التطبيق بعد تأكيد صريح من المستخدم للأمان
ipcMain.handle('barq:run-installer', async (_e, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('الملف غير موجود على القرص');
  }
  const choice = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['إلغاء', 'تشغيل المثبّت الآن'],
    defaultId: 1,
    cancelId: 0,
    title: 'تأكيد تشغيل المثبّت',
    message: `هل تريد تشغيل الملف التالي للتثبيت؟`,
    detail: path.basename(filePath),
  });
  if (choice.response === 1) {
    const errText = await shell.openPath(filePath);
    if (errText) throw new Error(errText);
    return { started: true };
  }
  return { started: false };
});
