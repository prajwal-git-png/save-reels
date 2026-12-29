import { snapsave } from "snapsave-media-downloader";

const BATCH_MAX_URLS = 25;
const BATCH_CONCURRENCY = 3;
const EXTRACT_TIMEOUT_MS = 15000;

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
  const first = segments[0].toLowerCase();

  let contentType: "reel" | "post" | "tv" | "story" | undefined;
  let shortcode: string | undefined;

  if (first === "reel" || first === "reels") {
    contentType = "reel";
    shortcode = segments[1];
  } else if (first === "p") {
    contentType = "post";
    shortcode = segments[1];
  } else if (first === "tv") {
    contentType = "tv";
    shortcode = segments[1];
  } else if (first === "stories") {
    contentType = "story";
    shortcode = segments[2] || segments[1];
  } else if (first === "share" && segments.length >= 2) {
    contentType = segments[1].toLowerCase() === "p" ? "post" : "reel";
    shortcode = segments[2] || segments[1];
    return {
      cleanUrl: `https://www.instagram.com/${segments.join("/")}/`,
      shortcode,
      contentType,
    };
  } else {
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

  const prefix = contentType === "post" ? "p" : contentType === "tv" ? "tv" : "reel";
  return {
    cleanUrl: `https://www.instagram.com/${prefix}/${shortcode}/`,
    shortcode,
    contentType,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Request timed out")), ms);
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

async function extractOne(rawUrl: string) {
  const norm = normalizeInstagramUrl(rawUrl);
  if (!norm) throw new Error("Invalid Instagram URL");

  const candidates = [norm.cleanUrl];
  if (norm.cleanUrl.includes("/reel/")) {
    candidates.push(norm.cleanUrl.replace("/reel/", "/reels/"));
  }

  let rawResult: any = null;
  for (const candidate of candidates) {
    try {
      const r = await withTimeout(snapsave(candidate), EXTRACT_TIMEOUT_MS);
      if (r?.success && Array.isArray(r?.data?.media) && r.data.media.length > 0) {
        rawResult = r;
        break;
      }
    } catch {
      // try next
    }
  }

  if (!rawResult) {
    throw new Error("No downloadable media found.");
  }

  const seen = new Set<string>();
  const media = [];
  for (const m of rawResult.data.media) {
    if (!m?.url || seen.has(m.url)) continue;
    seen.add(m.url);
    media.push({
      url: m.url,
      type: m.type === "video" || /\.mp4(\?|$)/i.test(m.url) ? "video" : "image",
      thumbnail: m.thumbnail || m.url,
      quality: m.resolution || "HD",
    });
  }

  const label =
    norm.contentType === "reel"
      ? "Instagram Reel"
      : norm.contentType === "tv"
      ? "Instagram Video"
      : norm.contentType === "story"
      ? "Instagram Story"
      : "Instagram Post";

  return {
    media,
    title: norm.shortcode ? `${label} · ${norm.shortcode}` : label,
    shortcode: norm.shortcode,
    contentType: norm.contentType,
    sourceUrl: norm.cleanUrl,
  };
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

  const rawUrls: unknown = body.urls;
  if (!Array.isArray(rawUrls) || rawUrls.length === 0) {
    return res.status(400).json({ error: "Provide an array of Instagram URLs." });
  }

  const trimmed = rawUrls
    .filter((u): u is string => typeof u === "string")
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, BATCH_MAX_URLS);

  const uniqueMap = new Map<string, string>();
  for (const raw of trimmed) {
    const norm = normalizeInstagramUrl(raw);
    const key = norm ? norm.cleanUrl : raw;
    if (!uniqueMap.has(key)) uniqueMap.set(key, raw);
  }

  const entries = Array.from(uniqueMap.values());
  const results: any[] = new Array(entries.length);
  let cursor = 0;

  async function worker() {
    while (cursor < entries.length) {
      const idx = cursor++;
      const inputUrl = entries[idx];
      try {
        const data = await extractOne(inputUrl);
        results[idx] = { inputUrl, ok: true, data };
      } catch (err: any) {
        results[idx] = {
          inputUrl,
          ok: false,
          error: err instanceof Error ? err.message : "Extraction failed",
        };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(BATCH_CONCURRENCY, entries.length) }, () => worker())
  );

  return res.status(200).json({
    results,
    total: entries.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
  });
}
