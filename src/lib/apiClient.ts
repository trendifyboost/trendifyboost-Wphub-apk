import type {
  ChildStatusResponse,
  DispatchCommandRequest,
  HealthResponse,
  PairRequest,
  PairResponse,
  PairingInfo,
  PushPolicyRequest,
  PushPolicyResponse,
  RegisterChildRequest,
  RegisterChildResponse,
  RemoteCommandDto,
  ServerChildView,
} from '../../shared/api';

const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '');

export class ApiClientError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 0
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
      signal: init.signal ?? AbortSignal.timeout(5000),
    });
  } catch {
    throw new ApiClientError('network_error', 'Cannot reach the FamilyGuard server.');
  }

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiClientError('invalid_response', `Unexpected response (${response.status})`, response.status);
  }

  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(error?.code ?? 'internal_error', error?.message ?? `Request failed (${response.status})`, response.status);
  }
  return body as T;
}

const childPath = (childId: string) => `/api/children/${encodeURIComponent(childId)}`;

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  listChildren: () => request<{ children: ServerChildView[] }>('/api/children'),

  registerChild: (body: RegisterChildRequest) =>
    request<RegisterChildResponse>('/api/children', { method: 'POST', body: JSON.stringify(body) }),

  getPairingCode: (childId: string) => request<PairingInfo>(`${childPath(childId)}/pairing-code`),

  regeneratePairingCode: (childId: string) =>
    request<PairingInfo>(`${childPath(childId)}/pairing-code`, { method: 'POST' }),

  pushPolicy: (childId: string, body: PushPolicyRequest) =>
    request<PushPolicyResponse>(`${childPath(childId)}/policy`, { method: 'PUT', body: JSON.stringify(body) }),

  childStatus: (childId: string) => request<ChildStatusResponse>(`${childPath(childId)}/status`),

  listCommands: (childId: string) =>
    request<{ childId: string; commands: RemoteCommandDto[] }>(`${childPath(childId)}/commands`),

  sendCommand: (childId: string, body: DispatchCommandRequest) =>
    request<{ command: RemoteCommandDto }>(`${childPath(childId)}/commands`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  cancelCommand: (childId: string, commandId: string) =>
    request<{ command: RemoteCommandDto }>(
      `${childPath(childId)}/commands/${encodeURIComponent(commandId)}/cancel`,
      { method: 'POST' }
    ),

  validatePairingCode: (input: { pairingCode: string; deviceUid?: string }) => {
    const payload: PairRequest = {
      pairingCode: input.pairingCode,
      deviceUid: input.deviceUid ?? 'dashboard-live-test',
      dryRun: true,
    };
    return request<PairResponse>('/api/device/pair', { method: 'POST', body: JSON.stringify(payload) });
  },

  resetDashboard: () =>
    request<{ ok: boolean; removedChildren: number }>('/api/dashboard/reset', {
      method: 'POST',
      body: JSON.stringify({ confirm: true }),
    }),
};

const ERROR_TEXT: Record<string, string> = {
  network_error: 'Cannot reach the FamilyGuard server. Is `npm run dev` running?',
  invalid_response: 'The pairing server returned an unexpected response.',
  unknown_code: 'That code does not match a pending pairing.',
  code_expired: 'This pairing code has expired. Regenerate it.',
  already_paired: 'This child device is already paired.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  unknown_child: 'That child profile is not registered with the server.',
  invalid_payload: 'The server rejected the request payload.',
  token_revoked: 'The device token was revoked. Pair the device again.',
};

export function describeApiError(error: unknown): string {
  if (error instanceof ApiClientError) return ERROR_TEXT[error.code] ?? error.message;
  return 'Unexpected error contacting the server.';
}
