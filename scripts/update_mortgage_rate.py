#!/usr/bin/env python3
from __future__ import annotations

import csv
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

SERIES_IDS = ("MORTGAGE30US", "MORTGAGE15US")
OUTPUT_DIRS = (Path("public/rates"), Path("src/data"))


def source_url(series_id: str) -> str:
    return f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"


def fetch_csv(series_id: str) -> str:
    headers = {
        "Accept": "text/csv,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent": (
            "Mozilla/5.0 (compatible; mortgage-calculator-rate-updater/1.0; "
            "+https://github.com/actions)"
        ),
    }

    for attempt in range(1, 4):
        try:
            response = requests.get(source_url(series_id), headers=headers, timeout=(10, 90))
            response.raise_for_status()
            return response.text
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(attempt * 5)

    raise RuntimeError(f"Failed to fetch FRED CSV for {series_id}")


def latest_rate(csv_text: str, series_id: str) -> tuple[str, float]:
    rows = list(csv.DictReader(csv_text.splitlines()))

    for row in reversed(rows):
        date = row.get("observation_date", "").strip()
        value = row.get(series_id, "").strip()

        if not date or value == ".":
            continue

        try:
            rate = float(value)
        except ValueError:
            continue

        if rate >= 0:
            return date, rate

    raise ValueError(f"No valid {series_id} observation found")


def main() -> None:
    # Fetch every series before writing so a failed request leaves all files unchanged.
    latest = {series_id: latest_rate(fetch_csv(series_id), series_id) for series_id in SERIES_IDS}

    for series_id, (date, rate) in latest.items():
        payload = {
            "source": f"FRED {series_id}",
            "sourceUrl": source_url(series_id),
            "date": date,
            "rate": rate,
            "fetchedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }
        json_text = f"{json.dumps(payload, indent=2)}\n"

        for output_dir in OUTPUT_DIRS:
            output_dir.mkdir(parents=True, exist_ok=True)
            output_path = output_dir / f"{series_id.lower()}.json"
            output_path.write_text(json_text, encoding="utf-8")
            print(f"Wrote {output_path} with FRED {series_id} {rate} from {date}")


if __name__ == "__main__":
    main()
