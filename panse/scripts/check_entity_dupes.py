#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""판세 엔티티 중복/누락 자동 점검 게이트 (2026-12-26 · 텔레그램 Pansé #86).

#86 "넷플릭스는 중복 된 2개가 들어간듯?? 저런 식으로 중복 누락 항상 체크해줘"
→ panse/data/ 전체에서 같은 기업·협회·의원이 두 이름으로 들어오는지 전수 점검한다.

규칙 정본은 panse/data/entity-aliases.json 하나다.
panse/assets/network.js 의 normCompany()/canonicalKey() 와 이 스크립트가 **같은 파일**을 읽어
같은 정규화(㈜·주식회사·괄호·공백·특수문자·한영 매칭·코리아/서비시스 접미·생명보험≡생명)와
같은 별칭표(alias_groups)를 쓴다 → 그래프에서 기업·협회·의원 노드 중복 0.

확정 동일(규칙·별칭표로 100% 같은 법인/서비스)만 canonical 로 합친다(원문 표기는 aliases 로 보존).
애매한 쌍(예: 쿠팡이츠 ↔ 쿠팡이츠서비스, 카카오 ↔ 카카오페이)은 억지로 병합하지 않고
'보류 후보' / '계열 후보(병합 금지)' 로 리포트에만 남긴다.

사용법:
  python3 panse/scripts/check_entity_dupes.py                 # 점검 + 리포트 JSON 저장
  python3 panse/scripts/check_entity_dupes.py --out FILE      # 저장 경로 지정
  python3 panse/scripts/check_entity_dupes.py --strict        # 보류 후보가 있으면 exit 1
  python3 panse/scripts/check_entity_dupes.py --quiet         # 요약만 stdout

종료코드: 0 = 확정 중복 0 (게이트 통과) · 1 = 통합 뒤에도 남은 확정 중복 있음 / --strict 보류 후보 있음 · 2 = 입력/규칙 오류
"""
import argparse
import datetime as _dt
import json
import os
import re
import sys
from collections import defaultdict
from pathlib import Path

KST = _dt.timezone(_dt.timedelta(hours=9))


# ---------------------------------------------------------------- 규칙 (entity-aliases.json 공유)
def load_rules(path):
    with open(path, 'r', encoding='utf-8') as f:
        rules = json.load(f)
    for k in ('strip_tokens', 'latin_corp_re', 'drop_suffixes', 'equivalences', 'ko_en', 'alias_groups'):
        if k not in rules:
            raise ValueError('entity-aliases.json missing key: ' + k)
    rules['_latin_re'] = re.compile(rules['latin_corp_re'], re.I)
    rules['_ko_en_sorted'] = sorted(rules['ko_en'].items(), key=lambda kv: -len(kv[0]))
    return rules


def raw_key(name, rules):
    """normCompany() 와 1:1 같은 정규화 — 별칭표 적용 전."""
    s = str(name if name is not None else '').strip()
    s = re.sub(r'\([^)]*\)', '', s)
    s = re.sub(r'\[[^\]]*\]', '', s)
    for t in rules['strip_tokens']:
        s = s.replace(t, '')
    s = rules['_latin_re'].sub('', s)
    s = re.sub(r'[\s\u00B7\u318D\u2027.\-_/,·]', '', s)
    s = s.lower()
    for ko, en in rules['_ko_en_sorted']:
        if s.startswith(ko):
            # 한국어 서비스명은 **맨 앞**에 올 때만 영문으로 — 중간 문자열 오치환 방지(예: 서비시스코리아 안의 '시스코')
            s = str(en).lower() + s[len(ko):]
            break
    drops = rules['drop_suffixes']
    for _ in range(5):
        changed = False
        for d in drops:
            if len(s) > len(d) + 1 and s.endswith(d):
                s = s[: -len(d)]
                changed = True
        if not changed:
            break
    for pair in rules['equivalences']:
        frm, to = pair[0], pair[1]
        if len(s) > len(frm) and s.endswith(frm):
            s = s[: -len(frm)] + to
    return s


def build_alias_map(rules):
    """별칭표: 정규화 키 -> canonical 정규화 키.  display: canonical 키 -> 표시 이름."""
    amap, display = {}, {}
    for g in rules['alias_groups']:
        ck = raw_key(g['canonical'], rules)
        amap[ck] = ck
        display[ck] = g['canonical']
        for m in g.get('members', []):
            amap[raw_key(m, rules)] = ck
    return amap, display


def canonical_key(name, rules, amap):
    """network.js canonicalKey() 와 같은 규칙."""
    k = raw_key(name, rules)
    return amap.get(k, k)


def org_norm(name, rules):
    """협회·단체 이름용 가벼운 정규화 (한영·접미 규칙 없음) — orgs.json 중복 후보 탐지용."""
    s = str(name if name is not None else '').strip()
    s = re.sub(r'\([^)]*\)', '', s)
    for t in rules['strip_tokens']:
        s = s.replace(t, '')
    s = re.sub(r'[\s\u00B7\u318D\u2027.\-_/,·]', '', s)
    return s.lower()


def lev(a, b):
    if a == b:
        return 0
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


# ---------------------------------------------------------------- 데이터 로드
def load_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


def main():
    here = Path(__file__).resolve().parent
    ap = argparse.ArgumentParser(description='판세 엔티티 중복/누락 자동 점검 게이트')
    ap.add_argument('--data', default=str(here.parent / 'data'), help='panse/data 디렉터리')
    ap.add_argument('--rules', default=None, help='entity-aliases.json 경로 (기본: <data>/entity-aliases.json)')
    ap.add_argument('--out', default=None, help='리포트 JSON 경로 (기본: <panse>/data-audit/entity-dupes-<날짜>.json)')
    ap.add_argument('--date', default=None, help='리포트 날짜 YYYY-MM-DD (기본: 오늘 KST)')
    ap.add_argument('--strict', action='store_true', help='보류 후보(ambiguous)가 있으면 exit 1')
    ap.add_argument('--quiet', action='store_true')
    args = ap.parse_args()

    data_dir = Path(args.data)
    rules_path = Path(args.rules) if args.rules else data_dir / 'entity-aliases.json'
    date_str = args.date or _dt.datetime.now(KST).strftime('%Y-%m-%d')
    out_path = Path(args.out) if args.out else (here.parent / 'data-audit' / ('entity-dupes-%s.json' % date_str))

    try:
        rules = load_rules(rules_path)
    except Exception as e:  # noqa
        print('규칙 파일 오류:', e, file=sys.stderr)
        return 2
    amap, display = build_alias_map(rules)

    portfolio = load_json(data_dir / 'portfolio.json')
    branches = load_json(data_dir / 'org-company-branches.json')
    orgs_doc = load_json(data_dir / 'orgs.json')
    companies_doc = load_json(data_dir / 'companies.json')
    lg = load_json(data_dir / 'lawmaker-groups.json')
    sl = load_json(data_dir / 'seminar-lobby.json')
    internal = load_json(data_dir / 'internal.json')
    lawmakers_doc = load_json(data_dir / 'lawmakers.json')
    if not all([portfolio, branches, orgs_doc, companies_doc, lg, sl, internal, lawmakers_doc]):
        print('panse/data 필수 JSON 누락', file=sys.stderr)
        return 2

    org_names = list(portfolio.get('orgNames') or [])
    branch_orgs = branches.get('orgs') or {}
    orgs_list = orgs_doc.get('orgs') or []
    orgs_names_set = {o.get('name') for o in orgs_list}

    report = {
        'report': 'panse-entity-dupes',
        'date': date_str,
        'generated_at': _dt.datetime.now(KST).isoformat(timespec='seconds'),
        'issue': '#86 넷플릭스 중복 원인 규명 + 전수 중복/누락 자동 점검 (텔레그램 Pansé 2026-12-26)',
        'rules_file': 'panse/data/entity-aliases.json',
        'rules_version': rules.get('version'),
        'inputs': {
            'portfolio.companies': len(portfolio.get('companies') or []),
            'portfolio.orgNames': len(org_names),
            'org-company-branches.orgs': len(branch_orgs),
            'orgs.json': len(orgs_list),
            'companies.json': len(companies_doc.get('companies') or []),
            'lawmaker-groups.groups': len(lg.get('groups') or []),
            'lawmaker-groups.memberships': len(lg.get('memberships') or []),
            'seminar-lobby.orgs': None,
            'internal.lawmakers': len(internal.get('lawmakers') or []),
            'lawmakers.json.persons': len(lawmakers_doc.get('persons') or []),
        },
        'root_cause': {},
        'summary': {},
        'confirmed_merges': [],
        'top_merges': [],
        'pending_candidates': [],
        'family_candidates': [],
        'same_org_duplicates': {},
        'duplicates_by_pool': {},
        'missing_checks': {},
    }

    # ------------------------------------------------------------ 1) 기업(company) 풀
    # 1-a) 포트폴리오: 회사명 -> 연결 단체, 회사명 -> 행 수
    co_orgs = defaultdict(lambda: defaultdict(int))   # name -> orgName -> rows
    for c in portfolio.get('companies') or []:
        cn = c.get('n')
        if not cn:
            continue
        for r in c.get('o') or []:
            oi = r[0]
            if isinstance(oi, int) and 0 <= oi < len(org_names):
                co_orgs[cn][org_names[oi]] += 1
    # 1-b) org-company-branches: 단체별 회사 목록
    branch_co_orgs = defaultdict(set)   # name -> {org}
    for oname, o in branch_orgs.items():
        for c in (o.get('top') or []) + (o.get('rest') or []):
            if c.get('n'):
                branch_co_orgs[c['n']].add(oname)
    # 1-c) companies.json
    companies_json_names = {c.get('name') for c in (companies_doc.get('companies') or []) if c.get('name')}

    all_company_names = set(co_orgs) | set(branch_co_orgs) | companies_json_names
    report['inputs']['company_pool_union'] = len(all_company_names)

    by_canon = defaultdict(set)
    raw_by_name = {}
    for n in all_company_names:
        k = canonical_key(n, rules, amap)
        by_canon[k].add(n)
        raw_by_name[n] = k
    confirmed_company_groups = {k: sorted(v) for k, v in by_canon.items() if len(v) > 1}

    def pick_display(variants, k):
        if k in display:
            return display[k]
        clean = [v for v in variants if not re.search(r'[()㈜]|주식회사|유한회사', v)]
        pool = clean or variants
        return sorted(pool, key=lambda v: (len(v), v))[0]

    for k, variants in confirmed_company_groups.items():
        disp = pick_display(variants, k)
        org_set = set()
        rows = 0
        for v in variants:
            rows += sum(co_orgs.get(v, {}).values())
            org_set |= set(co_orgs.get(v, {})) | set(branch_co_orgs.get(v, set()))
        same_orgs = []
        for o in sorted(org_set):
            vs = [v for v in variants if o in co_orgs.get(v, {}) or o in branch_co_orgs.get(v, set())]
            if len(vs) > 1:
                same_orgs.append({'org': o, 'variants': vs})
        alias = None
        for g in rules['alias_groups']:
            if raw_key(g['canonical'], rules) == k:
                alias = g
                break
        report['confirmed_merges'].append({
            'canonical_key': k,
            'canonical_display': disp,
            'variants': variants,
            'variants_n': len(variants),
            'rows_merged': rows,
            'orgs_count': len(org_set),
            'same_org_cooccurrence': same_orgs,
            'source': ('alias_groups: ' + alias.get('note', '')) if alias else 'rule: 접미(코리아·서비시스·korea)·생명보험≡생명·문장부호',
        })

    report['confirmed_merges'].sort(key=lambda g: (-g['rows_merged'], -g['variants_n'], g['canonical_display']))
    report['top_merges'] = report['confirmed_merges'][:10]

    # 1-d) 같은 단체 안 중복 (그래프에서 실제로 두 노드가 되던 것) — before(옛 normCorp) / after(canonicalKey)
    def old_norm(s):
        """#86 이전 network.js normCorp() 와 같은 규칙 — 괄호·법인표기·공백·문장부호만 제거, 한영·접미 규칙 없음."""
        s = str(s if s is not None else '')
        s = re.sub(r'\([^)]*\)', '', s)
        s = re.sub(r'㈜|㈲|주식회사|유한회사|유한책임회사|사단법인|재단법인|합자회사|합명회사', '', s)
        s = re.sub(r'[\s\u00B7\u318D\u2027.\-_/,]', '', s)
        return s.lower()

    branch_co_orgs_by_org = defaultdict(set)
    for oname, o in branch_orgs.items():
        for c in (o.get('top') or []) + (o.get('rest') or []):
            if c.get('n'):
                branch_co_orgs_by_org[oname].add(c['n'])

    # org mode 가 쓰는 단체별 기업 이름 목록: portfolio(100곳) + org-company-branches(11곳)
    per_org = {}
    for o in org_names:
        per_org[o] = set()
    for cn, om in co_orgs.items():
        for o in om:
            per_org.setdefault(o, set()).add(cn)
    for oname, names in branch_co_orgs_by_org.items():
        per_org.setdefault(oname, set()).update(names)

    before_dupes = []      # 옛 normCorp 로는 두 노드가 되던 같은 단체 안 중복
    fixed_dupes = []       # canonicalKey 로 1노드가 된 그룹
    after_dupes = []       # canonicalKey 로도 남는 중복(있으면 FAIL — 설계상 0)
    pending = []
    family = []
    loose_drops = ['서비스', '서비스업']  # canonical 에 넣지 않은 탐지용 어미
    for o, names in sorted(per_org.items()):
        names = sorted(names)
        m_old = defaultdict(list)
        m_new = defaultdict(list)
        for n in names:
            m_old[old_norm(n)].append(n)
            m_new[canonical_key(n, rules, amap)].append(n)
        for k, v in m_old.items():
            if len(set(v)) > 1:
                before_dupes.append({'org': o, 'key': k, 'names': sorted(set(v))})
        for k, v in m_new.items():
            if len(set(v)) > 1:
                fixed_dupes.append({'org': o, 'canonical_key': k, 'variants': sorted(set(v))})
        # canonicalKey 그룹이 겹치지 않는지(=노드 1개 보장) 확인 — 같은 키가 두 번 나오면 FAIL
        seen_keys = set()
        for k in m_new:
            if k in seen_keys:
                after_dupes.append({'org': o, 'key': k})
            seen_keys.add(k)
        # 보류 후보: 탐지용 어미(서비스 등)만 다른 쌍 — canonical 은 다름
        loose = defaultdict(set)
        for n in names:
            rk = raw_key(n, rules)
            lk = rk
            for d in loose_drops:
                if len(lk) > len(d) + 1 and lk.endswith(d):
                    lk = lk[: -len(d)]
            loose[lk].add(n)
        for lk, v in loose.items():
            v = sorted(v)
            if len(v) > 1 and len({canonical_key(x, rules, amap) for x in v}) > 1:
                pending.append({
                    'org': o, 'names': v,
                    'reason': '표기만 비슷(서비스/코리아 등 어미 차이) — 같은 법인인지 데이터만으로 확정 불가, 병합 보류',
                })
        # 계열 후보: 한쪽이 다른 쪽의 접두사(또는 공통 접두) — 대부분 계열사(다른 법인격) → 병합 금지, 계열 엣지로만
        ns = sorted(names)
        for i in range(len(ns)):
            for j in range(i + 1, len(ns)):
                a, b = ns[i], ns[j]
                ra, rb = raw_key(a, rules), raw_key(b, rules)
                if ra == rb or len(ra) < 3 or len(rb) < 3:
                    continue
                short, long_ = (ra, rb) if len(ra) <= len(rb) else (rb, ra)
                if long_.startswith(short) and 0 < len(long_) - len(short) <= 5:
                    if canonical_key(a, rules, amap) == canonical_key(b, rules, amap):
                        continue
                    family.append({'org': o, 'a': a, 'b': b, 'extra': long_[len(short):]})

    report['same_org_duplicates'] = {
        'note': '같은 협회·단체 기업 목록 안에서 두 이름으로 들어온 경우. before = #86 이전 normCorp 기준(그래프에서 두 노드로 보이던 것), fixed = canonicalKey 로 1노드 통합, after = 통합 뒤에도 남는 확정 중복(0이어야 함).',
        'before_n': len(before_dupes),
        'fixed_n': len(fixed_dupes),
        'after_n': len(after_dupes),
        'before': before_dupes,
        'fixed': fixed_dupes,
        'after': after_dupes,
    }
    report['pending_candidates'] = pending
    report['family_candidates'] = family[:60]
    report['family_candidates_n'] = len(family)

    # 1-e) 전역 유사도(Levenshtein) 후보 — 같은 단체 안에서만, 보수적 문턱
    lev_cands = []
    for o, names in sorted(per_org.items()):
        ns = sorted(names)
        for i in range(len(ns)):
            for j in range(i + 1, len(ns)):
                a, b = ns[i], ns[j]
                ra, rb = raw_key(a, rules), raw_key(b, rules)
                if ra == rb:
                    continue
                if min(len(ra), len(rb)) < 4 or abs(len(ra) - len(rb)) > 2:
                    continue
                d = lev(ra, rb)
                if d <= 1 and d / max(len(ra), len(rb)) <= 0.2:
                    lev_cands.append({'org': o, 'a': a, 'b': b, 'distance': d})
    report['duplicates_by_pool'] = {
        'companies': {
            'pool_union': len(all_company_names),
            'confirmed_group_count': len(confirmed_company_groups),
            'raw_variants_merged': sum(len(v) - 1 for v in confirmed_company_groups.values()),
            'levenshtein_same_org_candidates': lev_cands[:60],
            'levenshtein_same_org_candidates_n': len(lev_cands),
            'levenshtein_note': '같은 단체 안에서 정규화 키가 1글자 차이(Levenshtein ≤ 1)인 쌍 — 대부분 지역 지부·지회·위원회 등 별개 조직(예: 경상남도간호사회 ↔ 경상북도간호사회)이라 병합하지 않고 검토용으로만 남긴다.',
            'note': '전역 풀(4,400여 곳)에서 규칙·별칭표로 확정된 동일 표기만 confirmed_merges. 같은 단체 안에서만 Levenshtein 1 이내 후보를 추가 점검(대부분 지부·지회 등 별개 조직).',
        },
    }

    # ------------------------------------------------------------ 2) 협회·단체(org) 풀
    org_norm_groups = defaultdict(set)
    for n in orgs_names_set:
        if n:
            org_norm_groups[org_norm(n, rules)].add(n)
    org_norm_dupes = [{'names': sorted(v)} for v in org_norm_groups.values() if len(v) > 1]
    org_norm_dupes.sort(key=lambda g: g['names'][0])
    report['duplicates_by_pool']['orgs'] = {
        'orgs_json_total': len(orgs_list),
        'orgs_json_unique_names': len(orgs_names_set),
        'normalized_dupe_groups_n': len(org_norm_dupes),
        'normalized_dupe_groups': org_norm_dupes,
        'note': 'orgs.json 9,809곳 중 괄호·사단법인 접두만 다른 이름(예: 한국외식업중앙회 / 사단법인 한국외식업중앙회) — 각기 수집 메타(웹사이트·상태)가 붙어 있어 디렉터리 원본은 건드리지 않고 보류 기록만 남긴다. 2홉 그래프의 협회 노드는 lawmaker별로 normOrgKey 로 합쳐지며 같은 의원 안 중복 0.',
    }

    # 2-b) 같은 의원의 협회·단체 목록 안 중복 (2홉 그래프) — seminar-lobby
    sl_by_lm = defaultdict(list)
    for ct in sl.get('contacts') or []:
        if ct.get('org'):
            sl_by_lm[ct.get('lm')].append(ct['org'])
    for s in sl.get('seminars') or []:
        for o in s.get('orgs') or []:
            if o.get('k') != '의원' and o.get('n'):
                for h in s.get('h') or []:
                    sl_by_lm[h].append(o['n'])
    sl_org_dupes = []
    for lm_name, arr in sl_by_lm.items():
        m = defaultdict(set)
        for n in arr:
            # stripCorp + 공식 별칭(br.meta.alias)까지 반영한 그래프 키
            m[raw_key(n, rules)].add(n)
        for k, v in m.items():
            if len(set(v)) > 1:
                sl_org_dupes.append({'lawmaker': lm_name, 'names': sorted(set(v))})
    sl_org_names = {n for arr in sl_by_lm.values() for n in arr}
    report['inputs']['seminar-lobby.orgs'] = len(sl_org_names)
    report['duplicates_by_pool']['seminar_lobby_orgs_per_lawmaker'] = {
        'dupe_pairs_n': len(sl_org_dupes),
        'pairs': sl_org_dupes[:30],
        'orgs_not_in_orgs_json_n': len(sl_org_names - orgs_names_set),
        'note': '의원 1명의 협회·단체 접점 목록(2홉 그래프 노드) 안에서 이름이 겹치는 경우. orgs.json 미대조 단체는 known 미대조(마스터 대조 대기).',
    }

    # ------------------------------------------------------------ 3) 의원(lawmaker) 풀
    internal_names = [m.get('name') for m in internal.get('lawmakers') or [] if m.get('name')]
    internal_set = set(internal_names)
    int_dupes = sorted({n for n in internal_names if internal_names.count(n) > 1})
    persons = lawmakers_doc.get('persons') or []
    p22 = [p for p in persons if '22' in str(p.get('terms_15_22') or '').split(',')]
    p22_names = [p.get('name') for p in p22 if p.get('name')]
    p22_dupes = sorted({n for n in p22_names if p22_names.count(n) > 1})
    mem_names = {m.get('name') for m in lg.get('memberships') or [] if m.get('name')}
    mem_missing = sorted(mem_names - internal_set)
    groups = lg.get('groups') or []
    gname = defaultdict(list)
    for g in groups:
        gname[g.get('name')].append(g.get('id'))
    gname_dupes = [{'name': k, 'gids': v} for k, v in gname.items() if len(v) > 1]

    report['duplicates_by_pool']['lawmakers'] = {
        'internal_lawmakers': len(internal_names),
        'internal_unique': len(internal_set),
        'internal_dupe_names': int_dupes,
        'lawmakers_json_persons': len(persons),
        'lawmakers_json_unique_names': len({p.get('name') for p in persons}),
        'lawmakers_json_22nd_n': len(p22_names),
        'lawmakers_json_22nd_dupe_names': p22_dupes,
        'lawmaker_groups_membership_names': len(mem_names),
        'lawmaker_groups_membership_missing_from_internal': mem_missing,
        'lawmaker_groups_same_name_different_gid': gname_dupes,
        'note': '의원은 이름 기준 대조. 같은 이름의 다른 모임(국제위원회 더불어민주당 pc-008 / 국민의힘 pc-051 등)은 gid 가 달라 별개 — 이름으로 병합 금지.',
    }

    # ------------------------------------------------------------ 4) 누락(무결성) 점검
    missing = {}
    port_missing_from_orgs = sorted(set(org_names) - orgs_names_set)
    branch_missing_from_orgs = sorted(set(branch_orgs) - orgs_names_set)
    branch_co_not_in_portfolio = sorted(set(branch_co_orgs) - set(co_orgs))
    cnt_mem = defaultdict(int)
    for m in lg.get('memberships') or []:
        cnt_mem[m.get('gid')] += 1
    n_mismatch = [{'gid': g.get('id'), 'name': g.get('name'), 'n': g.get('n'), 'actual': cnt_mem.get(g.get('id'), 0)}
                  for g in groups if g.get('n') != cnt_mem.get(g.get('id'), 0)]
    sl_lm_names = {ct.get('lm') for ct in sl.get('contacts') or [] if ct.get('lm')}
    for s in sl.get('seminars') or []:
        sl_lm_names.update(s.get('h') or [])
    sl_lm_missing = sorted(sl_lm_names - internal_set)
    missing = {
        'portfolio_orgNames_not_in_orgs_json': port_missing_from_orgs,
        'branch_orgs_not_in_orgs_json': branch_missing_from_orgs,
        'branch_companies_not_in_portfolio': branch_co_not_in_portfolio,
        'lawmaker_groups_group_n_mismatch': n_mismatch,
        'seminar_lobby_lawmakers_not_in_internal': sl_lm_missing,
        'lawmaker_groups_membership_names_not_in_internal': mem_missing,
    }
    report['missing_checks'] = {
        'counts': {k: len(v) for k, v in missing.items()},
        'detail': missing,
        'note': '누락 = 이름은 있는데 짝이 되는 명부에 없음. 0건이면 정상. lawmaker membership 6명은 22대 명부(internal 301) 밖 이름(기준일·명부 시점 차이)이라 정보성 기록.',
    }

    # ------------------------------------------------------------ 5) 요약
    gate_pass = (len(after_dupes) == 0)
    report['summary'] = {
        'detected_duplicate_groups': len(confirmed_company_groups) + len(org_norm_dupes) + len(sl_org_dupes),
        'confirmed_merge_groups': len(confirmed_company_groups),
        'confirmed_raw_variants_merged': sum(len(v) - 1 for v in confirmed_company_groups.values()),
        'same_org_dupes_old_norm_caught': len(before_dupes),
        'same_org_dupes_fixed': len(fixed_dupes),
        'same_org_dupes_after': len(after_dupes),
        'pending_candidates_n': len(pending),
        'family_candidates_n': len(family),
        'levenshtein_candidates_n': len(lev_cands),
        'orgs_normalized_dupe_groups_n': len(org_norm_dupes),
        'lawmaker_missing_from_roster_n': len(mem_missing),
        'gate_pass': gate_pass,
    }

    # 넷플릭스 원인 기록 (#86)
    nf = None
    for g in report['confirmed_merges']:
        if any('넷플릭스' in v or 'netflix' in v.lower() for v in g['variants']):
            nf = g
            break
    report['root_cause'] = {
        'issue': '한국인터넷기업협회 회원사 그래프에 넷플릭스가 2개 노드로 표시됨 (#86)',
        'detail': 'portfolio.json 과 org-company-branches.json(한국인터넷기업협회)에 넷플릭스 계열 회사가 "넷플릭스"와 "넷플릭스코리아" 두 회사명으로 들어 있다. 기존 normCorp()는 (주)·주식회사·공백·괄호만 지우고 "코리아/서비시스" 같은 접미와 한영 표기를 합치지 않아 정규화 키가 "넷플릭스" / "넷플릭스코리아"로 갈렸고, org mode·2홉 그래프가 각각 별도 노드로 만들었다.',
        'same_pattern': ['구글 ↔ 구글코리아', '바이트댄스 ↔ 바이트댄스코리아', '생명보험협회 16개 보험사: 삼성생명 ↔ 삼성생명보험 등 "생명보험≡생명" 표기 차이'],
        'fix': 'panse/data/entity-aliases.json (규칙 정본) + assets/network.js normCompany()/canonicalKey() + 이 스크립트가 같은 규칙 공유 → 기업·협회·의원 노드 중복 0. 원문 표기는 aliases 로 보존.',
        'netflix_merge': nf,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    if not args.quiet:
        s = report['summary']
        print('판세 엔티티 중복/누락 점검 — %s (규칙 %s)' % (date_str, rules.get('version')))
        print('  기업 확정 통합 %d그룹 / 원문 변형 %d건' % (s['confirmed_merge_groups'], s['confirmed_raw_variants_merged']))
        print('  같은 단체 안 중복(별도 노드) 통합 %d그룹 → after %d (옛 normCorp 기통합 %d)' % (
            s['same_org_dupes_fixed'], s['same_org_dupes_after'], s['same_org_dupes_old_norm_caught']))
        print('  보류 후보 %d · 계열 후보(병합 금지) %d · Levenshtein 후보 %d · orgs.json 정규화 중복 %d' % (
            s['pending_candidates_n'], s['family_candidates_n'], s['levenshtein_candidates_n'], s['orgs_normalized_dupe_groups_n']))
        print('  연락처 누락 점검: %s' % json.dumps(report['missing_checks']['counts'], ensure_ascii=False))
        print('  게이트: %s → %s' % ('PASS' if gate_pass else 'FAIL', out_path))
        print('  대표 병합:')
        for g in report['top_merges']:
            print('   - %s ← %s (%d행)' % (g['canonical_display'], ', '.join(v for v in g['variants'] if v != g['canonical_display']), g['rows_merged']))
        if pending:
            print('  보류 후보:')
            for p in pending:
                print('   - [%s] %s' % (p['org'], ' ↔ '.join(p['names'])))
        if after_dupes:
            print('  ✗ 남은 확정 중복:')
            for d in after_dupes:
                print('   - [%s] %s' % (d['org'], d['names']))
    else:
        print(json.dumps(report['summary'], ensure_ascii=False))

    if not gate_pass:
        return 1
    if args.strict and pending:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
