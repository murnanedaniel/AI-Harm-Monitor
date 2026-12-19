# Amendment 1 to the 2027 pre-registration (2026-12-19)

Made on the same day as the pre-registration and before any 2027 data existed.

T2 counts KEV additions for network-edge devices using the vendor and product list in `fetch_data.py`. When the list was first written it missed three edge products: Ivanti Cloud Services Appliance, Ivanti Virtual Traffic Manager and Juniper ScreenOS. With those added, the counts match an independent recount of the CISA feed: 16 for Sep-Nov 2024, 7 for Sep-Nov 2025 and 24 for Sep-Nov 2026. `scripts/check_kev.py` tests this. No threshold changed.
