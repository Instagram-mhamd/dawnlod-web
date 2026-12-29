const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const os = require('os');
const { URL } = require('url');

/**
 * محرك التنزيل متعدد المسارات (Barq Multi-Stream Engine)
 * يدعم تقسيم الملف حتى 32 مساراً متوازياً عبر HTTP Range
 * وتوزيع المسارات على بطاقات الشبكة المتاحة (Wi-Fi + Ethernet + USB Tethering)
 * عبر localAddress Socket Binding عندما تتوفر أكثر من واجهة متصلة.
 */

const INSTALLER_EXTENSIONS = new Set(['.exe', '.msi', '.msix', '.appx', '.appxbundle', '.bat']);

function listActiveInterfaces() {
  const interfaces = os.networkInterfaces();
  const active = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.internal) continue;
      if (addr.family !== 'IPv4') continue;
      if (addr.address.startsWith('169.254.')) continue; // تجاهل link-local غير المتصل
      active.push({
        name,
        address: addr.address,
        mac: addr.mac,
        netmask: addr.netmask,
      });
    }
  }
  return active;
}

function sanitizeFileName(rawName) {
  const base = path.basename(rawName || 'download.bin');
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'download.bin';
}

function parseContentDispositionFilename(header) {
  if (!header) return null;
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;\n]+)/i);
  if (utf8Match) {
    try {
      return sanitizeFileName(decodeURIComponent(utf8Match[1].trim()));
    } catch {
      // fallback below
    }
  }
  const regularMatch = header.match(/filename\s*=\s*"?([^";\n]+)"?/i);
  if (regularMatch) {
    return sanitizeFileName(regularMatch[1].trim());
  }
  return null;
}

function isInstallerFile(fileName) {
  const ext = path.extname(fileName || '').toLowerCase();
  return INSTALLER_EXTENSIONS.has(ext);
}

function requestWithRedirect(rawUrl, options = {}, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 6) {
      return reject(new Error('تم تجاوز عدد عمليات إعادة التوجيه المسموح بها'));
    }

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return reject(new Error('الرابط غير صالح'));
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return reject(new Error('يُسمح فقط بروابط HTTP و HTTPS'));
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const reqOptions = {
      method: options.method || 'GET',
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      headers: {
        'User-Agent': options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BarqDownloader/1.0',
        Accept: '*/*',
        Connection: 'keep-alive',
        ...(options.headers || {}),
      },
      timeout: options.timeout || 25000,
    };

    if (options.localAddress) {
      reqOptions.localAddress = options.localAddress;
    }

    const req = client.request(reqOptions, (res) => {
      if (
        res.statusCode &&
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        res.resume();
        const nextUrl = new URL(res.headers.location, parsed).toString();
        requestWithRedirect(nextUrl, options, redirectCount + 1)
          .then(resolve)
          .catch(reject);
        return;
      }
      resolve({ res, finalUrl: parsed.toString() });
    });

    req.on('timeout', () => {
      req.destroy(new Error('انتهت مهلة الاتصال بالخادم'));
    });

    req.on('error', reject);
    req.end();
  });
}

class BarqDownloadEngine {
  constructor(onUpdate, defaultDownloadDir) {
    this.onUpdate = onUpdate;
    this.downloadDir = defaultDownloadDir;
    this.tasks = new Map();
    this.activeRequests = new Map(); // taskId -> Set<ClientRequest|Destroyable>
    this.speedTimer = setInterval(() => this.emitProgressTicks(), 400);
    this.stateFile = path.join(os.homedir(), '.barq-downloader-state.json');
  }

  destroy() {
    clearInterval(this.speedTimer);
    for (const taskId of this.activeRequests.keys()) {
      this.abortTaskSockets(taskId);
    }
  }

  setDownloadDir(dir) {
    if (dir && fs.existsSync(dir)) {
      this.downloadDir = dir;
    }
  }

  getInterfaces() {
    return listActiveInterfaces();
  }

  listTasks() {
    return Array.from(this.tasks.values()).map((t) => this.serializeTask(t));
  }

  serializeTask(task) {
    return {
      id: task.id,
      url: task.url,
      finalUrl: task.finalUrl,
      fileName: task.fileName,
      savePath: task.savePath,
      totalBytes: task.totalBytes,
      downloadedBytes: task.downloadedBytes,
      speedBytesPerSec: task.speedBytesPerSec,
      status: task.status,
      supportsRanges: task.supportsRanges,
      streamsCount: task.streamsCount,
      isInstaller: task.isInstaller,
      sha256: task.sha256,
      error: task.error,
      createdAt: task.createdAt,
      segments: task.segments.map((s) => ({
        index: s.index,
        start: s.start,
        end: s.end,
        downloaded: s.downloaded,
        status: s.status,
        iface: s.ifaceName || 'الافتراضية',
      })),
    };
  }

  emitTask(task) {
    if (typeof this.onUpdate === 'function') {
      this.onUpdate(this.serializeTask(task));
    }
  }

  emitProgressTicks() {
    const now = Date.now();
    for (const task of this.tasks.values()) {
      if (task.status !== 'downloading') continue;
      const elapsedSec = Math.max(0.1, (now - (task._lastTickAt || now)) / 1000);
      const deltaBytes = task.downloadedBytes - (task._lastTickBytes || 0);
      task.speedBytesPerSec = Math.max(0, Math.round(deltaBytes / elapsedSec));
      task._lastTickAt = now;
      task._lastTickBytes = task.downloadedBytes;
      this.emitTask(task);
    }
  }

  async probeUrl(rawUrl, headers = {}) {
    let headRes;
    try {
      headRes = await requestWithRedirect(rawUrl, { method: 'HEAD', headers });
    } catch {
      headRes = null;
    }

    let finalUrl = rawUrl;
    let totalBytes = 0;
    let supportsRanges = false;
    let contentType = 'application/octet-stream';
    let fileName = null;

    if (headRes && headRes.res.statusCode && headRes.res.statusCode < 400) {
      finalUrl = headRes.finalUrl;
      totalBytes = Number(headRes.res.headers['content-length'] || 0);
      supportsRanges = headRes.res.headers['accept-ranges'] === 'bytes';
      contentType = String(headRes.res.headers['content-type'] || contentType);
      fileName = parseContentDispositionFilename(headRes.res.headers['content-disposition']);
      headRes.res.resume();
    }

    if (!totalBytes || !supportsRanges) {
      try {
        const rangeRes = await requestWithRedirect(finalUrl, {
          method: 'GET',
          headers: { ...headers, Range: 'bytes=0-0' },
        });
        finalUrl = rangeRes.finalUrl;
        if (rangeRes.res.statusCode === 206) {
          supportsRanges = true;
          const cr = rangeRes.res.headers['content-range'];
          if (cr && cr.includes('/')) {
            const totalStr = cr.split('/')[1];
            const parsed = Number(totalStr);
            if (Number.isFinite(parsed) && parsed > 0) totalBytes = parsed;
          }
        } else if (!totalBytes) {
          totalBytes = Number(rangeRes.res.headers['content-length'] || 0);
        }
        if (!fileName) {
          fileName = parseContentDispositionFilename(rangeRes.res.headers['content-disposition']);
        }
        if (contentType === 'application/octet-stream' && rangeRes.res.headers['content-type']) {
          contentType = String(rangeRes.res.headers['content-type']);
        }
        rangeRes.res.destroy();
      } catch {
        // Proceed with best-effort metadata
      }
    }

    if (!fileName) {
      try {
        const pathname = new URL(finalUrl).pathname;
        const candidate = pathname.split('/').filter(Boolean).pop();
        fileName = sanitizeFileName(candidate ? decodeURIComponent(candidate) : 'download.bin');
      } catch {
        fileName = 'download.bin';
      }
    }

    return {
      finalUrl,
      fileName,
      totalBytes,
      supportsRanges,
      contentType,
      isInstaller: isInstallerFile(fileName),
    };
  }

  async addDownload({ url, fileName, streamsCount = 16, headers = {}, bindAllInterfaces = true, autoStart = true }) {
    const clampedStreams = Math.max(1, Math.min(32, Number(streamsCount) || 16));
    const meta = await this.probeUrl(url, headers);
    const finalName = sanitizeFileName(fileName || meta.fileName);

    fs.mkdirSync(this.downloadDir, { recursive: true });
    let savePath = path.join(this.downloadDir, finalName);
    if (fs.existsSync(savePath)) {
      const ext = path.extname(finalName);
      const stem = path.basename(finalName, ext);
      savePath = path.join(this.downloadDir, `${stem}-${Date.now().toString().slice(-4)}${ext}`);
    }

    const effectiveStreams = meta.supportsRanges && meta.totalBytes > 512 * 1024 ? clampedStreams : 1;
    const interfaces = bindAllInterfaces ? listActiveInterfaces() : [];

    const segments = [];
    if (meta.totalBytes > 0 && effectiveStreams > 1) {
      const chunkSize = Math.floor(meta.totalBytes / effectiveStreams);
      for (let i = 0; i < effectiveStreams; i++) {
        const start = i * chunkSize;
        const end = i === effectiveStreams - 1 ? meta.totalBytes - 1 : start + chunkSize - 1;
        const chosenIface = interfaces.length > 0 ? interfaces[i % interfaces.length] : null;
        segments.push({
          index: i,
          start,
          end,
          downloaded: 0,
          status: 'pending',
          localAddress: chosenIface ? chosenIface.address : null,
          ifaceName: chosenIface ? chosenIface.name : 'الافتراضية',
        });
      }
    } else {
      const chosenIface = interfaces.length > 0 ? interfaces[0] : null;
      segments.push({
        index: 0,
        start: 0,
        end: meta.totalBytes > 0 ? meta.totalBytes - 1 : -1,
        downloaded: 0,
        status: 'pending',
        localAddress: chosenIface ? chosenIface.address : null,
        ifaceName: chosenIface ? chosenIface.name : 'الافتراضية',
      });
    }

    const task = {
      id: crypto.randomUUID(),
      url,
      finalUrl: meta.finalUrl,
      fileName: path.basename(savePath),
      savePath,
      partPath: `${savePath}.barqpart`,
      totalBytes: meta.totalBytes,
      downloadedBytes: 0,
      speedBytesPerSec: 0,
      status: 'queued',
      supportsRanges: meta.supportsRanges,
      streamsCount: effectiveStreams,
      isInstaller: isInstallerFile(finalName),
      sha256: null,
      error: null,
      headers,
      createdAt: new Date().toISOString(),
      segments,
      _lastTickAt: Date.now(),
      _lastTickBytes: 0,
      _paused: false,
    };

    this.tasks.set(task.id, task);
    this.emitTask(task);

    if (autoStart) {
      this.startTask(task.id).catch(() => {});
    }

    return this.serializeTask(task);
  }

  abortTaskSockets(taskId) {
    const set = this.activeRequests.get(taskId);
    if (!set) return;
    for (const handle of set) {
      try {
        handle.destroy();
      } catch {
        // ignore
      }
    }
    set.clear();
  }

  pauseTask(taskId) {
    const task = this.tasks.get(taskId);
    if (!task) return null;
    task._paused = true;
    task.status = 'paused';
    task.speedBytesPerSec = 0;
    this.abortTaskSockets(taskId);
    this.emitTask(task);
    return this.serializeTask(task);
  }

  resumeTask(taskId) {
    const task = this.tasks.get(taskId);
    if (!task) return null;
    if (task.status === 'completed') return this.serializeTask(task);
    task._paused = false;
    task.error = null;
    this.startTask(taskId).catch(() => {});
    return this.serializeTask(task);
  }

  cancelTask(taskId, removeFile = false) {
    const task = this.tasks.get(taskId);
    if (!task) return false;
    task._paused = true;
    this.abortTaskSockets(taskId);
    if (removeFile) {
      try {
        if (fs.existsSync(task.partPath)) fs.unlinkSync(task.partPath);
        if (fs.existsSync(task.savePath)) fs.unlinkSync(task.savePath);
      } catch {
        // ignore
      }
    }
    this.tasks.delete(taskId);
    return true;
  }

  async startTask(taskId) {
    const task = this.tasks.get(taskId);
    if (!task || task.status === 'downloading' || task.status === 'completed') return;

    task._paused = false;
    task.status = 'downloading';
    task.error = null;
    task._lastTickAt = Date.now();
    task._lastTickBytes = task.downloadedBytes;
    this.emitTask(task);

    if (!this.activeRequests.has(taskId)) {
      this.activeRequests.set(taskId, new Set());
    }

    const fd = fs.openSync(task.partPath, fs.existsSync(task.partPath) ? 'r+' : 'w+');
    try {
      if (task.totalBytes > 0 && fs.fstatSync(fd).size < task.totalBytes) {
        fs.ftruncateSync(fd, task.totalBytes);
      }

      await Promise.all(
        task.segments
          .filter((s) => s.status !== 'completed')
          .map((segment) => this.downloadSegmentWithRetry(task, segment, fd))
      );

      if (task._paused) {
        return;
      }

      fs.closeSync(fd);
      fs.renameSync(task.partPath, task.savePath);

      task.status = 'verifying';
      task.speedBytesPerSec = 0;
      this.emitTask(task);

      // حساب بصمة SHA-256 للتحقق من سلامة الملف (خصوصاً للمثبتات)
      task.sha256 = await this.computeSha256(task.savePath);
      task.status = 'completed';
      this.emitTask(task);
    } catch (err) {
      try {
        fs.closeSync(fd);
      } catch {
        // already closed
      }
      if (!task._paused) {
        task.status = 'error';
        task.speedBytesPerSec = 0;
        task.error = err instanceof Error ? err.message : 'حدث خطأ أثناء التنزيل';
        this.emitTask(task);
      }
    }
  }

  async downloadSegmentWithRetry(task, segment, fd) {
    const maxRetries = 4;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      if (task._paused) return;
      try {
        await this.downloadSegment(task, segment, fd);
        return;
      } catch (err) {
        if (task._paused) return;
        if (attempt === maxRetries) {
          segment.status = 'error';
          throw err;
        }
        // إذا تعذّر الإرسال عبر واجهة شبكة محددة نرجع للواجهة الافتراضية
        segment.localAddress = null;
        segment.ifaceName = 'الافتراضية (احتياطي)';
        await new Promise((r) => setTimeout(r, attempt * 600));
      }
    }
  }

  downloadSegment(task, segment, fd) {
    return new Promise((resolve, reject) => {
      segment.status = 'active';
      const startByte = segment.start + segment.downloaded;
      if (segment.end >= 0 && startByte > segment.end) {
        segment.status = 'completed';
        return resolve();
      }

      const headers = { ...task.headers };
      if (task.supportsRanges && segment.end >= 0) {
        headers.Range = `bytes=${startByte}-${segment.end}`;
      }

      requestWithRedirect(task.finalUrl, {
        method: 'GET',
        headers,
        localAddress: segment.localAddress || undefined,
      })
        .then(({ res }) => {
          const handleSet = this.activeRequests.get(task.id);
          if (handleSet) handleSet.add(res);

          if (res.statusCode && res.statusCode >= 400) {
            res.resume();
            return reject(new Error(`رد الخادم بالحالة ${res.statusCode}`));
          }

          let writePos = startByte;
          let writing = Promise.resolve();

          res.on('data', (chunk) => {
            if (task._paused) {
              res.destroy();
              return;
            }
            const currentOffset = writePos;
            writePos += chunk.length;
            segment.downloaded += chunk.length;
            task.downloadedBytes += chunk.length;

            writing = writing.then(
              () =>
                new Promise((resWrite, rejWrite) => {
                  fs.write(fd, chunk, 0, chunk.length, currentOffset, (err) => {
                    if (err) rejWrite(err);
                    else resWrite();
                  });
                })
            );
          });

          res.on('end', () => {
            if (handleSet) handleSet.delete(res);
            writing
              .then(() => {
                if (task._paused) return resolve();
                segment.status = 'completed';
                resolve();
              })
              .catch(reject);
          });

          res.on('error', (err) => {
            if (handleSet) handleSet.delete(res);
            if (task._paused) return resolve();
            reject(err);
          });
        })
        .catch(reject);
    });
  }

  computeSha256(filePath) {
    return new Promise((resolve) => {
      try {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);
        stream.on('data', (data) => hash.update(data));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', () => resolve(null));
      } catch {
        resolve(null);
      }
    });
  }
}

module.exports = { BarqDownloadEngine, listActiveInterfaces };
