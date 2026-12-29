const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('barqAPI', {
  listTasks: () => ipcRenderer.invoke('barq:list-tasks'),
  getInterfaces: () => ipcRenderer.invoke('barq:get-interfaces'),
  getSettings: () => ipcRenderer.invoke('barq:get-settings'),
  updateSettings: (settings) => ipcRenderer.invoke('barq:update-settings', settings),
  pickFolder: () => ipcRenderer.invoke('barq:pick-folder'),
  addDownload: (payload) => ipcRenderer.invoke('barq:add-download', payload),
  probeUrl: (url) => ipcRenderer.invoke('barq:probe-url', url),
  pauseTask: (id) => ipcRenderer.invoke('barq:pause-task', id),
  resumeTask: (id) => ipcRenderer.invoke('barq:resume-task', id),
  cancelTask: (id, removeFile) => ipcRenderer.invoke('barq:cancel-task', id, removeFile),
  showInFolder: (filePath) => ipcRenderer.invoke('barq:show-in-folder', filePath),
  runInstaller: (filePath) => ipcRenderer.invoke('barq:run-installer', filePath),
  onTaskUpdated: (cb) => {
    const listener = (_e, task) => cb(task);
    ipcRenderer.on('barq:task-updated', listener);
    return () => ipcRenderer.removeListener('barq:task-updated', listener);
  },
  onDownloadCaptured: (cb) => {
    const listener = (_e, task) => cb(task);
    ipcRenderer.on('barq:download-captured', listener);
    return () => ipcRenderer.removeListener('barq:download-captured', listener);
  },
  onError: (cb) => {
    const listener = (_e, msg) => cb(msg);
    ipcRenderer.on('barq:error', listener);
    return () => ipcRenderer.removeListener('barq:error', listener);
  },
});
