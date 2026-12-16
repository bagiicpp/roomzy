# Rental data sources

Candidate training datasets for the rent model, compared on the shared criteria from CONTEXT.md decision 2: **rows in coverage** (Maribor, Ljubljana), **rent definition**, **features**, **licence**, **recency**.

The ETN spike (#3) and this alternatives spike (#4) are evaluated separately; the final choice is made together and logged in CONTEXT.md.

## Alternatives to ETN (issue #4)

Researched 2026-11-19 and 2026-11-20. Legal notes are our reading of public texts, not legal advice.

### Summary

| Candidate | Rows in coverage | Rent definition | Licence / terms | Status |
| --- | --- | --- | --- | --- |
| nepremicnine.net extract **with Meganet's permission** | Large: Meganet supplies ~15,000 ads/month (all types) to Banka Slovenije | Asking rent | Contract / written permission | **Best listing source.** Ask (see "Permission routes"). |
| Own student rent survey | Whatever we collect; likely low hundreds | Contracted rent paid | Ours, with participant consent | **Fully in our control.** Small. |
| ADP housing survey 2024 microdata | Unknown, small (national sample of adults) | Rent paid (to verify) | ADP terms: CC BY 4.0 for a stated purpose, after registration | Validation / benchmark only |
| GURS registers (cadastre, addresses, generalized values) | Every building part (features, no rents) | n/a | CC BY 4.0 | **Use for features** with any rent source |
| SURS rent index (also Eurostat/OECD) | 0, national index | Actual rents (CPI component) | Public statistics | Time adjustment only |
| Podčrto 2024 Ljubljana ad collection | 1,595 apartment ads (Ljubljana only) | Asking rent | Not published | Ask only if other routes fail |
| Kaggle / GitHub / theses | No usable rental dataset found | n/a | Scraped data or none published | No |
| Scraping portals ourselves | n/a | Asking rent | Terms forbid robots and copying | No |

### Official and open sources

**ETN (context for #3).** Rental records are published as yearly national archives (`ETN_SLO_<year>_NP.zip`, 2013 onwards), which the open-source SREO project downloads and parses. Their quality is the problem: GURS told RTV SLO in February 2026 that it has not run rental-price analyses for three years because of false reports and declared rents far below actual ones. Najemniški SOS likewise found advertised Ljubljana rents to be on average more than twice the rents recorded by GURS. Only leases of at least six months are recorded, and rentals between private persons arrive once a year via FURS. A 2025 proposal to make landlords report directly through eDavki is not in the law as of the July 2026 consolidated text (the July 2026 amendment, ZMVN-1D, only extends a transition period for social benefits), so better ETN rental data should not be expected soon.

**GURS registers as features.** The real estate cadastre and the register of spatial units are free under CC BY 4.0, including via WFS services. The valuation register adds a generalized market value for each building part, plus value zones and value levels (e.g. level 5 of 10) that encode location quality; its data are public apart from personal data of natural persons and a few protected items. These can be joined to any rent source to supply year built, floor, size and a strong location signal, and the app could use the same registers to geocode addresses. (Bulk download of valuation data through JGP still to be confirmed.)

**SURS / Eurostat / OECD.** National rent indices only (no per-apartment rows). Useful to bring rents from different years to the same price level.

**ADP housing survey 2024.** *Stanovanjska oskrba v Sloveniji, 2024* (FDV and Urbanistični inštitut, fieldwork 19 March to 10 June 2024, probability sample of adult residents) is archived at the Slovenian Social Science Data Archive (ADP). ADP's terms (as on its 2005 housing survey) are CC BY 4.0, with data delivered only for the purpose stated at registration. We could not open the study page (bot protection), so the rent variable, location detail and the number of renters in Ljubljana and Maribor are unverified; the renter subsample is likely small. Best use: a benchmark of contracted rents to check the model against.

### Listing portals

**nepremicnine.net** (Meganet d.o.o.): terms forbid robots, automated queries and copying listings into another product; any commercial use needs an agreement with Meganet. An open-source tracker that scraped the portal from June 2023 to April 2025 reports that the portal now blocks its scraper.

**nepremicnine.siol.net**: terms forbid copying listing content. **bolha.com** and **mojikvadrati.com**: terms not found; robots.txt for all portals could not be retrieved from our tools.

**HousingAnywhere** has Ljubljana listings, but its API is for landlords and property managers to publish inventory, not for data access, and its listings skew to furnished mid-term rentals for international students.

**Volume.** Outside Ljubljana, only Slovenian Istria and the wider Maribor and Celje areas had around 100 apartments on offer at the time of a Najemniški SOS count; Podčrto collected 1,595 Ljubljana apartment ads over 3.5 months in 2024. A Maribor training set from listings therefore needs months of history, not a single snapshot.

**Legal position.** ZASP art. 57.a allows text and data mining of lawfully accessed works and voids conflicting contract terms, but not where the rightholder has expressly reserved its rights (the portal's robot ban arguably is one). Whether freely available web content counts as lawfully accessed is unsettled (European Commission closed a complaint on this in April 2025 without action). The sui generis database right is a separate, unresolved question, and listings can contain personal data (GDPR). Archived copies (Wayback Machine, Common Crawl) and scraped datasets on GitHub do not change who holds these rights.

### Permission routes

**Meganet data request (recommended).** Meganet already provides ad-level data from nepremicnine.net to Banka Slovenije under a contract: sale and rental ads with ad ID, dates, advertised price, private or agency seller (anonymized), region, municipality, neighbourhood, year built, renovation and floor area, about 15,000 ads per month, with ad-level history retained back to 2018. A non-commercial request for rental ads in Maribor and Ljubljana (historical, no personal data) is therefore a type of release they have done before. Ask for: the fields above, the period available, permitted use (course project, model trained on it, no redistribution of raw rows), and attribution.

**Podčrto / EDJNet.** Their 2024 Ljubljana collection (1,595 apartment and 59 house ads, 3 April to 21 July 2024, fields incl. rent, size, rooms, district, seller type) was not published, and its source portals are not named. Redistribution rights are unclear; only worth asking if Meganet declines.

**Real estate agencies.** Agencies know realized (contracted) rents for deals they broker. An agency or the GZS chamber for real estate business might share anonymized deal records for a student project. Unproven; low effort to ask.

### Collecting our own data

A short anonymous survey (e.g. on 1ka.si) for students and young tenants in Maribor and Ljubljana: monthly rent paid, whether utilities are included, size, rooms, street or neighbourhood, floor, year built (or "don't know"), furnished, contract start year. No names or contacts, which keeps GDPR exposure minimal. This gives contracted rents, which listings cannot, and is a genuine "data collection" step for the course. Caution: a University of Maribor student project survey on renting in autumn 2025 received only 71 responses, so distribution through student organisations and faculties is essential. Joined with GURS register features, a few hundred rows can support a simple, well-regularized model and honest evaluation.

### Options for the joint decision

1. **Now, in parallel:** #3 evaluates ETN with strict quality filters; we send the Meganet request; we prepare the survey as a complement or fallback.
2. **Features regardless of target source:** GURS registers (and OSM for amenities), so the model is not limited to what one source records.
3. **If Meganet agrees:** train on listings (asking rent) and use ETN, the survey and the ADP benchmark to check how far asking rents sit above paid rents.
4. **If Meganet declines and ETN is unusable:** train on the survey plus whatever ETN rows survive filtering, and narrow coverage (likely Ljubljana first, contradicting decision 1), as TECHNICAL-DESIGN.md requires rather than training on unvalidated data.

### Sources

- [nepremicnine.net terms of use](https://www.nepremicnine.net/pogoji-uporabe.html) and [legal notice](https://www.nepremicnine.net/pravno-pojasnilo.html)
- [nepremicnine.siol.net terms](https://nepremicnine.siol.net/page/splosni-pogoji)
- [Banka Slovenije: use of advertised real-estate prices for research (21 Jan 2024)](https://www.bsi.si/storage/uploads/a52264b9-bc17-4ab8-9103-dd9c7538b48d/Uporaba-javnih-podatkov-o-ogla%C5%A1evanih-cenah-nepremi%C4%8Dnin-za-raziskovalne-namene.pdf)
- [RTV SLO, 9 Feb 2026: GURS on rental data quality](https://www.rtvslo.si/n/771991)
- [Svet24: Najemniški SOS on advertised vs GURS rents](https://svet24.si/novice/slovenija/mnozicno-vrednotenje-nepremicnin-oddajanje-nadzor-financna-uprava-1831696)
- [RTV SLO: Najemniški SOS listing analysis](https://www.rtvslo.si/n/721995)
- [Podčrto: Who can afford to rent in the Slovenian capital?](https://podcrto.si/housing-who-can-afford-to-rent-in-the-slovenian-capital/)
- [e-prostor: real estate market (ETN reporting, JGP access)](https://www.e-prostor.gov.si/podrocja/trg-in-vrednosti-nepremicnin/trg-nepremicnin/)
- [GURS general terms of use (CC BY 4.0)](https://www.e-prostor.gov.si/fileadmin/struktura/EGP/preberi_me.pdf) and [WFS services metadata](https://eprostor.gov.si/imps/srv/api/records/8f427833-d5bf-49fd-ae9e-1106eb63e901)
- [GURS valuation register brochure (value zones and levels)](https://www.e-prostor.gov.si/fileadmin/Podrocja/Trg_vrednosti_nep/Posplosene_vrednosti/202601_Brosura_Evidenca_vrednotenja.docx) and [GURS letter on public valuation data](https://www.gov.si/assets/organi-v-sestavi/GURS/Novice/2019/Dopis_Izracun_vrednosti_spremembe_podatkov.pdf)
- [ZMVN-1 consolidated text (PISRS)](https://pisrs.si/Pis.web/pregledPredpisa?id=ZAKO7124), [ZMVN-1D](https://pisrs.si/pregledPredpisa?id=ZAKO9495), [2025 draft on rental reporting (Žurnal24)](https://www.zurnal24.si/pod-streho/nepremicnine/novo-obvezno-porocanje-obcanov-sicer-sledijo-globe-443661)
- [ADP: Housing provision in Slovenia, 2024](https://www.adp.fdv.uni-lj.si/en/raziskave/stanovanjska-oskrba-v-sloveniji-2024-druzboslovna-anketa-o-stanju-in-trendih) and [ADP licence example (Housing survey 2005)](https://b2find.eudat.eu/dataset/3379ae02-7811-5c14-a363-dbdd1e37b76e)
- [UM ŠI:UM report on renting, Dec 2025](https://www.fnm.um.si/wp-content/uploads/2026/01/00_Koncno-porocilo_SI_UM_dec-2025_FIN-verzija.pdf)
- [ZASP art. 57.a](https://www.racunovodstvo.net/zakonodaja/zasp/57a-clen) and [Slovenian TDM exceptions and content available online](https://mitar.tnode.com/post/slovenian-tdm-exceptions-and-content-available-online/)
- [HousingAnywhere API announcement](https://housinganywhere.com/opening-up-the-rental-market-with-the-new-housinganywhere-api)
- GitHub: [matkopolo/SREO (ETN rental archives)](https://github.com/matkopolo/SREO---Slovenian-real-estate-observer), [JanDolenc/nepremicnine-sledilnik](https://github.com/JanDolenc/nepremicnine-sledilnik), [FilipCvetko/nepremicnine](https://github.com/FilipCvetko/nepremicnine)
- [Slovenia rent inflation (SURS data)](https://tradingeconomics.com/slovenia/rent-inflation) and [OECD rent price index for Slovenia](https://statisticsoftheworld.com/series/OECD.HOUSING.RENT.IX.Q/slovenia)

## Poland: apartment-prices-in-poland (issue #9)

Data spike, 2026-12-01. Code: `ml/poland.py`, run with `uv run python -m ml.poland`.

**Source and licence.** [Apartment Prices in Poland](https://www.kaggle.com/datasets/krzysztofjamroz/apartment-prices-in-poland) (Krzysztof Jamroz): monthly snapshots of sale and rent offers from local listing websites in the 15 largest Polish cities, extended with OpenStreetMap distances to points of interest. Licence: Apache 2.0 according to the Kaggle page, as recorded in #9. Download it from Kaggle (account needed) and put the eight `apartments_rent_pl_YYYY_MM.csv` files in `ml/data/poland/`; raw data stays out of Git.

**Rows.** 70,847 rows in the eight monthly rent files (Nov 2023 to Jun 2024), 37,941 unique listings after keeping each `id` once at its latest month (5,060 listings changed price between months). Cleaning removes 116 listings priced below 40 % of their city median per m², 110 of them a block of Katowice errors at about 11 PLN/m², leaving **37,825**. Warsaw is 39 % of them, Kraków 20 %, Wrocław 10 %. Split 80/20 with seed 42: 30,260 train, 7,565 test.

**Rent definition.** `price` is the advertised monthly rent in PLN. The dataset description does not say whether it includes the administrative fee (czynsz). Polish listings normally show the czynsz separately from the headline rent, so we treat `price` as excluding it, which matches our definition. Unverified.

**Recency.** Asking rents from November 2023 to June 2024.

**Features**, mapped to the #7 columns:

| Poland | #7 column | Note |
| --- | --- | --- |
| `squareMeters` | `size_m2` | |
| `rooms` | `rooms` | |
| `floor` | `floor` | ground floor appears to be stored as missing: map Slovenian floor 0 to missing |
| `floorCount` | `building_floors` | |
| `buildYear` | `year_built` | |
| `hasBalcony` | `balcony` | yes/no as 1/0 |
| `hasElevator` | `lift` | yes/no as 1/0 |
| `centreDistance` | from `lat`/`lon` | km to Glavni trg 1 (Maribor) or Prešernov trg 1 (Ljubljana) |
| `collegeDistance` | from `lat`/`lon` | km to the nearest faculty building of UM or UL (6 and 7 addresses, listed in `ml/poland.py`) |

City is not a feature: the model predicts rent per m² relative to the city's median (medians from the training split only), and estimated rent = predicted ratio × city median per m² × size.

**Coverage limits that matter for transfer.** The dataset only has 25 to 150 m² and 1 to 6 rooms. Several Slovenian validation listings are smaller than 25 m², where a tree model can only extrapolate flat. Ground floors are missing (missing floors are most common in low buildings), hence the floor mapping above.

**Results** on the in-country test split (7,565 listings):

| Run | Model | MAE (PLN/month) | MAPE |
| --- | --- | --- | --- |
| Baseline | city median per m² × size | 741 | 19.6 % |
| Comparison | `HistGradientBoostingRegressor`, defaults, seed 42 | 543 | 14.4 % |
| Best effort | same, learning rate 0.05, 400 iterations, 63 leaves; chosen by 5-fold CV on the training split among 5 settings | 512 | 13.8 % |

The split is random by listing, so an apartment relisted under a new `id` can appear in both train and test; in-country errors may be slightly optimistic.

**Score on the Slovenian validation listings (#7)**, 30 listings, estimated rent = predicted ratio × UIRS city median per m² × size. Reference points geocoded from the GURS address register.

| City (n) | Baseline MAE (EUR/month) | Comparison MAE | Best-effort MAE |
| --- | --- | --- | --- |
| Maribor (20) | 127 (20.5 %) | 101 (16.4 %) | 105 (17.1 %) |
| Ljubljana (10) | 115 (15.6 %) | 103 (15.3 %) | 131 (17.9 %) |

The Poland model beats the median baseline in Maribor and roughly ties it in Ljubljana with default settings. The tuned model, better in Poland, is worse here, and worse than the baseline in Ljubljana. With 10 to 20 listings per city these differences are a few listings' worth, so read them as "transfers somewhat, not reliably".

## Germany: immo_data (issue #8)

Data spike, 2026-12-08. Code: `ml/germany.py`, run with `uv run python -m ml.germany`.

**Source and licence.** [Apartment rental offers in Germany](https://www.kaggle.com/datasets/corrieaar/apartment-rental-offers-in-germany) (corrieaar): rental offers scraped from ImmoScout24. Licence: research purposes only, as recorded in #8. Download it from Kaggle (account needed) and put `immo_data.csv` in `ml/data/germany/`; raw data stays out of Git.

**Rows.** 268,850 rows, all with a unique `scoutId` (the dedup before the split removes nothing). Cleaning removes 153 listings with no positive rent or size, 208 priced below 40 % of their city (`regio2`) median per m², and 159 above 4× it (typing errors such as 9,999,999 EUR), leaving **268,330** in 419 cities. Split 80/20 with seed 42: 214,664 train, 53,666 test; every test city also appears in train.

**Rent definition.** Target is `baseRent`, the rent without the service charge (`serviceCharge`, Nebenkosten) or heating, which matches our definition (EUR/month excluding utilities). Already in EUR.

**Recency.** Four scrapes: September 2018, May 2019, October 2019 and February 2020.

**Features**, mapped to the #7 columns (renamed on load to the Poland names, so both datasets share column names for #10):

| Germany | #7 column | Note |
| --- | --- | --- |
| `livingSpace` | `size_m2` | |
| `noRooms` | `rooms` | |
| `floor` | `floor` | ground floor is 0, as in #7 (no remapping needed) |
| `numberOfFloors` | `building_floors` | 36 % missing |
| `yearConstructed` | `year_built` | 21 % missing |
| `balcony` | `balcony` | boolean as 1/0 |
| `lift` | `lift` | boolean as 1/0 |

**Location is dropped.** The dataset has no coordinates, only postcode, district (`regio3`) and street for some listings. None of these say anything about a Slovenian address, so there are no distance features (unlike Poland). City is not a feature either: the model predicts rent per m² relative to the city median (medians from the training split only), and estimated rent = predicted ratio × city median per m² × size.

**Coverage limits that matter for transfer.** Sizes span 21 to 180 m² between the 1st and 99th percentile, and 1.8 % of listings are under 25 m². That is better than Poland's 25 m² floor, but small studios are still rare.

**Results** on the in-country test split (53,666 listings):

| Run | Model | MAE (EUR/month) | MAPE |
| --- | --- | --- | --- |
| Baseline | city median per m² × size | 125 | 17.7 % |
| Comparison | `HistGradientBoostingRegressor`, defaults, seed 42 | 110 | 15.9 % |
| Best effort | same, `loss="absolute_error"`, 400 iterations; chosen by 5-fold CV on the training split among the same 5 settings as Poland (CV MAE 107 to 109) | 108 | 15.2 % |

**Score on the Slovenian validation listings (#7)**, 30 listings, estimated rent = predicted ratio × UIRS city median per m² × size.

| City (n) | Baseline MAE (EUR/month) | Comparison MAE | Best-effort MAE |
| --- | --- | --- | --- |
| Maribor (20) | 127 (20.5 %) | 86 (16.1 %) | 95 (17.9 %) |
| Ljubljana (10) | 115 (15.6 %) | 105 (25.5 %) | 96 (23.7 %) |

The Germany model clearly beats the median baseline in Maribor (86 vs 127 EUR), and it does better than the Poland comparison run there (101). In Ljubljana the MAE is slightly below the baseline but the MAPE is much worse. One listing causes this: a 16 m² studio at 250 EUR that the model estimates at 646 EUR (158 % error). Without it, the Ljubljana errors are 1 to 25 %. As with Poland, tuning that helps in-country does not reliably help here. With 10 to 20 listings per city, read this as "transfers to Maribor, inconclusive for Ljubljana".

## Germany + Poland combined (issue #10)

Run 2026-12-08. Code: `ml/combined.py`, run with `uv run python -m ml.combined` (needs both datasets). Same cleaning and same 80/20 splits (seed 42) as #8 and #9; the single-country rows below reproduce those sections exactly.

**Ensemble.** Average of the Germany and Poland models' estimated rents. Scored on #7 only: the two models use different features, so there is no shared in-country test set.

**Pooled.** One `HistGradientBoostingRegressor` on both training splits. Features are the union (the Poland list; German rows have no distances, left empty) plus `country`. Target is rent per m² relative to the city median, medians per country from its training split. **Size gap** (214,664 DE vs 30,260 PL training rows): no subsampling; sample weights give each country the same total weight. A Slovenian listing is neither country, so it is predicted once as DE and once as PL (each with that country's feature encoding) and the two are averaged. Best effort is chosen by 5-fold CV on the training splits among the same 5 settings as #8 and #9, scored by the mean of the two countries' MAPE (MAE mixes PLN and EUR): `loss="absolute_error"`, 400 iterations (CV 14.5 %, others 14.9 to 15.2 %). The single-country best-effort settings are the ones #8 and #9 chose.

**In-country test MAE** (MAPE in brackets):

| Run | Germany (EUR) | Poland (PLN) | Pooled on DE (EUR) | Pooled on PL (PLN) |
| --- | --- | --- | --- | --- |
| Baseline | 125 (17.7 %) | 741 (19.6 %) | | |
| Comparison | 110 (15.9 %) | 543 (14.4 %) | 111 (16.0 %) | 548 (14.5 %) |
| Best effort | 108 (15.2 %) | 512 (13.8 %) | 109 (15.4 %) | 529 (13.5 %) |

**Score on the Slovenian validation listings (#7)**, EUR/month (MAPE in brackets); "All" is the 30-listing mean.

| Model | Run | Maribor (20) | Ljubljana (10) | All (30) |
| --- | --- | --- | --- | --- |
| Median baseline | | 127 (20.5 %) | 115 (15.6 %) | 123 |
| Germany | comparison | 86 (16.1 %) | 105 (25.5 %) | 92 |
| Germany | best effort | 95 (17.9 %) | 96 (23.7 %) | 95 |
| Poland | comparison | 101 (16.4 %) | 103 (15.3 %) | 102 |
| Poland | best effort | 105 (17.1 %) | 131 (17.9 %) | 114 |
| Ensemble | comparison | 89 (15.4 %) | 91 (19.2 %) | 90 |
| Ensemble | best effort | 93 (16.5 %) | 110 (20.5 %) | 99 |
| Pooled | comparison | 82 (14.7 %) | 96 (21.4 %) | 87 |
| Pooled | best effort | 88 (15.6 %) | 103 (19.9 %) | 93 |

Pooling costs almost nothing in-country (within 1 to 3 % of each single model). On #7 the pooled model has the lowest MAE in both runs, but it is within 5 EUR of Germany alone overall, a gap of one or two listings with 30 listings. Ensemble and pooled do not clearly beat Germany alone; all Germany-containing models beat Poland alone and the median baseline in Maribor. Ljubljana MAPE stays above the baseline for every model that uses Germany, driven by the 16 m² studio noted in #8.

**Chosen setup:** pooled DE + PL (CONTEXT.md decision 6).

## Re-score on 60 validation listings (issue #16)

#16 grew `ml/validation_listings.csv` from 30 to 60 listings (30 per city, see PR #17). The #10 models were re-fit with `uv run python -m ml.combined` (same data, splits and settings; the in-country test MAEs match #10 exactly) and scored on all 60.

**Score on the validation listings**, MAE in EUR/month (MAPE in brackets); "All" is the 60-listing mean, next to the 30-listing value from #10.

| Model | Run | Maribor (30) | Ljubljana (30) | All (60) | All (30, #10) |
| --- | --- | --- | --- | --- | --- |
| Median baseline | | 115 (18.4 %) | 144 (19.7 %) | 129 | 123 |
| Germany | comparison | 84 (14.6 %) | 101 (14.5 %) | 93 | 92 |
| Germany | best effort | 92 (16.2 %) | 92 (13.0 %) | 92 | 95 |
| Poland | comparison | 102 (15.9 %) | 94 (12.2 %) | 98 | 102 |
| Poland | best effort | 105 (16.5 %) | 102 (12.9 %) | 104 | 114 |
| Ensemble | comparison | 89 (14.4 %) | 76 (10.9 %) | 82 | 90 |
| Ensemble | best effort | 92 (15.3 %) | 86 (11.7 %) | 89 | 99 |
| Pooled | comparison | 80 (13.5 %) | 79 (11.3 %) | 79 | 87 |
| Pooled | best effort | 89 (14.8 %) | 83 (11.2 %) | 86 | 93 |

**Paired bootstrap.** Per-listing absolute errors of the pooled model minus those of each other model, resampled 10,000 times with replacement within each city (30 + 30, seed 42). Negative means pooled is better.

| Run | Pooled minus | Mean (EUR) | 95 % CI | P(pooled not better) | Pooled better on |
| --- | --- | --- | --- | --- | --- |
| Comparison | Germany | −13.4 | −25.0 to −2.3 | 0.008 | 34/60 |
| Comparison | Poland | −18.8 | −33.7 to −3.5 | 0.007 | 40/60 |
| Comparison | Ensemble | −3.0 | −9.2 to +2.7 | 0.155 | 38/60 |
| Comparison | Baseline | −50.0 | −67.9 to −32.6 | < 0.001 | 46/60 |
| Best effort | Germany | −5.9 | −19.5 to +7.0 | 0.192 | 32/60 |
| Best effort | Poland | −17.5 | −32.0 to −3.2 | 0.007 | 40/60 |
| Best effort | Ensemble | −2.8 | −8.6 to +2.9 | 0.175 | 33/60 |
| Best effort | Baseline | −43.3 | −60.4 to −27.0 | < 0.001 | 46/60 |

The pooled model is still the lowest MAE in both runs. In the comparison run it now beats Germany alone by 13 EUR, a gap the bootstrap puts clearly below zero; in the best-effort run the gap (6 EUR) is still within noise. Pooled beats Poland alone and the median baseline in both runs. Pooled vs ensemble (about 3 EUR) cannot be told apart. With 30 Ljubljana listings, every model now beats the baseline there on MAE and MAPE; the 16 m² studio from #8 no longer dominates. As in #8 to #10, the in-country tuned settings score worse here than the defaults.

This supports decision 6 (pooled DE + PL), with the ensemble as an equal alternative on this evidence.

### Slovenian data search and validation listings (issue #16)

Searched 2026-12-15. This updates the #4 search above; nothing here changes the model. "Not stated" means the source's own page does not say.

**Slovenian rental data**, on the decision 2 criteria:

| Source | Rows in Maribor / Ljubljana | Rent definition | Features | Licence | Recency | Recommendation |
| --- | --- | --- | --- | --- | --- | --- |
| [najemnine.si](https://najemnine.si/en/) (medians of nepremicnine.net and Bolha ads) | No rows, only medians over 198 / 757 ads | Advertised rent; running costs, deposit and fees not included | None per apartment | CC BY 4.0 | Captured 11 Dec 2026 | **Don't use for training. Use as a check** on our city medians (below) |
| [GURS ETN](https://podatki.gov.si/dataset/evidenca-trga-nepremicnin) | Rental deals included; no bulk download on the open-data page (#3 covers the yearly archives) | Contracted rent | No exact location in the public viewer | Open-data page: no licence specified, points to GURS's general terms (CC BY 4.0, see #4) | Page updated Aug 2026 | **Don't use.** Quality problems as in #4; UIRS found ETN rents far below advertised ones (10.28 vs 17.82 EUR/m² in Ljubljana, 7.14 vs 11.28 in Maribor, Oct to Dec 2024, as reported by [KW Slovenia](https://kwslovenia.com/vsebine/blog/2877-oglasevane-najemnine-v-ljubljani-in-mariboru-kaj-pokazejo-podatki-in-cesa-ne)) |
| [UIRS ZNAJT](https://www.uirs.si/portals/0/dokumenti/znajt/znajt-letno-porocilo.pdf) ad analysis | 11,925 cleaned ads, Oct 2024 to Sep 2025 (per KW Slovenia); rows not published as far as we found | Advertised | Aggregates by city and room count | Not checked | Sep 2025 | **Don't use for training**; already our median source. Asking UIRS for rows is a new option next to Meganet (#4) |
| Paid scrapers of nepremicnine.net (e.g. on Apify) | Any | Advertised | As on the portal | The portal's terms forbid it | Live | **Don't use** |
| Kaggle, GitHub | No Slovenian rental dataset found | | | | | Nothing to use |

**Datasets with features we lack** (condition, furnished, coordinates):

| Source | What it adds | Why not now | Recommendation |
| --- | --- | --- | --- |
| [French ads](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0260405) (Chapelle and Eyméoud, 2022; about 4.3 million ads, Dec 2015 to Jan 2018) | Furnished or not, coordinates (about 40 % at address or neighbourhood level), size, rooms, lift, balcony | Rows only on request from Sciences Po (LIEPP); about 70 % of rents include some charges, a different rent definition; old | **Don't use now.** Best candidate if a third country is ever added |
| [Mid-term Rental Listings Geodatabase](https://zenodo.org/records/19171848) (13 European cities, 2025 and 2026, CC BY 4.0) | Coordinates | Files are restricted; size, condition and furnishing not stated; mid-term rentals; no Slovenia | **Don't use** |
| [Property Rental Listings](https://www.kaggle.com/datasets/harshalhonde/property-rental-listings-dataset/data) (Kaggle) | Reportedly a furnished flag | The page did not load, so country, size and origin are unverified | **Don't use** unless verified |
| GeoNames postcodes and cities (CC BY 4.0) | Approximate coordinates for the Germany rows | | **Used in #34**, not adopted |

**Can immo_data's `condition` be mapped to the validation listings?** Only roughly, and not from the columns we have. `condition` is filled for 75 % of the German rows and does carry signal. Median rent per m² relative to the city median (268,330 cleaned rows, not corrected for year built or size):

| `condition` | Rows | Relative rent | `condition` | Rows | Relative rent |
| --- | --- | --- | --- | --- | --- |
| first_time_use | 21,923 | 1.25 | modernized | 17,169 | 0.97 |
| mint_condition | 21,902 | 1.12 | well_kept | 66,494 | 0.95 |
| first_time_use_after_refurbishment | 15,670 | 1.08 | negotiable | 2,203 | 0.91 |
| refurbished | 26,939 | 0.99 | need_of_renovation | 1,361 | 0.87 |
| fully_renovated | 26,333 | 0.98 | (missing) | 68,333 | 0.99 |

Nepremicnine.net shows no condition class that we saw. It does show a **refurbishment year** ("adaptirano l. 2023") on many ads, which corresponds to immo_data's `lastRefurbish` (30 % filled). Mapping free-text condition by hand would be one person's judgement per listing; the refurbishment year is a fact anyone reads the same way. Poland has its own `condition` with only `premium` and `low` (28 % filled in June 2024), which fits neither. **Recommendation:** don't map `condition`. If a condition feature is tried, collect the refurbishment year with the listings and test `lastRefurbish`.

**Furnished:** many ads state it ("polno / delno opremljeno"), but neither training set has such a column; immo_data's `hasKitchen` (fitted kitchen) is not the same thing. Not usable without new training data.

**City medians.** najemnine.si's medians are above the 2024 UIRS values that scale every estimate: Maribor 12.13 vs 11.28 EUR/m² (+8 %), Ljubljana 18.89 vs 17.82 (+6 %). The methods differ, so this does not prove the UIRS values are outdated, but it points the same way as the Maribor underestimate in #37. Not changed here: it would change the model's output, so it is a team decision.

**Validation listings: still 60, target of 100 not reached.** On 2026-12-15 nepremicnine.net list pages were opened one by one in a browser. After about a dozen pages the portal answered one with a bot check (Cloudflare, HTTP 403), so collection stopped there. No listing was added: list pages don't say whether utilities are included, and the one ad that had been opened did not say either, so nothing met the #7 rule. The portal's robots.txt allows `/oglasi-oddaja/`, but its terms ban automated retrieval and allow copying single results only for personal, non-commercial use. **The remaining 40 listings should be collected by hand by a team member**, or requested from Meganet (#4). Also record the refurbishment year and furnishing then.

## Building features (issue #35)

Run 2026-12-13. Code: `ml/building.py`, run with `uv run python -m ml.building` (needs both datasets; it fits 20 pooled models, which took roughly 15 to 25 minutes on a busy machine). It adds five building features to the pooled model and compares against the current one with the same cleaning, 80/20 splits (seed 42), fitting and scoring as #10 and #16 (`ml.combined` functions, reached by patching `combined.pooled_features` for the experiment only; `POOLED_FEATURES`, `ml/train.py` and the production artifact are untouched). The "current" rows reproduce the #10 and #16 pooled numbers exactly.

**Features**, built from the fields all three sources share (size, rooms, floor, floor count, year built, lift); unknown stays empty:

- `ageBucket`: year built in 5 buckets (before 1946, 1946 to 69, 1970 to 89, 1990 to 2009, 2010 and later).
- `isGroundFloor`: floor is 0. Poland has no floor 0 (its ground floors are empty, as in #9), so for Poland rows and for Slovenian listings predicted as Poland this is 0 or empty, never 1.
- `isTopFloor`: floor above 0 and equal to the building's floor count.
- `walkUpFloors`: lift × floor, the floor number without a lift and 0 with one.
- `m2PerRoom`: size divided by rooms.

Placeholder values (Germany has floor or floor count 999, 2090 as year built, 999.99 rooms) count as unknown for these features only: floor and floor count above 60, year outside 1800 to 2025, rooms outside 1 to 20. On the 60 validation listings 13 have no building floor count and 1 no floor, so their top-floor flag is empty.

**Pooled model, in-country test MAE** and **validation MAE** (EUR/month, 60 listings), model seed 42; "current" is the production feature set. Settings: comparison run (defaults, what `ml/train.py` uses) and best effort (`absolute_error`, 400 iterations, the #10 choice, not re-selected).

| Run | Score | Current | Building | Difference |
| --- | --- | --- | --- | --- |
| Comparison | Germany test (EUR) | 111.1 | 111.0 | −0.10 (CI −0.18 to −0.02) |
| Comparison | Poland test (PLN) | 547.7 | 547.6 | −0.06 (CI −2.74 to +2.65) |
| Comparison | Validation Maribor | 79.9 | 80.5 | +0.64 (CI −4.75 to +6.18) |
| Comparison | Validation Ljubljana | 78.8 | 75.8 | −3.00 (CI −7.24 to +1.46) |
| Comparison | Validation all (60) | 79.4 | 78.2 | −1.18 (CI −4.49 to +2.30) |
| Best effort | Germany test (EUR) | 109.2 | 109.1 | −0.01 (CI −0.09 to +0.08) |
| Best effort | Poland test (PLN) | 528.8 | 528.9 | +0.11 (CI −3.13 to +3.33) |
| Best effort | Validation Maribor | 89.0 | 93.0 | +3.94 (CI −0.59 to +9.29) |
| Best effort | Validation Ljubljana | 83.1 | 80.8 | −2.28 (CI −8.42 to +3.10) |
| Best effort | Validation all (60) | 86.1 | 86.9 | +0.83 (CI −2.93 to +4.59) |

**Paired bootstrap** as in #16: per-row absolute error of the building model minus the current one, 10,000 resamples with replacement (validation: within each city, 30 + 30; per-city rows: within that city; in-country test sets: all rows), seed 42; negative is better. `ml/building.py` has this as `paired_bootstrap`. The Germany comparison-run gain of 0.10 EUR (0.1 %) has a CI that excludes zero only because the test set has 53,666 rows; it is far too small to matter. Everything else includes zero.

**Fit randomness.** The model's `random_state` also seeds the internal early-stopping split, so refitting with another seed changes the scores. Over model seeds 42, 0, 1, 2, 3 the validation MAE (current → building) in the comparison run ranges 78.4 to 81.2 → 78.2 to 81.7 (mean 79.9 → 79.6), and in the best-effort run 83.7 to 87.2 → 86.3 to 89.6 (mean 85.7 → 87.9). The seed-to-seed spread of one model (about 3 to 4 EUR) is as large as any difference between the two feature sets. Poland test MAE moves by up to 6 PLN between seeds, in both directions.

**Result.** The building features do not help. In-country test MAE is unchanged (Germany within 0.1 EUR, Poland within noise); on the validation listings the comparison run is 1.2 EUR better and the best-effort run 0.8 EUR worse, both within the bootstrap CI and within fit-seed noise. Trees on the raw floor, floor count, year and rooms columns already capture these interactions.

**Recommendation: don't adopt.** Keep `POOLED_FEATURES` (`ml/combined.py`) and the production artifact as they are; no retrain needed. If the validation set grows a lot and this is worth revisiting, the change would be extending `combined.pooled_features` (and so `POOLED_FEATURES` in `ml/train.py` metadata) with `building.add_building`, plus a new artifact from JovanObr.

## Second model family (issue #36)

Run 2026-12-13. Code: `ml/second_model.py`, run with `uv run python -m ml.second_model` (needs both datasets; about 2 minutes on 16 cores). Production model, artifact and `ml/train.py` are untouched.

**Setup.** One alternative family: scikit-learn `RandomForestRegressor` (100 trees, `max_features=0.5`, seed 42), the cheapest competitive option and already a dependency. It uses exactly the pooled setup of #10: same cleaning, same 80/20 splits (seed 42), same production features (no #35 features), same target (rent per m² relative to the city median), same equal-weight-per-country sample weights, same DE + PL averaging for Slovenian listings; only the estimator changes (`fit_pooled(..., estimator=...)` in `ml/combined.py`). Light tuning on the training splits only: `min_samples_leaf` in 2, 5, 20, 50 by the same 5-fold CV and score as #10 (mean of DE and PL MAPE): 14.3 %, 14.5 %, 15.0 %, 15.3 %, so leaf 2 was chosen. The best value is at the edge of the grid (leaf 1 would be fully grown trees); not explored further. The validation listings were not used for any choice.

**Comparison.** The production model is the pooled `HistGradientBoostingRegressor` with defaults (comparison run), fit on the 80 % training split like the forest, not the all-rows artifact. Its numbers reproduce #10 and #16 exactly.

**In-country test MAE** (MAPE in brackets):

| Model | Germany (EUR) | Poland (PLN) |
| --- | --- | --- |
| Gradient boosting (production) | 111 (16.0 %) | 548 (14.5 %) |
| Random forest, leaf 2 | 108 (15.6 %) | 464 (12.7 %) |

**Score on the 60 validation listings**, MAE in EUR/month (MAPE in brackets):

| Model | Maribor (30) | Ljubljana (30) | All (60) |
| --- | --- | --- | --- |
| Gradient boosting (production) | 80 (13.5 %) | 79 (11.3 %) | 79 |
| Random forest, leaf 2 | 85 (14.7 %) | 75 (11.0 %) | 80 |

**Paired bootstrap**, forest minus production, per-row absolute error, 10,000 resamples, seed 42, `ml.building.paired_bootstrap` as in #35 (negative means the forest is better). In-country rows are one group each; validation listings are resampled within each city.

| Set | Mean | 95 % CI | P(forest not better) | Forest better on |
| --- | --- | --- | --- | --- |
| Germany test (EUR, n = 53,666) | −2.73 | −3.25 to −2.22 | < 0.001 | 27,831 (52 %) |
| Poland test (PLN, n = 7,565) | −83.21 | −92.12 to −74.66 | < 0.001 | 4,381 (58 %) |
| Validation (EUR, n = 60) | +0.57 | −6.48 to +7.70 | 0.555 | 28 (47 %) |

**Recommendation: keep gradient boosting.** The forest is better in-country, and the intervals exclude 0 in both countries (about 2 % lower MAE in Germany, 15 % in Poland). It ties on the Slovenian validation listings: +0.6 EUR with a CI that includes 0, so within noise. Slovenia is what the app serves and the only place the in-country gain could matter, so there is no evidence for retraining and republishing the artifact. Caveats on the in-country gain: the split is random by listing, so relisted apartments appear in both train and test (see #9), which favours a forest with 2-row leaves; a forest like this is also a much larger artifact than boosted trees (size not measured). If more validation listings later show the forest ahead, JovanObr can retrain with it. The ensemble of the two families was not tried.

## Prediction interval (issue #32)

Run 2026-12-14. Code: `ml/interval.py`, run with `uv run python -m ml.interval` (needs both datasets). The interval is used in production: `ml/train.py` saves it as `artifacts/rent_interval.joblib` and `/analyze` returns it as `estimatedRentRange`.

**Setup.** Two `HistGradientBoostingRegressor` models with quantile loss, at the 10th and 90th percentile (`combined.QUANTILES`, `combined.fit_interval`). Everything else is the pooled point model's setup (#10): same cleaning, target (rent per m² relative to the city median), features, equal-weight-per-country sample weights and DE + PL averaging for Slovenian listings. The three models are fitted separately, so where a bound crosses the point estimate it is moved onto it (`combined.ordered_interval`); the range always contains the estimate. Averaging the two countries' quantiles is not itself a quantile of anything, so the coverage below is what says whether the range is honest. Fit on the 80 % training split (seed 42) for this report; no setting was chosen on the validation listings.

**Coverage**, share of actual rents inside the range (nominal 80 %), and median range width:

| Set | n | Coverage | Below / above the range | Median width |
| --- | --- | --- | --- | --- |
| Germany test (EUR) | 53,666 | 79.9 % | | 235 EUR |
| Poland test (PLN) | 7,565 | 77.3 % | | 1,267 PLN |
| Validation, Maribor | 30 | 76.7 % | 3.3 % / 20.0 % | 263 EUR |
| Validation, Ljubljana | 30 | 93.3 % | 6.7 % / 0.0 % | 311 EUR |
| Validation, all | 60 | 85.0 % | 5.0 % / 10.0 % | 308 EUR |

The production interval (fit on all rows, `ml.train`) covers 88 % of the 60 validation listings.

**Reading.** In-country coverage is close to the nominal 80 %. On Slovenian listings the range is honest overall but wide (about ±150 EUR around a typical 600 EUR rent): it is wide enough to absorb the domain shift rather than because the model is sure. The misses lean one way per city: Maribor asking rents land above the range 20 % of the time, Ljubljana's almost never, which matches the model underestimating Maribor more often (see #37). With 30 listings per city a coverage figure is ±8 points or so, so these are signs, not findings. Narrower quantiles (e.g. 20th–80th) were not tried.

## Error analysis by segment (issue #37)

Run 2026-12-14. Code: `ml/errors.py`, run with `uv run python -m ml.errors` (needs both datasets and the artifact in `artifacts/`). No model change.

**Setup.** In-country test sets: the production setup fit on the 80 % training split (seed 42), as in #10 and #36. Validation listings: the production artifact (`pooled-2026-12-14`, the #32 retrain; its point model scores the same as `pooled-2026-12-08`). Segments: city (in the test sets, the 10 cities with the most test rows, the rest pooled as "other cities": Germany has 419 cities, Poland 15); size (< 35, 35–50, 50–70, 70+ m²); rooms (1, 2, 3, 4+; 1.5 counts as 1); building age (before 1960, 1960–89, 1990–2009, 2010+); floor (ground, 1–3, 4+). Bin edges were fixed before looking at results. Missing values and the Germany placeholders (year 999 / 2090, floor 999) are their own "unknown" segment. The comparison is MAPE, not MAE, since rent and so MAE grow with size. A segment is **clearly worse** when it has at least 8 rows, the bootstrap 95 % CI of its MAPE lies above the set's overall MAPE, and its MAPE is at least 1.1 times the overall (with 50k test rows even a 0.5-point gap is "significant"). Bias is the mean of estimate minus actual (negative: the model estimates too low).

**Clearly worse segments.**

| Set | Overall MAPE | Segment | n | MAPE (95 % CI) | Bias |
| --- | --- | --- | --- | --- | --- |
| Germany test | 16.0 % | München | 954 | 28.8 % (27.1–30.5) | +193 EUR |
| Germany test | 16.0 % | Berlin | 2,089 | 26.9 % (25.9–27.9) | +12 EUR |
| Germany test | 16.0 % | Frankfurt am Main | 799 | 26.6 % (25.1–27.9) | +95 EUR |
| Germany test | 16.0 % | Hamburg | 800 | 23.4 % (22.0–24.8) | +47 EUR |
| Germany test | 16.0 % | < 35 m² | 3,157 | 21.7 % (20.9–22.4) | −2 EUR |
| Germany test | 16.0 % | 1 room | 6,160 | 19.9 % (19.4–20.5) | −1 EUR |
| Poland test | 14.5 % | Katowice | 259 | 20.5 % (18.2–23.0) | +165 PLN |
| Poland test | 14.5 % | Bydgoszcz | 140 | 18.0 % (15.4–20.5) | +159 PLN |
| Poland test | 14.5 % | other cities (5) | 328 | 16.2 % (14.8–17.7) | +55 PLN |
| Poland test | 14.5 % | 70+ m² | 1,311 | 18.5 % (17.7–19.4) | −117 PLN |
| Poland test | 14.5 % | 4+ rooms | 612 | 19.4 % (18.1–20.6) | −46 PLN |
| Poland test | 14.5 % | 3 rooms | 1,884 | 16.0 % (15.4–16.5) | −78 PLN |
| Poland test | 14.5 % | built before 1960 | 633 | 17.2 % (16.1–18.4) | −32 PLN |
| Poland test | 14.5 % | building age unknown | 2,124 | 17.1 % (16.6–17.7) | −23 PLN |

No validation segment is clearly worse: with 30 or fewer listings per segment every CI includes the overall 12.3 %. The ones that lean worse:

| Validation segment | n | MAPE (95 % CI) | Bias |
| --- | --- | --- | --- |
| All | 60 | 12.3 % | |
| Maribor | 30 | 13.2 % (8.8–18.6) | −42 EUR |
| Ljubljana | 30 | 11.3 % (8.6–14.3) | +9 EUR |
| < 35 m² | 26 | 15.2 % (10.7–20.2) | −46 EUR |
| Built before 1960 | 9 | 18.5 % (8.3–29.7) | +58 EUR |
| Floor unknown | 12 | 16.2 % (9.9–23.6) | +28 EUR |

**Findings and recommendations.**

1. **The largest, most expensive German cities are the worst of all** (München 28.8 %, Berlin 26.9 %, Frankfurt 26.6 %, Hamburg 23.4 %, against 16.0 % overall); smaller cities such as Chemnitz and Magdeburg are near 11 %. Rents within a big city vary most with location, and the Germany data has no coordinates, so the model only knows the city median. Ljubljana, the more expensive covered city, does not show this on the validation listings (11.3 %), but it is a reason to try **location features** (#34). In Poland Katowice and Bydgoszcz are worse, without a clear pattern; Warszawa is underestimated (bias −206 PLN) but not worse in MAPE.
2. **Small flats are the weak spot, and they are what students rent.** Under 35 m² is the worst size segment in Germany (21.7 % vs 16.0 %) and the worst on the validation listings (15.2 %, n = 26, underestimated by 46 EUR on average). A likely cause (not tested): small flats carry a per-flat premium that a per-m² target does not capture well. Recommendation: **UI caveat** for apartments under 35 m² ("estimates for small flats are less precise") next to the likely range from #32; worth a **feature to try** later (#34, or the m² per room feature from #35 on small flats only).
3. **Maribor is underestimated.** Bias −42 EUR on Maribor and +9 on Ljubljana; Maribor rents land above the #32 likely range 20 % of the time. The model's Maribor output is scaled by the 2024 UIRS median of 11.28 EUR/m², which may lag current asking rents. Recommendation: re-check that median when #16 brings more Maribor listings before touching the model; no coverage limit.
4. **Large flats (70+ m², 4+ rooms) are worse in Poland** and lean worse in Germany. Few students rent them; a **UI caveat** is enough, no coverage limit.
5. **Unknown or old building age is worse in Poland** (17.1 % and 17.2 %). Recommendation: in the app, **prompt for the year built** when it is left empty; no model change.
6. Floor does not matter much anywhere (all floor segments within 1 point in Germany and Poland).

These limits go into the model card (#40).

## Location features (issue #34)

Run 2026-12-15. Code: `ml/location.py`, run with `uv run python -m ml.location` (needs both datasets and the two GeoNames files below; it fits 15 pooled models). Production features, `ml/train.py` and the artifact are untouched.

**Why.** The production model already has `centreDistance` and `collegeDistance`, but both are empty for every German row, so it learns the effect of location from Poland only. #37 found the largest German cities to be the worst segment.

**Features and what each country can supply:**

| Feature | Germany | Poland | Slovenian listings |
| --- | --- | --- | --- |
| `centreDistance` (km to the city centre) | **New:** from the postcode's point to the city's point. immo_data has no coordinates, only postcodes | In the dataset | From `lat`/`lon`, as in production |
| `logPopulation` (log10 of city population) | **New** | **New** | **New** |
| `collegeDistance` | Still empty: no college locations collected | In the dataset | From `lat`/`lon`, as in production |

German distances are known for 56.5 % of rows (median 2.9 km; Poland 3.5 km). The rest are mostly rural districts (*Landkreise*), which have no single centre, plus unknown postcodes and distances over 30 km, treated as a wrong match; all stay empty. A postcode point is an area average, and in some cities several postcodes share one point (Leipzig: 31 entries, 16 points), so German distances are coarse. Validation listings without coordinates also have no distance.

**Data.** [GeoNames](https://www.geonames.org), licence CC BY 4.0 (credit GeoNames). Download [DE.zip](https://download.geonames.org/export/zip/DE.zip) (postcodes, 0.4 MB) and [cities15000.zip](https://download.geonames.org/export/dump/cities15000.zip) (cities, 3.4 MB) into `ml/data/geonames/` and leave them zipped.

**Setup.** Same cleaning, 80/20 splits (seed 42), target, weights, default settings and scoring as the production setup in #10, #16 and #35; "current" reproduces their numbers exactly. Adoption rule, written into `ml/location.py` before the first run: the 95 % CI on all validation listings lies below 0, the mean over five model seeds is better too, and neither in-country MAE is clearly worse.

**MAE**, model seed 42:

| Score | Current | Centre distance | Centre distance + population |
| --- | --- | --- | --- |
| Germany test (EUR) | 111.1 | 106.7 | 102.1 |
| Poland test (PLN) | 547.7 | 554.4 | 532.0 |
| Validation Maribor (30) | 79.9 | 80.9 | 83.3 |
| Validation Ljubljana (30) | 78.8 | 72.6 | 79.3 |
| Validation all (60) | 79.4 | 76.8 | 81.3 |
| Validation all, mean of 5 seeds | 79.8 | 77.3 | 80.8 |

**Paired bootstrap** against the current model (`ml.building.paired_bootstrap`, 10,000 resamples, seed 42; negative is better):

| Set | Centre distance | Centre distance + population |
| --- | --- | --- |
| Germany test (n = 53,666) | −4.39 (CI −4.77 to −4.02) | −9.01 (CI −9.53 to −8.49) |
| Germany test, rows with a distance (n = 30,458) | −7.33 (CI −7.97 to −6.68) | −15.36 (CI −16.28 to −14.47) |
| Poland test (PLN, n = 7,565) | +6.76 (CI +3.71 to +9.86) | −15.64 (CI −21.65 to −9.83) |
| Validation Maribor | +1.01 (CI −4.90 to +7.77) | +3.46 (CI −5.54 to +12.50) |
| Validation Ljubljana | −6.21 (CI −12.70 to +0.44) | +0.46 (CI −9.33 to +11.51) |
| Validation all (60) | −2.60 (CI −7.11 to +2.04) | +1.96 (CI −4.67 to +8.85) |

**Result: not adopted.**

- *Centre distance* clearly helps in Germany (4 % lower MAE) but makes Poland slightly worse (1 %). On the Slovenian listings it is 2.6 EUR better, with a CI that includes 0. All of that gain is in Ljubljana, and the five-seed mean agrees in direction. This is the most promising feature tried so far, but not evidence enough.
- *Population* gives the largest in-country gains and none on the Slovenian listings. A likely reason (not tested): it nearly identifies the city, so the model learns each city's own level, and that does not carry over to cities it has never seen.

**Recommendation.** Keep the production model. Re-run `ml.location` when the validation set reaches 100 listings (#16). If centre distance passes the rule then, the adoption step is to have `ml/germany.py` supply `centreDistance` and retrain.
