import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import axios from "axios";
import { snapsave } from "snapsave-media-downloader";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: "256kb" }));

const USER_AGENTS = [
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
];

const ALLOWED_PROXY_HOST_SUFFIXES = [
  "instagram.com",
  "cdninstagram.com",
  "fbcdn.net",
  "rapidcdn.app",
  "snapcdn.app",
  "snapcdn.io",
  "igcdn.com",
  "scontent.cdninstagram.com",
  "akamaized.net",
];

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;
const EXTRACT_TIMEOUT_MS = 15000;
const BATCH_MAX_URLS = 25;
const BATCH_CONCURRENCY = 3;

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

interface CacheEntry {
  data: ExtractionResultDTO;
  expiresAt: number;
}

const extractionCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<ExtractionResultDTO>>();

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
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
      raw: candidate,
      cleanUrl: `https://www.instagram.com/${segments.join("/")}/`,
      shortcode,
      contentType,
    } as any;
  } else if (segments.length >= 3 && ["reel", "reels", "p", "tv"].includes(segments[1].toLowerCase())) {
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

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower === "::1" ||
    lower === "[::1]"
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function isAllowedProxyUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHost(host)) return null;

  const isAllowed = ALLOWED_PROXY_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
  if (!isAllowed) return null;

  return parsed;
}

function sanitizeFilename(raw: unknown, fallback = "instaglide_media.mp4"): string {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  const cleaned = raw
    .replace(/[\r\n"]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 96);
  return cleaned || fallback;
}

function setCache(key: string, data: ExtractionResultDTO): void {
  if (extractionCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = extractionCache.keys().next().value;
    if (oldestKey) extractionCache.delete(oldestKey);
  }
  extractionCache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function getCache(key: string): ExtractionResultDTO | null {
  const entry = extractionCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    extractionCache.delete(key);
    return null;
  }
  return entry.data;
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

function formatDefaultTitle(contentType?: "reel" | "post" | "tv" | "story", shortcode?: string): string {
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

async function runSnapsaveWithRetry(cleanUrl: string): Promise<any> {
  const candidates = [cleanUrl];
  if (cleanUrl.includes("/reel/")) {
    candidates.push(cleanUrl.replace("/reel/", "/reels/"));
  }
  let lastError: unknown;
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
      lastError = new Error("Empty media response");
    } catch (err) {
      lastError = err;
    }
    if (i < candidates.length - 1) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  if (lastError) {
    return { success: false, data: { media: [] } };
  }
  return { success: false, data: { media: [] } };
}

async function extractMediaCore(rawUrl: string): Promise<{
  result: ExtractionResultDTO;
  cached: boolean;
}> {
  const normalized = normalizeInstagramUrl(rawUrl);
  if (!normalized) {
    const err = new Error("Enter a valid public Instagram Reel, post, TV, or story link.");
    (err as any).statusCode = 400;
    throw err;
  }

  const cached = getCache(normalized.cleanUrl);
  if (cached) {
    return { result: cached, cached: true };
  }

  const existingFlight = inFlightRequests.get(normalized.cleanUrl);
  if (existingFlight) {
    const result = await existingFlight;
    return { result, cached: true };
  }

  const extractionPromise = (async (): Promise<ExtractionResultDTO> => {
    const rawResult = await runSnapsaveWithRetry(normalized.cleanUrl);
    const items: any[] = rawResult?.data?.media;

    if (!rawResult?.success || !Array.isArray(items) || items.length === 0) {
      const err = new Error(
        "No downloadable media found. The post may be private, deleted, or temporarily restricted."
      );
      (err as any).statusCode = 422;
      throw err;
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
        quality: typeof m.resolution === "string" && m.resolution.trim() ? m.resolution : "HD",
      });
    }

    if (mediaList.length === 0) {
      const err = new Error("Unable to parse media streams from this post.");
      (err as any).statusCode = 404;
      throw err;
    }

    const payload: ExtractionResultDTO = {
      media: mediaList,
      title: formatDefaultTitle(normalized.contentType, normalized.shortcode),
      shortcode: normalized.shortcode,
      contentType: normalized.contentType,
      sourceUrl: normalized.cleanUrl,
    };

    setCache(normalized.cleanUrl, payload);
    return payload;
  })();

  inFlightRequests.set(normalized.cleanUrl, extractionPromise);
  try {
    const result = await extractionPromise;
    return { result, cached: false };
  } finally {
    inFlightRequests.delete(normalized.cleanUrl);
  }
}

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post("/api/extract", async (req: Request, res: Response) => {
  const start = Date.now();
  const { url } = req.body || {};
  if (typeof url !== "string" || !url.trim()) {
    return res.status(400).json({ error: "Please provide an Instagram URL." });
  }

  try {
    const { result, cached } = await extractMediaCore(url);
    return res.json({
      ...result,
      cached,
      elapsedMs: Date.now() - start,
    });
  } catch (err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    const message =
      err instanceof Error
        ? err.message
        : "Failed to extract Instagram media. Please try again.";
    console.error("Extraction error:", message);
    return res.status(status).json({ error: message });
  }
});

app.post("/api/extract-batch", async (req: Request, res: Response) => {
  const rawUrls: unknown = req.body?.urls;
  if (!Array.isArray(rawUrls) || rawUrls.length === 0) {
    return res.status(400).json({ error: "Provide an array of Instagram URLs." });
  }

  const trimmedUrls = rawUrls
    .filter((u): u is string => typeof u === "string")
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, BATCH_MAX_URLS);

  const uniqueMap = new Map<string, string>();
  for (const raw of trimmedUrls) {
    const norm = normalizeInstagramUrl(raw);
    const key = norm ? norm.cleanUrl : raw;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, raw);
    }
  }

  const uniqueEntries = Array.from(uniqueMap.values());
  const results: Array<{
    inputUrl: string;
    ok: boolean;
    cached?: boolean;
    data?: ExtractionResultDTO;
    error?: string;
  }> = new Array(uniqueEntries.length);

  let cursor = 0;
  async function worker() {
    while (cursor < uniqueEntries.length) {
      const idx = cursor++;
      const inputUrl = uniqueEntries[idx];
      try {
        const { result, cached } = await extractMediaCore(inputUrl);
        results[idx] = { inputUrl, ok: true, cached, data: result };
      } catch (err: any) {
        results[idx] = {
          inputUrl,
          ok: false,
          error: err instanceof Error ? err.message : "Failed to extract media",
        };
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(BATCH_CONCURRENCY, uniqueEntries.length) },
    () => worker()
  );
  await Promise.all(workers);

  return res.json({
    results,
    total: uniqueEntries.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
  });
});

app.get("/api/proxy", async (req: Request, res: Response) => {
  const rawUrl = req.query.url;
  const filename = sanitizeFilename(req.query.filename, "instaglide_media.mp4");
  const isDownload = req.query.download === "true";
  const hintType = req.query.type === "video" || req.query.type === "image" ? req.query.type : undefined;

  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return res.status(400).send("URL is required");
  }

  const parsedTarget = isAllowedProxyUrl(rawUrl);
  if (!parsedTarget) {
    return res.status(403).send("Proxy target host is not permitted");
  }

  const host = parsedTarget.hostname.toLowerCase();
  const isRapidCdn = host.includes("rapidcdn.app") || host.includes("snapcdn");

  const headers: Record<string, string> = {
    "User-Agent": getRandomUserAgent(),
    Accept: "*/*",
  };

  if (!isRapidCdn) {
    headers["Referer"] = "https://www.instagram.com/";
  }

  if (typeof req.headers.range === "string") {
    headers["Range"] = req.headers.range;
  }

  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  req.on("close", onClose);

  try {
    const response = await axios({
      method: "get",
      url: parsedTarget.toString(),
      responseType: "stream",
      headers,
      timeout: 25000,
      maxRedirects: 5,
      signal: controller.signal,
      validateStatus: (status) => status >= 200 && status < 400,
    });

    const passthroughHeaders = [
      "content-length",
      "content-range",
      "accept-ranges",
    ];
    for (const h of passthroughHeaders) {
      const val = response.headers[h];
      if (val !== undefined) {
        res.setHeader(h, String(val));
      }
    }

    let contentType =
      typeof response.headers["content-type"] === "string"
        ? response.headers["content-type"]
        : "";
    if (!isDownload && (!contentType || contentType.includes("octet-stream"))) {
      contentType =
        hintType === "image"
          ? "image/jpeg"
          : hintType === "video" || parsedTarget.pathname.includes("/v2")
          ? "video/mp4"
          : contentType || "application/octet-stream";
    }
    if (contentType) {
      res.setHeader("Content-Type", contentType);
    }

    res.status(response.status);
    res.setHeader(
      "Content-Disposition",
      isDownload ? `attachment; filename="${filename}"` : "inline"
    );
    if (!isDownload) {
      res.setHeader("Cache-Control", "private, max-age=300");
    }

    response.data.on("error", () => {
      if (!res.headersSent) {
        res.status(502).send("Upstream stream error");
      } else {
        res.end();
      }
    });

    response.data.pipe(res);
  } catch (err: any) {
    if (controller.signal.aborted) {
      return;
    }
    console.error("Proxy error:", err?.message || "Unknown error");
    if (!res.headersSent) {
      res.status(502).send("Failed to fetch media stream");
    }
  } finally {
    req.off("close", onClose);
  }
});

app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ error: "API route not found" });
});

async function startServer() {
  const distPath = fs.existsSync(path.join(__dirname, "index.html"))
    ? __dirname
    : fs.existsSync(path.join(__dirname, "dist", "index.html"))
    ? path.join(__dirname, "dist")
    : path.join(process.cwd(), "dist");
  const publicPath = fs.existsSync(path.join(__dirname, "public"))
    ? path.join(__dirname, "public")
    : fs.existsSync(path.join(__dirname, "..", "public"))
    ? path.join(__dirname, "..", "public")
    : path.join(process.cwd(), "public");

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    app.use(express.static(publicPath));
  } else {
    if (fs.existsSync(publicPath)) {
      app.use(express.static(publicPath));
    }
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`InstaGlide server listening on http://localhost:${PORT}`);
  });
}

startServer();
