# Model Card: Roomzy rent model

Version `pooled-2026-12-22`, trained 2026-12-22. Numbers come from [ml/data-sources.md](../ml/data-sources.md) and the artifact's `rent_model.json`. How to rebuild, publish and load it: [ml/README.md](../ml/README.md).

`render.yaml` points the deployed backend at this version (#32). The previous one, `pooled-2026-12-08`, scores the same on point estimates but has no likely range.

## What it does

Estimates the **monthly asking rent of an apartment in Maribor or Ljubljana**, in EUR, excluding utilities and deposits, from its characteristics. The listing's own asking rent is never an input.

- **Model:** scikit-learn `HistGradientBoostingRegressor`, default settings. Two more with quantile loss (10th and 90th percentile) give the likely range.
- **Target:** rent per m² relative to the city's median rent per m². Estimated rent = prediction × city median × size, with medians of 11.28 EUR/m² (Maribor) and 17.82 EUR/m² (Ljubljana) from UIRS's analysis of rental ads, October to December 2024.
- **Slovenian apartments** belong to neither training country, so each is predicted once as German and once as Polish, and the two are averaged.

## Intended use

- **For:** students judging whether the asking rent of one apartment they found is in a plausible range, next to its likely range and explanation.
- **Not for:** setting rents, valuing property, legal or tax purposes, detecting fraud, rooms or shared flats, short-term lets, or anywhere outside Maribor and Ljubljana. The backend gives no estimate more than 10 km from either city centre.

## Training data

No usable Slovenian rental dataset was found, so the model is trained on two foreign ones and **has never seen a Slovenian apartment in training**.

| | Germany | Poland |
| --- | --- | --- |
| Source | [Apartment rental offers in Germany](https://www.kaggle.com/datasets/corrieaar/apartment-rental-offers-in-germany) (ImmoScout24) | [Apartment Prices in Poland](https://www.kaggle.com/datasets/krzysztofjamroz/apartment-prices-in-poland) |
| Rows after cleaning | 268,330 | 37,825 |
| Period | Sep 2018 to Feb 2020 | Nov 2023 to Jun 2024 |
| Rent | `baseRent`, without service charge or heating | Advertised rent; assumed to exclude the administrative fee (unverified) |
| Licence | Research purposes only | Apache 2.0 |

Cleaning removes listings without a positive rent or size, below 40 % of their city's median per m² and, in Germany, above 4 times it. Both countries get the same total weight in training.

## Features

Size, rooms, floor, floors in the building, year built, balcony, lift, distance to the city centre, distance to the nearest college, and country. A missing value is allowed and stays missing. Both distances are empty for all German rows, because that dataset has no coordinates.

Not known to the model: condition, furnishing, energy efficiency, heating, view, noise, parking.

## Performance

**On 60 Slovenian validation listings** (30 per city, nepremicnine.net, seen November and December 2026), never used for training or for tuning settings (the pooled setup was chosen partly on the first 30, decision 6):

| | n | Model MAE | Model MAPE | Baseline MAE (city median × size) |
| --- | --- | --- | --- | --- |
| Maribor | 30 | 79 EUR/month | 13.2 % | 115 EUR/month |
| Ljubljana | 30 | 79 EUR/month | 11.3 % | 144 EUR/month |
| All | 60 | 79 EUR/month | 12.3 % | 129 EUR/month |

In the evaluation on the 80 % training split, the model beats the baseline by 50 EUR/month (95 % CI 33 to 68).

**On held-out listings from the training countries** (same setup, fit on 80 %):

| | Listings | Model MAE | MAPE | Baseline MAE |
| --- | --- | --- | --- | --- |
| Germany | 53,666 | 111 EUR/month | 16.0 % | 125 EUR/month |
| Poland | 7,565 | 548 PLN/month | 14.5 % | 741 PLN/month |

**Likely range** (aims to contain 80 % of rents):

| | Rents inside the range |
| --- | --- |
| Germany test | 79.9 % |
| Poland test | 77.3 % |
| Validation listings, evaluation fit | 85.0 % (Maribor 76.7 %, Ljubljana 93.3 %) |
| Validation listings, production model | 88 % |

The range is wide: typically about 300 EUR from low to high.

## Explanation

Each estimate comes with SHAP contributions grouped into Size, Rooms, Floor, Building age, Balcony and lift, and Location. They add up exactly to the estimate. They describe how the model reached its number, not what causes rents. Model-wide importance is shown separately and labelled as such.

## Limitations

- **Domain shift.** The model transfers foreign price patterns to Slovenia; only the city medians are Slovenian.
- **Small validation set.** With 60 listings, differences under about 10 EUR can't be told from noise. The target is 100 (#16).
- **Asking rents, not paid rents.** Advertised rents can be well above contracted ones.
- **Ageing medians.** The 2024 medians scale every estimate. A December 2026 source shows medians 6 to 8 % higher, measured with a different method.
- **Maribor is underestimated** by 42 EUR on average on the validation listings, and 20 % of Maribor rents lie above the likely range.
- **Apartments under 35 m²**, which many students rent, are among the weakest: MAPE 15.2 % on the validation listings (n = 26), underestimated by 46 EUR on average, and 21.7 % in the German test set.
- **Large flats** (70 m² and up, 4 or more rooms) and **unknown or old building age** are worse in the Polish test set.
- **Coarse locations.** Many validation listings are placed at a neighbourhood or street point, so location effects are measured imprecisely.
- **Relisted apartments** may appear in both the training and test split, so in-country errors may be slightly optimistic.

## What was tried and not adopted

Tuned settings (#10), building features (#35), a random forest (#36) and location features (#34): some improved the German or Polish scores, none clearly improved the Slovenian one.

## Responsible use

The app shows the estimate with its likely range, explanation and model version, and gives no estimate when it has no basis for one. The estimate informs a decision; it does not establish the correct rent or show that a listing is genuine. Training data contains no names or contact details of landlords or tenants in the columns used.
