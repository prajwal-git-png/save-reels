import axios from "axios";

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

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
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
  return isAllowed ? parsed : null;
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

export default async function handler(req: any, res: any) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,HEAD");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Range"
  );

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).send("Method not allowed");
  }

  const { url, filename, download, type } = req.query || {};
  if (typeof url !== "string" || !url.trim()) {
    return res.status(400).send("URL is required");
  }

  const parsedTarget = isAllowedProxyUrl(url);
  if (!parsedTarget) {
    return res.status(403).send("Proxy target host is not permitted");
  }

  const isDownload = download === "true";
  const safeName = sanitizeFilename(filename, "instaglide_media.mp4");
  const host = parsedTarget.hostname.toLowerCase();
  const isRapidCdn = host.includes("rapidcdn.app") || host.includes("snapcdn");

  const headers: Record<string, string> = {
    "User-Agent": getRandomUserAgent(),
    Accept: "*/*",
  };

  if (!isRapidCdn) {
    headers["Referer"] = "https://www.instagram.com/";
  }
  if (typeof req.headers?.range === "string") {
    headers["Range"] = req.headers.range;
  }

  try {
    const response = await axios({
      method: "get",
      url: parsedTarget.toString(),
      responseType: "stream",
      headers,
      timeout: 25000,
      maxRedirects: 5,
      validateStatus: (status) => status >= 200 && status < 400,
    });

    for (const h of ["content-length", "content-range", "accept-ranges"]) {
      const val = response.headers[h];
      if (val !== undefined) res.setHeader(h, String(val));
    }

    let contentType =
      typeof response.headers["content-type"] === "string"
        ? response.headers["content-type"]
        : "";
    if (!isDownload && (!contentType || contentType.includes("octet-stream"))) {
      contentType =
        type === "image"
          ? "image/jpeg"
          : type === "video" || parsedTarget.pathname.includes("/v2")
          ? "video/mp4"
          : contentType || "application/octet-stream";
    }
    if (contentType) res.setHeader("Content-Type", contentType);

    res.status(response.status);
    res.setHeader(
      "Content-Disposition",
      isDownload ? `attachment; filename="${safeName}"` : "inline"
    );
    if (!isDownload) {
      res.setHeader("Cache-Control", "private, max-age=300");
    }

    response.data.pipe(res);
  } catch (err: any) {
    console.error("Proxy error:", err?.message || err);
    if (!res.headersSent) {
      res.status(502).send("Failed to proxy media");
    }
  }
}
