import type { DownloadTask, NetworkInterfaceInfo, ProbeResult, SegmentState } from '../types';
import { classifyFileCategory, triggerFileSave } from './format';

export async function probeRemoteUrl(url: string): Promise<ProbeResult> {
  const res = await fetch('/api/probe-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = (await res.json()) as ProbeResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'تعذر فحص الرابط');
  }
  return data;
}

export function buildSegments(
  totalBytes: number,
  requestedStreams: number,
  supportsRanges: boolean,
  interfaces: NetworkInterfaceInfo[],
  bindAllInterfaces: boolean
): SegmentState[] {
  const effectiveStreams =
    supportsRanges && totalBytes > 256 * 1024 ? Math.max(1, Math.min(32, requestedStreams)) : 1;

  if (effectiveStreams === 1 || totalBytes <= 0) {
    const ifaceName =
      bindAllInterfaces && interfaces.length > 0 ? interfaces[0].name : 'الافتراضية';
    return [
      {
        index: 0,
        start: 0,
        end: totalBytes > 0 ? totalBytes - 1 : -1,
        downloaded: 0,
        status: 'pending',
        ifaceName,
      },
    ];
  }

  const chunkSize = Math.floor(totalBytes / effectiveStreams);
  const segments: SegmentState[] = [];
  for (let i = 0; i < effectiveStreams; i++) {
    const start = i * chunkSize;
    const end = i === effectiveStreams - 1 ? totalBytes - 1 : start + chunkSize - 1;
    const ifaceName =
      bindAllInterfaces && interfaces.length > 0
        ? interfaces[i % interfaces.length].name
        : 'الافتراضية';
    segments.push({
      index: i,
      start,
      end,
      downloaded: 0,
      status: 'pending',
      ifaceName,
    });
  }
  return segments;
}

async function computeSha256(blob: Blob): Promise<string | null> {
  try {
    if (!window.crypto?.subtle) return null;
    if (blob.size > 250 * 1024 * 1024) return null; // avoid heavy browser memory pressure on huge files
    const buffer = await blob.arrayBuffer();
    const digest = await window.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export interface RunDownloadOptions {
  task: DownloadTask;
  signal: AbortSignal;
  onUpdate: (patch: Partial<DownloadTask>) => void;
  existingChunks?: Map<number, Uint8Array[]>;
}

export async function runMultiStreamBrowserDownload({
  task,
  signal,
  onUpdate,
  existingChunks,
}: RunDownloadOptions): Promise<Map<number, Uint8Array[]>> {
  const chunkStore = existingChunks ?? new Map<number, Uint8Array[]>();
  const segments = task.segments.map((s) => ({ ...s }));
  let totalDownloaded = segments.reduce((sum, s) => sum + s.downloaded, 0);
  let lastTickTime = performance.now();
  let lastTickBytes = totalDownloaded;

  const timer = window.setInterval(() => {
    const now = performance.now();
    const elapsedSec = Math.max(0.1, (now - lastTickTime) / 1000);
    const delta = Math.max(0, totalDownloaded - lastTickBytes);
    lastTickTime = now;
    lastTickBytes = totalDownloaded;
    onUpdate({
      downloadedBytes: totalDownloaded,
      speedBytesPerSec: Math.round(delta / elapsedSec),
      segments: segments.map((s) => ({ ...s })),
    });
  }, 250);

  const proxyUrl = (url: string, name: string) =>
    `/api/proxy-download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`;

  try {
    await Promise.all(
      segments.map(async (segment) => {
        if (segment.status === 'completed') return;
        const startByte = segment.start + segment.downloaded;
        if (segment.end >= 0 && startByte > segment.end) {
          segment.status = 'completed';
          return;
        }

        segment.status = 'active';
        const headers: Record<string, string> = {};
        if (task.supportsRanges && segment.end >= 0) {
          headers.Range = `bytes=${startByte}-${segment.end}`;
        }

        const res = await fetch(proxyUrl(task.finalUrl, task.fileName), {
          headers,
          signal,
        });

        if (!res.ok && res.status !== 206) {
          throw new Error(`فشل الاتصال بالخادم (HTTP ${res.status})`);
        }

        const existingParts = chunkStore.get(segment.index) ?? [];
        chunkStore.set(segment.index, existingParts);

        if (!res.body) {
          const buf = new Uint8Array(await res.arrayBuffer());
          existingParts.push(buf);
          segment.downloaded += buf.length;
          totalDownloaded += buf.length;
          segment.status = 'completed';
          return;
        }

        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.length > 0) {
            existingParts.push(value);
            segment.downloaded += value.length;
            totalDownloaded += value.length;
          }
        }
        segment.status = 'completed';
      })
    );

    window.clearInterval(timer);

    onUpdate({
      downloadedBytes: totalDownloaded,
      speedBytesPerSec: 0,
      status: 'verifying',
      segments: segments.map((s) => ({ ...s })),
    });

    const orderedParts: BlobPart[] = [];
    for (let i = 0; i < segments.length; i++) {
      const parts = chunkStore.get(i) ?? [];
      for (const part of parts) {
        orderedParts.push(part as BlobPart);
      }
    }

    const finalBlob = new Blob(orderedParts, { type: 'application/octet-stream' });
    const sha256 = await computeSha256(finalBlob);
    const objectUrl = URL.createObjectURL(finalBlob);

    onUpdate({
      status: 'completed',
      downloadedBytes: finalBlob.size || totalDownloaded,
      totalBytes: task.totalBytes > 0 ? task.totalBytes : finalBlob.size,
      speedBytesPerSec: 0,
      sha256,
      objectUrl,
      segments: segments.map((s) => ({ ...s, status: 'completed' })),
      category: classifyFileCategory(task.fileName),
    });

    triggerFileSave(objectUrl, task.fileName);
    chunkStore.clear();
    return chunkStore;
  } catch (err) {
    window.clearInterval(timer);
    if (signal.aborted) {
      onUpdate({
        status: 'paused',
        speedBytesPerSec: 0,
        downloadedBytes: totalDownloaded,
        segments: segments.map((s) => ({
          ...s,
          status: s.status === 'active' ? 'pending' : s.status,
        })),
      });
      return chunkStore;
    }

    onUpdate({
      status: 'error',
      speedBytesPerSec: 0,
      error: err instanceof Error ? err.message : 'حدث خطأ أثناء التنزيل',
      segments: segments.map((s) => ({
        ...s,
        status: s.status === 'active' ? 'error' : s.status,
      })),
    });
    return chunkStore;
  }
}
