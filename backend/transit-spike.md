# Spike: public-transit travel times (#29)

All sources checked 2026-12-13. "Unconfirmed" means no primary source found; no figure below is guessed.

## Recommendation: do not use (for now)

1. Self-hosted OpenTripPlanner (OTP) does not fit Render's free or 512 MB instances and would be a second, paid, Java service to run. Not worth it for one score component.
2. Google transit matrix could work cheaply (one apartment to one destination is one element per request), but Maribor coverage, the billing SKU and the licence terms for caching are unconfirmed, and it needs a billing account and a key we must protect.
3. Keep walk and bike only. No follow-up issue is filed. `TravelMode` keeps `transit` in the schema, unused. Revisit via the "If revisited" path below.

Why the loss is small (reasoning, not measured): the location score uses the fastest time over all modes (`backend/scoring.py`). In two small cities bike is rarely beaten by a bus for a student, so adding transit would seldom change the score.

## 1. GTFS availability and licence

| Operator | GTFS | Licence | Notes |
| --- | --- | --- | --- |
| LPP (Ljubljana) | Official feed at `https://data.lpp.si/api/gtfs/feed.zip` (302 to `avl.lpp.si/transit/api/gtfs`). Live: HTTP 200, 38.5 MB zip, `stop_times.txt` 244 MB uncompressed, no `feed_info.txt`. | **Unconfirmed.** No licence on the feed. In Jan 2023 an OSM thread said "the license is not explicitly stated" and was still waiting for LPP. | Also in the national NAP feed (below). |
| Marprom (Maribor) | Official feed linked from the marprom.si footer ("Dostop do podatkov"): `https://vozniredi.marprom.si/GTFS/gtfs.zip`. Live: HTTP 200, 495 KB, last-modified 2026-10-05. | **Unconfirmed.** No licence statement on the homepage. | The community mirror (derp.si) re-publishes it with route colours added, 4.1 MB, calendar to 2026-12-31. The older derp "marprom" build is stale (calendar ends 2026-06-25). |
| National NAP (DUJPP) | One GTFS for all of Slovenia, covering LPP, Nomago, AP Murska Sobota, Arriva, SŽ and others. Marprom is not in the operator list. Download `https://b2b.nap.si/data/b2b.gtfs` answers HTTP 401 (Basic auth), so it needs NAP registration. | CC BY-SA 4.0, free of charge, published from 2026-06-29. | The 401 means we could not download or inspect it. Municipal feeds (Bohinj, Brežice, Jesenice, Kranjska Gora, Nova Gorica) are CC BY-SA 4.0 per the Kranjska Gora entry; the others are unchecked. |

Share-alike (CC BY-SA 4.0) on NAP data could affect derived data we publish. Unconfirmed whether routing results count as an adaptation; ask before relying on NAP.

Sources:
- https://data.lpp.si/api/gtfs/feed.zip (fetched)
- https://vozniredi.marprom.si/GTFS/gtfs.zip (fetched), linked from https://marprom.si/
- https://nap.si/en/datasets and https://nap.si/en/datasets_details?id=6fc3966a-5e3f-cf10-1df3-70d3af14d03d (national GTFS, CC BY-SA 4.0)
- https://nap.si/en/datasets_details?id=b1f8aacc-e144-490c-a1d7-d0b07c2e8ac3 (Kranjska Gora, CC BY-SA 4.0)
- https://transitous.org/sources (lists data.lpp.si, the derp.si Marprom mirror and b2b.nap.si as Slovenian sources)
- https://community.openstreetmap.org/t/bus-routes-in-ljubljana/7762 (LPP licence discussion, Jan 2023)
- https://gitlab.com/derp-si/gtfs-generators (README: "marprom_official" is the fixed official GTFS)

## 2. Routing options

| | Self-hosted OTP | Google Routes API (Compute Route Matrix, transit) | Transitous (hosted MOTIS) |
| --- | --- | --- | --- |
| Setup | Java service, OSM extract plus GTFS, build a graph (`--build --save`). A second Render Docker service, separate from `roomzy-api`. | HTTP call with a key and billing account. Fits the existing httpx pattern in `backend/location.py`. | HTTP call, no key. |
| Transit support | Yes, both cities if we feed LPP and Marprom GTFS. | "You can also compute a route matrix on transit." Max 100 elements per transit request (625 otherwise). Coverage of Ljubljana and Maribor: **unconfirmed**. | Yes; Transitous ingests LPP and Marprom. |
| Hosting memory | Docs: "at least 1GB" for the Portland TriMet feed and "several gigabytes for larger inputs"; building needs more than serving. Our size for LPP + Marprom + OSM: **unconfirmed** (not measured). | None | None |
| Render fit | Free plan is 0.1 CPU / 512 MB, sleeps after 15 min idle, about 1 min cold start, 750 h/month. Smallest plausible paid size is "1 CPU / 2 GB" at $25/month; "2 CPU / 4 GB" is $85/month. | Runs inside the existing service. | Runs inside the existing service. |
| Cost | $25/month or more, plus upkeep (monthly GTFS refresh, graph rebuild). | Matrix pricing per 1,000 elements: Essentials $5 (10,000 free), Pro $10 (5,000 free), Enterprise $15 (1,000 free). Which SKU transit bills under: **unconfirmed**. Legacy Distance Matrix has the same $5/$10 tiers. | Free. |
| Limits and risks | We own uptime and data freshness. | Billing account and key to protect. Caching and storage terms: unconfirmed. | Volunteer, best effort, "reserve the right to stop providing it to any consumer at any time". Open-source and non-commercial only (our repo is public). Over 720 `/plan`, `/one-to-many` or `/one-to-all` requests per 24 h must be coordinated with the team. Needs a `User-Agent` with contact details and a link to transitous.org/sources. |

Sources:
- OTP basic tutorial (memory, Java 25, build flags): https://docs.opentripplanner.org/en/latest/Basic-Tutorial/
- Render instance types: https://render.com/pricing
- Render free plan limits: https://render.com/docs/free
- Google Routes pricing: https://developers.google.com/maps/billing-and-pricing/pricing
- Google matrix limits: https://developers.google.com/maps/documentation/routes/compute_route_matrix
- Transitous API policy: https://transitous.org/api/

ORS (already used) has no public-transit profile, so it cannot replace any of these. (Not re-verified against ORS docs in this spike; it is the issue's stated premise.)

## 3. Fallback: walk and bike only

Already implemented in `backend/location.py`; no extra cost, no new failure modes, and the score ramp uses `min(minutes)` over whatever modes exist. A transit stop count is already shown via the `transit_stop` service category.

## 4. If revisited

Cheapest path is Google Routes with one origin and one destination per request, behind the same `ProviderUnavailable` fallback. Before building, confirm in a throwaway Cloud Console project: (a) a Ljubljana and a Maribor transit query return a route, (b) the SKU billed for transit, (c) the caching terms. Transitous is free but best effort, so only use it as an optional enhancement that may disappear. Either way, first compare how often transit beats bike on a handful of real listings.

## Not confirmed

- Licence of the LPP and Marprom GTFS feeds.
- Whether the NAP feed contents (we got 401) include Marprom, and how CC BY-SA applies to derived routing output.
- Google transit coverage for Maribor and Ljubljana, and the SKU for transit matrix requests.
- OTP memory for our actual feeds; MOTIS self-hosting requirements (not researched).
