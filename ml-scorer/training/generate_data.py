"""Write the synthetic training dataset (`DESIGN.md` §9.3).

    uv run python training/generate_data.py                       # defaults: 100,000 rows, seed 42
    uv run python training/generate_data.py --rows 2000 --out data/small.csv

Writes `<out>` (CSV, one row per transaction) and `<out stem>.meta.json` (settings and summary).
The data is synthetic; `data/` is git-ignored, so regenerate it instead of committing it.
"""

import argparse
import json
import time
from pathlib import Path

from ml_scorer.synthetic import GeneratorConfig, dataset_metadata, generate_transactions


def main() -> None:
    defaults = GeneratorConfig()
    parser = argparse.ArgumentParser(description="Generate synthetic transactions for training.")
    parser.add_argument("--rows", type=int, default=defaults.rows)
    parser.add_argument("--customers", type=int, default=defaults.customers)
    parser.add_argument("--merchants", type=int, default=defaults.merchants)
    parser.add_argument("--days", type=int, default=defaults.days)
    parser.add_argument("--fraud-rate", type=float, default=defaults.fraud_rate)
    parser.add_argument("--seed", type=int, default=defaults.seed)
    parser.add_argument("--out", type=Path, default=Path("data/transactions.csv"))
    args = parser.parse_args()

    config = GeneratorConfig(
        rows=args.rows,
        customers=args.customers,
        merchants=args.merchants,
        days=args.days,
        fraud_rate=args.fraud_rate,
        seed=args.seed,
    )
    started = time.perf_counter()
    frame = generate_transactions(config)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(args.out, index=False, date_format="%Y-%m-%dT%H:%M:%SZ")
    metadata = dataset_metadata(config, frame)
    meta_path = args.out.with_name(f"{args.out.stem}.meta.json")
    meta_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")

    elapsed = time.perf_counter() - started
    print(
        f"Wrote {metadata['rows']} synthetic rows to {args.out} in {elapsed:.1f}s: "
        f"{metadata['customers']} customers, {metadata['merchants']} merchants, "
        f"fraud rate {metadata['fraudRate']:.2%}"
    )
    print(f"Metadata: {meta_path}")


if __name__ == "__main__":
    main()
