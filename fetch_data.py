"""Refresh the static dashboard. Use --offline to process cached files only."""
import argparse
import calendar
from collections import Counter
from datetime import datetime, timezone
import json
import re
from pathlib import Path
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
RAW = ROOT / 'data/raw'
RANSOM = 'https://api.ransomware.live/v2/victims/'
NVD = 'https://services.nvd.nist.gov/rest/json/cves/2.0'
KEV = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'
AI = 'https://hackingincidents.ai/incidents.json'
IC3 = 'https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf'


# Match whole CISA vendor names, including feed aliases. For mixed vendors
# require a listed product family. SFOS is Sophos Firewall OS.
EDGE_VENDORS = {
    'fortinet', 'sonicwall', 'check point', 'zyxel', 'array networks',
    'watchguard', 'draytek', 'pulse secure',
}
EDGE_PRODUCTS = {
    'ivanti': r'connect secure|policy secure|pulse|epmm|endpoint manager mobile|mobileiron|sentry|cloud services appliance|csa|virtual traffic manager|vtm',
    'citrix': r'netscaler|adc|application delivery controller|gateway',
    'palo alto networks': r'pan-os|globalprotect',
    'cisco': (r'asa|adaptive security appliance|firepower|ftd|fmc|secure firewall management center|'
              r'ios(?! xr)|ise|identity services engine|(?:small business .*|rv series )routers?'),
    'juniper': r'junos|srx|screenos',
    'juniper networks': r'junos|srx|screenos',
    'f5': r'big-ip',
    'barracuda': r'esg|email security gateway',
    'barracuda networks': r'esg|email security gateway',
    'sophos': r'firewall|sfos',
}
OT_VENDORS = {
    'siemens', 'rockwell automation', 'rockwell', 'schneider electric', 'abb',
    'honeywell', 'danfoss', 'mitsubishi electric', 'emerson', 'ge', 'general electric',
    'yokogawa', 'unitronics', 'moxa', 'hitachi energy', 'johnson controls',
    'delta electronics', 'phoenix contact', 'omron',
}


def is_edge(vendor, product):
    pattern = EDGE_PRODUCTS.get(vendor)
    return vendor in EDGE_VENDORS or bool(pattern and re.search(rf'\b(?:{pattern})\b', product, re.I))


def write(path, data):
    with tempfile.NamedTemporaryFile('w', dir=path.parent, delete=False) as f:
        json.dump(data, f, ensure_ascii=False)
    staged = Path(f.name)
    staged.chmod(path.stat().st_mode & 0o777 if path.exists() else 0o644)
    staged.replace(path)


def read(path, default=None):
    if path.exists():
        for attempt in range(3):
            try:
                return json.loads(path.read_text())
            except json.JSONDecodeError:
                if attempt == 2:
                    raise
                time.sleep(.2)
    return default


def get(url):
    request = Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; CyberImpactDashboard/1.0)'})
    with urlopen(request, timeout=60) as response:
        return json.load(response)


def stamp(path):
    if path.exists():
        return datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat()


def checked_count(value):
    if type(value) is not int or value < 0:
        raise ValueError(f'Expected a non-negative integer count, got {value!r}')
    return value


def read_counts(path):
    return {month: checked_count(value) for month, value in read(path, {}).items()}


def nvd_counts(months, offline, failures=None):
    if failures is None:
        failures = []
    path = RAW / 'nvd_cache.json'
    cache = read_counts(path)
    if not offline:
        last_call = 0
        for month in months:
            if cache.get(month) is not None and month < months[-2]:
                continue
            year, number = map(int, month.split('-'))
            day = calendar.monthrange(year, number)[1]
            url = f'{NVD}?pubStartDate={month}-01T00:00:00.000&pubEndDate={month}-{day}T23:59:59.999&resultsPerPage=1'
            for attempt in range(5):
                time.sleep(max(0, last_call + 6.5 - time.monotonic()))
                try:
                    count = checked_count(get(url)['totalResults'])
                    cache = read_counts(path)
                    cache[month] = count
                    write(path, cache)
                    break
                except HTTPError as exc:
                    retryable = exc.code in (403, 429) or 500 <= exc.code < 600
                    if not retryable or attempt == 4:
                        failures.append(f'NVD {month}: {exc}')
                        print('NVD', month, exc)
                        break
                    time.sleep(6.5 * 2**attempt)
                except (URLError, TimeoutError, json.JSONDecodeError) as exc:
                    failures.append(f'NVD {month}: {exc}')
                    print('NVD', month, 'unavailable, using cache:', exc)
                    return read_counts(path)
                finally:
                    last_call = time.monotonic()
    return cache


def check_declines(old, new):
    """Compare available counts only where both builds mark the month complete."""
    declines = []
    for name in ('ransomware', 'cves', 'kev'):
        def complete(data):
            return {month: checked_count(count)
                    for month, count in zip(data['months'], data['series'][name])
                    if count is not None and month != data.get('partial_month')}
        before, after = complete(old), complete(new)
        common = before.keys() & after.keys()
        old_sum = sum(before[m] for m in common)
        new_sum = sum(after[m] for m in common)
        if new_sum * 100 < old_sum * 85:
            declines.append(f'{name}: {old_sum:,} -> {new_sum:,} over {len(common)} complete months')
    if declines:
        raise SystemExit('Sanity guard: decline exceeds 15%: ' + '; '.join(declines)
                         + '. Use --force to override.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true')
    parser.add_argument('--strict', action='store_true', help='Fail if any live download fails')
    parser.add_argument('--force', action='store_true', help='Skip the series decline guard')
    args = parser.parse_args()
    offline = args.offline
    failures = []
    RAW.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc)
    months = [f'{y}-{m:02}' for y in range(2019, now.year + 1) for m in range(1, 13)
              if (y, m) <= (now.year, now.month)]
    sources = {}

    def load(name, url, refresh=True):
        path = RAW / name
        if not offline and (refresh or not path.exists()):
            try:
                incoming = get(url)
                if name == 'kev.json':
                    checked_count(incoming['count'])
                write(path, incoming)
            except (URLError, TimeoutError, json.JSONDecodeError) as exc:
                failures.append(f'{name}: {exc}')
                print(name, 'using cache:', exc)
        return read(path)

    def series(counts, start, end):
        return [counts[m] if start <= m <= end else None for m in months]

    victims = {}
    year_downloads = {}
    for year in range(2020, now.year + 1):
        rows = load(f'ransomware_{year}.json', RANSOM + str(year),
                    refresh=year >= now.year - 1)
        if rows is None:
            continue
        year_downloads[str(year)] = stamp(RAW / f'ransomware_{year}.json')
        for row in rows:
            key = row['victim'].lower(), row['group']
            value = row['discovered'][:7], row.get('activity') or 'Unknown'
            if key not in victims or value < victims[key]:
                victims[key] = value
    sectors = [s for s, _ in Counter(s for m, s in victims.values() if s != 'Other').most_common(6)]
    groups = {s: Counter() for s in sectors + ['Other']}
    total = Counter()
    for month, sector in victims.values():
        groups[sector if sector in sectors else 'Other'][month] += 1
        total[month] += 1

    def ransomware(counts):
        return [counts[m] if m >= '2021-01' and m <= year_downloads.get(m[:4], '')[:7] else None for m in months]

    dates = year_downloads.values()
    sources['Ransomware.live'] = dict(url=RANSOM + str(now.year), fetched_at=min(dates, default=None), note='Oldest annual download. Deduplicated victim and group pairs.')
    kev = load('kev.json', KEV)
    if kev is not None:
        checked_count(kev['count'])
    additions, linked, annual, same = (Counter() for _ in range(4))
    edge, ot = Counter(), Counter()
    for row in (kev or {}).get('vulnerabilities', []):
        month = row['dateAdded'][:7]
        additions[month] += 1
        vendor = row['vendorProject'].strip().casefold()
        product = row['product']
        # CISA sometimes lists the affected Barracuda products only in the description.
        if vendor in ('barracuda', 'barracuda networks') and product.casefold() == 'multiple products':
            product = row.get('shortDescription', '')
        edge[month] += is_edge(vendor, product)
        ot[month] += vendor in OT_VENDORS
        linked[month] += row['knownRansomwareCampaignUse'] == 'Known'
        annual[month[:4]] += 1
        same[month[:4]] += row['cveID'].split('-')[1] == month[:4]
    sources['CISA KEV'] = dict(url=KEV, fetched_at=stamp(RAW/'kev.json'), note='November 2021 includes the initial catalog load.')
    feed = load('incidents.json', AI)
    incidents = []
    autonomy = {k: Counter() for k in ('assist', 'semi-autonomous', 'autonomous')}
    for row in (feed or {}).get('incidents', []):
        item = {k: row.get(k) for k in 'id title date disclosed actor actor_type ai_role models autonomy confidence outcome summary'.split()}
        item['sources'] = [{k: s.get(k) for k in ('title','publisher','url')} for s in row['sources']]
        incidents.append(item)
        autonomy[row['autonomy']][row['date'][:7]] += 1
    sources['Hacking Incidents'] = dict(url=AI, fetched_at=stamp(RAW/'incidents.json'), note='Ledger updated ' + str((feed or {}).get('updated','unknown')))
    cache = nvd_counts(months, offline, failures)
    if args.strict and failures:
        raise SystemExit('Live source downloads failed:\n' + '\n'.join(failures))
    sources['NVD'] = dict(url=NVD, fetched_at=stamp(RAW/'nvd_cache.json'), note='Latest monthly cache update. Gaps are unavailable counts.')
    sources['FBI IC3'] = dict(url=IC3, fetched_at=None, note='Annual totals from the FBI IC3 annual reports, entered by hand.')
    start = min((i['date'][:7] for i in incidents), default='9999')
    kev_end = (kev or {}).get('dateReleased', '')[:7]
    ai_end = (feed or {}).get('updated', '')[:7]
    issuers = read(RAW/'nvd_issuers.json')
    for month in ('2025-06', '2026-11'):
        checked_count(issuers['totals'][month])
        for row in issuers['rows']:
            checked_count(row[month])
    data = dict(cve_issuers=issuers, fetched_at=now.isoformat(), sources=sources, months=months, partial_month=months[-1],
                series=dict(ransomware=ransomware(total), sectors={s:ransomware(c) for s,c in groups.items()},
                            cves=[cache.get(m) for m in months], kev=series(additions,'2021-11',kev_end),
                            kev_edge=series(edge,'2021-11',kev_end), kev_ot=series(ot,'2021-11',kev_end),
                            kev_initial_load='2021-11', kev_ransomware=series(linked,'2021-11',kev_end),
                            same_year_share={y:same[y]/annual[y] for y in sorted(annual)},
                            autonomy={k:series(c,start,ai_end) for k,c in autonomy.items()}),
                incidents=incidents, ic3=[dict(year=y, losses=v) for y,v in enumerate([4.2,6.9,10.3,12.5,16.6,20.9],2020)],
                milestones=[dict(date=d,title=t,short=short) for d,t,short in [
                    ('2022-11-30','ChatGPT released','ChatGPT'),('2023-03-14','GPT-4 released','GPT-4'),
                    ('2023-07','WormGPT sold on criminal forums','WormGPT'),('2024-11','Google Big Sleep finds a real SQLite bug','Big Sleep'),
                    ('2025-06','XBOW AI agent tops HackerOne US leaderboard','XBOW'),('2025-11','Anthropic reports a largely AI-orchestrated espionage campaign (GTG-1002)','GTG-1002')]])
    data['ic3'][-1].update(ai_losses=.893, ai_complaints=22364)
    in_range = sum(months[0] <= item['date'][:7] <= min(months[-1], ai_end) for item in incidents)
    assert sum(sum(v for v in bucket if v is not None) for bucket in data['series']['autonomy'].values()) == in_range
    target = ROOT/'data/data.json'
    if not args.force and target.exists():
        check_declines(read(target), data)
    write(target, data)
    print(f'Ransomware: {len(victims):,} unique pairs; {sum(n or 0 for n in data["series"]["ransomware"]):,} plotted')
    print(f'NVD: {sum(cache.get(m) is not None for m in months)}/{len(months)} months; {sum(cache.get(m) or 0 for m in months):,} CVEs')
    print(f'KEV: {sum(additions.values()):,} entries; {sum(linked.values()):,} ransomware-linked; {additions["2021-11"]} initial month')
    print('AI incidents:', len(incidents), {k:sum(v.values()) for k,v in autonomy.items()})
    print('IC3: 6 years; $20.9bn in 2025, including $0.893bn AI-related')


if __name__ == '__main__':
    main()
