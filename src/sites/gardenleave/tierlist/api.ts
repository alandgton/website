import {
  SaveTierListRequest,
  SaveTierListResponse,
  TierListApiResponse,
  TierListCategory,
  TierListRevision,
} from './types';

export class TierListApiError extends Error {
  readonly status: number;
  readonly currentVersion?: number;

  constructor(message: string, status: number, currentVersion?: number) {
    super(message);
    this.name = 'TierListApiError';
    this.status = status;
    this.currentVersion = currentVersion;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  let data: Record<string, unknown> | null = null;
  if (contentType.includes('application/json')) {
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      (res.status === 404
        ? 'Tier list API endpoint not found. In local dev, run `npm run dev:pages` to enable Cloudflare Pages Functions + D1.'
        : `Request failed (HTTP ${res.status}).`);
    const currentVersion =
      data && typeof data.currentVersion === 'number' ? data.currentVersion : undefined;
    throw new TierListApiError(message, res.status, currentVersion);
  }

  if (!data) {
    throw new TierListApiError(
      'Received an invalid response from the tier list API. In local dev, run `npm run dev:pages` to enable D1.',
      502
    );
  }

  return data as unknown as T;
}

export async function fetchTierLists(): Promise<TierListApiResponse> {
  const res = await fetch('/api/tierlist', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<TierListApiResponse>(res);
}

export async function unlockEditMode(passphrase: string): Promise<void> {
  const res = await fetch('/api/tierlist/auth', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ passphrase }),
  });
  await parseJsonOrThrow<{ authenticated: boolean }>(res);
}

export async function lockEditMode(): Promise<void> {
  const res = await fetch('/api/tierlist/auth', {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  await parseJsonOrThrow<{ authenticated: boolean }>(res);
}

export async function saveTierListCategory(
  payload: SaveTierListRequest
): Promise<SaveTierListResponse> {
  const res = await fetch('/api/tierlist', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<SaveTierListResponse>(res);
}

export async function fetchCategoryRevisions(
  category: TierListCategory
): Promise<TierListRevision[]> {
  const res = await fetch(`/api/tierlist/revisions?category=${encodeURIComponent(category)}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonOrThrow<{ revisions: TierListRevision[] }>(res);
  return data.revisions ?? [];
}
