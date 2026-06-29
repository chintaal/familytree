"""API request/response schemas."""
from __future__ import annotations

from typing import Optional

from pydantic import BaseModel


class PersonBase(BaseModel):
    name: Optional[str] = None
    gender: Optional[str] = None
    dob: Optional[str] = None
    father_pid: Optional[str] = None
    mother_pid: Optional[str] = None
    spouse_pid: Optional[str] = None
    sibling_number: Optional[int] = None
    identity: Optional[str] = None
    alive: Optional[str] = None
    whose_side: Optional[str] = None
    place: Optional[str] = None
    comment: Optional[str] = None
    side: Optional[str] = None
    sort_order: Optional[float] = None


class PersonCreate(PersonBase):
    # Optional explicit id; the server allocates the next P#### when omitted.
    person_id: Optional[str] = None


class PersonUpdate(PersonBase):
    pass


class PersonRead(PersonBase):
    person_id: str

    class Config:
        from_attributes = True


class PersonRef(BaseModel):
    """Lightweight reference to a related person."""

    person_id: str
    name: Optional[str] = None
    gender: Optional[str] = None
    alive: Optional[str] = None


class PersonDetail(PersonRead):
    father: Optional[PersonRef] = None
    mother: Optional[PersonRef] = None
    spouse: Optional[PersonRef] = None
    children: list[PersonRef] = []
    siblings: list[PersonRef] = []
    child_count: int = 0


class PageMeta(BaseModel):
    total: int
    limit: int
    offset: int


class PersonPage(BaseModel):
    items: list[PersonRead]
    meta: PageMeta


# ---- Graph / tree ---------------------------------------------------------

class GraphNode(BaseModel):
    id: str  # person_id
    name: Optional[str] = None
    gender: Optional[str] = None
    alive: Optional[str] = None
    dob: Optional[str] = None
    place: Optional[str] = None
    whose_side: Optional[str] = None
    side: Optional[str] = None
    sibling_number: Optional[int] = None
    generation: int = 0  # relative to root: negatives = ancestors
    child_count: int = 0
    is_root: bool = False


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    kind: str  # 'parent' | 'spouse'


class Graph(BaseModel):
    root: str
    nodes: list[GraphNode]
    edges: list[GraphEdge]


# ---- Stats / meta ---------------------------------------------------------

class Bucket(BaseModel):
    label: str
    value: int


class Stats(BaseModel):
    total: int
    male: int
    female: int
    unknown_gender: int
    alive: int
    deceased: int
    alive_unknown: int
    by_side: list[Bucket]
    by_place: list[Bucket]
    by_whose_side: list[Bucket]
    by_generation: list[Bucket]
    roots: int
    with_spouse: int
    largest_families: list[Bucket]


class Meta(BaseModel):
    places: list[str]
    sides: list[str]
    whose_sides: list[str]
    total: int


class ImportResult(BaseModel):
    imported: int
    sheet: str
    message: str
