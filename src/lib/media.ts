/** Resolve provider share pages to the player each provider supports. */
export type VideoSource = { kind: 'file' | 'drive' | 'youtube' | 'external'; src: string; openUrl: string; thumbnail?: string };

export function safeMediaUrl(raw?: string | null): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function driveFile(raw?: string | null): { id: string; resourceKey?: string } | undefined {
  const safe = safeMediaUrl(raw);
  if (!safe || safe.startsWith('/')) return;
  const url = new URL(safe);
  if (!['drive.google.com', 'docs.google.com'].includes(url.hostname)) return;
  const id = url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] ?? url.searchParams.get('id');
  if (!id || !/^[\w-]{10,200}$/.test(id)) return;
  const resourceKey = url.searchParams.get('resourcekey') || undefined;
  return { id, resourceKey };
}

export function driveImageUrl(raw: string, width = 800): string {
  const file = driveFile(raw);
  if (!file) return raw;
  const query = new URLSearchParams({ id: file.id, sz: `w${width}` });
  if (file.resourceKey) query.set('resourcekey', file.resourceKey);
  return `https://drive.google.com/thumbnail?${query}`;
}

export function videoSource(raw?: string | null, backend = ''): VideoSource | undefined {
  const safe = safeMediaUrl(raw);
  if (!safe) return;
  if (safe.startsWith('/')) return { kind: 'file', src: backend + safe, openUrl: backend + safe };
  const url = new URL(safe);
  const drive = driveFile(safe);
  if (drive) {
    const key = drive.resourceKey ? `?resourcekey=${encodeURIComponent(drive.resourceKey)}` : '';
    return { kind: 'drive', src: `https://drive.google.com/file/d/${drive.id}/preview${key}`,
      openUrl: `https://drive.google.com/file/d/${drive.id}/view${key}`, thumbnail: driveImageUrl(safe) };
  }
  if (['drive.google.com', 'docs.google.com'].includes(url.hostname)) return { kind: 'external', src: '', openUrl: safe };
  let youtube: string | null | undefined;
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
    youtube = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1];
  } else if (url.hostname === 'youtu.be') youtube = url.pathname.slice(1);
  if (youtube && /^[\w-]{11}$/.test(youtube)) return {
    kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&rel=0`,
    openUrl: `https://www.youtube.com/watch?v=${youtube}`, thumbnail: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`,
  };
  return { kind: 'file', src: safe, openUrl: safe };
}

export function nativePoster(raw?: string | null, backend = ''): string | undefined {
  const match = raw?.match(/^\/api\/assets\/([a-f0-9-]{36})\/download$/);
  return match ? `${backend}/api/public/assets/${match[1]}/poster` : undefined;
}
