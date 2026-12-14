/**
 * Client network identity (design 7.1, T13).
 * The socket peer is only trusted to forward client addresses when it is a
 * loopback peer (the vite dev proxy, a same-machine reverse proxy) or listed in
 * the env KPI_TRUSTED_PROXIES (comma separated). Otherwise X-Forwarded-For and
 * X-Real-IP are client-controlled input and must not decide the recorded IP.
 */

type HeaderValue = string | string[] | undefined;

export type ClientNetworkRequest = {
  headers?: Record<string, HeaderValue> | undefined;
  socket?: { remoteAddress?: string | undefined } | undefined;
  ip?: string | undefined;
};

export type ClientNetwork = {
  ip: string;
  userAgent: string;
};

export function normalizeIp(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) {
    return '';
  }
  const withoutPrefix = text.replace(/^::ffff:/i, '');
  if (withoutPrefix === '::1') {
    return '127.0.0.1';
  }
  return withoutPrefix;
}

export function isLoopback(ip: string): boolean {
  const normalized = normalizeIp(ip);
  return normalized === '127.0.0.1' || normalized.startsWith('127.') || ip.trim() === '::1';
}

function firstHeaderValue(value: HeaderValue): string {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : '';
  }
  return typeof value === 'string' ? value : '';
}

function trustedProxies(): string[] {
  const raw = process.env.KPI_TRUSTED_PROXIES ?? '';
  return raw
    .split(',')
    .map((entry) => normalizeIp(entry))
    .filter(Boolean);
}

export function readClientNetwork(req: ClientNetworkRequest): ClientNetwork {
  const peer = normalizeIp(req.socket?.remoteAddress ?? '') || normalizeIp(req.ip ?? '');
  const trusted = isLoopback(peer) || trustedProxies().includes(peer);

  let ip = peer;
  if (trusted) {
    const forwardedFor = firstHeaderValue(req.headers?.['x-forwarded-for']);
    const firstForwarded = normalizeIp(forwardedFor.split(',')[0] ?? '');
    const realIp = normalizeIp(firstHeaderValue(req.headers?.['x-real-ip']));
    ip = firstForwarded || realIp || peer;
  }

  return {
    ip,
    userAgent: firstHeaderValue(req.headers?.['user-agent']),
  };
}

const BROWSER_MATCHERS: ReadonlyArray<readonly [string, string]> = [
  ['Edg/', 'Edge'],
  ['OPR/', 'Opera'],
  ['Firefox/', 'Firefox'],
  ['Chrome/', 'Chrome'],
  ['Safari/', 'Safari'],
];

const SYSTEM_MATCHERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Windows/, 'Windows'],
  [/Android/, 'Android'],
  [/iPhone|iPad/, 'iOS'],
  [/Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
];

export function describeUserAgent(ua: string): string {
  const text = typeof ua === 'string' ? ua.trim() : '';
  if (!text) {
    return 'Không rõ';
  }
  let browser = 'Trình duyệt khác';
  for (const [marker, label] of BROWSER_MATCHERS) {
    if (text.includes(marker)) {
      browser = label;
      break;
    }
  }
  let system = 'hệ điều hành khác';
  for (const [pattern, label] of SYSTEM_MATCHERS) {
    if (pattern.test(text)) {
      system = label;
      break;
    }
  }
  return browser + ' trên ' + system;
}
