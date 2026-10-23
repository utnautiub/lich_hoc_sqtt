#!/usr/bin/env python3
"""Xuất dữ liệu kiểm thử cho file lịch NHIỀU sheet (nhiều tiểu đoàn).

Dùng:  python3 scripts/dump_multi.py "file.xlsx"

Tạo trong tests/fixtures/:
  multi.json            mọi sheet dạng {name, hidden, rows, merges}
  expected-multi.json   đáp án tính ĐỘC LẬP cho từng sheet lịch: số ô, SHA-1 của danh sách
                        "lớp|ngày|tiết|nội dung" đã sắp xếp (ngày suy ra bằng số học vị trí cột:
                        mỗi khối 30 cột = LỚP + TIẾT + 28 ngày, ngày đầu 03/08/2026).
"""
import hashlib
import json
import re
import sys
import datetime as dt
from pathlib import Path
from openpyxl import load_workbook

src = sys.argv[1]
out = Path(__file__).resolve().parent.parent / "tests" / "fixtures"
out.mkdir(parents=True, exist_ok=True)
wb = load_workbook(src, data_only=True)


def jsonable(v):
    return v.isoformat() if isinstance(v, (dt.datetime, dt.date)) else v


sheets = []
for ws in wb.worksheets:
    rows = []
    for r in ws.iter_rows(values_only=True):
        r = [jsonable(v) for v in r]
        while r and r[-1] is None:
            r.pop()
        rows.append(r)
    while rows and not rows[-1]:
        rows.pop()
    merges = [
        {"s": {"r": m.min_row - 1, "c": m.min_col - 1}, "e": {"r": m.max_row - 1, "c": m.max_col - 1}}
        for m in ws.merged_cells.ranges
        if m.min_col <= 400
    ]
    sheets.append({"name": ws.title, "hidden": ws.sheet_state != "visible", "rows": rows, "merges": merges})
(out / "multi.json").write_text(json.dumps({"sheets": sheets}, ensure_ascii=False), encoding="utf-8")

START = dt.date(2026, 8, 3)
code_re = re.compile(r"^(\d{4})([A-Za-zĐđ]*)$")
GRIDS = ["QK-QL (d18)", "CN1 (d20)", "DH30-1 (d26)", "DH30-2 (d26)", "DH31-1 (d30)", "DH31-2 (d30)", "ĐH32 (d28) ", "TCM (d20)"]
expected = {}
for name in GRIDS:
    ws = wb[name]
    g = {}
    for row in ws.iter_rows():
        for c in row:
            if c.value is not None:
                g[(c.row, c.column)] = c.value
    for m in ws.merged_cells.ranges:
        v = ws.cell(m.min_row, m.min_col).value
        if v is None:
            continue
        for r in range(m.min_row, m.max_row + 1):
            for c in range(m.min_col, m.max_col + 1):
                g.setdefault((r, c), v)
    hr = next(r for r in range(1, 30) if any(str(g.get((r, c), "")).strip() == "LỚP" for c in range(1, ws.max_column + 1)))
    day_row = hr + 2
    starts = [c for c in range(1, ws.max_column + 1) if str(g.get((hr, c), "")).strip() == "LỚP"]
    lines = []
    per_class = {}
    for r in range(day_row + 1, ws.max_row + 1):
        cls = str(g.get((r, 1), "")).strip()
        per = str(g.get((r, 2), "")).strip()
        if not cls or not re.fullmatch(r"\d+(\s*\.\s*\d+)?", per):
            continue
        per = re.sub(r"\s*\.\s*", "-", per)
        for bi, s in enumerate(starts):
            for k in range(28):
                col = s + 2 + k
                date = START + dt.timedelta(days=bi * 28 + k)
                assert int(g[(day_row, col)]) == date.day, (name, col)  # kiểm chứng độc lập ngày ghi trong ô
                v = g.get((r, col))
                if v is None or not str(v).strip():
                    continue
                t = str(v).strip()
                m = code_re.match(t.replace(" ", ""))
                raw = (m.group(1) + m.group(2).upper()) if m else " ".join(x.strip() for x in re.sub(r"\s+", " ", t.replace("\r", "")).split("\n") if x.strip())
                lines.append(f"{cls}|{date.isoformat()}|{per}|{raw}")
                per_class[cls] = per_class.get(cls, 0) + 1
    lines.sort()
    expected[name] = {
        "cells": len(lines),
        "sha1": hashlib.sha1("\n".join(lines).encode("utf-8")).hexdigest(),
        "perClass": per_class,
        "blocks": len(starts),
    }
(out / "expected-multi.json").write_text(json.dumps(expected, ensure_ascii=False, indent=1), encoding="utf-8")
print([(s["name"], s["hidden"]) for s in sheets])
print({k: (v["cells"], v["blocks"]) for k, v in expected.items()})
