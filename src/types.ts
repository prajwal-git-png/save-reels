export type MediaKind = 'video' | 'image';
export type ContentKind = 'reel' | 'post' | 'tv' | 'story';
export type ViewTab = 'extract' | 'batch' | 'library';
export type MediaFilter = 'all' | 'video' | 'image';
export type LibraryLayout = 'grid' | 'list';
export type ThemeMode = 'light' | 'dark';

export interface MediaItem {
  id: string;
  originalUrl: string;
  downloadUrl: string;
  type: MediaKind;
  thumbnail: string;
  title: string;
  shortcode?: string;
  contentType?: ContentKind;
  timestamp: number;
  quality?: string;
  carouselIndex?: number;
  carouselTotal?: number;
}

export interface ExtractedMediaDTO {
  url: string;
  type: MediaKind;
  thumbnail: string;
  quality?: string;
}

export interface ExtractionResponse {
  media: ExtractedMediaDTO[];
  title: string;
  shortcode?: string;
  contentType?: ContentKind;
  sourceUrl: string;
  cached?: boolean;
  elapsedMs?: number;
  error?: string;
}

export type BatchJobStatus = 'queued' | 'extracting' | 'done' | 'error';

export interface BatchJobItem {
  id: string;
  url: string;
  cleanUrl: string;
  shortcode?: string;
  status: BatchJobStatus;
  itemCount?: number;
  cached?: boolean;
  error?: string;
}

export interface ToastPayload {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'error';
}
