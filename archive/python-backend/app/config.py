"""Application configuration."""
from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/  -> repo-relative paths
BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FT_", env_file=".env", extra="ignore")

    app_name: str = "Family Tree API"
    database_url: str = f"sqlite:///{DATA_DIR / 'familytree.db'}"

    # Path to the source workbook used both for the initial import and as the
    # export template (so exports preserve formulas, formatting and VBA macros).
    source_xlsm: Path = REPO_DIR / "Family Details new format 2026 V1.6T.xlsm"
    template_xlsm: Path = DATA_DIR / "template.xlsm"

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ]


settings = Settings()
