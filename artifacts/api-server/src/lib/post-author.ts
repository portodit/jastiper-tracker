/**
 * Ambil author + teks posting dari URL Threads / X.
 *
 * Threads: halaman share memuat og:title ("@user on Threads"), og:url (URL post
 * canonical) dan og:description (isi posting).
 * X: halaman status tidak punya og tag yang berguna, tapi endpoint oembed
 * Twitter mengembalikan author_name + isi tweet.
 */

/** UA bot: Threads hanya mengirim og tag untuk UA ini, bukan browser biasa. */
const BOT_UA =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

export interface PostAuthor {
  author: string | null;
  text: string | null;
  canonicalUrl: string | null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function ogContent(html: string, prop: string): string | null {
  const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `<meta[^>]*(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["']|<meta[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["']`,
    "i",
  );
  const m = html.match(re);
  if (!m) return null;
  const raw = (m[1] ?? m[2] ?? "").trim();
  return raw ? decodeEntities(raw) : null;
}

/** Ekstrak author + isi posting dari HTML Threads. */
function parseThreads(html: string): PostAuthor {
  const title = ogContent(html, "og:title");
  // "spacedya on Threads" → "spacedya"
  const fromTitle = title?.match(/^@?([\w.\-]+)\s+on\s+Threads/i)?.[1] ?? null;
  const ogUrl = ogContent(html, "og:url");
  const fromUrl = ogUrl?.match(/threads\.com\/@([\w.\-]+)\//i)?.[1] ?? null;
  return {
    author: fromTitle ?? fromUrl,
    text: ogContent(html, "og:description"),
    canonicalUrl: ogUrl,
  };
}

/** Ambil author + isi tweet lewat oembed Twitter. */
async function parseX(url: string): Promise<PostAuthor> {
  const res = await fetch(
    `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}&omit_script=true`,
    { headers: { "User-Agent": BOT_UA } },
  );
  if (!res.ok) return { author: null, text: null, canonicalUrl: null };
  const data = (await res.json()) as {
    author_name?: string;
    author_url?: string;
    html?: string;
  };
  const text = data.html
    ? decodeEntities(data.html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).trim() || null
    : null;
  // Username lebih konsisten dengan Threads (spacedya) daripada display name.
  const username = data.author_url?.match(/\/([\w.\-]+)\/?$/)?.[1] ?? null;
  return {
    author: username ?? data.author_name ?? null,
    text,
    canonicalUrl: data.author_url ?? null,
  };
}

export async function resolvePostAuthor(url: string): Promise<PostAuthor> {
  const trimmed = url.trim();
  if (!trimmed) return { author: null, text: null, canonicalUrl: null };

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return { author: null, text: null, canonicalUrl: null };
  }
  const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, "");

  if (host === "threads.com" || host === "threads.net") {
    // Threads menyajikan og tag hanya untuk UA bot; UA browser dapat shell JS kosong.
    for (const ua of [BOT_UA, "Twitterbot/1.0"]) {
      try {
        const res = await fetch(parsedUrl.toString(), {
          headers: { "User-Agent": ua, "Accept-Language": "en-US,en;q=0.9" },
          redirect: "follow",
        });
        if (!res.ok) continue;
        const parsed = parseThreads(await res.text());
        if (parsed.author) return parsed;
      } catch {
        // coba UA berikutnya
      }
    }
    return { author: null, text: null, canonicalUrl: null };
  }

  if (host === "x.com" || host === "twitter.com") {
    try {
      return await parseX(parsedUrl.toString());
    } catch {
      return { author: null, text: null, canonicalUrl: null };
    }
  }

  return { author: null, text: null, canonicalUrl: null };
}
