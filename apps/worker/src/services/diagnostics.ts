import type { ServerTelemetry } from '../types';

export type DiagnosisSeverity = 'healthy' | 'warning' | 'critical';

export interface MonitorDiagnosis {
  category: string;
  severity: DiagnosisSeverity;
  likelyCause: string;
  resourceFocus: string;
  recommendations: string[];
}

export interface DiagnosticCheckInput {
  status_code: number | null;
  latency_ms: number;
  is_up: boolean | number;
  error_message: string | null;
  telemetry_json?: string | null;
  telemetry?: ServerTelemetry | null;
  checked_at?: string;
}

export function parseTelemetryJson(raw: string | null | undefined): ServerTelemetry | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const obj = parsed as ServerTelemetry;
    const hasField =
      typeof obj.cpu_percent === 'number' ||
      typeof obj.memory_percent === 'number' ||
      typeof obj.disk_percent === 'number' ||
      typeof obj.active_users === 'number' ||
      typeof obj.db_latency_ms === 'number';
    return hasField ? obj : null;
  } catch {
    return null;
  }
}

const CPU_CRITICAL_PCT = 85;
const MEMORY_CRITICAL_PCT = 85;
const DISK_CRITICAL_PCT = 85;
const HIGH_USERS_THRESHOLD = 500;
const DB_LATENCY_BOTTLENECK_MS = 300;

function evaluateServerTelemetry(telemetry: ServerTelemetry): MonitorDiagnosis | null {
  const cpu = telemetry.cpu_percent;
  const mem = telemetry.memory_percent;
  const disk = telemetry.disk_percent;
  const users = telemetry.active_users;
  const dbMs = telemetry.db_latency_ms;

  const secondaryNotes: string[] = [];
  const extraRecs: string[] = [];

  if (mem !== undefined && mem >= MEMORY_CRITICAL_PCT) {
    secondaryNotes.push(`RAM ${mem}%`);
    extraRecs.push('Increase RAM limits and profile heap allocations for memory leaks before OOM occurs.');
  }
  if (disk !== undefined && disk >= DISK_CRITICAL_PCT) {
    secondaryNotes.push(`Disk ${disk}%`);
    extraRecs.push('Expand disk storage, enable log rotation, and prune old build/log artifacts.');
  }
  if (dbMs !== undefined && dbMs >= DB_LATENCY_BOTTLENECK_MS) {
    secondaryNotes.push(`DB latency ${dbMs} ms`);
    extraRecs.push('Profile slow database queries, add Redis/edge caching, or scale DB connection pools.');
  }

  // Rule 1: CPU >= 85% + Active Users >= 500
  if (cpu !== undefined && cpu >= CPU_CRITICAL_PCT && users !== undefined && users >= HIGH_USERS_THRESHOLD) {
    const also = secondaryNotes.length > 0 ? ` Concurrent pressure detected: ${secondaryNotes.join(', ')}.` : '';
    return {
      category: 'CPU Saturated Under High Traffic',
      severity: 'warning',
      likelyCause: `CPU utilization reached ${cpu}% with ${users.toLocaleString()} active users.${also}`,
      resourceFocus: 'Horizontal Compute Scaling',
      recommendations: [
        'Add application server instances or enable horizontal auto-scaling to distribute concurrent load.',
        'Offload static reads and cacheable API responses to a CDN or edge cache.',
        ...extraRecs.slice(0, 2),
      ],
    };
  }

  // Rule 2: CPU >= 85% (low or unknown users)
  if (cpu !== undefined && cpu >= CPU_CRITICAL_PCT) {
    const also = secondaryNotes.length > 0 ? ` Concurrent pressure detected: ${secondaryNotes.join(', ')}.` : '';
    return {
      category: 'High CPU Utilization',
      severity: 'warning',
      likelyCause: `CPU usage is critically high at ${cpu}%${users !== undefined ? ` with ${users.toLocaleString()} active users` : ''}.${also}`,
      resourceFocus: 'CPU & Background Jobs',
      recommendations: [
        'Profile CPU-heavy request handlers and background jobs for blocking loops or expensive serialization.',
        'Upgrade the instance vCPU tier or move batch workloads to async queues.',
        ...extraRecs.slice(0, 2),
      ],
    };
  }

  // Rule 3: Memory >= 85%
  if (mem !== undefined && mem >= MEMORY_CRITICAL_PCT) {
    const other = [
      disk !== undefined && disk >= DISK_CRITICAL_PCT ? `Disk ${disk}%` : null,
      dbMs !== undefined && dbMs >= DB_LATENCY_BOTTLENECK_MS ? `DB latency ${dbMs} ms` : null,
    ].filter(Boolean);
    return {
      category: 'Memory Pressure / OOM Risk',
      severity: 'warning',
      likelyCause: `Memory (RAM) usage reached ${mem}%, putting the process at imminent risk of the OS OOM-killer.${other.length ? ` Also observed: ${other.join(', ')}.` : ''}`,
      resourceFocus: 'Server RAM & Heap Profiling',
      recommendations: [
        'Increase server or container RAM limits to restore safe headroom.',
        'Capture heap snapshots and inspect for unbounded caches, retained closures, or memory leaks.',
        'Configure graceful worker restarts and memory alerts ahead of OOM crashes.',
      ],
    };
  }

  // Rule 4: Disk >= 85%
  if (disk !== undefined && disk >= DISK_CRITICAL_PCT) {
    return {
      category: 'Storage Capacity Warning',
      severity: 'warning',
      likelyCause: `Disk usage reached ${disk}%, risking write failures, crashed databases, or stalled deployments.`,
      resourceFocus: 'Disk Volume & Log Rotation',
      recommendations: [
        'Expand the attached disk volume or move media/uploads to object storage (R2/S3).',
        'Enable automated log rotation and compression for application and reverse-proxy logs.',
        'Prune unused Docker images, build caches, and temporary artifacts.',
      ],
    };
  }

  // Rule 5: DB Latency >= 300 ms
  if (dbMs !== undefined && dbMs >= DB_LATENCY_BOTTLENECK_MS) {
    return {
      category: 'Database Query Bottleneck',
      severity: 'warning',
      likelyCause: `Database latency reached ${dbMs} ms (above the ${DB_LATENCY_BOTTLENECK_MS} ms threshold), indicating slow queries or pool contention.`,
      resourceFocus: 'Database Indexes, Pooling & Cache',
      recommendations: [
        'Profile slow queries with EXPLAIN ANALYZE and add missing composite indexes.',
        'Introduce Redis, KV, or in-memory caching for hot read paths.',
        'Scale database connection pool capacity or upgrade the database compute tier.',
      ],
    };
  }

  return null;
}

export interface DiagnosticIncidentInput {
  cause: string | null;
  status?: string;
}

const HIGH_LATENCY_THRESHOLD_MS = 1500;
const CLIMBING_BASELINE_MIN_MS = 250;
const CLIMBING_MULTIPLIER = 2;

function extractStatusCodeFromCause(cause: string): number | null {
  // Match common formats: "HTTP 502", "received 503", "status 500", "code: 429"
  const match = cause.match(/\b(?:HTTP|received|status(?:\s+code)?)\s*:?\s*(\d{3})\b/i);
  if (match) {
    const code = Number.parseInt(match[1], 10);
    if (code >= 100 && code <= 599) return code;
  }
  const standalone = cause.match(/\b(401|403|404|429|500|502|503|504)\b/);
  if (standalone) {
    return Number.parseInt(standalone[1], 10);
  }
  return null;
}

function classifyFailure(statusCode: number | null, errorText: string): MonitorDiagnosis {
  const err = errorText || '';

  // 1. Cloudflare Error 1042 / Self-Fetch Loop Guard
  if (
    /\b1042\b|self[- ]?ping|self[- ]?fetch|same zone|loop detected|circular|same worker domain/i.test(
      err
    )
  ) {
    return {
      category: 'Cloudflare Self-Fetch Loop Guard',
      severity: 'critical',
      likelyCause:
        'Cloudflare blocked a Worker-to-same-Worker fetch to prevent an infinite routing loop (Error 1042 / same *.workers.dev domain).',
      resourceFocus: 'Worker Architecture',
      recommendations: [
        'Monitor an external domain, API endpoint, or Cloudflare Pages URL instead of the same *.workers.dev host.',
        'If you need internal Worker health checks, query D1 or bindings directly inside the handler rather than calling fetch() on yourself.',
        'Use a custom domain zone separation or external monitoring probe for testing the Worker API endpoint itself.',
      ],
    };
  }

  // 2. DNS / Domain Resolution Failure
  if (/ENOTFOUND|getaddrinfo|NXDOMAIN|no such host|failed to resolve|\bdns\b/i.test(err)) {
    return {
      category: 'DNS / Domain Resolution Failure',
      severity: 'critical',
      likelyCause:
        'The domain name failed to resolve to an IP address — it may be expired, misconfigured, or still propagating DNS changes.',
      resourceFocus: 'Domain & DNS Records',
      recommendations: [
        'Verify your domain registration has not expired and nameservers are active at your registrar.',
        'Check that your A, AAAA, or CNAME DNS records point to the correct origin or proxy hostname.',
        'Confirm there are no typos in the monitored URL hostname and test resolution with dig/nslookup.',
      ],
    };
  }

  // 3. SSL / TLS Certificate Failure
  if (/\bSSL\b|\bTLS\b|certificate|cert_|handshake/i.test(err)) {
    return {
      category: 'TLS Certificate Failure',
      severity: 'critical',
      likelyCause:
        'The HTTPS TLS handshake failed due to an expired, invalid, self-signed, or incomplete certificate chain.',
      resourceFocus: 'HTTPS / Certificate Renewal',
      recommendations: [
        'Renew your SSL/TLS certificate immediately (e.g., Let’s Encrypt / certbot or Cloudflare Edge Certificates).',
        'Verify automated certificate renewal cron/timers are running and port 80/DNS-01 challenges succeed.',
        'Ensure the server presents the full intermediate certificate chain and matches the monitored hostname.',
      ],
    };
  }

  // 4. HTTP 503 / 504 or Request Timeout
  if (statusCode === 503 || statusCode === 504 || /timed out|timeout|aborted/i.test(err)) {
    return {
      category: 'Traffic Overload / Capacity Limit',
      severity: 'critical',
      likelyCause:
        statusCode === 504
          ? 'Upstream gateway timed out waiting for the origin server to finish responding under load or slow processing.'
          : statusCode === 503
            ? 'The origin service returned 503 Service Unavailable, indicating saturated capacity, exhausted workers, or maintenance.'
            : 'The endpoint did not respond before the timeout window expired, suggesting heavy load or blocked upstream I/O.',
      resourceFocus: 'Compute, Auto-Scaling & Upstream Timeouts',
      recommendations: [
        'Enable horizontal auto-scaling or increase upstream worker/container replicas to absorb peak traffic.',
        'Place CDN or edge caching in front of read-heavy endpoints to offload repetitive origin requests.',
        'Inspect slow upstream database queries or external API calls and raise upstream timeout/pool capacity where appropriate.',
      ],
    };
  }

  // 5. HTTP 429 Rate Limit
  if (statusCode === 429 || /rate limit|too many requests/i.test(err)) {
    return {
      category: 'Rate Limit / Bot Throttling',
      severity: 'critical',
      likelyCause:
        'Requests are being throttled (HTTP 429) by an API rate limiter, WAF rule, or upstream provider quota.',
      resourceFocus: 'API Quotas & Edge Caching',
      recommendations: [
        'Add HTTP/edge response caching (Cache-Control / CDN) so health checks and frequent reads consume fewer quota hits.',
        'Tune rate-limit thresholds or allowlist the PulseWatch User-Agent / health-check route.',
        'Place a WAF or bot-management layer in front of abusive traffic instead of throttling legitimate monitoring probes.',
      ],
    };
  }

  // 6. HTTP 502 or Connection Refused
  if (statusCode === 502 || /connection refused|ECONNREFUSED|bad gateway/i.test(err)) {
    return {
      category: 'Origin Process / Memory Crash',
      severity: 'critical',
      likelyCause:
        'The reverse proxy could not reach the backend application process — often caused by an OOM crash, stopped service, or broken upstream socket.',
      resourceFocus: 'Server RAM (OOM) & Reverse Proxy',
      recommendations: [
        'Check server RAM usage and kernel OOM-killer logs (`dmesg -T | grep -i oom` or container exit code 137).',
        'Verify your process manager (PM2, Docker restart policy, or systemd) is running and restarting crashed workers cleanly.',
        'Inspect Nginx/Caddy/Traefik upstream host, port, and keepalive proxy configuration.',
      ],
    };
  }

  // 7. HTTP 500 Application Error
  if (statusCode === 500 || /internal server error/i.test(err)) {
    return {
      category: 'Application Error (Code/DB)',
      severity: 'critical',
      likelyCause:
        'The backend threw an unhandled application or database exception (HTTP 500). Adding more servers alone will not fix an unhandled code exception.',
      resourceFocus: 'Backend Code & Database Queries',
      recommendations: [
        'Inspect backend server stack traces and structured error logs around the incident timestamp.',
        'Review your most recent deployment, environment variables, or schema migrations for breaking changes — roll back if needed.',
        'Check failing database queries or null/schema mismatches rather than scaling compute prematurely.',
      ],
    };
  }

  // 8. HTTP 404 / 401 / 403 Misconfiguration
  if (statusCode === 404 || statusCode === 401 || statusCode === 403) {
    return {
      category: 'Endpoint or Auth Misconfiguration',
      severity: 'critical',
      likelyCause:
        statusCode === 404
          ? 'The monitored route path returned HTTP 404 Not Found — the endpoint may have been renamed, removed, or misconfigured.'
          : `The endpoint rejected the monitoring probe with HTTP ${statusCode}, indicating missing auth credentials or a firewall/WAF block.`,
      resourceFocus: 'Routing & Access Control',
      recommendations: [
        'Verify the monitored URL path and HTTP method (GET/POST/HEAD) match a live route on your backend.',
        'Ensure your dedicated `/health` endpoint does not require user authentication tokens, or adjust expected status code.',
        'Check firewall, CORS, and WAF access-control rules so automated uptime checks are permitted.',
      ],
    };
  }

  // 9. Generic Down Fallback
  return {
    category: 'Service Outage / Check Failure',
    severity: 'critical',
    likelyCause:
      err || (statusCode !== null ? `Endpoint returned unexpected HTTP ${statusCode}.` : 'The endpoint could not be reached.'),
    resourceFocus: 'Origin Availability & Logs',
    recommendations: [
      'Review application logs and reverse-proxy access logs for errors matching the incident timestamp.',
      'Test the endpoint directly from a separate network with curl to distinguish origin outages from upstream routing issues.',
      'Verify the expected HTTP status code in monitor settings matches the endpoint’s normal healthy response.',
    ],
  };
}

function getChronologicalUpLatencies(checks: DiagnosticCheckInput[]): number[] {
  if (checks.length === 0) return [];
  const hasTimestamps = checks.every((c) => Boolean(c.checked_at));
  const ordered = hasTimestamps
    ? [...checks].sort((a, b) => (a.checked_at || '').localeCompare(b.checked_at || ''))
    : [...checks];

  return ordered
    .filter((c) => c.is_up === true || c.is_up === 1)
    .map((c) => c.latency_ms);
}

/**
 * Analyzes a monitor's latest check alongside recent check history to surface
 * actionable root-cause diagnostics and scaling recommendations.
 */
export function analyzeMonitorHealth(
  latestCheck: DiagnosticCheckInput | null,
  recentChecks: DiagnosticCheckInput[] = []
): MonitorDiagnosis {
  if (!latestCheck) {
    return {
      category: 'Awaiting First Check',
      severity: 'healthy',
      likelyCause: 'No health checks have been recorded yet for this monitor.',
      resourceFocus: 'Initial Probe',
      recommendations: [
        'Click "Ping Now" to execute an immediate live health check and establish a latency baseline.',
      ],
    };
  }

  const isUp = latestCheck.is_up === true || latestCheck.is_up === 1;
  if (!isUp) {
    return classifyFailure(latestCheck.status_code, latestCheck.error_message || '');
  }

  // UP — evaluate Layer 2 server telemetry rules first when present
  const telemetry = latestCheck.telemetry ?? parseTelemetryJson(latestCheck.telemetry_json);
  if (telemetry) {
    const telemetryDiagnosis = evaluateServerTelemetry(telemetry);
    if (telemetryDiagnosis) {
      return telemetryDiagnosis;
    }
  }

  // UP — check for high or climbing latency saturation
  const latestLatency = latestCheck.latency_ms;
  const upLatencies = getChronologicalUpLatencies(recentChecks);

  let isClimbing = false;
  let recentAvg = latestLatency;
  let baselineAvg = latestLatency;

  if (upLatencies.length >= 6) {
    const lastThree = upLatencies.slice(-3);
    const earlier = upLatencies.slice(0, -3);
    recentAvg = Math.round(lastThree.reduce((s, v) => s + v, 0) / lastThree.length);
    baselineAvg = Math.round(earlier.reduce((s, v) => s + v, 0) / earlier.length);
    if (baselineAvg > 0 && recentAvg >= CLIMBING_BASELINE_MIN_MS && recentAvg > baselineAvg * CLIMBING_MULTIPLIER) {
      isClimbing = true;
    }
  }

  if (latestLatency > HIGH_LATENCY_THRESHOLD_MS || isClimbing) {
    const causeText =
      latestLatency > HIGH_LATENCY_THRESHOLD_MS && isClimbing
        ? `Latest latency reached ${latestLatency} ms (above ${HIGH_LATENCY_THRESHOLD_MS} ms) and the last 3 checks average ${recentAvg} ms — more than ${CLIMBING_MULTIPLIER}× the earlier ${baselineAvg} ms baseline.`
        : latestLatency > HIGH_LATENCY_THRESHOLD_MS
          ? `Latest response time (${latestLatency} ms) exceeded the ${HIGH_LATENCY_THRESHOLD_MS} ms saturation warning threshold while still returning healthy status.`
          : `Recent response latency is climbing rapidly (last 3 checks average ${recentAvg} ms vs ${baselineAvg} ms earlier baseline — over ${CLIMBING_MULTIPLIER}× slower).`;

    return {
      category: 'Resource Saturation Warning',
      severity: 'warning',
      likelyCause: causeText,
      resourceFocus: 'CPU, DB Connection Pool & Caching',
      recommendations: [
        'Profile slow database queries and inspect connection pool utilization for queueing or lock contention.',
        'Add Redis, KV, or CDN edge caching for frequently requested payloads before latency turns into timeouts.',
        'Scale compute vertically or horizontally ahead of peak traffic to prevent an impending 503/504 outage.',
      ],
    };
  }

  const headroom = Math.max(0, HIGH_LATENCY_THRESHOLD_MS - latestLatency);
  return {
    category: 'Healthy & Optimal',
    severity: 'healthy',
    likelyCause: `Responding normally at ${latestLatency} ms (${headroom} ms headroom below the ${HIGH_LATENCY_THRESHOLD_MS} ms saturation threshold).`,
    resourceFocus: 'All Systems Nominal',
    recommendations: [
      'No action needed — continue monitoring latency trends for early saturation signals.',
    ],
  };
}

/**
 * Classifies a stored incident row using its recorded cause string.
 */
export function analyzeIncident(incident: DiagnosticIncidentInput): MonitorDiagnosis {
  const causeText = incident.cause || '';
  const statusCode = extractStatusCodeFromCause(causeText);
  return classifyFailure(statusCode, causeText);
}
