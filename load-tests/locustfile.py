"""Locust load test for PulseWatch public API endpoints.

Usage:
  STATUS_SLUG=my-workspace locust -f load-tests/locustfile.py \
    --host https://pulsewatch-worker.pulsewatch-yash.workers.dev \
    --users 50 --spawn-rate 10 --run-time 60s --headless \
    --csv=load-tests/results
"""

import os
from locust import HttpUser, between, events, task

STATUS_SLUG = os.getenv("STATUS_SLUG", "demo").strip() or "demo"
MAX_FAILURE_RATIO = 0.02  # 2%
MAX_P95_LATENCY_MS = 1000.0  # 1000ms


class PulseWatchUser(HttpUser):
    wait_time = between(0.5, 1.5)

    @task(2)
    def health_check(self) -> None:
        with self.client.get("/api/health", name="GET /api/health", catch_response=True) as resp:
            if resp.status_code != 200:
                resp.failure(f"Expected 200, got {resp.status_code}")

    @task(3)
    def public_status_page(self) -> None:
        path = f"/api/public/status/{STATUS_SLUG}"
        with self.client.get(path, name="GET /api/public/status/:slug", catch_response=True) as resp:
            if resp.status_code != 200:
                resp.failure(f"Expected 200 for slug '{STATUS_SLUG}', got {resp.status_code}")


@events.quitting.add_listener
def check_slo_thresholds(environment, **kwargs) -> None:
    """Exit with code 1 if failure ratio > 2% or P95 latency > 1000ms."""
    total_stats = environment.stats.total
    if total_stats.num_requests == 0:
        print("[SLO Check] No requests executed; skipping threshold checks.")
        return

    fail_ratio = total_stats.fail_ratio
    p95_ms = total_stats.get_response_time_percentile(0.95) or 0.0

    print(
        f"[SLO Check] Requests={total_stats.num_requests} | "
        f"Failure Ratio={fail_ratio * 100:.2f}% (max {MAX_FAILURE_RATIO * 100:.0f}%) | "
        f"P95={p95_ms:.1f}ms (max {MAX_P95_LATENCY_MS:.0f}ms)"
    )

    if fail_ratio > MAX_FAILURE_RATIO:
        print(
            f"[SLO Check] FAILED: Failure ratio {fail_ratio * 100:.2f}% exceeded 2.00% threshold."
        )
        environment.process_exit_code = 1

    if p95_ms > MAX_P95_LATENCY_MS:
        print(f"[SLO Check] FAILED: P95 latency {p95_ms:.1f}ms exceeded 1000ms threshold.")
        environment.process_exit_code = 1
