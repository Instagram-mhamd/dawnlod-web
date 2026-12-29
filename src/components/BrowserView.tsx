import { ArrowLeft, ArrowRight, Download, ExternalLink, Globe, RotateCw, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { isSafeHttpUrl, normalizeBrowserInput } from '../lib/format';

interface BrowserViewProps {
  onDownloadUrl: (url: string) => void;
  onOpenExport: () => void;
}

interface Bookmark {
  name: string;
  url: string;
  note: string;
}

const BOOKMARKS: Bookmark[] = [
  { name: '7-Zip', url: 'https://www.7-zip.org/download.html', note: 'مضغوطات ويندوز' },
  { name: 'Git for Windows', url: 'https://git-scm.com/download/win', note: 'أداة Git' },
  { name: 'VLC Media Player', url: 'https://www.videolan.org/vlc/', note: 'مشغل وسائط' },
  { name: 'VS Code', url: 'https://code.visualstudio.com/download', note: 'محرر أكواد' },
  { name: 'Wikipedia', url: 'https://ar.wikipedia.org', note: 'موقع يدعم المعاينة' },
];

export function BrowserView({ onDownloadUrl, onOpenExport }: BrowserViewProps) {
  const [history, setHistory] = useState<string[]>(['https://ar.wikipedia.org']);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [inputUrl, setInputUrl] = useState('https://ar.wikipedia.org');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [frameNoteVisible, setFrameNoteVisible] = useState(true);

  const currentUrl = history[historyIdx] || '';

  const navigateTo = (raw: string) => {
    const normalized = normalizeBrowserInput(raw);
    if (!normalized || !isSafeHttpUrl(normalized)) return;
    const nextHistory = history.slice(0, historyIdx + 1);
    nextHistory.push(normalized);
    setHistory(nextHistory);
    setHistoryIdx(nextHistory.length - 1);
    setInputUrl(normalized);
    setFrameNoteVisible(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    navigateTo(inputUrl);
  };

  const canGoBack = historyIdx > 0;
  const canGoForward = historyIdx < history.length - 1;

  const goBack = () => {
    if (!canGoBack) return;
    const next = historyIdx - 1;
    setHistoryIdx(next);
    setInputUrl(history[next]);
  };

  const goForward = () => {
    if (!canGoForward) return;
    const next = historyIdx + 1;
    setHistoryIdx(next);
    setInputUrl(history[next]);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E6EC] bg-white px-4 py-3 dark:border-[#242B36] dark:bg-[#13171F]">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            title="رجوع"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E6EC] bg-white text-[#111827] transition-colors hover:bg-[#F1F3F6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={!canGoForward}
            title="تقدم"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E6EC] bg-white text-[#111827] transition-colors hover:bg-[#F1F3F6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            title="إعادة تحميل"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E6EC] bg-white text-[#111827] transition-colors hover:bg-[#F1F3F6] dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
          >
            <RotateCw className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-w-[240px] flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              dir="ltr"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              placeholder="https://example.com/file.exe"
              className="h-9 w-full rounded-lg border border-[#E2E6EC] bg-[#F6F7F9] pl-3 pr-9 text-left text-sm text-[#111827] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white dark:border-[#2A323F] dark:bg-[#0D1117] dark:text-[#E6EDF3] dark:focus:border-[#3B82F6] dark:focus:bg-[#13171F]"
            />
          </div>
          <button
            type="submit"
            className="h-9 shrink-0 whitespace-nowrap rounded-lg border border-[#E2E6EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F1F3F6] dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
          >
            انتقال
          </button>
        </form>

        <button
          type="button"
          onClick={() => onDownloadUrl(inputUrl.trim() || currentUrl)}
          className="flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
        >
          <Download className="h-4 w-4" />
          تنزيل عبر برق
        </button>
      </div>

      {/* Quick bookmarks */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[#E2E6EC] bg-white px-4 py-2 text-xs dark:border-[#242B36] dark:bg-[#13171F]">
        <span className="shrink-0 text-[#64748B] dark:text-[#8B949E]">مواقع سريعة:</span>
        {BOOKMARKS.map((bm) => (
          <button
            key={bm.url}
            type="button"
            onClick={() => navigateTo(bm.url)}
            className="shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 font-medium text-[#334155] transition-colors hover:bg-[#F1F3F6] hover:text-[#1D4ED8] dark:text-[#CBD5E1] dark:hover:bg-[#1F2733] dark:hover:text-[#60A5FA]"
          >
            {bm.name}
          </button>
        ))}
      </div>

      {/* Honest preview notice */}
      {frameNoteVisible && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6EC] bg-[#EEF2F7] px-4 py-2.5 text-xs text-[#334155] dark:border-[#242B36] dark:bg-[#171C26] dark:text-[#CBD5E1]">
          <div className="flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
            <span>
              في معاينة الويب قد تمنع بعض المواقع العرض داخل إطار. في نسخة ويندوز 64-بت يعمل متصفح Chromium المدمج الكامل ويلتقط كل نقرة تنزيل تلقائياً.
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenExport}
              className="whitespace-nowrap font-semibold text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              ملفات ويندوز 64
            </button>
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 whitespace-nowrap text-[#475569] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              فتح خارجياً
            </a>
            <button
              type="button"
              onClick={() => setFrameNoteVisible(false)}
              className="whitespace-nowrap text-[#64748B] hover:text-[#111827] dark:hover:text-white"
            >
              إخفاء
            </button>
          </div>
        </div>
      )}

      {/* Embedded Frame */}
      <div className="relative flex-1 bg-white dark:bg-[#0D1117]">
        {currentUrl && isSafeHttpUrl(currentUrl) ? (
          <iframe
            key={`${currentUrl}-${reloadNonce}`}
            src={currentUrl}
            title="المتصفح المدمج"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <Globe className="mb-3 h-10 w-10 text-[#94A3B8]" />
            <p className="text-sm font-medium text-[#111827] dark:text-[#E6EDF3]">
              أدخل رابط موقع صالح في شريط العنوان أعلاه
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#8B949E]">
              أو الصق رابط ملف مباشر واضغط «تنزيل عبر برق» لبدء التحميل متعدد المسارات.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
