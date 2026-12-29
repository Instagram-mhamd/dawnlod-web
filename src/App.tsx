import {
  Download,
  FolderArchive,
  Globe,
  Menu,
  Moon,
  Network,
  Package,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserView } from './components/BrowserView';
import { DownloadsView } from './components/DownloadsView';
import { InstallersView } from './components/InstallersView';
import { NetworkView } from './components/NetworkView';
import { WindowsExportView } from './components/WindowsExportView';
import {
  buildSegments,
  probeRemoteUrl,
  runMultiStreamBrowserDownload,
} from './lib/downloader';
import { classifyFileCategory, isSafeHttpUrl } from './lib/format';
import type {
  DownloadTask,
  EngineSettings,
  NetworkInterfaceInfo,
  ProbeResult,
  ViewId,
} from './types';

const STORAGE_SETTINGS_KEY = 'barq_settings_v1';
const STORAGE_HISTORY_KEY = 'barq_history_v1';
const STORAGE_THEME_KEY = 'barq_theme_v1';
const APP_ICON_URL = '/src/assets/images/barq_app_icon_1798572683760.jpg';

const DEFAULT_SETTINGS: EngineSettings = {
  streamsCount: 16,
  bindAllInterfaces: true,
  autoSwitchToDownloads: true,
};

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof Globe }> = [
  { id: 'browser', label: 'المتصفح المدمج', icon: Globe },
  { id: 'downloads', label: 'التنزيلات', icon: Download },
  { id: 'installers', label: 'مثبّت التطبيقات', icon: Package },
  { id: 'network', label: 'الشبكات والسرعة', icon: Network },
  { id: 'export', label: 'ملفات ويندوز و GitHub', icon: FolderArchive },
];

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('browser');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [settings, setSettings] = useState<EngineSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(saved) as Partial<EngineSettings>) };
      }
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_SETTINGS;
  });

  const [tasks, setTasks] = useState<DownloadTask[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DownloadTask[];
        return parsed.map((t) => ({
          ...t,
          objectUrl: undefined,
          speedBytesPerSec: 0,
          status: t.status === 'downloading' || t.status === 'verifying' || t.status === 'probing' ? 'paused' : t.status,
        }));
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([]);
  const [hostInfo, setHostInfo] = useState<{ platform: string; arch: string } | null>(null);
  const [loadingInterfaces, setLoadingInterfaces] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const chunkStoresRef = useRef<Map<string, Map<number, Uint8Array[]>>>(new Map());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      const serializable = tasks.slice(0, 30).map((t) => {
        const { objectUrl: _unused, ...rest } = t;
        return rest;
      });
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(serializable));
    } catch {
      // ignore
    }
  }, [tasks]);

  const loadInterfaces = useCallback(async () => {
    setLoadingInterfaces(true);
    try {
      const res = await fetch('/api/network-interfaces');
      if (!res.ok) return;
      const data = (await res.json()) as {
        platform: string;
        arch: string;
        interfaces: NetworkInterfaceInfo[];
      };
      setInterfaces(data.interfaces || []);
      setHostInfo({ platform: data.platform, arch: data.arch });
    } catch {
      // ignore transient errors
    } finally {
      setLoadingInterfaces(false);
    }
  }, []);

  useEffect(() => {
    void loadInterfaces();
  }, [loadInterfaces]);

  useEffect(() => {
    const controllers = abortControllersRef.current;
    return () => {
      controllers.forEach((ctrl) => ctrl.abort());
      controllers.clear();
    };
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<DownloadTask>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const startDownload = useCallback(
    async (rawUrl: string, preProbed?: ProbeResult) => {
      const url = rawUrl.trim();
      if (!isSafeHttpUrl(url)) {
        showToast('يرجى إدخال رابط يبدأ بـ http:// أو https://');
        return;
      }

      if (settings.autoSwitchToDownloads) {
        setActiveView('downloads');
      }

      const taskId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const placeholder: DownloadTask = {
        id: taskId,
        url,
        finalUrl: url,
        fileName: preProbed?.fileName || 'جاري الفحص...',
        totalBytes: preProbed?.totalBytes || 0,
        downloadedBytes: 0,
        speedBytesPerSec: 0,
        status: 'probing',
        supportsRanges: preProbed?.supportsRanges || false,
        streamsCount: settings.streamsCount,
        isInstaller: preProbed?.isInstaller || false,
        category: classifyFileCategory(preProbed?.fileName || ''),
        sha256: null,
        error: null,
        createdAt: new Date().toISOString(),
        segments: [],
      };

      setTasks((prev) => [placeholder, ...prev]);

      try {
        const meta = preProbed ?? (await probeRemoteUrl(url));
        const segments = buildSegments(
          meta.totalBytes,
          settings.streamsCount,
          meta.supportsRanges,
          interfaces,
          settings.bindAllInterfaces
        );

        const readyTask: DownloadTask = {
          ...placeholder,
          finalUrl: meta.finalUrl,
          fileName: meta.fileName,
          totalBytes: meta.totalBytes,
          supportsRanges: meta.supportsRanges,
          streamsCount: segments.length,
          isInstaller: meta.isInstaller,
          category: classifyFileCategory(meta.fileName),
          status: 'downloading',
          segments,
        };

        updateTask(taskId, readyTask);
        showToast(`بدأ التنزيل بـ ${segments.length} مسار: ${meta.fileName}`);

        const controller = new AbortController();
        abortControllersRef.current.set(taskId, controller);

        const store = await runMultiStreamBrowserDownload({
          task: readyTask,
          signal: controller.signal,
          onUpdate: (patch) => updateTask(taskId, patch),
        });

        chunkStoresRef.current.set(taskId, store);
        abortControllersRef.current.delete(taskId);
      } catch (err) {
        updateTask(taskId, {
          status: 'error',
          speedBytesPerSec: 0,
          error: err instanceof Error ? err.message : 'تعذر بدء التنزيل',
        });
      }
    },
    [interfaces, settings, showToast, updateTask]
  );

  const handlePause = useCallback((id: string) => {
    const ctrl = abortControllersRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      abortControllersRef.current.delete(id);
    }
  }, []);

  const handleResume = useCallback(
    async (id: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;

      const existingChunks = chunkStoresRef.current.get(id);
      if (!existingChunks || target.segments.length === 0) {
        // Restart cleanly if page reloaded or chunks were cleared
        setTasks((prev) => prev.filter((t) => t.id !== id));
        await startDownload(target.url);
        return;
      }

      updateTask(id, { status: 'downloading', error: null });
      const controller = new AbortController();
      abortControllersRef.current.set(id, controller);

      const store = await runMultiStreamBrowserDownload({
        task: target,
        signal: controller.signal,
        existingChunks,
        onUpdate: (patch) => updateTask(id, patch),
      });

      chunkStoresRef.current.set(id, store);
      abortControllersRef.current.delete(id);
    },
    [startDownload, tasks, updateTask]
  );

  const handleRemove = useCallback((id: string) => {
    const ctrl = abortControllersRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      abortControllersRef.current.delete(id);
    }
    chunkStoresRef.current.delete(id);
    setTasks((prev) => {
      const found = prev.find((t) => t.id === id);
      if (found?.objectUrl) URL.revokeObjectURL(found.objectUrl);
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(label);
      } catch {
        showToast('تعذر النسخ التلقائي للحافظة');
      }
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<EngineSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const activeViewLabel = NAV_ITEMS.find((item) => item.id === activeView)?.label || 'برق';
  const installerCount = tasks.filter((t) => t.isInstaller).length;

  return (
    <div className="flex h-screen overflow-hidden bg-[#F6F7F9] text-[#111827] dark:bg-[#0D1117] dark:text-[#E6EDF3]">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
        />
      )}

      {/* Sidebar (right side in RTL) */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 flex w-64 flex-col border-l border-[#E2E6EC] bg-white px-4 py-5 transition-transform duration-200 md:static md:translate-x-0 dark:border-[#242B36] dark:bg-[#13171F] ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="mb-6 flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            {iconFailed ? (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] text-sm font-bold text-white">
                ب
              </div>
            ) : (
              <img
                src={APP_ICON_URL}
                alt="أيقونة تطبيق برق"
                referrerPolicy="no-referrer"
                onError={() => setIconFailed(true)}
                className="h-9 w-9 rounded-xl object-cover"
              />
            )}
            <span className="whitespace-nowrap text-xl font-bold tracking-tight text-[#111827] dark:text-white">
              برق
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F3F6] md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            const count =
              item.id === 'downloads'
                ? tasks.length
                : item.id === 'installers'
                  ? installerCount
                  : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#EEF4FF] text-[#1D4ED8] dark:bg-[#1A263D] dark:text-[#60A5FA]'
                    : 'text-[#475569] hover:bg-[#F1F3F6] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:bg-[#1C222D] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {count > 0 && (
                  <span className="font-mono text-xs tabular-nums opacity-75">{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-[#E2E6EC] pt-4 text-xs text-[#64748B] dark:border-[#242B36] dark:text-[#8B949E]">
          <div>Windows 10/11 · x64</div>
          <div className="mt-0.5 tabular-nums">
            {settings.streamsCount} مسار متوازٍ
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-6 border-b border-[#E2E6EC] bg-white px-4 md:px-6 dark:border-[#242B36] dark:bg-[#13171F]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E6EC] text-[#111827] md:hidden dark:border-[#2A323F] dark:text-[#E6EDF3]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="whitespace-nowrap text-sm font-semibold text-[#111827] dark:text-white">
              {activeViewLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E6EC] text-[#475569] transition-colors hover:bg-[#F1F3F6] dark:border-[#2A323F] dark:text-[#CBD5E1] dark:hover:bg-[#1C222D]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <a
              href="/api/export-windows-zip"
              download="barq-windows-x64-github.zip"
              className="flex h-9 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
            >
              <FolderArchive className="h-3.5 w-3.5" />
              تحميل ويندوز 64 (.ZIP)
            </a>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 overflow-y-auto">
          {activeView === 'browser' && (
            <BrowserView
              onDownloadUrl={(url) => void startDownload(url)}
              onOpenExport={() => setActiveView('export')}
            />
          )}
          {activeView === 'downloads' && (
            <DownloadsView
              tasks={tasks}
              streamsCount={settings.streamsCount}
              onProbe={probeRemoteUrl}
              onStartDownload={startDownload}
              onPause={handlePause}
              onResume={(id) => void handleResume(id)}
              onRemove={handleRemove}
              onCopyText={(text, label) => void handleCopyText(text, label)}
            />
          )}
          {activeView === 'installers' && (
            <InstallersView
              tasks={tasks}
              onCopyText={(text, label) => void handleCopyText(text, label)}
              onOpenExport={() => setActiveView('export')}
            />
          )}
          {activeView === 'network' && (
            <NetworkView
              settings={settings}
              interfaces={interfaces}
              hostInfo={hostInfo}
              loadingInterfaces={loadingInterfaces}
              onUpdateSettings={handleUpdateSettings}
              onRefreshInterfaces={() => void loadInterfaces()}
            />
          )}
          {activeView === 'export' && (
            <WindowsExportView
              onCopyText={(text, label) => void handleCopyText(text, label)}
            />
          )}
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-5 z-50 rounded-lg bg-[#111827] px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:bg-[#F1F5F9] dark:text-[#0F172A]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
