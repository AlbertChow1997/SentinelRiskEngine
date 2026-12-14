"""Reproducible synthetic transactions for training the fraud model (`DESIGN.md` section 9.3).

Everything here is **synthetic**: customer, merchant and transaction IDs are generated labels,
amounts are drawn from distributions, and no row describes a real person, card or payment. The same
seed always gives the same rows.

Legitimate behaviour comes from a per-customer profile: home country, a log-normal typical amount,
typical active hours and an activity level. Fraud is injected with the patterns in
`FRAUD_PATTERN_SHARES` (shares of all fraud rows), and about 1 % of legitimate rows are made to look
suspicious, so the model cannot reach a perfect score:

- `amount_spike`: 8 to 30 times the customer's mean amount, at least 7 days after they first appear.
- `burst`: groups of 5 to 8 transactions from one customer within 55 minutes; all rows are fraud.
- `foreign_night`: a country other than the customer's home, between 00:00 and 04:59 UTC.
- `new_customer_high_amount`: the only transaction of a fresh customer, above the 95th percentile
  of legitimate amounts.
- `hidden`: fraud drawn exactly like the customer's normal behaviour (unlearnable, ~10 % of fraud).
- `suspicious_legit` (label 0): a legitimate purchase of 5 to 15 times the usual amount, or a
  legitimate trip with night-time spending.

Hours are UTC, the same limitation as `hourOfDay` in `DESIGN.md` section 9.4. `fraud_pattern` is for
analysis and tests only; it must never be used as a model feature.
"""

from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any

import numpy as np
import numpy.typing as npt
import pandas as pd

from ml_scorer.context import CONTEXT_COLUMNS, compute_customer_context

GENERATOR_VERSION = "1.0.0"

FRAUD_PATTERN_SHARES: dict[str, float] = {
    "amount_spike": 0.30,
    "burst": 0.25,
    "foreign_night": 0.25,
    "new_customer_high_amount": 0.10,
    "hidden": 0.10,
}
SUSPICIOUS_LEGIT_SHARE = 0.01
LEGIT_PATTERN = "none"
SUSPICIOUS_LEGIT_PATTERN = "suspicious_legit"

# Home countries are weighted towards an Irish merchant base. FOREIGN_ONLY are never home countries;
# the first four match the illustrative high-risk list in `DESIGN.md` section 7, so the rules and
# the model see overlapping cases.
HOME_COUNTRIES = ["IE", "GB", "FR", "DE", "ES", "IT", "NL", "PL", "US"]
HOME_WEIGHTS = [0.45, 0.15, 0.08, 0.08, 0.06, 0.05, 0.05, 0.04, 0.04]
FOREIGN_ONLY = ["RU", "IR", "KP", "SY", "BR", "NG", "CN", "AE"]
CURRENCY = "EUR"

OUTPUT_COLUMNS = [
    "transaction_id",
    "customer_id",
    "merchant_id",
    "transaction_time",
    "amount",
    "currency",
    "country_code",
    *CONTEXT_COLUMNS,
    "is_fraud",
    "fraud_pattern",
]

_SECONDS_PER_DAY = 86_400
_MIN_AMOUNT = 0.50


@dataclass(frozen=True)
class GeneratorConfig:
    rows: int = 100_000
    customers: int = 5_000
    merchants: int = 500
    days: int = 60
    fraud_rate: float = 0.02
    seed: int = 42
    start: datetime = field(default_factory=lambda: datetime(2026, 9, 1, tzinfo=UTC))

    def __post_init__(self) -> None:
        if not 0 < self.fraud_rate < 0.5:
            raise ValueError("fraud_rate must be between 0 and 0.5")
        if self.days < 14:
            raise ValueError("days must be at least 14 so customers build history")
        if self.merchants < 1:
            raise ValueError("merchants must be at least 1")
        fraud_rows = round(self.rows * self.fraud_rate)
        new_customers = round(fraud_rows * FRAUD_PATTERN_SHARES["new_customer_high_amount"])
        if self.customers - new_customers < 10:
            raise ValueError("customers is too small for this many rows and fraud rate")
        if fraud_rows * FRAUD_PATTERN_SHARES["burst"] < 5:
            raise ValueError("rows * fraud_rate is too small to inject a burst of 5")


@dataclass
class _Rows:
    """Column buffers; one entry per transaction until `to_frame`."""

    customer: list[int] = field(default_factory=list)
    seconds: list[int] = field(default_factory=list)
    amount: list[float] = field(default_factory=list)
    country: list[str] = field(default_factory=list)
    is_fraud: list[int] = field(default_factory=list)
    pattern: list[str] = field(default_factory=list)

    def add(
        self, customer: int, seconds: int, amount: float, country: str, fraud: int, pattern: str
    ) -> None:
        self.customer.append(customer)
        self.seconds.append(seconds)
        self.amount.append(round(max(amount, _MIN_AMOUNT), 2))
        self.country.append(country)
        self.is_fraud.append(fraud)
        self.pattern.append(pattern)


@dataclass(frozen=True)
class _Profiles:
    home: list[str]
    log_mean: npt.NDArray[np.float64]
    log_sd: npt.NDArray[np.float64]
    hour_centre: npt.NDArray[np.float64]
    hour_sd: npt.NDArray[np.float64]
    first_day: npt.NDArray[np.int64]
    weight: npt.NDArray[np.float64]

    def mean_amount(self, c: int) -> float:
        return float(np.exp(self.log_mean[c] + self.log_sd[c] ** 2 / 2))


class _Generator:
    def __init__(self, config: GeneratorConfig) -> None:
        self.config = config
        self.rng = np.random.default_rng(config.seed)
        fraud_rows = round(config.rows * config.fraud_rate)
        self.fraud_counts = _split(fraud_rows, FRAUD_PATTERN_SHARES)
        self.legit_rows = config.rows - fraud_rows
        self.base_customers = config.customers - self.fraud_counts["new_customer_high_amount"]
        self.profiles = self._profiles(self.base_customers)
        self.rows = _Rows()

    def run(self) -> pd.DataFrame:
        self._legitimate()
        self._amount_spikes(self.fraud_counts["amount_spike"])
        self._bursts(self.fraud_counts["burst"])
        self._foreign_night(self.fraud_counts["foreign_night"])
        self._new_customers(self.fraud_counts["new_customer_high_amount"])
        self._hidden(self.fraud_counts["hidden"])
        return self._to_frame()

    def _profiles(self, n: int) -> _Profiles:
        rng, days = self.rng, self.config.days
        home = [HOME_COUNTRIES[i] for i in rng.choice(len(HOME_COUNTRIES), size=n, p=HOME_WEIGHTS)]
        joins_late = rng.random(n) < 0.2
        late_day = rng.integers(1, int(days * 0.8), size=n)
        return _Profiles(
            home=home,
            log_mean=rng.normal(np.log(45.0), 0.6, size=n),
            log_sd=rng.uniform(0.3, 0.7, size=n),
            hour_centre=rng.uniform(8.0, 21.0, size=n),
            hour_sd=rng.uniform(1.5, 3.5, size=n),
            first_day=np.where(joins_late, late_day, 0).astype(np.int64),
            weight=rng.gamma(2.0, 1.0, size=n),
        )

    def _pick_customers(self, size: int) -> npt.NDArray[np.int64]:
        p = self.profiles.weight / self.profiles.weight.sum()
        return self.rng.choice(self.base_customers, size=size, p=p).astype(np.int64)

    def _time(self, c: int, hour: int | None = None, min_day_offset: int = 0) -> int:
        """Seconds from `start`: on or after the customer's first day, at a usual or given hour."""
        rng, p = self.rng, self.profiles
        first = min(int(p.first_day[c]) + min_day_offset, self.config.days - 1)
        day = int(rng.integers(first, self.config.days))
        if hour is None:
            hour = int(np.round(rng.normal(p.hour_centre[c], p.hour_sd[c]))) % 24
        return day * _SECONDS_PER_DAY + hour * 3600 + int(rng.integers(0, 3600))

    def _usual_amount(self, c: int) -> float:
        return float(self.rng.lognormal(self.profiles.log_mean[c], self.profiles.log_sd[c]))

    def _foreign(self, home: str) -> str:
        options = [code for code in HOME_COUNTRIES + FOREIGN_ONLY if code != home]
        return options[int(self.rng.integers(len(options)))]

    def _legitimate(self) -> None:
        rng, p = self.rng, self.profiles
        suspicious = rng.random(self.legit_rows) < SUSPICIOUS_LEGIT_SHARE
        for c, odd in zip(self._pick_customers(self.legit_rows), suspicious, strict=True):
            c = int(c)
            home = p.home[c]
            if not odd:
                travelling = rng.random() < 0.03
                country = self._foreign(home) if travelling else home
                self.rows.add(c, self._time(c), self._usual_amount(c), country, 0, LEGIT_PATTERN)
            elif rng.random() < 0.5:
                amount = p.mean_amount(c) * rng.uniform(5.0, 15.0)
                self.rows.add(c, self._time(c), amount, home, 0, SUSPICIOUS_LEGIT_PATTERN)
            else:
                at_night = self._time(c, hour=int(rng.integers(0, 5)))
                amount = self._usual_amount(c)
                self.rows.add(c, at_night, amount, self._foreign(home), 0, SUSPICIOUS_LEGIT_PATTERN)

    def _amount_spikes(self, n: int) -> None:
        for c in self._pick_customers(n):
            c = int(c)
            amount = self.profiles.mean_amount(c) * self.rng.uniform(8.0, 30.0)
            when = self._time(c, min_day_offset=7)
            self.rows.add(c, when, amount, self.profiles.home[c], 1, "amount_spike")

    def _bursts(self, n: int) -> None:
        rng = self.rng
        for size in _group_sizes(n, rng):
            c = int(self._pick_customers(1)[0])
            home = self.profiles.home[c]
            country = home if rng.random() < 0.5 else self._foreign(home)
            # Keep the whole burst inside the generated period.
            start = min(self._time(c), self.config.days * _SECONDS_PER_DAY - 3600)
            offsets = np.sort(rng.integers(0, 55 * 60, size=size))
            for offset in offsets:
                amount = self.profiles.mean_amount(c) * rng.uniform(1.0, 3.0)
                self.rows.add(c, start + int(offset), amount, country, 1, "burst")

    def _foreign_night(self, n: int) -> None:
        for c in self._pick_customers(n):
            c = int(c)
            when = self._time(c, hour=int(self.rng.integers(0, 5)))
            amount = self.profiles.mean_amount(c) * self.rng.uniform(1.0, 5.0)
            self.rows.add(c, when, amount, self._foreign(self.profiles.home[c]), 1, "foreign_night")

    def _new_customers(self, n: int) -> None:
        rng = self.rng
        legit = [a for a, f in zip(self.rows.amount, self.rows.is_fraud, strict=True) if f == 0]
        p95 = float(np.quantile(legit, 0.95))
        for i in range(n):
            c = self.base_customers + i
            seconds = int(rng.integers(0, self.config.days * _SECONDS_PER_DAY))
            home = HOME_COUNTRIES[int(rng.choice(len(HOME_COUNTRIES), p=HOME_WEIGHTS))]
            country = home if rng.random() < 0.6 else self._foreign(home)
            amount = p95 * rng.uniform(1.05, 4.0)
            self.rows.add(c, seconds, amount, country, 1, "new_customer_high_amount")

    def _hidden(self, n: int) -> None:
        for c in self._pick_customers(n):
            c = int(c)
            self.rows.add(
                c, self._time(c), self._usual_amount(c), self.profiles.home[c], 1, "hidden"
            )

    def _to_frame(self) -> pd.DataFrame:
        rows, config = self.rows, self.config
        n = len(rows.customer)
        merchants = self.rng.integers(0, config.merchants, size=n)
        start = pd.Timestamp(config.start).tz_convert("UTC")
        frame = pd.DataFrame(
            {
                "customer_id": [f"syn-cust-{c + 1:05d}" for c in rows.customer],
                "merchant_id": [f"syn-merch-{m + 1:03d}" for m in merchants],
                "transaction_time": start + pd.to_timedelta(rows.seconds, unit="s"),
                "amount": rows.amount,
                "currency": CURRENCY,
                "country_code": rows.country,
                "is_fraud": rows.is_fraud,
                "fraud_pattern": rows.pattern,
            }
        )
        frame = frame.sort_values("transaction_time", kind="stable").reset_index(drop=True)
        frame.insert(0, "transaction_id", [f"syn-txn-{i + 1:06d}" for i in range(n)])
        frame = pd.concat([frame, compute_customer_context(frame)], axis=1)
        return frame[OUTPUT_COLUMNS]


def _split(total: int, shares: dict[str, float]) -> dict[str, int]:
    """Split `total` by `shares`; the rounding remainder goes to the largest share."""
    counts = {name: int(total * share) for name, share in shares.items()}
    counts[max(shares, key=lambda name: shares[name])] += total - sum(counts.values())
    return counts


def _group_sizes(total: int, rng: np.random.Generator) -> list[int]:
    """Burst sizes of 5 to 8 that add up to `total` (which must be at least 5)."""
    sizes: list[int] = []
    remaining = total
    while remaining >= 13:
        size = int(rng.integers(5, 9))
        sizes.append(size)
        remaining -= size
    # 5 to 12 rows left: one group, or two if a single group would exceed 8.
    if remaining > 8:
        sizes.extend([remaining // 2, remaining - remaining // 2])
    elif remaining > 0:
        sizes.append(remaining)
    return sizes


def generate_transactions(config: GeneratorConfig | None = None) -> pd.DataFrame:
    """Generate the synthetic dataset, sorted by `transaction_time`, with context and labels."""
    return _Generator(config or GeneratorConfig()).run()


def dataset_metadata(config: GeneratorConfig, frame: pd.DataFrame) -> dict[str, Any]:
    """Summary written next to the data; RISK-53 copies parts into the model's `trainingData`."""
    fraud = frame[frame["is_fraud"] == 1]
    settings = asdict(config)
    settings["start"] = config.start.isoformat()
    return {
        "synthetic": True,
        "description": (
            "Synthetic transactions with injected fraud patterns; no real customer or card data."
        ),
        "generatorVersion": GENERATOR_VERSION,
        "config": settings,
        "rows": len(frame),
        "customers": int(frame["customer_id"].nunique()),
        "merchants": int(frame["merchant_id"].nunique()),
        "fraudRate": round(float(frame["is_fraud"].mean()), 4),
        "fraudPatternCounts": {k: int(v) for k, v in fraud["fraud_pattern"].value_counts().items()},
        "suspiciousLegitRows": int((frame["fraud_pattern"] == SUSPICIOUS_LEGIT_PATTERN).sum()),
        "timeRange": [
            frame["transaction_time"].min().isoformat(),
            frame["transaction_time"].max().isoformat(),
        ],
    }
