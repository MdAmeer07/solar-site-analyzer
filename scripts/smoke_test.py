#!/usr/bin/env python3
"""End-to-end check of a running stack. Uses only the standard library.

    python scripts/smoke_test.py [base_url]     (default http://localhost:8080)

It does not change any data: analysis runs in preview mode only.
"""

import json
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080").rstrip("/")
WEIGHTS = {"solar": 0.5, "area": 0.2, "grid": 0.15, "slope": 0.1, "infrastructure": 0.05}
failures = 0


def call(path, body=None):
    request = urllib.request.Request(
        BASE + path,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Content-Type": "application/json"} if body is not None else {},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def check(name, path, expected_status, predicate=lambda _: True, body=None):
    global failures
    try:
        status, text = call(path, body)
        passed = status == expected_status and predicate(text)
        detail = "" if passed else f" (status {status}: {text[:200]})"
    except Exception as error:  # report every failure and carry on
        passed, detail = False, f" ({error})"
    failures += not passed
    print(f"{'PASS' if passed else 'FAIL'}  {name}{detail}")


check("health", "/api/health", 200)
check("list sites", "/api/sites?limit=5", 200,
      lambda t: json.loads(t)["total"] >= 50 and len(json.loads(t)["items"]) == 5)
check("score filter", "/api/sites?min_score=99", 200,
      lambda t: all(s["total_score"] >= 99 for s in json.loads(t)["items"]))
check("site detail", "/api/sites/1", 200, lambda t: len(json.loads(t)["breakdown"]) == 5)
check("missing site", "/api/sites/999999", 404, lambda t: "error" in json.loads(t))
check("bad query", "/api/sites?limit=0", 422)
check("bad sort column", "/api/sites?sort_by=password", 422)
check("statistics", "/api/statistics", 200, lambda t: len(json.loads(t)["top_sites"]) == 10)
check("weights", "/api/weights", 200)
check("analyze preview", "/api/analyze", 200,
      lambda t: json.loads(t)["persisted"] is False, {"weights": WEIGHTS})
check("analyze polygon", "/api/analyze", 200, lambda t: json.loads(t)["area_km2"] > 0,
      {"weights": WEIGHTS, "polygon": [[10, 76], [10, 78], [12, 78], [12, 76]]})
check("analyze bad weights", "/api/analyze", 422, body={"weights": {**WEIGHTS, "solar": 0.9}})
check("export csv", "/api/export?format=csv", 200, lambda t: t.startswith("site_id,"))
check("export json", "/api/export?format=json&min_score=90", 200,
      lambda t: json.loads(t)["count"] > 0)
check("export bad format", "/api/export?format=xml", 422)

print(f"\n{failures} failure(s)")
sys.exit(1 if failures else 0)
