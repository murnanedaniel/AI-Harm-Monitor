"""Rebuild the issuer comparison from all NVD records in both publication months."""
import calendar
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import sys
import time
from urllib.error import HTTPError, URLError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fetch_data import RAW, NVD, checked_count, get, write

ISSUERS = {
    'disclosure@vulncheck.com': 'VulnCheck',
    '416baaa9-dc9f-4396-8d5f-8c081fb06d67': 'Linux kernel (kernel.org)',
    'secure@microsoft.com': 'Microsoft',
    'security-advisories@github.com': 'GitHub Security Advisories',
    'audit@patchstack.com': 'Patchstack',
    'cna@vuldb.com': 'VulDB',
    'security@wordfence.com': 'Wordfence',
    'secalert_us@oracle.com': 'Oracle',
    'chrome-cve-admin@google.com': 'Google Chrome',
    'psirt@adobe.com': 'Adobe',
    'contact@wpscan.com': 'WPScan',
    'psirt@us.ibm.com': 'IBM',
}


def page(url):
    for attempt in range(5):
        time.sleep(6.5 * 2**attempt)
        try:
            return get(url)
        except HTTPError as exc:
            if attempt == 4 or not (exc.code in (403, 429) or 500 <= exc.code < 600):
                raise
        except (URLError, TimeoutError):
            if attempt == 4:
                raise


def count_month(month):
    day = calendar.monthrange(*map(int, month.split('-')))[1]
    url = (f'{NVD}?pubStartDate={month}-01T00:00:00.000&pubEndDate={month}-{day}T23:59:59.999'
           '&resultsPerPage=2000')
    seen = set()
    counts = Counter()
    total = None
    while total is None or len(seen) < total:
        response = page(f'{url}&startIndex={len(seen)}')
        size = checked_count(response['totalResults'])
        if response['startIndex'] != len(seen) or total not in (None, size):
            raise ValueError('NVD pagination changed during retrieval')
        total = size
        records = response['vulnerabilities']
        if not records and len(seen) < total:
            raise ValueError('Incomplete NVD page')
        for record in records:
            cve = record['cve']
            if cve['id'] in seen:
                raise ValueError('Duplicate CVE across NVD pages')
            seen.add(cve['id'])
            counts[cve['sourceIdentifier']] += 1
    if len(seen) != total:
        raise ValueError('NVD record count mismatch')
    return total, counts


def main():
    totals = {}
    counts = {}
    for month in ('2025-06', '2026-11'):
        totals[month], counts[month] = count_month(month)
    rows = [dict(issuer=name, source_identifier=key, **{m: c[key] for m, c in counts.items()})
            for key, name in ISSUERS.items()]
    today = datetime.now(timezone.utc).date()
    write(RAW/'nvd_issuers.json', dict(
        method=f'All NVD CVE records published in each month (pubStartDate/pubEndDate, full pagination), counted by cve.sourceIdentifier. Fetched {today}.',
        totals=totals, note='Oracle publishes quarterly (Jan/Apr/Jul/Oct), so its June figure is seasonally low.',
        rows=sorted(rows, key=lambda row: -row['2026-11'])))


if __name__ == '__main__':
    main()
