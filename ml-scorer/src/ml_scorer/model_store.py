import logging
from dataclasses import dataclass
from pathlib import Path

from ml_scorer.api.schemas import ModelInfo

logger = logging.getLogger(__name__)


@dataclass
class ModelStore:
    """Holds the model loaded at startup. Empty until training artefacts exist (RISK-53/54)."""

    info: ModelInfo | None = None

    @property
    def loaded(self) -> bool:
        return self.info is not None

    @property
    def model_version(self) -> str | None:
        return self.info.model_version if self.info else None

    @classmethod
    def load(cls, model_path: Path) -> "ModelStore":
        # Never raise: a missing model keeps the service up so the Risk Engine falls back to rules.
        if not model_path.exists():
            logger.warning("Model artefact not found at %s; serving without a model", model_path)
        return cls()
