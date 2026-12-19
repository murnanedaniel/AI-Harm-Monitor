"""Compare the dashboard's September to November totals with the independent recount."""
import json
from pathlib import Path

data = json.loads((Path(__file__).resolve().parents[1] / 'data/data.json').read_text())
actual = []
for year in (2024, 2025, 2026):
    indices = [data['months'].index(f'{year}-{month:02}') for month in (9, 10, 11)]
    edge, ot = (sum(data['series'][key][i] for i in indices) for key in ('kev_edge', 'kev_ot'))
    print(f'Sep-Nov {year}: edge {edge}, OT {ot}')
    actual.append(edge)
assert actual == [16, 7, 24], actual
