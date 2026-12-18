"""Build the public analysis from the frozen v1 catalogue, using only the standard library."""
import argparse
import csv
import json
import math
from datetime import date
from pathlib import Path
from statistics import mean, median

DATA = Path(__file__).resolve().parents[1] / "data"
YEARS = {"2015-18": 4, "2019-22": 4, "2023-24": 2, "2025-26": 2}
TYPES = {
    "crypto_exchange_wallet": "Crypto exchange or wallet hack",
    "crypto_defi_bridge": "DeFi or bridge exploit",
    "ransomware_disruption": "Ransomware or disruption",
    "supply_chain_wiper_esp": "Supply-chain attack",
    "data_breach": "Data breach or extortion",
    "bank_payment_heist": "Payment-system heist",
    "bec_insider_fraud": "Fraud or insider",
}
SOURCES = {
    "company_stated": "Company", "third_party_estimate": "Third party",
    "official_or_court_record": "Official or court record",
    "regulator_or_prosecutor_allegation": "Regulator or prosecutor",
    "mechanical_derivation": "Derived from filings", "unknown_provenance": "Unclear",
    "mixed": "Mixed",
}
ROLES = {
    "": "",
    "defensive_indirect_incorrect_patch_for_ai_discovered_bug":
        "A faulty patch addressed a bug found by AI.",
    "attacker_abused_internal_ai_tool_for_lateral_movement_and_trojanized_ai_tool_lure":
        "Attackers used a malicious AI tool as bait and misused an internal AI tool to move through the network.",
    "suspected_advanced_ai_assisted_evasion_and_fraud_execution":
        "AI may have helped attackers evade detection and carry out the fraud.",
}


def check(name, actual, expected):
    if actual != expected:
        raise AssertionError(f"{name}: got {actual}, expected {expected}")


def read(path):
    with path.open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    index = {r["cluster_id"]: r for r in rows}
    check(path.name + " unique keys", len(index), len(rows))
    return index


def invert(cdf, target):
    """Invert a decreasing count CDF in its probability or mean parameter."""
    lo, hi = 0., 1.
    while cdf(hi) > target:
        hi *= 2
    for _ in range(70):
        mid = (lo + hi) / 2
        if cdf(mid) > target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def ratio(a, years_a, b, years_b):
    # Conditional on the total, a is binomial. Convert Clopper-Pearson
    # endpoints from probabilities to odds and adjust for exposure.
    n = a + b

    def cdf(k, p):
        return sum(math.comb(n, i) * p**i * (1-p)**(n-i) for i in range(k+1))

    lower = invert(lambda p: cdf(a-1, p), .975)
    upper = invert(lambda p: cdf(a, p), .025)
    return [(a / years_a) / (b / years_b)] + [p / (1-p) * years_b / years_a for p in (lower, upper)]


def rate(count, years):
    def cdf(k, mu):
        return math.exp(-mu) * sum(mu**i / math.factorial(i) for i in range(k+1))

    low = invert(lambda mu: cdf(count-1, mu), .975) if count else 0
    high = invert(lambda mu: cdf(count, mu), .025)
    return dict(count=count, rate=count/years, ci=[low/years, high/years])


def start(value):
    return date.fromisoformat(value + {4: "-01-01", 7: "-01", 10: ""}[len(value)])


def public_events(source):
    final = read(source / "final/catalogue_final.csv")
    owners = read(source / "ref/ownership.csv")
    recovery = read(source / "ref/recovery_status.csv")
    mapping = read(source / "analysis_v1/Q1_drivers/work/enriched_mapping.csv")
    events = []
    stolen = returned = 0
    for key, row in read(source / "final/main_series.csv").items():
        if row["unit"] not in ("victim", "standalone"):
            continue
        detail, rec, info = final[key], recovery[key], mapping[key]
        provisional = row["period"] == "2025-26"
        check("provisional", row["provisional"], str(provisional))
        best = float(row["loss_best_2026usd"])
        check("event source URL", row["evidence_url"].startswith(("https://", "http://")), True)
        nominal = float(detail["loss_best_usd_nominal"])
        amount = float(rec["min_returned_usd_nominal"] or 0)
        if rec["recovery_status"] != "not_applicable":
            stolen += nominal
            returned += amount
        role = detail["ai_role"]
        if role.startswith("AI voice cloning"):
            role = "A cloned voice impersonated a lawyer to back up fake payment instructions."
        else:
            role = ROLES[role]
        event = start(row["event_date"])
        events.append(dict(
            name=row["canonical_name"], date=row["event_date"], year=event.year,
            period=row["period"], provisional=provisional, crypto=row["crypto"] == "True",
            type=TYPES[info["attack_type"]], region=info["region"], country=detail["country"],
            ownership=owners.get(key, {}).get("ownership", "unknown"), best=best,
            low=float(row["loss_low_2026usd"]) if row["loss_low_2026usd"] else None,
            high=float(row["loss_high_2026usd"]) if row["loss_high_2026usd"] else None,
            url=row["evidence_url"],
            source="Not yet reviewed" if provisional else SOURCES[row["attribution_class"]],
            lag_days=(start(row["first_date_event_month"])-event).days,
            ai=detail["ai_involvement"], ai_role=role, recovery=rec["recovery_status"],
            returned_2026usd=amount * best / nominal if amount else None))
    return events, 100 * returned / stolen


def period_summary(period, years, events):
    group = [e for e in events if e["period"] == period]
    other = [e for e in group if not e["crypto"]]
    thefts = [e for e in group if e["recovery"] != "not_applicable"]
    losses = [e["best"]/1e6 for e in group]
    us = sum(e["country"] == "US" for e in other)
    return dict(period=period, years=years, provisional=period == "2025-26",
                all=rate(len(group), years), crypto=rate(len(group)-len(other), years),
                noncrypto=rate(len(other), years), us=rate(us, years),
                outside=rate(len(other)-us, years),
                listed=rate(sum(e["ownership"] == "listed" for e in group), years),
                median=median(losses), above250=sum(x > 250 for x in losses),
                above500=sum(x > 500 for x in losses), total=sum(losses),
                types={t: rate(sum(e["type"] == t for e in group), years) for t in TYPES.values()},
                thefts=len(thefts), returns=sum(e["recovery"] == "returned" for e in thefts),
                net=sum(e["best"]-(e["returned_2026usd"] or 0) for e in thefts)/1e9,
                stolen=sum(e["best"] for e in thefts)/1e9,
                returned=sum(e["returned_2026usd"] or 0 for e in thefts)/1e9,
                noneReported=sum(e["ai"] == "none_reported" for e in group),
                confirmed=sum(e["ai"] == "confirmed" for e in group),
                suspected=sum(e["ai"] == "suspected" for e in group))


def context():
    # Keep frozen comparisons independent of weekly dashboard revisions.
    data = json.loads((DATA / "data.json").read_text(encoding="utf-8"))
    rows = []
    for key, name, first, multiple in [
        ("cves", "New CVEs", 2019, 1.66),
        ("ransomware", "Ransomware leak-site claims", 2022, 2.01),
        ("ic3", "FBI IC3 reported losses", 2020, 2.04),
    ]:
        if key == "ic3":
            annual = {r["year"]: r["losses"] for r in data[key]}
        else:
            values = zip(data["months"], data["series"][key], strict=True)
            months = {m: v for m, v in values}
            annual = {y: sum(months[f"{y}-{m:02}"] for m in range(1, 13))
                      for y in range(first, 2025)}
        rows.append(dict(name=name, baseline=f"{first}-22" if first != 2022 else "2022",
                         multiple=multiple, unit="$bn" if key == "ic3" else "count",
                         before=mean(annual[y] for y in range(first, 2023)),
                         after=mean(annual[y] for y in (2023, 2024))))
    return rows


def build(source):
    release = (source / "RELEASE_v1.md").read_text(encoding="utf-8").splitlines()[0]
    check("release", release, "# Catalogue release v1 (2026-12-18)")
    events, share = public_events(source)
    periods = [period_summary(p, y, events) for p, y in YEARS.items()]
    check("events", len(events), 88)
    for key, expected in dict(all=[19,31,14,24], crypto=[2,16,8,10], noncrypto=[17,15,6,14],
                              us=[8,7,6,2], outside=[9,8,0,12], listed=[11,11,5,12]).items():
        check(key, [p[key]["count"] for p in periods], expected)
    check("median", [round(p["median"], 1) for p in periods], [163.3,154.7,153.7,260.5])
    check("above250", [p["above250"] for p in periods], [7,6,3,12])
    mature = [e for e in events if not e["provisional"]]
    years = sum(p["years"] for p in periods[:-1])
    lag = {}
    for flag, name, expected in [(True, "Crypto", [26,1]), (False, "Non-crypto", [38,153])]:
        days = [e["lag_days"] for e in mature if e["crypto"] == flag]
        lag[name] = [len(days), median(days)]
        check(name + " lag", lag[name], expected)
    for key, expected in [("confirmed", 3), ("suspected", 1)]:
        check(key, [p[key] for p in periods], [0,0,0,expected])
    ai = [e for e in events if e["ai"] != "none_reported"]
    check("AI years", [e["year"] for e in ai], [2026]*4)
    thefts = sum(p["thefts"] for p in periods)
    returns = sum(p["returns"] for p in periods)
    check("thefts", thefts, 45)
    check("returns", returns, 22)
    check("returned share", round(share, 1), 10.5)
    ratios = {}
    for key, i, j, digits, expected in [
        ("crypto", 1, 0, 2, [8,1.88,71.72]), ("all", 2, 1, 3, [.903,.444,1.749])
    ]:
        a, b = periods[i], periods[j]
        ratios[key] = ratio(a[key]["count"], a["years"], b[key]["count"], b["years"])
        check(key + " ratio", [round(v, digits) for v in ratios[key]], expected)
    recent = periods[-1]
    expected_outside = (sum(p["outside"]["count"] for p in periods[:2])
                        / sum(p["years"] for p in periods[:2]) * periods[2]["years"])
    unpriced = sum(e["recovery"] == "returned" and e["returned_2026usd"] is None for e in events)
    check("unpriced returns", unpriced, 3)
    check("missing ownership", sum(e["ownership"] == "unknown" for e in events), 1)
    ratios["recent"] = ratio(recent["all"]["count"], recent["years"], len(mature), years)
    check("recent ratio", [round(v, 1) for v in ratios["recent"]], [1.9,1.1,3.0])
    nowcast = []
    for year, count, estimate, low, high in [(2025,15,17.8,15,22), (2026,9,13.3,10,20),
                                             (None,24,31,26,40)]:
        observed = sum(e["year"] == year if year else e["provisional"] for e in events)
        check(str(year), observed, count)
        nowcast.append(dict(year=year or "2025-26", documented=observed, expected=estimate,
                            low=low, high=high))
    catalogue = dict(release="v1", frozen="2026-12-18", periods=periods, ratios=ratios,
                     lag=lag, mature=rate(len(mature), years), aiCount=len(ai),
                     expectedOutside=expected_outside, unpriced=unpriced,
                     thefts=thefts, returns=returns, returnedPercent=share,
                     context=context(), nowcast=nowcast,
                     contextSource="Growth multiples come from the v1 analysis. Baselines differ by series.",
                     nowcastSource="The v1 analysis modelled reporting delays separately by group in 100,000 simulations.",
                     events=events)
    (DATA / "catalogue.json").write_text(json.dumps(catalogue, indent=2, ensure_ascii=False) + "\n",
                                         encoding="utf-8")
    with (DATA / "main_series.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, events[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(events)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("CATALOGUE_DIR", type=Path)
    build(parser.parse_args().CATALOGUE_DIR)
