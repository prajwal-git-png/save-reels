import type { ContentKind, MediaItem } from '../types';

export interface ParsedInstagramUrl {
  raw: string;
  cleanUrl: string;
  shortcode?: string;
  contentType?: ContentKind;
}

export function parseInstagramUrl(raw: string): ParsedInstagramUrl | null {
  let candidate = raw.trim();
  if (!candidate) return null;

  candidate = candidate.replace(/^[<("']+|[>)"'.,;]+$/g, '');
  if (!candidate) return null;

  if (!/^https?:\/\//i.test(candidate)) {
    if (/^(www\.|m\.)?(instagram\.com|instagr\.am)\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isInstagram =
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am' ||
    host.endsWith('.instagr.am');

  if (!isInstagram) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) return null;

  const first = segments[0].toLowerCase();
  let contentType: ContentKind | undefined;
  let shortcode: string | undefined;

  if (first === 'reel' || first === 'reels') {
    contentType = 'reel';
    shortcode = segments[1];
  } else if (first === 'p') {
    contentType = 'post';
    shortcode = segments[1];
  } else if (first === 'tv') {
    contentType = 'tv';
    shortcode = segments[1];
  } else if (first === 'stories') {
    contentType = 'story';
    shortcode = segments[2] || segments[1];
  } else if (first === 'share' && segments.length >= 2) {
    const shareKind = segments[1].toLowerCase();
    contentType = shareKind === 'p' ? 'post' : 'reel';
    shortcode = segments[2] || segments[1];
    return {
      raw,
      cleanUrl: `https://www.instagram.com/${segments.join('/')}/`,
      shortcode,
      contentType,
    };
  } else if (segments.length >= 3 && ['reel', 'reels', 'p', 'tv'].includes(segments[1].toLowerCase())) {
    const kind = segments[1].toLowerCase();
    contentType = kind === 'p' ? 'post' : kind === 'tv' ? 'tv' : 'reel';
    shortcode = segments[2];
  }

  if (!shortcode) {
    return {
      raw,
      cleanUrl: `https://www.instagram.com${parsed.pathname.replace(/\/+$/, '')}/`,
    };
  }

  if (contentType === 'story') {
    return {
      raw,
      cleanUrl: `https://www.instagram.com${parsed.pathname.replace(/\/+$/, '')}/`,
      shortcode,
      contentType,
    };
  }

  const prefix = contentType === 'post' ? 'p' : contentType === 'tv' ? 'tv' : 'reel';
  return {
    raw,
    cleanUrl: `https://www.instagram.com/${prefix}/${shortcode}/`,
    shortcode,
    contentType,
  };
}

export interface BatchParseSummary {
  valid: ParsedInstagramUrl[];
  duplicateCount: number;
  invalidLines: string[];
}

export function parseBatchInput(text: string): BatchParseSummary {
  const tokens = text
    .split(/[\n\r,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: ParsedInstagramUrl[] = [];
  let duplicateCount = 0;
  const invalidLines: string[] = [];

  for (const token of tokens) {
    const parsed = parseInstagramUrl(token);
    if (!parsed) {
      invalidLines.push(token);
      continue;
    }
    if (seen.has(parsed.cleanUrl)) {
      duplicateCount++;
      continue;
    }
    seen.add(parsed.cleanUrl);
    valid.push(parsed);
  }

  return { valid, duplicateCount, invalidLines };
}

export function getProxyMediaUrl(
  url: string,
  filename?: string,
  download = false,
  mediaType?: 'video' | 'image'
): string {
  const params = new URLSearchParams({ url });
  if (filename) params.set('filename', filename);
  if (download) params.set('download', 'true');
  if (mediaType) params.set('type', mediaType);
  return `/api/proxy?${params.toString()}`;
}

export function getPreviewSrc(url: string, mediaType?: 'video' | 'image'): string {
  if (!url) return '';
  if (mediaType === 'image' && (url.includes('rapidcdn.app') || url.includes('snapcdn'))) {
    return url;
  }
  return getProxyMediaUrl(url, undefined, false, mediaType);
}

export function buildFilename(item: MediaItem): string {
  const prefix = item.contentType || (item.type === 'video' ? 'reel' : 'post');
  const code = item.shortcode
    ? item.shortcode.replace(/[^a-zA-Z0-9_-]/g, '')
    : item.id.slice(0, 8);
  const indexSuffix =
    item.carouselTotal && item.carouselTotal > 1 && item.carouselIndex
      ? `_${item.carouselIndex}`
      : '';
  const ext = item.type === 'video' ? 'mp4' : 'jpg';
  return `instaglide_${prefix}_${code}${indexSuffix}.${ext}`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortPath(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/\/$/, '');
  } catch {
    return url;
  }
}

export function contentKindLabel(kind?: ContentKind): string {
  if (kind === 'reel') return 'Reel';
  if (kind === 'tv') return 'Video';
  if (kind === 'story') return 'Story';
  if (kind === 'post') return 'Post';
  return 'Media';
}
