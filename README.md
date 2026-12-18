# AI Harm Monitor

Is AI changing how much harm cyber attacks do? This static page puts four monthly series on one time axis:
ransomware leak-site claims, newly published CVEs, CISA Known Exploited Vulnerabilities and publicly
documented AI-enabled attacks. It also shows FBI IC3 reported losses and which organisations are issuing
the extra CVEs.

Live at <https://www.danielmurnane.com/AI-Harm-Monitor/>.

These series measure reported incidents, vulnerability disclosures and documented AI use. On their own
they can't establish how much cyber harm AI has caused. The page lists the caveats for each source.

The $100M+ catalogue has nine short chapters. Open Inspect to check the figures, methods and caveats, then show the underlying events in the searchable table. Run `python3 scripts/build_catalogue.py CATALOGUE_DIR` with the frozen v1 source directory to validate the results and rebuild both public data files. The context comparisons and reporting delay estimates come from the v1 analysis and stay fixed across dashboard refreshes.

## Data

| Series | Source |
|---|---|
| Ransomware victim claims | [ransomware.live](https://www.ransomware.live/) API, deduplicated on victim name + group |
| New CVEs per month | [NVD CVE API](https://nvd.nist.gov/developers/vulnerabilities), `totalResults` per publication month |
| CVEs by issuer | NVD, all records for June 2025 and November 2026 (`scripts/nvd_issuers.py`) |
| Known exploited vulnerabilities | [CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) |
| AI-enabled attacks | [hackingincidents.ai](https://hackingincidents.ai/) by Daniel Miessler, MIT License |
| Reported losses | [FBI IC3 annual reports](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf), entered by hand |
| $100M+ cyber losses | Annual rates and searchable incidents from the [v1 catalogue](CATALOGUE.md), built with `python3 scripts/build_catalogue.py CATALOGUE_DIR` |

The CVE trend line is an ordinary least squares fit to log monthly counts from January 2019 to November
2022, extended forward. It's a descriptive comparison, not a test for a structural break.

## Updates

Data is refreshed weekly on Mondays by GitHub Actions. If a source fails or a series drops more than
15%, the run fails and the site keeps the previous data.

## Run locally

```sh
python3 -m http.server 8091 --bind 127.0.0.1   # then open http://127.0.0.1:8091/
python3 fetch_data.py                            # refresh data/data.json (stdlib only, ~10 min for NVD)
python3 fetch_data.py --offline                  # rebuild from data/raw without network
```

Raw downloads are cached in `data/raw/`. Only `nvd_cache.json` and the fixed comparison
`nvd_issuers.json` are committed.
