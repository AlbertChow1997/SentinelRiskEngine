from pathlib import Path

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Read from environment variables (`MODEL_PATH`, `LOG_LEVEL`), see `DESIGN.md` §12."""

    model_path: Path = Path("models/model.joblib")
    log_level: str = "INFO"
