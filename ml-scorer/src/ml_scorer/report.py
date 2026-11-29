"""Evaluation report: `reports/model-report.md` and `reports/pr-curve.png` (`DESIGN.md` 9.5).

Training-only module: it needs matplotlib, which is a dev dependency and not in the runtime image.
The API never imports it.
"""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # no display; must run before pyplot is imported

import matplotlib.pyplot as plt

from ml_scorer.training import (
    FRAUD_CLASS_WEIGHT,
    MIN_PR_AUC,
    MIN_RECALL_AT_50,
    THRESHOLDS,
    TOO_GOOD_PR_AUC,
    Evaluation,
    TrainingResult,
)

CURVE_FILE = "pr-curve.png"
REPORT_FILE = "model-report.md"


def write_report(result: TrainingResult, data_description: str, reports_dir: Path) -> Path:
    """Write the markdown report and the PR curve; return the report's path."""
    reports_dir.mkdir(parents=True, exist_ok=True)
    _plot_curves(result, reports_dir / CURVE_FILE)
    path = reports_dir / REPORT_FILE
    path.write_text(render_markdown(result, data_description), encoding="utf-8")
    return path


def _plot_curves(result: TrainingResult, path: Path) -> None:
    figure, axes = plt.subplots(figsize=(6, 4.5), dpi=100)
    for label, evaluation in (
        (f"HistGradientBoosting (PR-AUC {result.model_eval.pr_auc:.3f})", result.model_eval),
        (f"LogisticRegression baseline ({result.baseline_eval.pr_auc:.3f})", result.baseline_eval),
    ):
        axes.plot(evaluation.curve_recall, evaluation.curve_precision, label=label)
    axes.axhline(result.test_fraud_rate, color="grey", linestyle=":", label="Fraud rate (chance)")
    axes.set(xlabel="Recall", ylabel="Precision", xlim=(0, 1), ylim=(0, 1.02))
    axes.set_title("Precision-recall on the hold-out days (synthetic data)")
    axes.legend(loc="lower left", fontsize=8)
    figure.tight_layout()
    # No Software/date metadata, so an unchanged model gives an unchanged file.
    figure.savefig(path, metadata={"Software": None})
    plt.close(figure)


def _check(passed: bool) -> str:
    return "met" if passed else "**not met**"


def _metrics_rows(evaluation: Evaluation) -> list[str]:
    cells = [f"{evaluation.pr_auc:.3f}", f"{evaluation.roc_auc:.3f}"]
    for threshold in THRESHOLDS:
        cells += [f"{evaluation.precision[threshold]:.3f}", f"{evaluation.recall[threshold]:.3f}"]
    return cells


def render_markdown(result: TrainingResult, data_description: str) -> str:
    model, baseline = result.model_eval, result.baseline_eval
    lines = [
        "# ML scorer: model evaluation report",
        "",
        "> **Synthetic data.** These numbers describe a generated dataset with injected fraud",
        "> patterns (`DESIGN.md` 9.3). They say nothing about real-world fraud detection.",
        "> Regenerate with `uv run python training/generate_data.py && uv run python"
        " training/train.py`.",
        "",
        f"- **Data:** {data_description}",
        f"- **Split (time-based):** train before {result.cutoff:%d %b %Y} UTC"
        f" ({result.train_rows:,} rows), test after ({result.test_rows:,} rows,"
        f" fraud rate {result.test_fraud_rate:.2%})",
        f"- **Fraud class weight:** {FRAUD_CLASS_WEIGHT:g}x (scores rank risk; they are not"
        " calibrated probabilities)",
        f"- **Trained at:** {result.trained_at.isoformat()}",
        "",
        "## Metrics on the test days",
        "",
        "Scores are `round(fraudProbability x 100)`, as `/v1/score` returns them.",
        "",
        "| Model | PR-AUC | ROC-AUC | Precision @50 | Recall @50 | Precision @70 | Recall @70 |",
        "|---|---|---|---|---|---|---|",
        "| HistGradientBoosting | " + " | ".join(_metrics_rows(model)) + " |",
        "| LogisticRegression (baseline) | " + " | ".join(_metrics_rows(baseline)) + " |",
        "",
        "## Acceptance (`DESIGN.md` 9.5)",
        "",
        "| Check | Target | Result | |",
        "|---|---|---|---|",
        f"| Beats the baseline on PR-AUC | > {baseline.pr_auc:.3f} | {model.pr_auc:.3f}"
        f" | {_check(result.beats_baseline)} |",
        f"| PR-AUC | >= {MIN_PR_AUC} | {model.pr_auc:.3f} | {_check(model.pr_auc >= MIN_PR_AUC)} |",
        f"| Recall at score >= 50 | >= {MIN_RECALL_AT_50} | {model.recall[50]:.3f}"
        f" | {_check(model.recall[50] >= MIN_RECALL_AT_50)} |",
        f"| Not too easy | PR-AUC <= {TOO_GOOD_PR_AUC} | {model.pr_auc:.3f}"
        f" | {_check(not result.too_good)} |",
        "",
        "## Confusion matrices (HistGradientBoosting)",
        "",
    ]
    for threshold in THRESHOLDS:
        (tn, fp), (fn, tp) = model.confusion[threshold]
        lines += [
            f"Score >= {threshold}:",
            "",
            "| | Predicted legitimate | Predicted fraud |",
            "|---|---|---|",
            f"| **Actual legitimate** | {tn:,} | {fp:,} |",
            f"| **Actual fraud** | {fn:,} | {tp:,} |",
            "",
        ]
    lines += [
        "## Recall at score >= 50 by fraud pattern",
        "",
        "`hidden` fraud is generated to look like normal behaviour, so the model should miss it.",
        "",
        "| Pattern | Recall |",
        "|---|---|",
        *(f"| `{name}` | {share:.2f} |" for name, share in result.recall_by_pattern.items()),
        "",
        "## Precision-recall curve",
        "",
        f"![Precision-recall curve]({CURVE_FILE})",
        "",
    ]
    return "\n".join(lines)
