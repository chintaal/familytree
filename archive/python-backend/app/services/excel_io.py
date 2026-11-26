"""Import from / export to the family-tree workbook, preserving its schema.

The workbook's ``Data`` sheet has editable input columns (A–O plus W) and a set
of derived columns (names, grandparents, kid counts) that are Excel formulas.
On **import** we read only the editable columns (using cached values so that
formula-backed cells such as ``Spouse PID`` resolve to real P-codes). On
**export** we open the original workbook as a template — preserving its
formulas, styles, other sheets and VBA macros — rewrite the editable columns
with values from the database, and re-point every derived formula to its row
using openpyxl's ``Translator``. This keeps an exported file fully usable in
Excel *and* re-importable by this app.
"""
from __future__ import annotations

import io
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.formula.translate import Translator
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.formula import ArrayFormula

DATA_SHEET = "Data"
HEADER_ROW = 1
FIRST_DATA_ROW = 2

# 1-indexed worksheet column -> model field for the editable columns.
COLUMN_TO_FIELD: dict[int, str] = {
    1: "sort_order",
    2: "person_id",
    4: "name",
    5: "gender",
    6: "dob",
    7: "father_pid",
    8: "mother_pid",
    9: "spouse_pid",
    10: "sibling_number",
    11: "identity",
    12: "alive",
    13: "whose_side",
    14: "place",
    15: "comment",
    23: "side",
}
FIELD_TO_COLUMN: dict[str, int] = {v: k for k, v in COLUMN_TO_FIELD.items()}
EDITABLE_COLUMNS = set(COLUMN_TO_FIELD)

INT_FIELDS = {"sibling_number"}
FLOAT_FIELDS = {"sort_order"}


def _clean(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def _normalize_gender(value: Any) -> Any:
    v = _clean(value)
    if isinstance(v, str):
        u = v.upper()
        if u in {"M", "F"}:
            return u
    return v


# --------------------------------------------------------------------------
# Import
# --------------------------------------------------------------------------

def parse_workbook(path: str | Path) -> list[dict[str, Any]]:
    """Read the ``Data`` sheet into a list of person dicts (editable fields)."""
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    if DATA_SHEET not in wb.sheetnames:
        raise ValueError(f"Workbook has no '{DATA_SHEET}' sheet")
    ws = wb[DATA_SHEET]

    people: list[dict[str, Any]] = []
    for row in ws.iter_rows(min_row=FIRST_DATA_ROW, values_only=True):
        pid = _clean(row[1]) if len(row) > 1 else None  # column B
        if not pid:
            continue
        record: dict[str, Any] = {}
        for col, field in COLUMN_TO_FIELD.items():
            raw = row[col - 1] if len(row) >= col else None
            if field == "gender":
                record[field] = _normalize_gender(raw)
            elif field in INT_FIELDS:
                c = _clean(raw)
                try:
                    record[field] = int(c) if c is not None else None
                except (TypeError, ValueError):
                    record[field] = None
            elif field in FLOAT_FIELDS:
                c = _clean(raw)
                try:
                    record[field] = float(c) if c is not None else None
                except (TypeError, ValueError):
                    record[field] = None
            else:
                record[field] = _clean(raw)
        record["person_id"] = str(record["person_id"])
        people.append(record)
    wb.close()
    return people


# --------------------------------------------------------------------------
# Export
# --------------------------------------------------------------------------

def _formula_templates(ws) -> dict[int, tuple[str, str, bool]]:
    """Map derived column -> (origin_coord, formula_text, is_array).

    Auto-detected from the first data row of the template so the export adapts
    to schema tweaks without code changes.
    """
    templates: dict[int, tuple[str, str, bool]] = {}
    for col in range(1, ws.max_column + 1):
        if col in EDITABLE_COLUMNS:
            continue
        cell = ws.cell(row=FIRST_DATA_ROW, column=col)
        val = cell.value
        if isinstance(val, ArrayFormula):
            templates[col] = (cell.coordinate, val.text, True)
        elif isinstance(val, str) and val.startswith("="):
            templates[col] = (cell.coordinate, val, False)
    return templates


def _set_editable(cell, field: str, value: Any) -> None:
    if value is None:
        cell.value = None
        return
    if field in INT_FIELDS:
        try:
            cell.value = int(value)
            return
        except (TypeError, ValueError):
            pass
    if field in FLOAT_FIELDS:
        try:
            cell.value = float(value)
            return
        except (TypeError, ValueError):
            pass
    cell.value = value


def build_workbook_bytes(people: list[dict[str, Any]], template_path: str | Path) -> bytes:
    """Render `people` into the template workbook and return .xlsm bytes."""
    template_path = Path(template_path)
    is_xlsm = template_path.suffix.lower() == ".xlsm"
    wb = openpyxl.load_workbook(template_path, keep_vba=is_xlsm)
    ws = wb[DATA_SHEET]

    templates = _formula_templates(ws)
    original_max_row = ws.max_row

    # Sort deterministically: by sort_order (if present) then person_id.
    def sort_key(p: dict[str, Any]):
        so = p.get("sort_order")
        return (0, so) if isinstance(so, (int, float)) else (1, p.get("person_id") or "")

    ordered = sorted(people, key=sort_key)

    for offset, person in enumerate(ordered):
        row = FIRST_DATA_ROW + offset
        # Editable columns -> values from the DB.
        for col, field in COLUMN_TO_FIELD.items():
            _set_editable(ws.cell(row=row, column=col), field, person.get(field))
        # Derived columns -> re-pointed formulas.
        for col, (origin, text, is_array) in templates.items():
            target = f"{get_column_letter(col)}{row}"
            translated = Translator(text, origin=origin).translate_formula(target)
            cell = ws.cell(row=row, column=col)
            cell.value = ArrayFormula(ref=target, text=translated) if is_array else translated

    # Clear any leftover rows from the template beyond our dataset.
    last_written = FIRST_DATA_ROW + len(ordered) - 1
    for row in range(last_written + 1, original_max_row + 1):
        for col in range(1, ws.max_column + 1):
            ws.cell(row=row, column=col).value = None

    buf = io.BytesIO()
    wb.save(buf)
    wb.close()
    return buf.getvalue()
