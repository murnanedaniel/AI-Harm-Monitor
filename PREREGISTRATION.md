# Pre-registered forecasts for 2027

Frozen on 2026-12-19, using data up to 2026-12-18. This file will not be edited. Any change goes in a new, dated file that says what changed and why. Scoring is due quarterly and in full on 2028-01-31, once December 2027 data is complete.

These forecasts come from a stress test of one hypothesis: that the late-2026 surge in vulnerabilities and AI-enabled attacks will be followed, after a lag, by a surge in real attacks, including disruption of essential services. Eight agent reports fed it, plus an independent fact-check. The forecasts are what that evidence implied on the day. They are not targets, and nothing here assumes AI causes any outcome.

## 1. CVE regime (monthly new CVEs, NVD)

The reference level is the Sep-Nov 2026 mean, 16,768 a month. The 2025 mean was 4,164 a month. We score on the mean for Apr-Jun 2027 and again for Oct-Dec 2027.

| Hypothesis | Meaning | Scored as true if the quarterly mean is |
|---|---|---|
| H3 saturation | A burst, for example AI clearing a backlog, that falls back | below 11,700 (0.7x reference) |
| H1 step | A new, higher level that holds | 11,700 to 23,500 (0.7x to 1.4x) |
| H2 acceleration | Growth keeps compounding | above 23,500 (1.4x) |
| H0 continuation | The late-2026 level was a blip on the old trend | below 6,250 (1.5x the 2025 mean) |

H0 is a special case of H3. We record both.

## 2. Exploitation

- **CISA KEV additions in calendar 2027.** Two agent forecasts are recorded separately:
  - W2, exploitation-lag model: central 674, range 377 to 1,379.
  - W3, AI-cost model: central 520, range 350 to 850.
- **Broader in-the-wild exploited CVEs in 2027** (VulnCheck KEV equivalent, W2): central about 1,950, range 980 to 4,550.
- **Median days from CVE publication to KEV addition.** It was 6 days in Sep-Nov 2026. We forecast it stays at 10 days or fewer in each quarter of 2027.

## 3. Losses (catalogue of $100M+ incidents, release v1 method)

- **2025-26 events, eventually documented:** central 31, 90% interval 26 to 40. Documented on 2026-12-18: 24.
- **Non-crypto $100M+ incidents with an event date in 2027:** W3 central 10, range 6 to 18; W6 central 5 to 8, range 3 to 15. These are scored in mid-2028 because of disclosure lag.

## 4. Scenarios for Dec 2026 to Dec 2027

These are the global economic cost of major ($100M+) and systemic cyber disruption events (W5 model).

| Scenario | Probability | Cost |
|---|---|---|
| Baseline continuation | 55% | $7bn to $20bn |
| Elevated: several shared-provider cascades | 36% | $20bn to $50bn |
| Severe: a NotPetya-scale or malicious CrowdStrike-scale event | 7% | $50bn to $130bn |
| Plausible worst case: state sabotage of operational technology in a crisis | 2% | $130bn to $500bn |

The median is $17bn, the mean $29bn and the 1-in-100 outcome about $230bn. We score which band 2027 lands in once the major events are costed, and say how that was judged.

## 5. Tripwires

Each indicator is checked against its thresholds. "Confirms" means evidence for escalation; "Refutes" means evidence against.

| # | Indicator | Confirms escalation | Refutes | Source |
|---|---|---|---|---|
| T1 | CISA KEV additions | 60 or more a month for 3 consecutive months | 35 or fewer a month for 3 consecutive months | CISA KEV feed |
| T2 | Network-edge KEVs (vendor list in the dashboard code) | 20 or more a month, averaged over a quarter, for two quarters | 6 or fewer a month over a quarter | CISA KEV feed |
| T3 | OT and industrial-control KEVs in 2027 | 15 or more | 5 or fewer | CISA KEV feed |
| T4 | Ransomware-linked KEVs | 15 or more in a quarter | 8 or fewer in a quarter | CISA KEV feed |
| T5 | Ransomware leak-site claims | 1,600 or more a month | at or below 1,100 a month over a quarter | ransomware.live |
| T6 | Commerce and health disruptions (stress-test W4b rules) | 7 or more in each of Q1 and Q2 2027 | 4 or fewer a quarter | manual count |
| T7 | Infrastructure and transport disruptions (W4a Tier 1 rules) | 6 or more in two consecutive quarters | 3 or fewer a quarter | manual count |
| T8 | Confirmed AI-enabled operational outages | 5 or more in H1 2027, or 2 with physical effects | none in H1 2027 | manual count |
| T9 | 2026 non-crypto $100M+ incidents once disclosed | 12 or more by 2027-06-30 | 6 or fewer by 2027-06-30 | catalogue |
| T10 | Malicious systemic cascades costing $1bn or more | 3 or more in 2027 | 0 or 1 in 2027 | manual count |

## Provenance

The analysis files (agent reports, verification and synthesis) are kept privately with the working data. These forecasts were set after the 2026 data was seen and before any 2027 data existed.
