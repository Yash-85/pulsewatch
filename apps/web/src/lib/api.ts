export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
export type MetricsRange = '24h' | '7d' | '30d';
export type BarState = 'up' | 'degraded' | 'down' | 'no_data';

export interface ApiUser {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface ApiWorkspace {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: ApiUser;
  workspace: ApiWorkspace;
}

export interface CheckBarPoint {
  status_code: number | null;
  latency_ms: number;
  is_up: boolean;
  checked_at: string;
}

export interface ApiMonitor {
  id: string;
  workspace_id: string;
  name: string;
  url: string;
  method: HttpMethod;
  expected_status: number;
  timeout_ms: number;
  is_active: boolean;
  last_status: 'UP' | 'DOWN' | null;
  last_checked_at: string | null;
  created_at: string;
  latest_status_code: number | null;
  latest_error_message: string | null;
  uptime_24h: number | null;
  avg_latency_ms: number | null;
  last_24_checks: CheckBarPoint[];
}

export interface BaseMonitor {
  id: string;
  workspace_id: string;
  name: string;
  url: string;
  method: HttpMethod;
  expected_status: number;
  timeout_ms: number;
  is_active: boolean;
  last_status: 'UP' | 'DOWN' | null;
  last_checked_at: string | null;
  created_at: string;
}

export interface CreateMonitorInput {
  name: string;
  url: string;
  method: 'GET' | 'POST' | 'HEAD';
  expected_status: number;
  timeout_ms: number;
}

export interface UpdateMonitorInput {
  name?: string;
  url?: string;
  method?: HttpMethod;
  expected_status?: number;
  timeout_ms?: number;
  is_active?: boolean;
}

export interface PingMonitorResponse {
  status: 'UP' | 'DOWN';
  statusCode: number | null;
  latencyMs: number;
  checkedAt: string;
  errorMessage: string | null;
}

export interface DiscordAlertSettings {
  configured: boolean;
  enabled: boolean;
  maskedUrl: string | null;
  updatedAt: string | null;
}

export interface EmailAlertSettings {
  configured: boolean;
  provider: 'resend' | 'console';
  recipientEmail: string | null;
  fromEmail: string;
  sandboxMode: boolean;
}

export interface AlertSettingsResponse {
  discord: DiscordAlertSettings;
  email: EmailAlertSettings;
}

export interface LoadSamplesResponse {
  created: BaseMonitor[];
  skipped: number;
  message: string;
}

export interface ApiCheckLog {
  id: string;
  monitor_id: string;
  status_code: number | null;
  latency_ms: number;
  is_up: boolean;
  error_message: string | null;
  checked_at: string;
}

export interface ApiIncident {
  id: string;
  monitor_id: string;
  started_at: string;
  resolved_at: string | null;
  status: 'open' | 'resolved';
  cause: string | null;
}

export type DiagnosisSeverity = 'healthy' | 'warning' | 'critical';

export interface MonitorDiagnosis {
  category: string;
  severity: DiagnosisSeverity;
  likelyCause: string;
  resourceFocus: string;
  recommendations: string[];
}

export interface ApiIncidentWithMonitor extends ApiIncident {
  monitor_name: string;
  monitor_url: string;
  monitor_method: HttpMethod;
  diagnosis?: MonitorDiagnosis;
}

export interface ServerTelemetry {
  cpu_percent?: number;
  memory_percent?: number;
  disk_percent?: number;
  active_users?: number;
  db_latency_ms?: number;
}

export interface TelemetryHistoryPoint {
  checked_at: string;
  telemetry: ServerTelemetry;
}

export interface MonitorMetricsResponse {
  range: MetricsRange;
  monitor: BaseMonitor;
  latestTelemetry?: ServerTelemetry | null;
  telemetryHistory?: TelemetryHistoryPoint[];
  diagnosis?: MonitorDiagnosis;
  summary: {
    totalChecks: number;
    upChecks: number;
    uptimePercent: number | null;
    avgLatencyMs: number | null;
    p50: number | null;
    p95: number | null;
    p99: number | null;
  };
  latencySeries: Array<{
    checked_at: string;
    latency_ms: number;
    status_code: number | null;
    is_up: boolean;
    error_message: string | null;
  }>;
  recentChecks: ApiCheckLog[];
  incidents: ApiIncident[];
}

export interface PublicStatusDay {
  date: string;
  totalChecks: number;
  upChecks: number;
  uptimePercent: number | null;
  status: BarState;
}

export interface PublicStatusMonitor {
  id: string;
  name: string;
  method: string;
  last_status: 'UP' | 'DOWN' | null;
  last_checked_at: string | null;
  uptime_90d: number | null;
  days_90: PublicStatusDay[];
}

export interface PublicStatusResponse {
  workspace: {
    name: string;
    slug: string;
  };
  overallStatus: 'operational' | 'degraded' | 'outage';
  updatedAt: string;
  monitors: PublicStatusMonitor[];
  recentIncidents: Array<{
    id: string;
    monitor_id: string;
    monitor_name: string;
    started_at: string;
    resolved_at: string | null;
    status: 'open' | 'resolved';
    cause: string | null;
  }>;
}

const TOKEN_STORAGE_KEY = 'pulsewatch_token';
const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (isLocalhost
    ? 'http://127.0.0.1:8787'
    : 'https://pulsewatch-worker.pulsewatch-yash.workers.dev')
).replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  details?: Record<string, string[]>;

  constructor(message: string, status: number, details?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface RequestOptions extends Omit<RequestInit, 'headers'> {
  auth?: boolean;
  headers?: Record<string, string>;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true, headers = {}, body, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    ...headers,
  };

  if (body !== undefined && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: finalHeaders,
    body,
  });

  if (response.status === 401 && auth) {
    clearStoredToken();
    const isAuthPage =
      window.location.pathname === '/login' || window.location.pathname === '/register';
    const isPublicStatus = window.location.pathname.startsWith('/status');
    if (!isAuthPage && !isPublicStatus) {
      window.location.assign('/login');
    }
  }

  let data: Record<string, unknown> | null = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${response.status})`;
    const details =
      data && data.details && typeof data.details === 'object'
        ? (data.details as Record<string, string[]>)
        : undefined;
    throw new ApiError(message, response.status, details);
  }

  return data as T;
}

export const authApi = {
  register: (payload: {
    name: string;
    email: string;
    password: string;
    workspaceName?: string;
  }) =>
    apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<{ user: ApiUser; workspace: ApiWorkspace | null }>('/api/auth/me'),
};

export const monitorsApi = {
  list: () => apiRequest<{ monitors: ApiMonitor[] }>('/api/monitors'),

  create: (payload: CreateMonitorInput) =>
    apiRequest<{ monitor: BaseMonitor; initialCheck: unknown }>('/api/monitors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id: string, payload: UpdateMonitorInput) =>
    apiRequest<{ monitor: BaseMonitor }>(`/api/monitors/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  remove: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/monitors/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  loadSamples: () =>
    apiRequest<LoadSamplesResponse>('/api/monitors/samples', {
      method: 'POST',
    }),

  ping: (id: string) =>
    apiRequest<PingMonitorResponse>(`/api/monitors/${encodeURIComponent(id)}/ping`, {
      method: 'POST',
    }),

  getById: (id: string) =>
    apiRequest<{
      monitor: BaseMonitor;
      latestCheck: ApiCheckLog | null;
      latestTelemetry: ServerTelemetry | null;
      telemetryHistory: TelemetryHistoryPoint[];
      diagnosis: MonitorDiagnosis;
    }>(`/api/monitors/${encodeURIComponent(id)}`),

  metrics: (id: string, range: MetricsRange = '24h') =>
    apiRequest<MonitorMetricsResponse>(
      `/api/monitors/${encodeURIComponent(id)}/metrics?range=${encodeURIComponent(range)}`
    ),
};

export const loadSampleMonitors = (): Promise<LoadSamplesResponse> =>
  monitorsApi.loadSamples();

export const incidentsApi = {
  list: (status?: 'open' | 'resolved') => {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ incidents: ApiIncidentWithMonitor[] }>(`/api/incidents${query}`);
  },
};

export const alertsApi = {
  getSettings: () => apiRequest<AlertSettingsResponse>('/api/alerts/settings'),

  updateDiscord: (payload: { webhookUrl?: string | null; enabled?: boolean }) =>
    apiRequest<{ discord: DiscordAlertSettings }>('/api/alerts/discord', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testDiscord: (webhookUrl?: string) =>
    apiRequest<{ ok: boolean; status?: number; error?: string }>('/api/alerts/discord/test', {
      method: 'POST',
      body: JSON.stringify(webhookUrl ? { webhookUrl } : {}),
    }),
};

export const statusApi = {
  getPublicStatus: (slug: string) =>
    apiRequest<PublicStatusResponse>(`/api/public/status/${encodeURIComponent(slug)}`, {
      auth: false,
    }),
};
