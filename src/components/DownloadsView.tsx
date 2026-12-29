import {
  Copy,
  Download,
  FolderDown,
  Pause,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  formatBytes,
  formatEta,
  formatSpeed,
  getStatusLabel,
  triggerFileSave,
} from '../lib/format';
import type { DownloadTask, FileCategory, ProbeResult } from '../types';

interface DownloadsViewProps {
  tasks: DownloadTask[];
  streamsCount: number;
  onProbe: (url: string) => Promise<ProbeResult | null>;
  onStartDownload: (url: string, preProbed?: ProbeResult) => Promise<void>;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onRemove: (id: string) => void;
  onCopyText: (text: string, label: string) => void;
}

const FILTER_TABS: Array<{ id: FileCategory; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'installers', label: 'المثبتات' },
  { id: 'archives', label: 'المضغوطة' },
  { id: 'media', label: 'الوسائط' },
  { id: 'documents', label: 'أخرى' },
];

export function DownloadsView({
  tasks,
  streamsCount,
  onProbe,
  onStartDownload,
  onPause,
  onResume,
  onRemove,
  onCopyText,
}: DownloadsViewProps) {
  const [urlInput, setUrlInput] = useState('');
  const [filter, setFilter] = useState<FileCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [probing, setProbing] = useState(false);
  const [probePreview, setProbePreview] = useState<ProbeResult | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const filteredTasks = tasks.filter((task) => {
    if (filter !== 'all' && task.category !== filter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return task.fileName.toLowerCase().includes(q) || task.url.toLowerCase().includes(q);
    }
    return true;
  });

  const totalSpeed = tasks
    .filter((t) => t.status === 'downloading')
    .reduce((sum, t) => sum + t.speedBytesPerSec, 0);

  const activeCount = tasks.filter((t) => t.status === 'downloading').length;

  const handleProbe = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setProbing(true);
    setProbeError(null);
    try {
      const res = await onProbe(trimmed);
      setProbePreview(res);
    } catch (err) {
      setProbePreview(null);
      setProbeError(err instanceof Error ? err.message : 'تعذر فحص الرابط');
    } finally {
      setProbing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setProbeError(null);
    const preview = probePreview && probePreview.finalUrl ? probePreview : undefined;
    setUrlInput('');
    setProbePreview(null);
    await onStartDownload(trimmed, preview);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
            مدير التنزيلات
          </h1>
          <p className="mt-1 text-sm text-[#526071] dark:text-[#94A3B8]">
            تقسيم الملفات حتى <span className="font-mono tabular-nums">{streamsCount}</span> مساراً متوازياً عبر HTTP Range مع تحقق SHA-256 تلقائي.
          </p>
        </div>
        <div className="text-left">
          <div className="text-xs text-[#64748B] dark:text-[#8B949E]">السرعة الإجمالية</div>
          <div dir="ltr" className="font-mono text-2xl font-semibold tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
            {formatSpeed(totalSpeed)}
          </div>
          <div className="text-xs text-[#64748B] dark:text-[#8B949E] tabular-nums">
            {activeCount} تنزيل نشط · {tasks.length} إجمالي
          </div>
        </div>
      </div>

      {/* Add URL panel */}
      <div className="rounded-xl border border-[#E2E6EC] bg-white p-4 dark:border-[#242B36] dark:bg-[#13171F]">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            dir="ltr"
            required
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setProbePreview(null);
              setProbeError(null);
            }}
            placeholder="https://speed.hetzner.de/10MB.bin  أو رابط أي برنامج .exe"
            className="h-10 min-w-[240px] flex-1 rounded-lg border border-[#E2E6EC] bg-[#F6F7F9] px-3 text-left text-sm text-[#111827] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white dark:border-[#2A323F] dark:bg-[#0D1117] dark:text-[#E6EDF3] dark:focus:border-[#3B82F6] dark:focus:bg-[#13171F]"
          />
          <button
            type="button"
            onClick={handleProbe}
            disabled={probing || !urlInput.trim()}
            className="h-10 shrink-0 whitespace-nowrap rounded-lg border border-[#E2E6EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F1F3F6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
          >
            {probing ? 'جاري الفحص...' : 'فحص الرابط'}
          </button>
          <button
            type="submit"
            disabled={!urlInput.trim()}
            className="flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            <Download className="h-4 w-4" />
            بدء التنزيل
          </button>
        </form>

        {probeError && (
          <p className="mt-3 text-xs text-[#B91C1C] dark:text-[#F87171]">{probeError}</p>
        )}

        {probePreview && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E6EC] pt-3 text-xs text-[#334155] dark:border-[#242B36] dark:text-[#CBD5E1]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#111827] dark:text-white" dir="ltr">
                {probePreview.fileName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {probePreview.totalBytes > 0 ? formatBytes(probePreview.totalBytes) : 'حجم غير محدد'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {probePreview.supportsRanges ? 'يدعم التقسيم المتوازي' : 'مسار واحد فقط'}
              </span>
              {probePreview.isInstaller && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                    ملف مثبّت تطبيق
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Filters & search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#E9EDF2] p-1 dark:bg-[#1A202B]">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-white text-[#111827] shadow-xs dark:bg-[#2A323F] dark:text-white'
                  : 'text-[#526071] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث في التنزيلات..."
            className="h-9 w-full rounded-lg border border-[#E2E6EC] bg-white pl-3 pr-9 text-sm text-[#111827] outline-none focus:border-[#1D4ED8] dark:border-[#2A323F] dark:bg-[#13171F] dark:text-[#E6EDF3]"
          />
        </div>
      </div>

      {/* Task list */}
      {filteredTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white px-6 py-16 text-center dark:border-[#2A323F] dark:bg-[#13171F]">
          <FolderDown className="mb-3 h-9 w-9 text-[#94A3B8]" />
          <p className="text-sm font-medium text-[#111827] dark:text-[#E6EDF3]">
            لا توجد تنزيلات مطابقة حالياً
          </p>
          <p className="mt-1 max-w-md text-xs text-[#64748B] dark:text-[#8B949E]">
            الصق رابط ملف مباشر أعلاه (مثل حزمة برنامج أو ملف مضغوط أو رابط اختبار سرعة) لتجربة محرك المسارات المتوازية مباشرة.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E6EC] overflow-hidden rounded-xl border border-[#E2E6EC] bg-white dark:divide-[#242B36] dark:border-[#242B36] dark:bg-[#13171F]">
          {filteredTasks.map((task) => {
            const pct =
              task.status === 'completed'
                ? 100
                : task.totalBytes > 0
                  ? Math.min(100, Math.round((task.downloadedBytes / task.totalBytes) * 100))
                  : 0;
            const remaining = Math.max(0, task.totalBytes - task.downloadedBytes);

            return (
              <div key={task.id} className="p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        dir="ltr"
                        className="truncate text-sm font-semibold text-[#111827] dark:text-[#F1F5F9]"
                      >
                        {task.fileName}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526071] dark:text-[#94A3B8] tabular-nums">
                      <span
                        className={
                          task.status === 'completed'
                            ? 'font-medium text-[#15803D] dark:text-[#4ADE80]'
                            : task.status === 'error'
                              ? 'font-medium text-[#B91C1C] dark:text-[#F87171]'
                              : task.status === 'downloading'
                                ? 'font-medium text-[#1D4ED8] dark:text-[#60A5FA]'
                                : ''
                        }
                      >
                        {getStatusLabel(task.status)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr" className="font-mono">
                        {formatBytes(task.downloadedBytes)} /{' '}
                        {task.totalBytes > 0 ? formatBytes(task.totalBytes) : '—'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{task.streamsCount} مسار</span>
                      {task.status === 'downloading' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                            {formatSpeed(task.speedBytesPerSec)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>متبقي {formatEta(remaining, task.speedBytesPerSec)}</span>
                        </>
                      )}
                      {task.isInstaller && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>مثبّت تطبيق</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {task.status === 'downloading' && (
                      <button
                        type="button"
                        onClick={() => onPause(task.id)}
                        className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E6EC] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F1F3F6] dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        إيقاف
                      </button>
                    )}
                    {(task.status === 'paused' || task.status === 'error') && (
                      <button
                        type="button"
                        onClick={() => onResume(task.id)}
                        className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        استكمال
                      </button>
                    )}
                    {task.status === 'completed' && task.objectUrl && (
                      <button
                        type="button"
                        onClick={() => triggerFileSave(task.objectUrl!, task.fileName)}
                        className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E6EC] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F1F3F6] dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        حفظ مجدداً
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemove(task.id)}
                      title="إزالة"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E6EC] bg-white text-[#64748B] hover:border-[#FECACA] hover:text-[#B91C1C] dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#94A3B8] dark:hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Multi-segment progress track */}
                <div className="mt-3 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[#EAEEF3] dark:bg-[#1F2733]">
                  {task.segments.map((seg) => {
                    const segLen = seg.end >= seg.start ? seg.end - seg.start + 1 : 0;
                    const segPct =
                      task.status === 'completed'
                        ? 100
                        : segLen > 0
                          ? Math.min(100, (seg.downloaded / segLen) * 100)
                          : pct;
                    return (
                      <div
                        key={seg.index}
                        title={`مسار ${seg.index + 1} (${seg.ifaceName})`}
                        className="relative h-full flex-1 overflow-hidden bg-[#EAEEF3] dark:bg-[#1F2733]"
                      >
                        <div
                          className={`h-full transition-opacity ${
                            task.status === 'completed'
                              ? 'bg-[#16A34A]'
                              : task.status === 'error'
                                ? 'bg-[#DC2626]'
                                : 'bg-[#1D4ED8] dark:bg-[#3B82F6]'
                          }`}
                          style={{ width: `${segPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                {task.error && (
                  <p className="mt-2 text-xs text-[#B91C1C] dark:text-[#F87171]">
                    السبب: {task.error}
                  </p>
                )}

                {task.sha256 && (
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-[#64748B] dark:text-[#8B949E]">
                    <span dir="ltr" className="truncate font-mono">
                      SHA-256: {task.sha256}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyText(task.sha256!, 'تم نسخ بصمة SHA-256')}
                      className="shrink-0 text-[#475569] hover:text-[#1D4ED8] dark:text-[#94A3B8] dark:hover:text-[#60A5FA]"
                      title="نسخ البصمة"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
