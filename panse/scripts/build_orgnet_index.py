#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""판세 ORGNET 단체별 노드 보유 인덱스 생성 (2026-12-26 · 로컬 6종 통합).

`panse/assets/network.js` 의 `buildOrgModel()` 규칙을 그대로 복제해
단체 DB 9,809곳(orgs.json) 중 **네트워크 노드가 1개 이상 있는 단체**와
층별 노드 수(co·lm·iss·psn·hier·stmt·spon)를 `panse/data/orgnet-index.json` 으로 만든다.
단체 목록의 `네트워크 보유 N곳` 필터·배지가 이 파일을 읽는다(가벼운 정적 인덱스).

규칙(JS 와 1:1):
- 이름 대조 = 단체명 + org-company-branches.json meta.alias (양방향)
- 기업 co = portfolio.json · 같은 기업은 entity-aliases.json canonicalKey 로 병합
- 의원 lm = seminar-lobby.json contacts(단체 접점) + seminars.orgs(세미나 공동주최·주관)
- 쟁점 iss = org-issues.json 부모 쟁점(r[1]) 묶음 수
- 인물 psn = people.json 이름 기준(단체 안 동명이인 병합)
- 산하·연계 hier = org-hierarchy.json (회원사 co 노드와 canonicalKey 가 같으면 새 노드 0·병합 카운트만)
- 연대 stmt = statement-edges.json (같은 규칙)
- 후원·MOU spon = sponsor-edges.json (같은 규칙)
- 노드 총수 total = co+lm+iss+psn+hier(신규)+stmt(신규)+spon(신규)

사용:
  python3 panse/scripts/build_orgnet_index.py            # 인덱스 생성 + 요약 출력
  python3 panse/scripts/build_orgnet_index.py --check    # 생성 없이 대조만
"""
import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True  # 같은 폴더 check_entity_dupes import 시 __pycache__ 를 남기지 않는다
sys.path.insert(0, str(HERE))
import check_entity_dupes as ced  # noqa: E402  (같은 폴더 — 정규화 규칙 공유)


def load(path, default=None):
    if not path.exists():
        return default
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default=str(HERE.parent / 'data'))
    ap.add_argument('--out', default=str(HERE.parent / 'data' / 'orgnet-index.json'))
    ap.add_argument('--check', action='store_true', help='쓰지 않고 현재 인덱스와 대조만')
    ap.add_argument('--date', default='2026-12-26')
    args = ap.parse_args()

    data = Path(args.data)
    rules = ced.load_rules(data / 'entity-aliases.json')
    amap, _display = ced.build_alias_map(rules)

    orgs_doc = load(data / 'orgs.json', {})
    master = [o['name'] for o in (orgs_doc.get('orgs') or [])]
    br = load(data / 'org-company-branches.json', {})
    AL = (br.get('meta') or {}).get('alias') or {}
    alias_rev = {}
    for k, v in AL.items():
        alias_rev.setdefault(v, set()).add(k)

    portfolio = load(data / 'portfolio.json', {})
    org_names = portfolio.get('orgNames') or []
    companies = portfolio.get('companies') or []
    org_issues = load(data / 'org-issues.json', {})
    sl = load(data / 'seminar-lobby.json', {})
    people = load(data / 'people.json', {})
    hierarchy = load(data / 'org-hierarchy.json', {})
    stmt = load(data / 'statement-edges.json', {})
    sponsor = load(data / 'sponsor-edges.json', {})

    # ---- 색인 (JS buildOrgModel 와 같은 모양) ----
    rows_by_org = {}
    for r in (org_issues.get('rows') or []):
        rows_by_org.setdefault(r[0], set()).add(r[1])
    con_lm = {}
    for c in (sl.get('contacts') or []):
        con_lm.setdefault(c.get('org'), set()).add(c.get('lm'))
    sem_lm = {}
    for s in (sl.get('seminars') or []):
        hs = s.get('h') or []
        if not hs:
            continue
        for o in (s.get('orgs') or []):
            n = (o or {}).get('n')
            if n:
                sem_lm.setdefault(n, set()).update(hs)
    psn_names = {}
    for r in (people.get('people') or []):
        nm = str(r[1] or '').strip()
        if nm:
            psn_names.setdefault(r[0], set()).add(nm)
    hier_edges = hierarchy.get('edges') or []
    stmt_edges = stmt.get('edges') or []
    spon_edges = sponsor.get('edges') or []

    # 포트폴리오: orgName -> {canonicalKey: company}
    org_name_set = set(org_names)
    co_keys_by_orgname = {}
    for c in companies:
        key = ced.canonical_key(c.get('n'), rules, amap) or ced.org_norm(c.get('n'), rules) or c.get('n')
        for r in (c.get('o') or []):
            nm = org_names[r[0]]
            co_keys_by_orgname.setdefault(nm, set()).add(key)

    def name_set(name):
        s = {name}
        if name in AL:
            s.add(AL[name])
        s |= alias_rev.get(name, set())
        return s

    def org_key(other):
        return ced.canonical_key(other, rules, amap) or ced.org_norm(other, rules) or other

    items = {}
    for name in master:
        ns = name_set(name)
        # 1) 기업
        co_keys = set()
        for x in ns:
            if x in org_name_set:
                co_keys |= co_keys_by_orgname.get(x, set())
        n_co = len(co_keys)
        # 2) 의원
        lm = set()
        for x in ns:
            lm |= con_lm.get(x, set()) | sem_lm.get(x, set())
        n_lm = len(lm)
        # 3) 쟁점
        iss = set()
        for x in ns:
            iss |= rows_by_org.get(x, set())
        n_iss = len(iss)
        # 4) 인물
        psn = set()
        for x in ns:
            psn |= psn_names.get(x, set())
        n_psn = len(psn)

        # 5) 산하·연계
        hier_map = {}
        for e in hier_edges:
            pp = str(e.get('parent_org') or '').strip()
            cc = str(e.get('child_org') or '').strip()
            other = ''
            if pp and pp in ns and cc and cc not in ns:
                other = cc
            elif cc and cc in ns and pp and pp not in ns:
                other = pp
            if other:
                hier_map.setdefault(org_key(other), []).append(e)
        n_hier = sum(1 for k in hier_map if k not in co_keys)
        hier_merged = sum(len(v) for k, v in hier_map.items() if k in co_keys)

        # 6) 연대
        stmt_map = {}
        for e in stmt_edges:
            f = str(e.get('from_org') or '').strip()
            t = str(e.get('to_org') or '').strip()
            other = ''
            if f and f in ns and t and t not in ns:
                other = t
            elif t and t in ns and f and f not in ns:
                other = f
            if other:
                stmt_map.setdefault(org_key(other), []).append(e)
        n_stmt = sum(1 for k in stmt_map if k not in co_keys)
        stmt_merged = sum(len(v) for k, v in stmt_map.items() if k in co_keys)

        # 7) 후원·MOU
        spon_map = {}
        for e in spon_edges:
            if str(e.get('org') or '').strip() not in ns:
                continue
            cp = str(e.get('counterparty') or '').strip()
            if cp:
                spon_map.setdefault(org_key(cp), []).append(e)
        n_spon = sum(1 for k in spon_map if k not in co_keys)
        spon_merged = sum(len(v) for k, v in spon_map.items() if k in co_keys)

        total = n_co + n_lm + n_iss + n_psn + n_hier + n_stmt + n_spon
        if total > 0:
            it = {'co': n_co, 'lm': n_lm, 'iss': n_iss, 'psn': n_psn, 'hier': n_hier, 'stmt': n_stmt, 'spon': n_spon, 'total': total}
            if hier_merged or stmt_merged or spon_merged:
                it['merged'] = hier_merged + stmt_merged + spon_merged
            items[name] = it

    before = sum(1 for v in items.values() if (v['co'] + v['lm'] + v['iss']) > 0)
    covered = len(items)
    doc = {
        'generatedAt': args.date,
        'note': '판세 ORGNET 단체별 네트워크 노드 보유 인덱스 — panse/assets/network.js buildOrgModel() 규칙 복제(panse/scripts/build_orgnet_index.py). orgs.json %s곳 중 노드 >=1: %s곳(이전 co·lm·iss 기준 %s곳).' % (len(master), covered, before),
        'source': ['orgs.json', 'portfolio.json', 'org-issues.json', 'seminar-lobby.json', 'people.json', 'org-hierarchy.json', 'statement-edges.json', 'sponsor-edges.json', 'org-company-branches.json', 'entity-aliases.json'],
        'totalOrgs': len(master),
        'coveredBefore': before,
        'covered': covered,
        'layers': {'co': '기업(회원사·소속)', 'lm': '접점 의원', 'iss': '쟁점', 'psn': '인물(people.json)', 'hier': '산하·연계 단체(org-hierarchy.json)', 'stmt': '연대 단체(statement-edges.json)', 'spon': '기업·후원·MOU(sponsor-edges.json)'},
        'items': items,
    }

    out_path = Path(args.out)
    if args.check:
        cur = load(out_path)
        if cur is None:
            print('인덱스 없음:', out_path); return 1
        same = cur.get('items') == items
        print('인덱스 일치' if same else '인덱스 불일치', '| covered', covered, '| before', before)
        return 0 if same else 1
    out_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(json.dumps({'totalOrgs': len(master), 'coveredBefore': before, 'covered': covered, 'pct': round(covered / max(1, len(master)) * 100, 2), 'out': str(out_path)}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
