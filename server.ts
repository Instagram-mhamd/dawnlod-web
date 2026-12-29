import { ZipArchive } from 'archiver';
import dns from 'node:dns/promises';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WIN_PROJECT_DIR = path.resolve(__dirname, 'windows-x64');
const DIST_DIR = path.resolve(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);
const INSTALLER_EXTENSIONS = new Set(['.exe', '.msi', '.msix', '.appx', '.appxbundle', '.bat']);

interface FileEntry {
  path: string;
  size: number;
  category: string;
}

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('صيغة الرابط غير صالحة');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('يُسمح فقط بروابط http و https');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('لا يُسمح بالوصول إلى العناوين المحلية أو الداخلية');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateIp(hostname)) {
      throw new Error('لا يُسمح بالوصول إلى شبكات خاصة');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (records.length === 0) {
    throw new Error('تعذر العثور على عنوان النطاق');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('عنوان النطاق يشير إلى شبكة محلية غير مسموح بها');
    }
  }
  return parsed;
}

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || 'download.bin');
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'download.bin';
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;\n]+)/i);
  if (utf8Match) {
    try {
      return sanitizeFileName(decodeURIComponent(utf8Match[1].trim()));
    } catch {
      // ignore malformed URI sequence
    }
  }
  const match = header.match(/filename\s*=\s*"?([^";\n]+)"?/i);
  if (match) {
    return sanitizeFileName(match[1].trim());
  }
  return null;
}

async function fetchWithSafeRedirects(
  rawUrl: string,
  init: RequestInit,
  maxRedirects = 5
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await validateExternalUrl(currentUrl);
    const response = await fetch(safeUrl.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: safeUrl.toString() };
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    return { response, finalUrl: safeUrl.toString() };
  }
  throw new Error('تم تجاوز الحد الأقصى لعمليات إعادة التوجيه');
}

function classifyProjectFile(relPath: string): string {
  if (relPath.startsWith('.github/')) return 'GitHub Actions';
  if (relPath.startsWith('electron/')) return 'محرك ويندوز';
  if (relPath.startsWith('src/')) return 'الواجهة';
  if (relPath.startsWith('assets/')) return 'الأصول';
  return 'إعدادات البناء';
}

function walkProjectFiles(dir: string, root: string, out: FileEntry[]): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(root, fullPath).split(path.sep).join('/');
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'release') continue;
      walkProjectFiles(fullPath, root, out);
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      out.push({
        path: relPath,
        size: stat.size,
        category: classifyProjectFile(relPath),
      });
    }
  }
}

function resolveProjectFile(relPath: string): string {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(WIN_PROJECT_DIR, normalized);
  if (!resolved.startsWith(WIN_PROJECT_DIR + path.sep)) {
    throw new Error('مسار الملف غير مسموح به');
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error('الملف غير موجود');
  }
  return resolved;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/windows-files', (_req: Request, res: Response) => {
  try {
    if (!fs.existsSync(WIN_PROJECT_DIR)) {
      res.status(404).json({ error: 'مجلد windows-x64 غير موجود' });
      return;
    }
    const files: FileEntry[] = [];
    walkProjectFiles(WIN_PROJECT_DIR, WIN_PROJECT_DIR, files);
    files.sort((a, b) => a.path.localeCompare(b.path));
    res.json({ folder: 'windows-x64', files });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'تعذر قراءة الملفات' });
  }
});

app.get('/api/windows-files/content', (req: Request, res: Response) => {
  const reqPath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!reqPath) {
    res.status(400).json({ error: 'يرجى تحديد مسار الملف' });
    return;
  }
  try {
    const resolved = resolveProjectFile(reqPath);
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ path: reqPath, content });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر فتح الملف' });
  }
});

app.get('/api/export-windows-zip', (_req: Request, res: Response) => {
  if (!fs.existsSync(WIN_PROJECT_DIR)) {
    res.status(404).json({ error: 'مجلد windows-x64 غير موجود' });
    return;
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="barq-windows-x64-github.zip"');

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err) => {
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    } else {
      res.end();
    }
  });

  archive.pipe(res);
  const files: FileEntry[] = [];
  walkProjectFiles(WIN_PROJECT_DIR, WIN_PROJECT_DIR, files);
  for (const file of files) {
    const fullPath = path.join(WIN_PROJECT_DIR, file.path);
    archive.file(fullPath, { name: `barq-windows-x64/${file.path}` });
  }
  archive.finalize().catch(() => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'فشل إنشاء ملف ZIP' });
    }
  });
});

app.get('/api/network-interfaces', (_req: Request, res: Response) => {
  const raw = os.networkInterfaces();
  const list: Array<{ name: string; address: string; mac: string; family: string; internal: boolean }> = [];
  for (const [name, addrs] of Object.entries(raw)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.internal || addr.family !== 'IPv4') continue;
      if (addr.address.startsWith('169.254.')) continue;
      list.push({
        name,
        address: addr.address,
        mac: addr.mac,
        family: addr.family,
        internal: addr.internal,
      });
    }
  }
  res.json({
    platform: process.platform,
    arch: process.arch,
    interfaces: list,
  });
});

app.post('/api/probe-url', async (req: Request, res: Response) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'يرجى إدخال رابط تنزيل صالح' });
    return;
  }

  try {
    let finalUrl = rawUrl;
    let totalBytes = 0;
    let supportsRanges = false;
    let contentType = 'application/octet-stream';
    let fileName: string | null = null;

    const headResult = await fetchWithSafeRedirects(rawUrl, {
      method: 'HEAD',
      headers: { 'User-Agent': 'BarqDownloader/1.0' },
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);

    if (headResult && headResult.response.ok) {
      finalUrl = headResult.finalUrl;
      totalBytes = Number(headResult.response.headers.get('content-length') || 0);
      supportsRanges = headResult.response.headers.get('accept-ranges') === 'bytes';
      contentType = headResult.response.headers.get('content-type') || contentType;
      fileName = parseContentDispositionFilename(headResult.response.headers.get('content-disposition'));
    }

    if (!totalBytes || !supportsRanges) {
      const rangeResult = await fetchWithSafeRedirects(finalUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'BarqDownloader/1.0',
          Range: 'bytes=0-0',
        },
        signal: AbortSignal.timeout(12000),
      }).catch(() => null);

      if (rangeResult) {
        finalUrl = rangeResult.finalUrl;
        if (rangeResult.response.status === 206) {
          supportsRanges = true;
          const cr = rangeResult.response.headers.get('content-range');
          if (cr && cr.includes('/')) {
            const parsed = Number(cr.split('/')[1]);
            if (Number.isFinite(parsed) && parsed > 0) totalBytes = parsed;
          }
        } else if (!totalBytes) {
          totalBytes = Number(rangeResult.response.headers.get('content-length') || 0);
        }
        if (!fileName) {
          fileName = parseContentDispositionFilename(rangeResult.response.headers.get('content-disposition'));
        }
        if (contentType === 'application/octet-stream') {
          contentType = rangeResult.response.headers.get('content-type') || contentType;
        }
        rangeResult.response.body?.cancel().catch(() => {});
      }
    }

    if (!fileName) {
      const parsed = new URL(finalUrl);
      const last = parsed.pathname.split('/').filter(Boolean).pop();
      fileName = sanitizeFileName(last ? decodeURIComponent(last) : 'download.bin');
    }

    const ext = path.extname(fileName).toLowerCase();
    res.json({
      finalUrl,
      fileName,
      totalBytes,
      supportsRanges,
      contentType,
      isInstaller: INSTALLER_EXTENSIONS.has(ext),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر فحص الرابط' });
  }
});

app.get('/api/proxy-download', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const requestedName = typeof req.query.name === 'string' ? req.query.name : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'رابط التنزيل مفقود' });
    return;
  }

  try {
    const forwardHeaders: Record<string, string> = {
      'User-Agent': 'BarqDownloader/1.0',
    };
    if (typeof req.headers.range === 'string' && /^bytes=\d+-\d*$/.test(req.headers.range)) {
      forwardHeaders.Range = req.headers.range;
    }

    const { response, finalUrl } = await fetchWithSafeRedirects(rawUrl, {
      method: 'GET',
      headers: forwardHeaders,
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok && response.status !== 206) {
      res.status(response.status).json({ error: `رد الخادم بالحالة ${response.status}` });
      return;
    }

    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const contentLength = response.headers.get('content-length');
    const contentRange = response.headers.get('content-range');
    const acceptRanges = response.headers.get('accept-ranges');
    const safeName = sanitizeFileName(
      requestedName ||
        parseContentDispositionFilename(response.headers.get('content-disposition')) ||
        new URL(finalUrl).pathname.split('/').filter(Boolean).pop() ||
        'download.bin'
    );

    res.status(response.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

    if (!response.body) {
      res.end();
      return;
    }

    const reader = response.body.getReader();
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const canContinue = res.write(Buffer.from(value));
        if (!canContinue) {
          await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      }
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر تنزيل الملف' });
    } else {
      res.end();
    }
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(DIST_DIR);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (isProd) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Barq server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
