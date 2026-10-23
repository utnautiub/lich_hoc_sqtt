#!/usr/bin/env python3
"""Xuất dữ liệu kiểm thử từ file xlsx lịch.

Dùng:  python3 scripts/dump_fixture.py "đường/dẫn/file.xlsx"

Tạo ra trong tests/fixtures/:
  real.json           các sheet dạng {name, rows, merges} (giống dữ liệu SheetJS trả về)
  expected-cells.json đáp án tính ĐỘC LẬP: ô (lớp, ngày, tiết) -> nội dung, dựa trên số học vị trí cột
                      (mỗi khối 30 cột = LỚP + TIẾT + 28 ngày; khối 0 bắt đầu 31/08/2026),
                      không dùng cách suy luận của mã TypeScript.
"""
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
    if isinstance(v, (dt.datetime, dt.date)):
        return v.isoformat()
    return v


sheets = []
for ws in wb.worksheets:
    rows = [[jsonable(v) for v in r] for r in ws.iter_rows(values_only=True)]
    merges = [
        {"s": {"r": m.min_row - 1, "c": m.min_col - 1}, "e": {"r": m.max_row - 1, "c": m.max_col - 1}}
        for m in ws.merged_cells.ranges
    ]
    sheets.append({"name": ws.title, "rows": rows, "merges": merges})
(out / "real.json").write_text(json.dumps({"sheets": sheets}, ensure_ascii=False), encoding="utf-8")

# ---- đáp án độc lập cho sheet lịch chính
ws = wb["d20 (ĐB7)"]
cells = {}
for row in ws.iter_rows():
    for c in row:
        if c.value is not None:
            cells[(c.row, c.column)] = c.value
for m in ws.merged_cells.ranges:  # điền ô gộp
    v = ws.cell(m.min_row, m.min_col).value
    if v is None:
        continue
    for r in range(m.min_row, m.max_row + 1):
        for c in range(m.min_col, m.max_col + 1):
            cells.setdefault((r, c), v)

START = dt.date(2026, 8, 31)  # thứ Hai đầu tiên của lịch
CLASS_ROWS = {"ĐB7A": 15, "ĐB7B": 20, "ĐB7C": 25, "ĐB7D": 30, "ĐB7E": 35}
PERIODS = ["1-2", "3-4", "5-6", "7-8", "9"]
code_re = re.compile(r"^(\d{4})([A-ZĐ]*)$")

expected = {}
for cls, r0 in CLASS_ROWS.items():
    for block in range(7):
        # cột 1-based: LỚP = 1 + block*30, TIẾT = +1, ngày đầu = +2 (khối 0 → cột C = 3)
        first_day_col = 1 + block * 30 + 2
        for k in range(28):
            col = first_day_col + k
            date = START + dt.timedelta(days=block * 28 + k)
            for pi, p in enumerate(PERIODS):
                v = cells.get((r0 + pi, col))
                if v is None or not str(v).strip():
                    continue
                t = str(v).strip()
                m = code_re.match(t.replace(" ", "").upper())
                raw = (m.group(1) + m.group(2)) if m else " ".join(x.strip() for x in t.splitlines() if x.strip())
                expected[f"{cls}|{date.isoformat()}|{p}"] = raw
(out / "expected-cells.json").write_text(json.dumps(expected, ensure_ascii=False), encoding="utf-8")
print("sheets:", [s["name"] for s in sheets], "| ô đáp án:", len(expected))
