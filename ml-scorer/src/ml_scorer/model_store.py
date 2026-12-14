import json
import logging
from dataclasses import dataclass
from pathlib import Path

import joblib
import sklearn
from sklearn.base import ClassifierMixin

from ml_scorer.api.schemas import ModelInfo
from ml_scorer.explain import Explainer
from ml_scorer.features import FEATURE_NAMES

logger = logging.getLogger(__name__)

METADATA_FILE = "metadata.json"


@dataclass
class ModelStore:
    """Holds the model and its metadata, loaded once at startup (`DESIGN.md` 9.7)."""

    info: ModelInfo | None = None
    model: ClassifierMixin | None = None
    # None for artefacts from before RISK-55: scores still work, with no factors.
    explainer: Explainer | None = None

    @property
    def loaded(self) -> bool:
        return self.info is not None and self.model is not None

    @property
    def model_version(self) -> str | None:
        return self.info.model_version if self.info else None

    @classmethod
    def load(cls, model_path: Path) -> "ModelStore":
        """Load `model_path` and the `metadata.json` beside it, as `training.save_model` writes.

        Never raises: a missing or unusable model keeps the service up, so `/health` reports
        `modelLoaded: false`, `/v1/score` returns 503 and the Risk Engine falls back to rules.
        """
        metadata_path = model_path.with_name(METADATA_FILE)
        if not model_path.exists() or not metadata_path.exists():
            logger.warning("Model artefacts not found at %s; serving without a model", model_path)
            return cls()
        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
            info = ModelInfo.model_validate(metadata)
            if info.features != FEATURE_NAMES:
                # A model trained on other features would score garbage without failing.
                raise ValueError(f"model features {info.features} differ from {FEATURE_NAMES}")
            trained_with = metadata.get("sklearnVersion")
            if trained_with != sklearn.__version__:
                logger.warning(
                    "Model trained with scikit-learn %s, running %s; retrain if scores look wrong",
                    trained_with,
                    sklearn.__version__,
                )
            explanations = metadata.get("explanations")
            explainer = Explainer.from_json(explanations) if explanations else None
            if explainer is None:
                logger.warning("Model metadata has no explanations; /v1/score returns no factors")
            model = joblib.load(model_path)
        except Exception:
            logger.exception(
                "Could not load the model from %s; serving without a model", model_path
            )
            return cls()
        logger.info("Loaded model %s from %s", info.model_version, model_path)
        return cls(info=info, model=model, explainer=explainer)
