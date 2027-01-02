#!/usr/bin/env python3
"""판세 meta 재생성 파이프라인 (2027-01-01 21:54 병목 루프, 피클 21:07 판단 ③).

meta.counts의 단체 관련 값을 상수 없이 원본에서 다시 계산하고, 어긋나면
아무것도 쓰지 않고 exit 1 한다(fail-closed). website 커밋은 이 스크립트
통과·배포 뒤에만 한다.

3중 대조:
  1) orgs.json 행 계산 == orgs.json stats (total/withWebsite/verifDone)
  2) census-progress orgsTotal == orgs.json 행수, websiteHeld == ledger
     website 합계(ledger를 준 경우) — 장부 기준과 행 기준은 분리 유지
  3) social totals(posts/edges/collecting) == social 행·채널 상태 계산
재생성 대상: counts.orgs / orgsWithWebsite / orgsVerifDone /
censusWebsiteHeld, orgsCountsDefinitionNote, orgsWithWebsiteNote.
나머지 counts(2026-12-25 스냅샷)는 손대지 않는다.

사용:
  python3 regen_meta.py --orgs orgs.json --meta meta.json \
      --census census-progress.json --social social.json \
      --ledger ledger.csv [--stamp "2027-01-01 21:54 KST"] \
      [--out meta-new.json] [--check]
--check면 쓰지 않고 대조만 한다. 실패 시 FAIL 목록 출력 후 exit 1.
"""
import argparse, collections, csv, datetime, json, pathlib, sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--orgs", required=True)
    ap.add_argument("--meta", required=True)
    ap.add_argument("--census", required=True)
    ap.add_argument("--social", required=True)
    ap.add_argument("--ledger", required=True)  # 22:08 안코 지적: 미지정 시 census websiteHeld 독립 검증 불가라 필수
    ap.add_argument("--dupes", required=True)  # 2027-01-02 10:15 안코 판단 ③: dup-candidates-95.csv status에서 잔여 C/D 계산
    ap.add_argument("--stamp", default="")
    ap.add_argument("--out")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()

    orgs = json.load(open(a.orgs, encoding="utf-8"))
    meta = json.load(open(a.meta, encoding="utf-8"))
    census = json.load(open(a.census, encoding="utf-8"))
    social = json.load(open(a.social, encoding="utf-8"))
    rows = orgs["orgs"]
    stats = orgs.get("stats") or {}

    # --- 원본에서 계산 (상수 박지 않음) ---
    n_orgs = len(rows)
    row_web = sum(1 for r in rows if str(r.get("website") or "").strip())
    verif = collections.Counter(r.get("verif") for r in rows)
    verif_done = verif.get("검증 완료", 0)
    census_held = census["websiteHeld"]
    diff = census_held - row_web
    collecting = sum(1 for c in social["channels"]
                     if str(c.get("status", "")).startswith("collecting"))

    fails = []
    fail_detail = []
    def chk(name, x, y):
        ok = x == y
        print(f"{'OK ' if ok else 'FAIL'} {name}: {x} vs {y}")
        if not ok:
            fails.append(name)
            fail_detail.append(f"{name}: {x} vs {y}")

    # 1) orgs 행 vs stats
    chk("orgs stats.total == 행수", stats.get("total"), n_orgs)
    chk("orgs stats.withWebsite == 행 website 합계", stats.get("withWebsite"), row_web)
    chk("orgs stats.verifDone == 행 검증 완료", stats.get("verifDone"), verif_done)
    # 2) census / ledger vs 행
    chk("census orgsTotal == 행수", census["orgsTotal"], n_orgs)
    chk("census status 합 == 행수", sum(census["status"].values()), n_orgs)
    ledger_only = None
    if True:
        led = list(csv.DictReader(open(a.ledger, encoding="utf-8-sig")))
        chk("ledger 행수 == 행수", len(led), n_orgs)
        led_web = sum(1 for r in led if r["website"].strip())
        chk("census websiteHeld == ledger website 합계", census_held, led_web)
        by_rank = {r["rank"]: r for r in rows}
        ledger_only = [r for r in led if r["website"].strip()
                       and not str(by_rank[int(r["rank"])].get("website") or "").strip()]
        chk("차이(censusHeld-rowWeb) == ledger 전용 website 행수", diff, len(ledger_only))
    if diff < 0:
        fails.append("차이 음수: 행 website가 장부보다 많음")
        fail_detail.append(f"차이 음수: {diff}")
        print(f"FAIL 차이 음수: {diff}")
    # 2b) meta vs census (2027-01-02 09:09 안코 판단 ②: 스웜 census 덮어쓰기 가드)
    # --check(라이브 파일 대조)에서는 meta.counts가 census와 같아야 한다.
    # 쓰기 모드에서는 meta가 재생성 대상이라 옛 meta와 새 census가 legit하게
    # 다를 수 있어(병합 커밋) 검사하지 않는다.
    if a.check:
        chk("meta.counts.censusWebsiteHeld == census websiteHeld",
            (meta.get("counts") or {}).get("censusWebsiteHeld"), census_held)
        chk("meta.counts.orgs == census orgsTotal",
            (meta.get("counts") or {}).get("orgs"), census["orgsTotal"])
    # 2c) 중복 후보표: status 3값만 읽고(check_note는 운영 메모, 검증 제외),
    # 잔여 C/D는 pending에서 계산한다. 표 불일치 시 fail-closed.
    dup_rows = list(csv.DictReader(open(a.dupes, encoding="utf-8-sig")))
    dup_status = collections.Counter(r.get("status") for r in dup_rows)
    dup_grade = collections.Counter(r.get("grade") for r in dup_rows)
    chk("dupes 행수 == 95", len(dup_rows), 95)
    # 2027-01-02 11:10 안코 제안 ①: 빈 status 행이 set 검사에서 빠져 조용히
    # pending에서 누락되던 구멍 — 행별 값 검사를 따로 둔다.
    chk("dupes 행별 status 유효(빈값 포함 위반 행수)",
        sum(1 for r in dup_rows if r.get("status") not in ("pending", "merged", "rejected")), 0)
    chk("dupes 행별 grade 유효(빈값 포함 위반 행수)",
        sum(1 for r in dup_rows if r.get("grade") not in ("A", "B", "C", "D")), 0)
    chk("dupes status 값 집합", sorted(k for k in dup_status if k),
        sorted(["merged", "pending"] if not dup_status.get("rejected")
               else ["merged", "pending", "rejected"]))
    chk("dupes grade 값 집합", sorted(k for k in dup_grade if k), ["A", "B", "C", "D"])
    # CSV↔orgs 교차검사: pending/rejected는 양쪽 rank 존재, merged는 rank_b 부재.
    org_ranks = {r["rank"] for r in rows}
    def dup_cross_bad(r):
        a, b = int(r["rank_a"]), int(r["rank_b"])
        if r.get("status") == "merged":
            return a not in org_ranks or b in org_ranks
        return a not in org_ranks or b not in org_ranks
    chk("dupes CSV↔orgs 교차검사 위반 행수",
        sum(1 for r in dup_rows if dup_cross_bad(r)), 0)
    dup_c_pending = sum(1 for r in dup_rows
                        if r.get("grade") == "C" and r.get("status") == "pending")
    dup_d_pending = sum(1 for r in dup_rows
                        if r.get("grade") == "D" and r.get("status") == "pending")
    print(f"INFO dupes merged={dup_status.get('merged', 0)} "
          f"C pending={dup_c_pending} D pending={dup_d_pending}")
    # 2027-01-02 11:10 안코 제안 ②: --check에서 커밋된 meta 노트의 잔여
    # C/D 숫자가 CSV 계산값과 같은지 본다(CSV만 바꾸고 regen 안 하면 FAIL).
    if a.check:
        chk("meta 노트 잔여 C/D == dupes pending 계산값",
            f"C {dup_c_pending}쌍·D {dup_d_pending}쌍" in (meta.get("orgsWithWebsiteNote") or ""),
            True)
    # 3) social totals vs 행·채널
    chk("social totals.posts == posts 행수", social["totals"]["posts"], len(social["posts"]))
    chk("social totals.edges == edges 행수", social["totals"]["edges"], len(social["edges"]))
    chk("social totals.collecting == 채널 상태 계산", social["totals"]["collecting"], collecting)
    chk("social totals.channels == 채널 수", social["totals"]["channels"], len(social["channels"]))

    if fails:
        print("RESULT FAIL (쓰지 않음):", ",".join(fails))
        # 22:08·22:48 안코 합의: 실패 1줄을 스크립트 옆 regen-meta-fail.log에 append
        # (Pages 공개 루트라 커밋·배포에는 넣지 않음, untracked 유지)
        ts = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).isoformat(timespec="seconds")
        log = pathlib.Path(__file__).resolve().parent / "regen-meta-fail.log"
        with open(log, "a", encoding="utf-8") as f:
            f.write(f"{ts} FAIL {'; '.join(fail_detail)}\n")
        return 1

    stamp = (a.stamp + " ") if a.stamp else ""
    done = census["status"].get("완료", 0)
    pct = f"{done / n_orgs * 100:.3f}" if n_orgs else "0"
    only_dist = ""
    if ledger_only is not None:
        dist = collections.Counter(r["census_status"] for r in ledger_only)
        only_dist = " (" + "·".join(f"{k} {v}" for k, v in dist.most_common()) + ")"

    counts = meta.setdefault("counts", {})
    counts["orgs"] = n_orgs
    counts["orgsWithWebsite"] = row_web
    counts["orgsVerifDone"] = verif_done
    counts["censusWebsiteHeld"] = census_held
    meta["orgsCountsDefinitionNote"] = (
        f"{stamp}meta 재생성(panse/scripts/regen_meta.py, fail-closed 3중 대조 통과): "
        f"orgs.json {n_orgs:,}행, verif 검증 완료 {verif_done}·부분 검증 {verif.get('부분 검증', 0):,}·"
        f"등록부 {verif.get('등록부', 0):,}. 전수 장부 완료 {done}곳({pct}%)과는 정의가 다름. "
        f"orgsWithWebsite {row_web:,}(행 기준) vs censusWebsiteHeld {census_held:,}(장부 기준) "
        f"차이 {diff}곳은 장부 전용 website 보유분이며 상세는 orgsWithWebsiteNote.")
    meta["orgsWithWebsiteNote"] = (
        f"{stamp}meta 재생성: censusWebsiteHeld {census_held:,}는 전수 장부 website 보유 합계, "
        f"orgsWithWebsite {row_web:,}는 orgs.json 행 website 합계이며, 차이는 장부에만 website가 있고 "
        f"orgs.json 행은 빈칸인 {diff}곳{only_dist}이다. 장부 주소가 전부 공식 홈페이지로 검증된 것은 "
        f"아니다(예: rank8609 꿈드래장애인협회 장부 주소는 동명 쇼핑몰로 분리 확인). 그래서 일괄 채우지 "
        f"않고, 호스트당 대표 1페이지 직접 GET 제목/본문 대조를 통과한 곳만 website를 반영한다"
        f"(검색 색인 제목은 스크리닝 전용, 커밋 근거 아님). "
        f"중복 후보 95쌍 중 {dup_status.get('merged', 0)}쌍 병합 완료"
        f"(panse/data/dup-candidates-95.csv status=merged 계산값, 현재 분모 {n_orgs:,}), "
        f"잔여 중복 후보 C {dup_c_pending}쌍·D {dup_d_pending}쌍"
        f"(status=pending 계산값)은 호스트 GET·등록부 대조 뒤 병합한다. "
        f"orgnet-index는 2027-01-02 21:54 일괄 재생성(totalOrgs 13,226) 이후 병합분만큼 분모와 "
        f"차이 날 수 있으며, 병합마다 재생성하지 않고 다음 일괄 재생성 때 맞춘다.")
    meta["orgsDenominatorNote"] = (
        f"{stamp}meta 재생성: counts.orgs는 단체 분모 {n_orgs:,}"
        f"(orgs.json 행수=census orgsTotal 대조 통과). "
        f"meta 나머지 counts는 2026-12-25 스냅샷 값 그대로이며 같은 시점으로 읽으면 안 됨.")
    meta["metaRegenNote"] = (
        f"{stamp}panse/scripts/regen_meta.py 실행: counts.orgs/orgsWithWebsite/orgsVerifDone/"
        f"censusWebsiteHeld와 두 노트를 orgs.json 행·census·social에서 재계산, 3중 대조 전부 통과. "
        f"나머지 counts는 2026-12-25 스냅샷 값 그대로이며 같은 시점으로 읽으면 안 됨. "
        f"snapshotLabel({meta.get('snapshotLabel')})도 그 스냅샷 기준이다.")

    # 재생성 후 자기검증: 노트 숫자가 계산값과 같고 옛 상수가 남지 않았는지
    for name, val in [("orgsWithWebsite", row_web), ("censusWebsiteHeld", census_held)]:
        assert counts[name] == val, name
    assert f"{row_web:,}" in meta["orgsCountsDefinitionNote"]
    assert f"차이 {diff}곳" in meta["orgsCountsDefinitionNote"]
    assert f"C {dup_c_pending}쌍·D {dup_d_pending}쌍" in meta["orgsWithWebsiteNote"]
    print(f"REGEN orgs={n_orgs} withWebsite={row_web} censusHeld={census_held} "
          f"diff={diff} verifDone={verif_done} collecting={collecting}")

    if a.check:
        print("RESULT ALL PASS (check, 쓰지 않음)")
        return 0
    out = a.out or a.meta
    with open(out, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("WROTE", out)
    print("RESULT ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
