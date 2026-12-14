# ML

Rent model code. Findings and results are in `data-sources.md`.

## Production model (#20)

The backend loads one artifact: the pooled Germany + Poland model (CONTEXT.md decision 6). It is published as a GitHub Release asset, not committed.

### Rebuild

1. Put the data in place: `immo_data.csv` in `ml/data/germany/` (see `germany.py`) and the eight `apartments_rent_pl_*.csv` files in `ml/data/poland/` (see `poland.py`).
2. Train on all rows and save:

   ```
   uv run python -m ml.train
   ```

   This writes `artifacts/rent_model.joblib` (the model), `artifacts/rent_interval.joblib` (the 10th and 90th percentile models behind the likely range, #32) and `artifacts/rent_model.json` (model version, features, training date, rows per country, validation MAE and range coverage on `validation_listings.csv`).

### Publish

Create a release named after the model version in `rent_model.json`, with all three files attached:

```
gh release create model-pooled-YYYY-MM-DD artifacts/rent_model.joblib artifacts/rent_interval.joblib artifacts/rent_model.json --title "Rent model pooled-YYYY-MM-DD"
```

(or on GitHub: Releases → Draft a new release, new tag `model-pooled-YYYY-MM-DD`, attach the three files.) The backend serves a release without `rent_interval.joblib` too, just without the likely range.

### Download

```
gh release download model-pooled-YYYY-MM-DD -R bagiicpp/roomzy -D artifacts
```

or directly: `https://github.com/bagiicpp/roomzy/releases/download/model-pooled-YYYY-MM-DD/rent_model.joblib` (same for `rent_interval.joblib` and `rent_model.json`).

Load it with `ml.train.load()`. The model is a pickled scikit-learn object: load it with the scikit-learn version recorded in `rent_model.json` (the one in `uv.lock`).
