#!/usr/bin/env python3
"""판세 주기 갱신 투하물(data-incoming) 자동 검증.

사용:
  python3 panse/data-incoming/validate_incoming.py <경로> [<경로> ...]

<경로>는 파일 1개(.json/.csv) 또는 폴더(하위의 *.json·*.csv 전부).
종료코드 0 = 통과(PASS), 1 = 실패(FAIL — 사유 출력).

모든 파일 공통
  1) JSON/CSV 파싱 성공
  2) PII 0 — 이메일 · 전화번호 · 주민등록번호 패턴 0
  3) 금지 문자열 0 — 비밀키 · private 경로
  4) URL 칸 http(s) 100% · 날짜 칸 YYYY-MM-DD · 빈칸 0
  5) 종류별 스키마 (파일 내용으로 자동 판별)
     - lawmaker-groups 번들 : groups[] + memberships[]
     - seminar-lobby 번들   : seminars[] + contacts[]
     - org-news 번들        : rows[[9칸]]
     - changes 제출         : target + changes[]
     - 일반 rows/items      : 각 행에 source_url(또는 url/u) + as_of(또는 d/date)
     - CSV                  : groups_master / group_memberships / 일반(source_url·as_of 칸)
"""
from __future__ import annotations

import csv
import json
import os
import re
import sys

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE = re.compile(r"(?<![\d])(?:0\d{1,2}|01\d)[-.\s]\d{3,4}[-.\s]\d{4}(?![\d])")
RRN = re.compile(r"(?<!\d)\d{6}[-–]\d{7}(?!\d)")
DATE = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")  # as_of 는 YYYY-MM-DD(또는 YYYY-MM) 허용
URL = re.compile(r"^https?://\S")
FORBIDDEN = (
    "panse/private", "keyman-targets", "BEGIN RSA PRIVATE KEY",
    "BEGIN OPENSSH PRIVATE KEY", "api_key=", "servicekey=",
)

CATEGORIES = {"research_group", "party_committee", "party_tf", "external_forum", "other"}
ROLES = {"대표의원", "연구책임의원", "간사", "위원장", "위원", "회원", "기타"}
GRADES = {"official", "press"}
PARTIES = {
    "더불어민주당", "국민의힘", "조국혁신당", "개혁신당", "진보당",
    "기본소득당", "사회민주당", "무소속",
}

URL_KEYS = ("source_url", "url", "u", "link")
DATE_KEYS = ("as_of", "d", "date")


def is_date(v):
    return isinstance(v, str) and bool(DATE.match(v.strip()))


def is_url(v):
    return isinstance(v, str) and bool(URL.match(v.strip()))


def scan_text(text, errs, label):
    """PII · 금지 문자열 — 모든 파일 원문에 대해."""
    for name, pat in (("email", EMAIL), ("phone", PHONE), ("rrn", RRN)):
        m = pat.search(text)
        if m:
            errs.append(f"{label}: PII {name} 패턴 발견 → {m.group(0)[:40]!r}")
    low = text.lower()
    for kw in FORBIDDEN:
        if kw.lower() in low:
            errs.append(f"{label}: 금지 문자열 {kw!r}")


def row_url_date(row, errs, label):
    """dict 행에서 URL·날짜 키를 찾아 검사. (url 있음, 날짜 있음) 반환."""
    url = None
    for k in URL_KEYS:
        if k in row:
            url = row.get(k)
            break
    if url is None or str(url).strip() == "":
        errs.append(f"{label}: source_url 빈칸")
        return False, False
    if not is_url(url):
        errs.append(f"{label}: source_url 형식 오류 {str(url)[:60]!r}")
    d = None
    for k in DATE_KEYS:
        if k in row:
            d = row.get(k)
            break
    if d is None or str(d).strip() == "":
        errs.append(f"{label}: as_of/날짜 빈칸")
        return True, False
    if not is_date(d):
        errs.append(f"{label}: 날짜 형식 오류 {str(d)[:30]!r} (YYYY-MM-DD)")
        return True, False
    return True, True


def check_lawmaker_groups(obj, errs, label):
    groups = obj.get("groups")
    mem = obj.get("memberships")
    if not isinstance(groups, list) or not isinstance(mem, list):
        errs.append(f"{label}: groups/memberships 배열 필요")
        return 0
    meta = obj.get("meta") or {}
    if not is_date(meta.get("as_of", "")):
        errs.append(f"{label}: meta.as_of YYYY-MM-DD 필요")

    ids, norms = set(), set()
    for i, g in enumerate(groups):
        lab = f"{label}: groups[{i}]"
        gid = g.get("id") or ""
        if not gid:
            errs.append(f"{lab}: id 빈칸")
        elif gid in ids:
            errs.append(f"{lab}: id 중복 {gid}")
        ids.add(gid)
        if not str(g.get("name") or "").strip():
            errs.append(f"{lab}: name 빈칸")
        norm = str(g.get("norm") or "").strip()
        if not norm:
            errs.append(f"{lab}: norm 빈칸")
        elif (norm, str(g.get("party") or "")) in norms:
            errs.append(f"{lab}: (norm, party) 중복 {norm} / {g.get('party')!r}")
        norms.add((norm, str(g.get("party") or "")))
        if g.get("category") not in CATEGORIES:
            errs.append(f"{lab}: category enum 밖 {g.get('category')!r}")
        if not is_url(g.get("source_url")):
            errs.append(f"{lab}: source_url 오류/빈칸 {str(g.get('source_url'))[:60]!r}")
        if not is_date(str(g.get("as_of") or "")):
            errs.append(f"{lab}: as_of 오류/빈칸 {g.get('as_of')!r}")
        if g.get("party") and g.get("party") not in PARTIES:
            errs.append(f"{lab}: party 표기 밖 {g.get('party')!r}")

    seen = set()
    for i, m in enumerate(mem):
        lab = f"{label}: memberships[{i}]"
        gid = m.get("gid") or ""
        if gid not in ids:
            errs.append(f"{lab}: gid 외래키 없음 {gid!r}")
        name = str(m.get("name") or "").strip()
        if not name:
            errs.append(f"{lab}: name 빈칸")
        role = m.get("role")
        if role not in ROLES:
            errs.append(f"{lab}: role enum 밖 {role!r}")
        if m.get("evidence_grade") not in GRADES:
            errs.append(f"{lab}: evidence_grade enum 밖 {m.get('evidence_grade')!r}")
        if not is_url(m.get("source_url")):
            errs.append(f"{lab}: source_url 오류/빈칸 {str(m.get('source_url'))[:60]!r}")
        if not is_date(str(m.get("as_of") or "")):
            errs.append(f"{lab}: as_of 오류/빈칸 {m.get('as_of')!r}")
        if m.get("party") and m.get("party") not in PARTIES:
            errs.append(f"{lab}: party 표기 밖 {m.get('party')!r}")
        key = (gid, name, role)
        if key in seen:
            errs.append(f"{lab}: (gid, name, role) 중복 {key}")
        seen.add(key)

    counts = meta.get("counts") or {}
    if "groups" in counts and counts["groups"] != len(groups):
        errs.append(f"{label}: meta.counts.groups {counts['groups']} != 실측 {len(groups)}")
    if "memberships" in counts and counts["memberships"] != len(mem):
        errs.append(f"{label}: meta.counts.memberships {counts['memberships']} != 실측 {len(mem)}")
    return len(groups) + len(mem)


def check_seminar_lobby(obj, errs, label):
    sem = obj.get("seminars")
    con = obj.get("contacts")
    if not isinstance(sem, list) or not isinstance(con, list):
        errs.append(f"{label}: seminars/contacts 배열 필요")
        return 0
    meta = obj.get("meta") or {}
    if not (meta.get("generated") or meta.get("checked_date")):
        errs.append(f"{label}: meta.generated/checked_date 필요")
    for i, s in enumerate(sem):
        lab = f"{label}: seminars[{i}]"
        if not str(s.get("t") or "").strip():
            errs.append(f"{lab}: t(제목) 빈칸")
        if not is_date(s.get("d", "")):
            errs.append(f"{lab}: d(개최일) 오류/빈칸 {s.get('d')!r}")
        if not is_url(s.get("u")):
            errs.append(f"{lab}: u(출처 URL) 오류/빈칸 {str(s.get('u'))[:60]!r}")
    for i, c in enumerate(con):
        lab = f"{label}: contacts[{i}]"
        if not str(c.get("lm") or "").strip() or not str(c.get("org") or "").strip():
            errs.append(f"{lab}: lm/org 빈칸")
        if not is_date(c.get("d", "")):
            errs.append(f"{lab}: d 오류/빈칸 {c.get('d')!r}")
        if not is_url(c.get("u")):
            errs.append(f"{lab}: u 오류/빈칸 {str(c.get('u'))[:60]!r}")
    return len(sem) + len(con)


def check_org_news(obj, errs, label):
    rows = obj.get("rows")
    if not isinstance(rows, list):
        errs.append(f"{label}: rows 배열 필요")
        return 0
    for i, r in enumerate(rows):
        lab = f"{label}: rows[{i}]"
        if not isinstance(r, list) or len(r) != 9:
            errs.append(f"{lab}: 9칸 배열 아님 (len={len(r) if isinstance(r, list) else '?'})")
            continue
        if not str(r[0] or "").strip():
            errs.append(f"{lab}: 단체명 빈칸")
        if not is_date(str(r[4] or "")):
            errs.append(f"{lab}: 날짜 오류/빈칸 {r[4]!r}")
        if not is_url(str(r[5] or "")):
            errs.append(f"{lab}: URL 오류/빈칸 {str(r[5])[:60]!r}")
    st = obj.get("stats") or {}
    if "rows" in st and st["rows"] != len(rows):
        errs.append(f"{label}: stats.rows {st['rows']} != 실측 {len(rows)}")
    return len(rows)


def check_changes(obj, errs, label):
    ch = obj.get("changes")
    if not isinstance(ch, list):
        errs.append(f"{label}: changes 배열 필요")
        return 0
    if not is_date(obj.get("as_of", "")):
        errs.append(f"{label}: as_of YYYY-MM-DD 필요")
    for i, c in enumerate(ch):
        lab = f"{label}: changes[{i}]"
        if not is_url(c.get("source_url")):
            errs.append(f"{lab}: source_url 오류/빈칸")
        if not is_date(c.get("as_of", "")):
            errs.append(f"{lab}: as_of 오류/빈칸")
    return len(ch)


def check_generic_json(obj, errs, label):
    rows = obj.get("rows") or obj.get("items") or obj.get("records")
    if not isinstance(rows, list):
        errs.append(f"{label}: 알 수 없는 JSON 스키마 (groups/seminars/rows/changes 중 하나 필요)")
        return 0
    if not rows:
        return 0
    if isinstance(rows[0], dict):
        for i, r in enumerate(rows):
            row_url_date(r, errs, f"{label}: rows[{i}]")
    elif isinstance(rows[0], list):
        # 배열의 배열: 최소한 URL·날짜처럼 보이는 칸이 있어야 한다
        for i, r in enumerate(rows):
            cells = [str(x or "") for x in r]
            if not any(is_url(x) for x in cells):
                errs.append(f"{label}: rows[{i}] URL 칸 없음")
            if not any(is_date(x) for x in cells):
                errs.append(f"{label}: rows[{i}] 날짜 칸 없음")
    else:
        errs.append(f"{label}: rows 원소 형식 불명")
    return len(rows)


def check_json(path, errs):
    text = open(path, encoding="utf-8", errors="replace").read()
    label = os.path.basename(path)
    scan_text(text, errs, label)
    try:
        obj = json.loads(text)
    except Exception as e:
        errs.append(f"{label}: JSON 파싱 실패 — {e}")
        return 0
    if not isinstance(obj, dict):
        errs.append(f"{label}: 최상위가 객체가 아님")
        return 0
    if isinstance(obj.get("groups"), list) and isinstance(obj.get("memberships"), list):
        return check_lawmaker_groups(obj, errs, label)
    if isinstance(obj.get("seminars"), list) and isinstance(obj.get("contacts"), list):
        return check_seminar_lobby(obj, errs, label)
    if isinstance(obj.get("rows"), list) and obj["rows"] and isinstance(obj["rows"][0], list):
        return check_org_news(obj, errs, label)
    if isinstance(obj.get("changes"), list):
        return check_changes(obj, errs, label)
    return check_generic_json(obj, errs, label)


def check_csv(path, errs):
    label = os.path.basename(path)
    text = open(path, encoding="utf-8-sig", errors="replace").read()
    scan_text(text, errs, label)
    rows = list(csv.reader(text.splitlines()))
    if not rows:
        errs.append(f"{label}: CSV 빈 파일")
        return 0
    header = [h.strip() for h in rows[0]]
    idx = {h: i for i, h in enumerate(header)}
    body = rows[1:]
    n = 0
    if "group_id" in idx and "lawmaker_name" in idx and "role" in idx:
        # group_memberships CSV
        need = ["group_id", "group_name", "lawmaker_name", "party_at_as_of", "role",
                "evidence_grade", "source_url", "as_of"]
        miss = [c for c in need if c not in idx]
        if miss:
            errs.append(f"{label}: memberships CSV 필수 컬럼 누락 {miss}")
        seen = set()
        for i, r in enumerate(body):
            lab = f"{label}[{i + 2}행]"
            if len(r) < len(header):
                r = r + [""] * (len(header) - len(r))
            gid = r[idx.get("group_id", 0)].strip()
            name = r[idx.get("lawmaker_name", 0)].strip()
            role = r[idx.get("role", 0)].strip()
            if not gid or not name:
                errs.append(f"{lab}: group_id/lawmaker_name 빈칸")
            if role not in ROLES:
                errs.append(f"{lab}: role enum 밖 {role!r}")
            eg = r[idx.get("evidence_grade", 0)].strip()
            if eg not in GRADES:
                errs.append(f"{lab}: evidence_grade enum 밖 {eg!r}")
            pa = r[idx.get("party_at_as_of", 0)].strip()
            if not pa or pa not in PARTIES:
                errs.append(f"{lab}: party_at_as_of 빈칸/표기 밖 {pa!r}")
            if not is_url(r[idx.get("source_url", 0)].strip()):
                errs.append(f"{lab}: source_url 오류/빈칸")
            if not is_date(r[idx.get("as_of", 0)].strip()):
                errs.append(f"{lab}: as_of 오류/빈칸")
            key = (gid, name, role)
            if key in seen:
                errs.append(f"{lab}: (group_id, lawmaker_name, role) 중복 {key}")
            seen.add(key)
            n += 1
    elif "group_id" in idx and "category" in idx:
        # groups_master CSV
        need = ["group_id", "group_name", "group_name_norm", "category", "source_url", "as_of"]
        miss = [c for c in need if c not in idx]
        if miss:
            errs.append(f"{label}: groups_master CSV 필수 컬럼 누락 {miss}")
        seen = set()
        for i, r in enumerate(body):
            lab = f"{label}[{i + 2}행]"
            if len(r) < len(header):
                r = r + [""] * (len(header) - len(r))
            gid = r[idx.get("group_id", 0)].strip()
            if not gid or gid in seen:
                errs.append(f"{lab}: group_id 빈칸/중복 {gid!r}")
            seen.add(gid)
            if r[idx.get("category", 0)].strip() not in CATEGORIES:
                errs.append(f"{lab}: category enum 밖 {r[idx.get('category', 0)]!r}")
            if not is_url(r[idx.get("source_url", 0)].strip()):
                errs.append(f"{lab}: source_url 오류/빈칸")
            if not is_date(r[idx.get("as_of", 0)].strip()):
                errs.append(f"{lab}: as_of 오류/빈칸")
            n += 1
    else:
        url_col = next((c for c in ("source_url", "url", "u", "link") if c in idx), None)
        date_col = next((c for c in ("as_of", "d", "date") if c in idx), None)
        if not url_col or not date_col:
            errs.append(f"{label}: source_url·as_of 컬럼 필요 (헤더 {header[:8]})")
            return 0
        for i, r in enumerate(body):
            lab = f"{label}[{i + 2}행]"
            if len(r) < len(header):
                r = r + [""] * (len(header) - len(r))
            if not is_url(r[idx[url_col]].strip()):
                errs.append(f"{lab}: {url_col} 오류/빈칸 {r[idx[url_col]][:60]!r}")
            if not is_date(r[idx[date_col]].strip()):
                errs.append(f"{lab}: {date_col} 오류/빈칸 {r[idx[date_col]]!r}")
            n += 1
    return n


def iter_targets(paths):
    for p in paths:
        if os.path.isdir(p):
            for root, _dirs, names in os.walk(p):
                for name in sorted(names):
                    if name.lower().endswith((".json", ".csv")) and name != "package.json":
                        yield os.path.join(root, name)
        elif os.path.isfile(p):
            yield p
        else:
            yield None


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 1
    errs = []
    summary = []
    for path in iter_targets(argv[1:]):
        if path is None:
            errs.append("경로 없음")
            continue
        label = os.path.relpath(path)
        before = len(errs)
        try:
            if path.lower().endswith(".json"):
                n = check_json(path, errs)
            elif path.lower().endswith(".csv"):
                n = check_csv(path, errs)
            else:
                errs.append(f"{label}: .json/.csv 아님")
                continue
        except Exception as e:  # noqa: BLE001
            errs.append(f"{label}: 예외 {type(e).__name__}: {e}")
            continue
        ok = len(errs) == before
        summary.append(f"{'OK  ' if ok else 'FAIL'} {label} ({n} rows)")

    for line in summary:
        print(line)
    if errs:
        print(f"\nFAIL — 문제 {len(errs)}건")
        for e in errs[:60]:
            print("  -", e)
        if len(errs) > 60:
            print(f"  … 외 {len(errs) - 60}건")
        return 1
    print("\nPASS — data-incoming 검증 통과")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
