export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  RESEND_API_KEY?: string;
  ALERT_FROM_EMAIL?: string;
  ALLOWED_ORIGIN?: string;
}

export interface AuthVariables {
  userId: string;
  workspaceId: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: AuthVariables;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
export type MonitorLastStatus = 'UP' | 'DOWN' | null;
export type IncidentStatus = 'open' | 'resolved';
export type MetricsRange = '24h' | '7d' | '30d';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  created_at: string;
}

export interface MonitorRow {
  id: string;
  workspace_id: string;
  name: string;
  url: string;
  method: HttpMethod;
  expected_status: number;
  timeout_ms: number;
  is_active: number;
  last_status: MonitorLastStatus;
  last_checked_at: string | null;
  created_at: string;
}

export interface ServerTelemetry {
  cpu_percent?: number;
  memory_percent?: number;
  disk_percent?: number;
  active_users?: number;
  db_latency_ms?: number;
}

export interface CheckRow {
  id: string;
  monitor_id: string;
  status_code: number | null;
  latency_ms: number;
  is_up: number;
  error_message: string | null;
  telemetry_json: string | null;
  checked_at: string;
}

export interface IncidentRow {
  id: string;
  monitor_id: string;
  started_at: string;
  resolved_at: string | null;
  status: IncidentStatus;
  cause: string | null;
}

export interface IncidentWithMonitorRow extends IncidentRow {
  monitor_name: string;
  monitor_url: string;
  monitor_method: HttpMethod;
}

export interface CheckResult {
  monitorId: string;
  statusCode: number | null;
  latencyMs: number;
  isUp: boolean;
  errorMessage: string | null;
  telemetryJson: string | null;
  checkedAt: string;
}

export interface JwtPayload {
  sub: string;
  workspaceId: string;
  email: string;
  iat: number;
  exp: number;
}
