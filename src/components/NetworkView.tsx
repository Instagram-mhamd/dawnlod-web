import { Network, RefreshCw } from 'lucide-react';
import type { EngineSettings, NetworkInterfaceInfo } from '../types';

interface NetworkViewProps {
  settings: EngineSettings;
  interfaces: NetworkInterfaceInfo[];
  hostInfo: { platform: string; arch: string } | null;
  loadingInterfaces: boolean;
  onUpdateSettings: (patch: Partial<EngineSettings>) => void;
  onRefreshInterfaces: () => void;
}

export function NetworkView({
  settings,
  interfaces,
  hostInfo,
  loadingInterfaces,
  onUpdateSettings,
  onRefreshInterfaces,
}: NetworkViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
          الشبكات وتسريع التنزيل
        </h1>
        <p className="mt-1 text-sm text-[#526071] dark:text-[#94A3B8]">
          اضبط عدد الاتصالات المتوازية وتوزيع المسارات عبر بطاقات الشبكة المتصلة باللابتوب في نسخة ويندوز 64-بت.
        </p>
      </div>

      {/* Controls */}
      <div className="divide-y divide-[#E2E6EC] rounded-xl border border-[#E2E6EC] bg-white px-5 dark:divide-[#242B36] dark:border-[#242B36] dark:bg-[#13171F]">
        <div className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="max-w-lg">
            <div className="text-sm font-semibold text-[#111827] dark:text-white">
              عدد المسارات المتوازية لكل ملف
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
              يفتح المحرك حتى 32 اتصال TCP متوازياً لتقسيم الملف الواحد واستغلال كامل سرعة الاتصال عندما يحدّد الخادم سرعة الاتصال الفردي.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={1}
              max={32}
              value={settings.streamsCount}
              onChange={(e) => onUpdateSettings({ streamsCount: Number(e.target.value) })}
              className="w-40 accent-[#1D4ED8]"
            />
            <span className="w-10 text-center font-mono text-base font-bold tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
              {settings.streamsCount}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="max-w-lg">
            <div className="text-sm font-semibold text-[#111827] dark:text-white">
              توزيع المسارات على جميع بطاقات الشبكة (Wi-Fi + Ethernet + USB)
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
              في تطبيق ويندوز 64-بت، يربط المحرك كل مسار بعنوان IP مختلف (<span dir="ltr" className="font-mono">localAddress</span>) بالتناوب لجمع قدرة الواجهات المتصلة معاً في نفس التنزيل.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 select-none">
            <input
              type="checkbox"
              checked={settings.bindAllInterfaces}
              onChange={(e) => onUpdateSettings({ bindAllInterfaces: e.target.checked })}
              className="h-4 w-4 rounded accent-[#1D4ED8]"
            />
            <span className="text-sm font-medium text-[#111827] dark:text-[#E6EDF3]">
              {settings.bindAllInterfaces ? 'مفعّل' : 'متوقف'}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="max-w-lg">
            <div className="text-sm font-semibold text-[#111827] dark:text-white">
              الانتقال التلقائي لمدير التنزيل
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
              عند بدء تنزيل جديد من المتصفح المدمج، يفتح التطبيق شاشة التقدم مباشرة لمتابعة السرعة والمسارات.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 select-none">
            <input
              type="checkbox"
              checked={settings.autoSwitchToDownloads}
              onChange={(e) => onUpdateSettings({ autoSwitchToDownloads: e.target.checked })}
              className="h-4 w-4 rounded accent-[#1D4ED8]"
            />
            <span className="text-sm font-medium text-[#111827] dark:text-[#E6EDF3]">
              {settings.autoSwitchToDownloads ? 'مفعّل' : 'متوقف'}
            </span>
          </label>
        </div>
      </div>

      {/* Live detected network interfaces */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-white">
              بطاقات الشبكة المكتشفة على الخادم الحالي
            </h2>
            {hostInfo && (
              <p className="text-xs text-[#64748B] dark:text-[#8B949E]">
                البيئة: <span dir="ltr" className="font-mono">{hostInfo.platform} · {hostInfo.arch}</span> (تظهر بطاقات جهازك الشخصية عند تشغيل نسخة ويندوز 64-بت)
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onRefreshInterfaces}
            disabled={loadingInterfaces}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E6EC] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F1F3F6] disabled:opacity-50 dark:border-[#2A323F] dark:bg-[#1A202B] dark:text-[#E6EDF3]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingInterfaces ? 'animate-spin' : ''}`} />
            تحديث
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-white dark:border-[#242B36] dark:bg-[#13171F]">
          {interfaces.length === 0 ? (
            <div className="flex items-center gap-3 p-5 text-sm text-[#526071] dark:text-[#94A3B8]">
              <Network className="h-5 w-5 text-[#94A3B8]" />
              <span>لا توجد واجهات شبكة خارجية مرئية في هذه البيئة.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E6EC] dark:divide-[#242B36]">
              {interfaces.map((iface) => (
                <div
                  key={`${iface.name}-${iface.address}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="font-semibold text-[#111827] dark:text-white">{iface.name}</div>
                  <div dir="ltr" className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#526071] dark:text-[#94A3B8]">
                    <span>{iface.address}</span>
                    {iface.mac && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{iface.mac}</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Honest technical note */}
      <div className="rounded-xl border border-[#E2E6EC] bg-[#EEF2F7] p-4 text-xs leading-relaxed text-[#334155] dark:border-[#242B36] dark:bg-[#171C26] dark:text-[#CBD5E1]">
        <strong>توضيح تقني مهم:</strong> يعمل التطبيق على استخراج أقصى سرعة ممكنة عبر فتح اتصالات متوازية، وتفعيل بروتوكول QUIC، ورفع أولوية العملية في ويندوز، وتوزيع المسارات على كل بطاقات الشبكة المتصلة معاً (مثل Wi-Fi و Ethernet أو مشاركة إنترنت الهاتف عبر USB). السرعة النهائية تعتمد دائماً على سعة خط الإنترنت لديك وسرعة الخادم الذي تُنزّل منه.
      </div>
    </div>
  );
}
