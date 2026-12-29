import { Copy, Download, FileCode2, FolderArchive, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes } from '../lib/format';
import type { ProjectFileEntry } from '../types';

interface WindowsExportViewProps {
  onCopyText: (text: string, label: string) => void;
}

const GIT_COMMANDS = `git init
git add .
git commit -m "Initial commit: Barq Downloader Windows x64"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO_NAME.git
git push -u origin main`;

const RELEASE_TAG_COMMANDS = `git tag v1.0.0
git push origin v1.0.0`;

export function WindowsExportView({ onCopyText }: WindowsExportViewProps) {
  const [files, setFiles] = useState<ProjectFileEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    fetch('/api/windows-files')
      .then((res) => res.json())
      .then((data: { files?: ProjectFileEntry[]; error?: string }) => {
        if (!active) return;
        if (data.error || !data.files) {
          setError(data.error || 'تعذر تحميل قائمة ملفات ويندوز');
          return;
        }
        setFiles(data.files);
        const preferred =
          data.files.find((f) => f.path.endsWith('build-windows-x64.yml')) || data.files[0];
        if (preferred) {
          setSelectedPath(preferred.path);
        }
      })
      .catch(() => {
        if (active) setError('تعذر الاتصال بالخادم لقراءة مجلد windows-x64');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setLoadingFile(true);
    fetch(`/api/windows-files/content?path=${encodeURIComponent(selectedPath)}`)
      .then((res) => res.json())
      .then((data: { content?: string; error?: string }) => {
        if (!active) return;
        if (data.error) {
          setFileContent(`// ${data.error}`);
          return;
        }
        setFileContent(data.content || '');
      })
      .catch(() => {
        if (active) setFileContent('// تعذر قراءة محتوى الملف');
      })
      .finally(() => {
        if (active) setLoadingFile(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPath]);

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 md:p-8">
      {/* Header with primary ZIP CTA */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
            حزمة ويندوز 64-بت وملفات GitHub
          </h1>
          <p className="mt-1 text-sm text-[#526071] dark:text-[#94A3B8]">
            مجلد <span dir="ltr" className="font-mono">windows-x64/</span> الكامل مع سكربت البناء المحلي وملف GitHub Actions لتوليد مثبّت <span dir="ltr" className="font-mono">.exe</span> تلقائياً.
          </p>
        </div>

        <a
          href="/api/export-windows-zip"
          download="barq-windows-x64-github.zip"
          className="flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
        >
          <Download className="h-4 w-4" />
          تحميل المجلد كاملاً (.ZIP)
        </a>
      </div>

      {/* Root workflow notice */}
      <div className="rounded-xl border border-[#C7D7FE] bg-[#EEF4FF] p-4 text-xs leading-relaxed text-[#1E3A8A] dark:border-[#243B6B] dark:bg-[#142038] dark:text-[#BFDBFE]">
        <div className="font-semibold">تمت إضافة مسار البناء في جذر المشروع مباشرة ليراه GitHub تلقائياً:</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono" dir="ltr">
          <span>/.github/workflows/build-windows-x64.yml</span>
          <span aria-hidden="true">·</span>
          <span>/build-windows.bat</span>
          <span aria-hidden="true">·</span>
          <span>/windows-x64/</span>
        </div>
        <p className="mt-1.5 opacity-90">
          ملاحظة مهمة: إذا رفعت الملفات عبر سحب وإفلات المتصفح في GitHub فقد يتجاهل المجلدات المخفية التي تبدأ بنقطة مثل <span dir="ltr" className="font-mono">.github</span>. استخدم أوامر <span dir="ltr" className="font-mono">git push</span> بالأسفل أو افتح <span dir="ltr" className="font-mono">.github/workflows/build-windows-x64.yml</span> من القائمة واضغط «نسخ الملف» ثم أنشئه في GitHub عبر Add file ← Create new file.
        </p>
      </div>

      {/* GitHub upload instructions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E6EC] bg-white p-5 dark:border-[#242B36] dark:bg-[#13171F]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827] dark:text-white">
              <Terminal className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>1. أوامر رفع المجلد إلى GitHub</span>
            </div>
            <button
              type="button"
              onClick={() => onCopyText(GIT_COMMANDS, 'تم نسخ أوامر الرفع إلى GitHub')}
              className="flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              <Copy className="h-3.5 w-3.5" />
              نسخ
            </button>
          </div>
          <pre
            dir="ltr"
            className="mt-3 overflow-x-auto rounded-lg bg-[#0F172A] p-3.5 text-left font-mono text-xs leading-relaxed text-[#E2E8F0]"
          >
            {GIT_COMMANDS}
          </pre>
        </div>

        <div className="rounded-xl border border-[#E2E6EC] bg-white p-5 dark:border-[#242B36] dark:bg-[#13171F]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827] dark:text-white">
              <FolderArchive className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>2. الحصول على ملف المثبّت (.EXE)</span>
            </div>
            <button
              type="button"
              onClick={() => onCopyText(RELEASE_TAG_COMMANDS, 'تم نسخ أوامر الإصدار')}
              className="flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              <Copy className="h-3.5 w-3.5" />
              نسخ
            </button>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
            فور رفع المجلد، يعمل ملف <span dir="ltr" className="font-mono">.github/workflows/build-windows-x64.yml</span> تلقائياً على خادم ويندوز في GitHub ويجهّز مثبّت NSIS والنسخة المحمولة داخل تبويب <strong>Actions → Artifacts</strong>. ولنشره مباشرة في صفحة Releases شغّل:
          </p>
          <pre
            dir="ltr"
            className="mt-2.5 overflow-x-auto rounded-lg bg-[#0F172A] p-3 text-left font-mono text-xs leading-relaxed text-[#E2E8F0]"
          >
            {RELEASE_TAG_COMMANDS}
          </pre>
        </div>
      </div>

      {/* File explorer */}
      {error ? (
        <div className="rounded-xl border border-[#FECACA] bg-white p-5 text-sm text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#13171F] dark:text-[#F87171]">
          {error}
        </div>
      ) : (
        <div className="grid min-h-[440px] overflow-hidden rounded-xl border border-[#E2E6EC] bg-white lg:grid-cols-[290px_1fr] dark:border-[#242B36] dark:bg-[#13171F]">
          {/* File list */}
          <div className="border-b border-[#E2E6EC] lg:border-b-0 lg:border-l dark:border-[#242B36]">
            <div className="flex items-center justify-between border-b border-[#E2E6EC] px-4 py-3 text-xs text-[#526071] dark:border-[#242B36] dark:text-[#94A3B8]">
              <span className="font-semibold text-[#111827] dark:text-white">محتويات المجلد</span>
              <span className="font-mono tabular-nums">
                {files.length} ملف · {formatBytes(totalSize)}
              </span>
            </div>

            <div className="max-h-[460px] divide-y divide-[#F1F3F6] overflow-y-auto dark:divide-[#1D2430]">
              {loadingList ? (
                <div className="p-4 text-xs text-[#64748B]">جاري تحميل قائمة الملفات...</div>
              ) : (
                files.map((file) => {
                  const active = file.path === selectedPath;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-right transition-colors ${
                        active
                          ? 'bg-[#EEF4FF] text-[#1D4ED8] dark:bg-[#1A263D] dark:text-[#60A5FA]'
                          : 'text-[#334155] hover:bg-[#F6F7F9] dark:text-[#CBD5E1] dark:hover:bg-[#1A202B]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span dir="ltr" className="truncate font-mono text-xs">
                          {file.path}
                        </span>
                      </div>
                      <span
                        dir="ltr"
                        className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-[#8B949E]"
                      >
                        {formatBytes(file.size)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Code preview */}
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E6EC] px-4 py-2.5 dark:border-[#242B36]">
              <span
                dir="ltr"
                className="truncate font-mono text-xs font-medium text-[#111827] dark:text-[#E6EDF3]"
              >
                windows-x64/{selectedPath}
              </span>
              <button
                type="button"
                disabled={!fileContent}
                onClick={() => onCopyText(fileContent, `تم نسخ ${selectedPath}`)}
                className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E2E6EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:bg-[#F1F3F6] disabled:opacity-40 dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3]"
              >
                <Copy className="h-3 w-3" />
                نسخ الملف
              </button>
            </div>
            <pre
              dir="ltr"
              className="max-h-[460px] flex-1 overflow-auto bg-[#0F172A] p-4 text-left font-mono text-xs leading-relaxed text-[#E2E8F0]"
            >
              {loadingFile ? 'جاري قراءة الملف...' : fileContent}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
