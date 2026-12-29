import type { DownloadStatus, FileCategory } from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
  }
  return `${(bytesPerSec / 1024).toFixed(0)} KB/s`;
}

export function formatEta(remainingBytes: number, speedBps: number): string {
  if (!Number.isFinite(remainingBytes) || remainingBytes <= 0 || speedBps <= 0) return '—';
  const sec = Math.ceil(remainingBytes / speedBps);
  if (sec < 60) return `${sec} ث`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  return `${min} د ${remSec} ث`;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeBrowserInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
}

export function classifyFileCategory(fileName: string): Exclude<FileCategory, 'all'> {
  const lower = (fileName || '').toLowerCase();
  if (/\.(exe|msi|msix|appx|appxbundle|bat|dmg|pkg)$/.test(lower)) return 'installers';
  if (/\.(mp4|mkv|webm|mov|avi|mp3|wav|flac|m4a)$/.test(lower)) return 'media';
  if (/\.(zip|rar|7z|tar|gz|xz|iso)$/.test(lower)) return 'archives';
  return 'documents';
}

export function getStatusLabel(status: DownloadStatus): string {
  switch (status) {
    case 'probing':
      return 'فحص الرابط';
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
  }
}

export function triggerFileSave(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
