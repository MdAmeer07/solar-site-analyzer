"""Portfolio statistics computed from scored site dictionaries."""

from collections import defaultdict
from collections.abc import Sequence
from statistics import fmean, median, pstdev

from app.domain.scoring import CATEGORIES, FACTOR_SPEC, categorize

HISTOGRAM_BIN_WIDTH = 10
TOP_N = 10


def _histogram(totals: Sequence[float]) -> list[dict]:
    bins = [0] * (100 // HISTOGRAM_BIN_WIDTH)
    for total in totals:
        # A score of exactly 100 belongs in the last bin.
        bins[min(int(total // HISTOGRAM_BIN_WIDTH), len(bins) - 1)] += 1
    return [
        {"range": f"{i * HISTOGRAM_BIN_WIDTH}-{(i + 1) * HISTOGRAM_BIN_WIDTH}", "count": count}
        for i, count in enumerate(bins)
    ]


def _group_by(sites: Sequence[dict], key: str) -> list[dict]:
    groups: dict[str, list[float]] = defaultdict(list)
    for site in sites:
        groups[site[key]].append(site["total_score"])
    result = [
        {
            key: name,
            "count": len(values),
            "average_score": round(fmean(values), 2),
            "max_score": max(values),
        }
        for name, values in groups.items()
    ]
    return sorted(result, key=lambda row: (-row["average_score"], row[key]))


def summarize(sites: Sequence[dict]) -> dict:
    """Summarise sites that already carry ``total_score`` and ``scores``."""
    scored = [site for site in sites if site.get("total_score") is not None]
    totals = [site["total_score"] for site in scored]
    counts = {label: 0 for _, label in CATEGORIES}
    for total in totals:
        counts[categorize(total)] += 1

    has_data = bool(totals)
    return {
        "total_sites": len(sites),
        "scored_sites": len(scored),
        "average_score": round(fmean(totals), 2) if has_data else None,
        "median_score": round(median(totals), 2) if has_data else None,
        "min_score": min(totals) if has_data else None,
        "max_score": max(totals) if has_data else None,
        "std_dev": round(pstdev(totals), 2) if has_data else None,
        "factor_averages": {
            name: round(fmean(s["scores"][name] for s in scored), 2) if has_data else None
            for name in FACTOR_SPEC
        },
        "category_distribution": [{"category": k, "count": v} for k, v in counts.items()],
        "score_histogram": _histogram(totals),
        "by_land_type": _group_by(scored, "land_type"),
        "by_region": _group_by(scored, "region"),
        "top_sites": sorted(scored, key=lambda s: (-s["total_score"], s["site_id"]))[:TOP_N],
    }
