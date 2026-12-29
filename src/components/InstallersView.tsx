import { CheckCircle2, Copy, Download, Package, ShieldCheck } from 'lucide-react';
import { formatBytes, triggerFileSave } from '../lib/format';
import type { DownloadTask } from '../types';

interface InstallersViewProps {
  tasks: DownloadTask[];
  onCopyText: (text: string, label: string) => void;
  onOpenExport: () => void;
}

export function InstallersView({ tasks, onCopyText, onOpenExport }: InstallersViewProps) {
  const installers = tasks.filter((t) => t.isInstaller);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
            مثبّت التطبيقات الذكي
          </h1>
          <p className="mt-1 text-sm text-[#526071] dark:text-[#94A3B8]">
            يتعرف التطبيق تلقائياً على ملفات التثبيت (<span dir="ltr" className="font-mono">.exe · .msi · .msix</span>) ويفحص بصمة SHA-256 قبل التشغيل.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenExport}
          className="h-9 shrink-0 whitespace-nowrap rounded-lg border border-[#E2E6EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F1F3F6] dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3] dark:hover:bg-[#232A37]"
        >
          تحميل نسخة ويندوز 64-بت
        </button>
      </div>

      {/* How installer works */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[#E2E6EC] bg-white p-5 dark:border-[#242B36] dark:bg-[#13171F]">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#8B949E]">الخطوة 1</div>
          <div className="mt-1.5 text-sm font-semibold text-[#111827] dark:text-white">
            التقاط تلقائي من المتصفح
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
            بمجرد النقر على زر تنزيل في متصفح نسخة ويندوز، يتم إلغاء تنزيل المتصفح البطيء وتحويل الرابط فوراً إلى محرك برق.
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E6EC] bg-white p-5 dark:border-[#242B36] dark:bg-[#13171F]">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#8B949E]">الخطوة 2</div>
          <div className="mt-1.5 text-sm font-semibold text-[#111827] dark:text-white">
            تحقق أمني من السلامة
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
            بعد اكتمال جميع المسارات، تُحسب بصمة SHA-256 للملف تلقائياً للتأكد من عدم تلف أو تغيير الحزمة أثناء التنزيل.
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E6EC] bg-white p-5 dark:border-[#242B36] dark:bg-[#13171F]">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#8B949E]">الخطوة 3</div>
          <div className="mt-1.5 text-sm font-semibold text-[#111827] dark:text-white">
            تشغيل المثبّت بعد التأكيد
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
            في نسخة ويندوز 64-بت، يظهر زر «تشغيل المثبّت» ويفتح نافذة تأكيد صريحة قبل تشغيل ملف <span dir="ltr" className="font-mono">.exe</span> أو <span dir="ltr" className="font-mono">.msi</span>.
          </p>
        </div>
      </div>

      {/* Installer Queue */}
      {installers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white px-6 py-16 text-center dark:border-[#2A323F] dark:bg-[#13171F]">
          <Package className="mb-3 h-9 w-9 text-[#94A3B8]" />
          <p className="text-sm font-medium text-[#111827] dark:text-[#E6EDF3]">
            لا توجد ملفات تثبيت في القائمة بعد
          </p>
          <p className="mt-1 max-w-md text-xs text-[#64748B] dark:text-[#8B949E]">
            عند تنزيل أي ملف ينتهي بـ <span dir="ltr" className="font-mono">.exe</span> أو <span dir="ltr" className="font-mono">.msi</span> أو <span dir="ltr" className="font-mono">.msix</span> سيظهر هنا تلقائياً مع بصمة التحقق.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E6EC] overflow-hidden rounded-xl border border-[#E2E6EC] bg-white dark:divide-[#242B36] dark:border-[#242B36] dark:bg-[#13171F]">
          {installers.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {item.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                  )}
                  <span
                    dir="ltr"
                    className="truncate text-sm font-semibold text-[#111827] dark:text-white"
                  >
                    {item.fileName}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#526071] dark:text-[#94A3B8] tabular-nums">
                  {formatBytes(item.totalBytes || item.downloadedBytes)} ·{' '}
                  {item.status === 'completed' ? 'جاهز للتثبيت' : 'قيد التنزيل'}
                </div>
                {item.sha256 && (
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#64748B] dark:text-[#8B949E]">
                    <span dir="ltr" className="truncate font-mono">
                      SHA-256: {item.sha256}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyText(item.sha256!, 'تم نسخ بصمة SHA-256')}
                      className="shrink-0 hover:text-[#1D4ED8]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {item.objectUrl && (
                <button
                  type="button"
                  onClick={() => triggerFileSave(item.objectUrl!, item.fileName)}
                  className="flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-4 text-xs font-medium text-white hover:bg-[#1E40AF]"
                >
                  <Download className="h-3.5 w-3.5" />
                  تنزيل المثبّت
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
