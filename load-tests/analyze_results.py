"""Analyze Locust CSV outputs and generate a dark-themed benchmark chart.

Reads:
  - load-tests/results_stats.csv
  - load-tests/results_stats_history.csv

Outputs:
  - Markdown summary table printed to stdout
  - load-tests/benchmark_chart.png
"""

from pathlib import Path
import sys

import matplotlib

matplotlib.use("Agg")  # Headless rendering for CI and Docker
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent
STATS_CSV = BASE_DIR / "results_stats.csv"
HISTORY_CSV = BASE_DIR / "results_stats_history.csv"
CHART_PATH = BASE_DIR / "benchmark_chart.png"

# PulseWatch DESIGN.md palette
BG_CANVAS = "#0B0F19"
BG_SURFACE = "#111827"
BORDER_COLOR = "#1F2937"
TEXT_PRIMARY = "#F9FAFB"
TEXT_MUTED = "#9CA3AF"
TEXT_SUBTLE = "#848B98"
INDIGO = "#6366F1"
CYAN = "#06B6D4"
AMBER = "#F59E0B"
ROSE = "#EF4444"
EMERALD = "#10B981"


def pick_column(df: pd.DataFrame, candidates: list[str], default=None):
    for col in candidates:
        if col in df.columns:
            return col
    return default


def print_markdown_summary(stats_df: pd.DataFrame) -> None:
    req_col = pick_column(stats_df, ["Request Count", "Total Request Count"])
    fail_col = pick_column(stats_df, ["Failure Count", "Total Failure Count"])
    rps_col = pick_column(stats_df, ["Requests/s", "Current RPS"])
    med_col = pick_column(stats_df, ["Median Response Time", "50%"])
    p95_col = pick_column(stats_df, ["95%"])
    p99_col = pick_column(stats_df, ["99%"])

    print("\n### Load Test Summary\n")
    print("| Endpoint | Total Requests | RPS | Median (ms) | P95 (ms) | P99 (ms) | Failure % |")
    print("| :--- | ---: | ---: | ---: | ---: | ---: | ---: |")

    for _, row in stats_df.iterrows():
        name = str(row.get("Name", "Aggregated"))
        total_req = int(row[req_col]) if req_col and pd.notna(row[req_col]) else 0
        fail_cnt = int(row[fail_col]) if fail_col and pd.notna(row[fail_col]) else 0
        rps = float(row[rps_col]) if rps_col and pd.notna(row[rps_col]) else 0.0
        median = float(row[med_col]) if med_col and pd.notna(row[med_col]) else 0.0
        p95 = float(row[p95_col]) if p95_col and pd.notna(row[p95_col]) else 0.0
        p99 = float(row[p99_col]) if p99_col and pd.notna(row[p99_col]) else 0.0
        fail_pct = (fail_cnt / total_req * 100.0) if total_req > 0 else 0.0

        print(
            f"| `{name}` | {total_req:,} | {rps:.2f} | {median:.1f} | {p95:.1f} | {p99:.1f} | {fail_pct:.2f}% |"
        )
    print()


def render_benchmark_chart(history_df: pd.DataFrame, output_path: Path) -> None:
    df = history_df.copy()
    if "Name" in df.columns:
        agg = df[df["Name"] == "Aggregated"]
        if not agg.empty:
            df = agg

    df = df.sort_values("Timestamp")
    timestamps = pd.to_datetime(df["Timestamp"], unit="s", utc=True)

    rps_col = pick_column(df, ["Requests/s", "Total Requests/s"])
    fail_rps_col = pick_column(df, ["Failures/s", "Total Failures/s"])
    p50_col = pick_column(df, ["50%", "Total Median Response Time"])
    p95_col = pick_column(df, ["95%"])
    p99_col = pick_column(df, ["99%"])

    plt.rcParams.update(
        {
            "font.family": "sans-serif",
            "axes.edgecolor": BORDER_COLOR,
            "axes.linewidth": 0.9,
            "figure.facecolor": BG_CANVAS,
            "axes.facecolor": BG_SURFACE,
            "text.color": TEXT_PRIMARY,
            "xtick.color": TEXT_SUBTLE,
            "ytick.color": TEXT_SUBTLE,
        }
    )

    fig, (ax_rps, ax_lat) = plt.subplots(
        2, 1, figsize=(11, 6.8), sharex=True, gridspec_kw={"height_ratios": [1, 1.15]}
    )
    fig.patch.set_facecolor(BG_CANVAS)

    # Panel 1: Throughput (RPS)
    if rps_col:
        rps_vals = pd.to_numeric(df[rps_col], errors="coerce").fillna(0)
        ax_rps.plot(timestamps, rps_vals, color=INDIGO, linewidth=2.2, label="Requests / sec (RPS)")
        ax_rps.fill_between(timestamps, rps_vals, color=INDIGO, alpha=0.18)

    if fail_rps_col:
        fail_vals = pd.to_numeric(df[fail_rps_col], errors="coerce").fillna(0)
        if fail_vals.max() > 0:
            ax_rps.plot(
                timestamps, fail_vals, color=ROSE, linewidth=1.6, linestyle="--", label="Failures / sec"
            )

    ax_rps.set_title(
        "PulseWatch API — Load Test Throughput & Latency",
        loc="left",
        fontsize=14,
        fontweight="bold",
        color=TEXT_PRIMARY,
        pad=14,
    )
    ax_rps.set_ylabel("Throughput (RPS)", fontsize=10, color=TEXT_MUTED)
    ax_rps.grid(axis="y", color=BORDER_COLOR, linestyle="--", linewidth=0.8)
    ax_rps.spines["top"].set_visible(False)
    ax_rps.spines["right"].set_visible(False)
    ax_rps.legend(
        loc="upper left",
        frameon=True,
        facecolor=BG_CANVAS,
        edgecolor=BORDER_COLOR,
        fontsize=9,
    )

    # Panel 2: Response Latency (ms)
    if p50_col:
        p50_vals = pd.to_numeric(df[p50_col], errors="coerce").fillna(0)
        ax_lat.plot(timestamps, p50_vals, color=CYAN, linewidth=2.0, label="Median (P50)")
        ax_lat.fill_between(timestamps, p50_vals, color=CYAN, alpha=0.12)

    if p95_col:
        p95_vals = pd.to_numeric(df[p95_col], errors="coerce").fillna(0)
        ax_lat.plot(timestamps, p95_vals, color=AMBER, linewidth=2.0, label="P95 Latency")

    if p99_col:
        p99_vals = pd.to_numeric(df[p99_col], errors="coerce").fillna(0)
        ax_lat.plot(
            timestamps, p99_vals, color=ROSE, linewidth=1.6, linestyle="--", label="P99 Latency"
        )

    ax_lat.axhline(
        1000, color=EMERALD, linestyle=":", linewidth=1.1, alpha=0.65, label="SLO Threshold (1000 ms)"
    )
    ax_lat.set_ylabel("Response Latency (ms)", fontsize=10, color=TEXT_MUTED)
    ax_lat.set_xlabel("Time (UTC)", fontsize=10, color=TEXT_MUTED, labelpad=8)
    ax_lat.grid(axis="y", color=BORDER_COLOR, linestyle="--", linewidth=0.8)
    ax_lat.spines["top"].set_visible(False)
    ax_lat.spines["right"].set_visible(False)
    ax_lat.xaxis.set_major_formatter(mdates.DateFormatter("%H:%M:%S"))
    ax_lat.legend(
        loc="upper left",
        ncol=2,
        frameon=True,
        facecolor=BG_CANVAS,
        edgecolor=BORDER_COLOR,
        fontsize=9,
    )

    fig.autofmt_xdate(rotation=0, ha="center")
    fig.tight_layout(h_pad=1.8)
    fig.savefig(output_path, dpi=180, facecolor=BG_CANVAS, bbox_inches="tight")
    plt.close(fig)
    print(f"Saved dark-themed benchmark chart to: {output_path}")


def main() -> None:
    if not STATS_CSV.exists() or not HISTORY_CSV.exists():
        print(
            f"Missing Locust CSV files. Expected:\n  - {STATS_CSV}\n  - {HISTORY_CSV}\n"
            "Run Locust with --csv=load-tests/results first.",
            file=sys.stderr,
        )
        sys.exit(1)

    stats_df = pd.read_csv(STATS_CSV)
    history_df = pd.read_csv(HISTORY_CSV)

    print_markdown_summary(stats_df)
    render_benchmark_chart(history_df, CHART_PATH)


if __name__ == "__main__":
    main()
