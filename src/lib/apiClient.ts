import type {
  AckCommandRequest,
  ChildStatusResponse,
  DispatchCommandRequest,
  HealthResponse,
  HeartbeatRequest,
  HeartbeatResponse,
  LoginParentRequest,
  PairRequest,
  PairResponse,
  PairingInfo,
  ParentAccountDto,
  ParentAuthResponse,
  PolicyDto,
  PushPolicyRequest,
  PushPolicyResponse,
  RegisterChildRequest,
  RegisterChildResponse,
  RegisterParentRequest,
  RemoteCommandDto,
  ScreenFrameRequest,
  ScreenMirrorFrame,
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
    const headers: Record<string, string> = {};
    if (init.body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { ...headers, ...(init.headers ?? {}) },
      signal: init.signal ?? AbortSignal.timeout(8000),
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

  // Parent username/password auth (Bearer token stored only in React memory)
  registerParent: (body: RegisterParentRequest) =>
    request<ParentAuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  loginParent: (body: LoginParentRequest) =>
    request<ParentAuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  getCurrentParent: (token: string) =>
    request<{ parent: ParentAccountDto }>('/api/auth/me', {
      headers: { authorization: `Bearer ${token}` },
    }),

  logoutParent: (token: string) =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: '{}',
      headers: { authorization: `Bearer ${token}` },
    }),

  listChildren: (ownerId?: string) => {
    const qs = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : '';
    return request<{ children: ServerChildView[] }>(`/api/children${qs}`);
  },

  registerChild: (body: RegisterChildRequest) =>
    request<RegisterChildResponse>('/api/children', { method: 'POST', body: JSON.stringify(body) }),

  getPairingCode: (childId: string) => request<PairingInfo>(`${childPath(childId)}/pairing-code`),

  regeneratePairingCode: (childId: string) =>
    request<PairingInfo>(`${childPath(childId)}/pairing-code`, { method: 'POST', body: '{}' }),

  unpairChild: (childId: string) =>
    request<PairingInfo & { ok: boolean }>(`${childPath(childId)}/unpair`, { method: 'POST', body: '{}' }),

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
      { method: 'POST', body: '{}' }
    ),

  getScreenFrame: (childId: string) =>
    request<{ childId: string; frame: ScreenMirrorFrame | null }>(`${childPath(childId)}/screen-frame`),

  validatePairingCode: (input: { pairingCode: string; deviceUid?: string }) => {
    const payload: PairRequest = {
      pairingCode: input.pairingCode,
      deviceUid: input.deviceUid ?? 'dashboard-live-test',
      dryRun: true,
    };
    return request<PairResponse>('/api/device/pair', { method: 'POST', body: JSON.stringify(payload) });
  },

  // Child companion device APIs (authenticated with permanent signed deviceToken)
  pairDevice: (payload: PairRequest) =>
    request<PairResponse>('/api/device/pair', { method: 'POST', body: JSON.stringify(payload) }),

  devicePolicy: (deviceToken: string) =>
    request<{ policyVersion: number; updatedAt: string; policy: PolicyDto }>('/api/device/policy', {
      headers: { authorization: `Bearer ${deviceToken}` },
    }),

  deviceHeartbeat: (deviceToken: string, body: HeartbeatRequest) =>
    request<HeartbeatResponse>('/api/device/heartbeat', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { authorization: `Bearer ${deviceToken}` },
    }),

  deviceCommands: (deviceToken: string) =>
    request<{ serverTime: string; commands: RemoteCommandDto[] }>('/api/device/commands', {
      headers: { authorization: `Bearer ${deviceToken}` },
    }),

  deviceAckCommand: (deviceToken: string, commandId: string, body: AckCommandRequest) =>
    request<{ ok: boolean; command: RemoteCommandDto }>(
      `/api/device/commands/${encodeURIComponent(commandId)}/ack`,
      {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${deviceToken}` },
      }
    ),

  deviceSos: (
    deviceToken: string,
    body: { message?: string; location?: HeartbeatRequest['location'] }
  ) =>
    request<{ ok: boolean; triggeredAt: string }>('/api/device/sos', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { authorization: `Bearer ${deviceToken}` },
    }),

  deviceUnpair: (deviceToken: string) =>
    request<{ ok: boolean }>('/api/device/unpair', {
      method: 'POST',
      body: '{}',
      headers: { authorization: `Bearer ${deviceToken}` },
    }),

  sendScreenFrame: (deviceToken: string, body: ScreenFrameRequest) =>
    request<{ ok: boolean }>('/api/device/screen-frame', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { authorization: `Bearer ${deviceToken}` },
    }),

  resetDashboard: () =>
    request<{ ok: boolean; removedChildren: number }>('/api/dashboard/reset', {
      method: 'POST',
      body: JSON.stringify({ confirm: true }),
    }),
};

const ERROR_TEXT: Record<string, string> = {
  network_error: 'Cannot reach the FamilyGuard server. Is `npm run dev` running?',
  invalid_response: 'The pairing server returned an unexpected response.',
  invalid_credentials: 'Incorrect username or password.',
  username_taken: 'That username is already registered. Try signing in instead.',
  unknown_code: 'That connection link or code does not match a pending pairing.',
  code_expired: 'This pairing link has expired. Ask the parent to generate a fresh link.',
  already_paired: 'This child device is already paired.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  unknown_child: 'That child profile is not registered with the server.',
  invalid_payload: 'The server rejected the request payload.',
  token_revoked: 'This device link was revoked by the parent. Scan a new QR code to reconnect.',
};

export function describeApiError(error: unknown): string {
  if (error instanceof ApiClientError) return ERROR_TEXT[error.code] ?? error.message;
  return 'Unexpected error contacting the server.';
}

