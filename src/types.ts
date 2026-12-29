export type ViewId = 'browser' | 'downloads' | 'installers' | 'network' | 'export';

export type DownloadStatus =
  | 'probing'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'error';

export type FileCategory = 'all' | 'installers' | 'media' | 'archives' | 'documents';

export interface SegmentState {
  index: number;
  start: number;
  end: number;
  downloaded: number;
  status: 'pending' | 'active' | 'completed' | 'error';
  ifaceName: string;
}

export interface DownloadTask {
  id: string;
  url: string;
  finalUrl: string;
  fileName: string;
  totalBytes: number;
  downloadedBytes: number;
  speedBytesPerSec: number;
  status: DownloadStatus;
  supportsRanges: boolean;
  streamsCount: number;
  isInstaller: boolean;
  category: Exclude<FileCategory, 'all'>;
  sha256: string | null;
  error: string | null;
  createdAt: string;
  segments: SegmentState[];
  objectUrl?: string;
}

export interface ProbeResult {
  finalUrl: string;
  fileName: string;
  totalBytes: number;
  supportsRanges: boolean;
  contentType: string;
  isInstaller: boolean;
}

export interface NetworkInterfaceInfo {
  name: string;
  address: string;
  mac: string;
  family: string;
  internal: boolean;
}

export interface ProjectFileEntry {
  path: string;
  size: number;
  category: string;
}

export interface EngineSettings {
  streamsCount: number;
  bindAllInterfaces: boolean;
  autoSwitchToDownloads: boolean;
}
