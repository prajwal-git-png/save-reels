import { snapsave } from "snapsave-media-downloader";

const EXTRACT_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;

interface ExtractedMediaDTO {
  url: string;
  type: "video" | "image";
  thumbnail: string;
  quality?: string;
}

interface ExtractionResultDTO {
  media: ExtractedMediaDTO[];
  title: string;
  shortcode?: string;
  contentType?: "reel" | "post" | "tv" | "story";
  sourceUrl: string;
}

const extractionCache = new Map<string, { data: ExtractionResultDTO; expiresAt: number }>();

function setCors(res: any) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );
}

function normalizeInstagramUrl(raw: string): {
  cleanUrl: string;
  shortcode?: string;
  contentType?: "reel" | "post" | "tv" | "story";
} | null {
  let candidate = raw.trim();
  if (!candidate) return null;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isInstagram =
    host === "instagram.com" ||
    host.endsWith(".instagram.com") ||
    host === "instagr.am" ||
    host.endsWith(".instagr.am");

  if (!isInstagram) return null;

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) return null;

  const lowerFirst = segments[0].toLowerCase();
  let contentType: "reel" | "post" | "tv" | "story" | undefined;
  let shortcode: string | undefined;

  if (lowerFirst === "reel" || lowerFirst === "reels") {
    contentType = "reel";
    shortcode = segments[1];
  } else if (lowerFirst === "p") {
    contentType = "post";
    shortcode = segments[1];
  } else if (lowerFirst === "tv") {
    contentType = "tv";
    shortcode = segments[1];
  } else if (lowerFirst === "stories") {
    contentType = "story";
    shortcode = segments[2] || segments[1];
  } else if (lowerFirst === "share" && segments.length >= 2) {
    const shareKind = segments[1].toLowerCase();
    contentType = shareKind === "p" ? "post" : "reel";
    shortcode = segments[2] || segments[1];
    return {
      cleanUrl: `https://www.instagram.com/${segments.join("/")}/`,
      shortcode,
      contentType,
    };
  } else if (
    segments.length >= 3 &&
    ["reel", "reels", "p", "tv"].includes(segments[1].toLowerCase())
  ) {
    const kind = segments[1].toLowerCase();
    contentType = kind === "p" ? "post" : kind === "tv" ? "tv" : "reel";
    shortcode = segments[2];
  }

  if (!shortcode) {
    return {
      cleanUrl: `https://www.instagram.com${parsed.pathname.replace(/\/+$/, "")}/`,
    };
  }

  if (contentType === "story") {
    return {
      cleanUrl: `https://www.instagram.com${parsed.pathname.replace(/\/+$/, "")}/`,
      shortcode,
      contentType,
    };
  }

  const pathPrefix = contentType === "post" ? "p" : contentType === "tv" ? "tv" : "reel";
  return {
    cleanUrl: `https://www.instagram.com/${pathPrefix}/${shortcode}/`,
    shortcode,
    contentType,
  };
}

function formatDefaultTitle(
  contentType?: "reel" | "post" | "tv" | "story",
  shortcode?: string
): string {
  const label =
    contentType === "reel"
      ? "Instagram Reel"
      : contentType === "tv"
      ? "Instagram Video"
      : contentType === "story"
      ? "Instagram Story"
      : "Instagram Post";
  return shortcode ? `${label} · ${shortcode}` : label;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runSnapsaveWithRetry(cleanUrl: string): Promise<any> {
  const candidates = [cleanUrl];
  if (cleanUrl.includes("/reel/")) {
    candidates.push(cleanUrl.replace("/reel/", "/reels/"));
  }
  for (let i = 0; i < candidates.length; i++) {
    try {
      const result = await withTimeout(
        snapsave(candidates[i]),
        EXTRACT_TIMEOUT_MS,
        "Extraction request timed out"
      );
      if (result?.success && Array.isArray(result?.data?.media) && result.data.media.length > 0) {
        return result;
      }
    } catch {
      // try next candidate
    }
    if (i < candidates.length - 1) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  return { success: false, data: { media: [] } };
}

export default async function handler(req: any, res: any) {
  setCors(res);

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const start = Date.now();
  const body =
    typeof req.body === "string"
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return {};
          }
        })()
      : req.body || {};

  const { url } = body;
  if (typeof url !== "string" || !url.trim()) {
    return res.status(400).json({ error: "Please provide an Instagram URL." });
  }

  const normalized = normalizeInstagramUrl(url);
  if (!normalized) {
    return res
      .status(400)
      .json({ error: "Enter a valid public Instagram Reel, post, TV, or story link." });
  }

  const cached = extractionCache.get(normalized.cleanUrl);
  if (cached && Date.now() <= cached.expiresAt) {
    return res.status(200).json({
      ...cached.data,
      cached: true,
      elapsedMs: Date.now() - start,
    });
  }

  try {
    const rawResult = await runSnapsaveWithRetry(normalized.cleanUrl);
    const items: any[] = rawResult?.data?.media;

    if (!rawResult?.success || !Array.isArray(items) || items.length === 0) {
      return res.status(422).json({
        error:
          "No downloadable media found. The post may be private, deleted, or temporarily restricted.",
      });
    }

    const seen = new Set<string>();
    const mediaList: ExtractedMediaDTO[] = [];

    for (const m of items) {
      if (!m || typeof m.url !== "string" || !m.url.trim()) continue;
      if (seen.has(m.url)) continue;
      seen.add(m.url);

      const type: "video" | "image" =
        m.type === "video" || /\.mp4(\?|$)/i.test(m.url) ? "video" : "image";
      const thumbnail =
        typeof m.thumbnail === "string" && m.thumbnail.trim() ? m.thumbnail : m.url;

      mediaList.push({
        url: m.url,
        type,
        thumbnail,
        quality:
          typeof m.resolution === "string" && m.resolution.trim() ? m.resolution : "HD",
      });
    }

    if (mediaList.length === 0) {
      return res.status(422).json({ error: "Unable to parse media streams from this post." });
    }

    const payload: ExtractionResultDTO = {
      media: mediaList,
      title: formatDefaultTitle(normalized.contentType, normalized.shortcode),
      shortcode: normalized.shortcode,
      contentType: normalized.contentType,
      sourceUrl: normalized.cleanUrl,
    };

    if (extractionCache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = extractionCache.keys().next().value;
      if (oldestKey) extractionCache.delete(oldestKey);
    }
    extractionCache.set(normalized.cleanUrl, {
      data: payload,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return res.status(200).json({
      ...payload,
      cached: false,
      elapsedMs: Date.now() - start,
    });
  } catch (err: any) {
    console.error("Extraction error:", err?.message || err);
    return res.status(500).json({
      error: "Failed to fetch Instagram content. Please try again.",
    });
  }
}
