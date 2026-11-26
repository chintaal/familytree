"""Database models.

The schema mirrors the editable columns (A–O) of the ``Data`` sheet in the
source workbook plus the cached ``Side`` (DP/BVA) classification. Computed
columns (names, grandparents, kid counts) are derived on read, never stored.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel

# Sentinel used in the workbook to mark an unknown / root ancestor parent.
DNA = "DNA"


class Person(SQLModel, table=True):
    __tablename__ = "person"

    # Internal surrogate key.
    id: Optional[int] = Field(default=None, primary_key=True)

    # Business key from the workbook, e.g. "P0001". Unique & indexed.
    person_id: str = Field(index=True, unique=True)

    sort_order: Optional[float] = Field(default=None, index=True)
    name: Optional[str] = Field(default=None, index=True)
    gender: Optional[str] = Field(default=None, index=True)  # 'M' | 'F' | None
    dob: Optional[str] = Field(default=None)  # free-form in source data

    # Relationship pointers store the *other* person's person_id, or 'DNA'.
    father_pid: Optional[str] = Field(default=None, index=True)
    mother_pid: Optional[str] = Field(default=None, index=True)
    spouse_pid: Optional[str] = Field(default=None, index=True)

    sibling_number: Optional[int] = Field(default=None)
    identity: Optional[str] = Field(default=None)  # 'Yes' | 'No' | None
    alive: Optional[str] = Field(default=None, index=True)  # 'Yes' | 'No' | None
    whose_side: Optional[str] = Field(default=None, index=True)
    place: Optional[str] = Field(default=None, index=True)
    comment: Optional[str] = Field(default=None)

    # Cached classification from the workbook's "Side" column (DP / BVA).
    side: Optional[str] = Field(default=None, index=True)

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
