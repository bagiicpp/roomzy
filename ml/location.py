"""Issue #34: location feature family on top of the pooled rent model.

The production model has `centreDistance` and `collegeDistance`, but both are
empty for every German row. This experiment adds location features that can be
computed the same way for Germany, Poland and the Slovenian listings:

- `centreDistance` for Germany too: km from the listing's postcode point to the
  centre of its city. Rural districts (Landkreise) have no single centre: empty.
- `logPopulation` (second variant): log10 of the city's population.

The production feature list, ml/train.py and the artifact are not touched; the
features are patched in for the experiment only, as in ml/building.py. Needs
both rent datasets and two GeoNames files (CC BY 4.0, https://www.geonames.org)
in `ml/data/geonames/`, left zipped:

    https://download.geonames.org/export/zip/DE.zip
    https://download.geonames.org/export/dump/cities15000.zip

    uv run python -m ml.location

Adoption rule, fixed before the first run: on all validation listings the paired
bootstrap 95 % CI (seed 42) lies below 0, the mean over MODEL_SEEDS is better
too, and neither in-country test MAE is clearly worse.
"""

import re
import unicodedata
import zipfile
from contextlib import contextmanager, nullcontext
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml import building, combined, evaluate, germany, poland
from ml.building import MODEL_SEEDS, paired_bootstrap
from ml.combined import SINGLE
from ml.poland import SEED, TEST_SIZE

GEONAMES_DIR = Path(__file__).parent / "data" / "geonames"
MAX_CENTRE_KM = 30  # farther than this, the postcode or the city match is wrong
VARIANTS = {
    "centre": ["centreDistance"],
    "centre + population": ["centreDistance", "logPopulation"],
}


def read_geonames(file: str, columns: dict[int, str]) -> pd.DataFrame:
    """The chosen columns of one zipped, tab-separated GeoNames file, as text."""
    path = GEONAMES_DIR / file
    with zipfile.ZipFile(path) as z, z.open(f"{path.stem}.txt") as f:
        df = pd.read_csv(
            f, sep="\t", header=None, quoting=3, dtype=str, keep_default_na=False
        )
    return df[list(columns)].rename(columns=columns)


def normalise(name: str) -> str:
    """'Halle_Saale', 'Halle (Saale)' -> 'halle saale'; accents dropped."""
    text = name.lower().replace("ß", "ss").replace("ł", "l")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def city_table(cities: pd.DataFrame) -> dict[tuple[str, str], tuple]:
    """{(country, normalised name): (lat, lon, population)}; largest city wins."""
    table: dict[tuple[str, str], tuple] = {}
    cities = cities.assign(population=cities["population"].astype(int))
    for r in cities.sort_values("population", ascending=False).itertuples():
        for name in [r.name, *r.alternates.split(",")]:
            value = (float(r.lat), float(r.lon), r.population)
            table.setdefault((r.country, normalise(name)), value)
    return table


def load_cities() -> dict[tuple[str, str], tuple]:
    columns = {
        1: "name",
        3: "alternates",
        4: "lat",
        5: "lon",
        8: "country",
        14: "population",
    }
    cities = read_geonames("cities15000.zip", columns)
    return city_table(cities[cities["country"].isin(["DE", "PL", "SI"])])


def load_postcodes() -> pd.DataFrame:
    """Mean lat/lon of the GeoNames places in each German postcode."""
    points = read_geonames("DE.zip", {1: "postcode", 9: "lat", 10: "lon"})
    points = points.astype({"lat": float, "lon": float})
    return points.groupby("postcode")[["lat", "lon"]].mean()


def haversine_km(lat1, lon1, lat2, lon2) -> np.ndarray:
    """poland.distance_km for whole columns."""
    lat1, lon1, lat2, lon2 = (
        np.radians(np.asarray(v, float)) for v in (lat1, lon1, lat2, lon2)
    )
    a = (
        np.sin((lat2 - lat1) / 2) ** 2
        + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    )
    return 6371 * 2 * np.arcsin(np.sqrt(a))


def log_population(names: pd.Series, country: str, cities: dict) -> np.ndarray:
    found = [cities.get((country, normalise(n))) for n in names]
    return np.array([np.log10(f[2]) if f else np.nan for f in found])


def add_germany(df: pd.DataFrame, postcodes: pd.DataFrame, cities: dict):
    """Add `centreDistance` and `logPopulation`; needs a `postcode` column."""
    unique = df["city"].unique()
    match = {n: cities.get(("DE", normalise(n))) for n in unique}
    centre = np.array([(match[n] or (np.nan,) * 3)[:2] for n in df["city"]], float)
    point = postcodes.reindex(df["postcode"])
    km = haversine_km(point["lat"], point["lon"], centre[:, 0], centre[:, 1])
    population = {n: np.log10(m[2]) if m else np.nan for n, m in match.items()}
    return df.assign(
        centreDistance=np.where(km <= MAX_CENTRE_KM, km, np.nan),
        logPopulation=df["city"].map(population),
    )


def load_germany(postcodes: pd.DataFrame, cities: dict) -> pd.DataFrame:
    """germany.clean(germany.load_rent()), same rows and order, with location."""
    df = germany.clean(germany.load_rent())
    raw = pd.read_csv(germany.DATA_CSV, usecols=["geo_plz"], dtype=str)
    postcode = raw["geo_plz"].str.zfill(5).loc[df.index]  # 1067 -> 01067 (Dresden)
    return add_germany(df.assign(postcode=postcode), postcodes, cities)


@contextmanager
def location_features(columns: list[str], cities: dict):
    """Make every combined.* function use `columns` for all three countries."""

    def slovenian(module):
        def features(listings):
            names = pd.Series([x["city"] for x in listings])
            x = module.slovenian_features(listings)
            distance = poland.slovenian_features(listings)["centreDistance"]
            return x.assign(
                centreDistance=distance,
                logPopulation=log_population(names, "SI", cities),
            )

        return features

    def adapter(module):
        return SimpleNamespace(
            features=lambda df: module.features(df).assign(
                **{c: df[c] for c in columns}
            ),
            slovenian_features=slovenian(module),
        )

    adapters = {c: adapter(m) for c, m in SINGLE.items()}
    names = list(dict.fromkeys([*combined.POOLED_FEATURES, *columns]))
    with (
        mock.patch.dict(SINGLE, adapters),
        mock.patch.object(combined, "POOLED_FEATURES", names),
    ):
        yield


def main() -> None:
    cities, postcodes = load_cities(), load_postcodes()
    pl = poland.clean(poland.load_rent())
    pl["logPopulation"] = log_population(pl["city"], "PL", cities)
    data = {"DE": load_germany(postcodes, cities), "PL": pl}
    for c, df in data.items():
        known = df[["centreDistance", "logPopulation"]].notna().mean()
        print(
            f"{c}: {len(df)} rows, centreDistance known {known.iloc[0]:.1%},"
            f" logPopulation {known.iloc[1]:.1%},"
            f" median centreDistance {df['centreDistance'].median():.1f} km"
        )
    split = {
        c: train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
        for c, df in data.items()
    }
    train = {c: s[0] for c, s in split.items()}
    test = {c: s[1] for c, s in split.items()}
    listings = evaluate.load_listings()
    city = np.array([x["city"] for x in listings])

    errors = {}  # {(variant, seed): {"DE", "PL", "SI": absolute error per row}}
    for name in ["current", *VARIANTS]:
        for seed in MODEL_SEEDS:
            patch = (
                location_features(VARIANTS[name], cities)
                if name in VARIANTS
                else nullcontext()
            )
            with patch:
                errors[name, seed] = building.run(
                    train, test, listings, {}, seed, building=False
                )
            e = errors[name, seed]
            print(
                f"{name:20s} seed {seed:2d}: DE {e['DE'].mean():.1f} EUR,"
                f" PL {e['PL'].mean():.1f} PLN, validation {e['SI'].mean():.1f} EUR"
                f" (Maribor {e['SI'][city == 'Maribor'].mean():.1f},"
                f" Ljubljana {e['SI'][city == 'Ljubljana'].mean():.1f})",
                flush=True,
            )

    # Rows of the DE test set that got a distance, the ones the feature can help.
    de = test["DE"][test["DE"]["city"].isin(poland.city_medians(train["DE"]).index)]
    has_distance = de["centreDistance"].notna().to_numpy()
    for name in VARIANTS:
        new, cur = errors[name, SEED], errors["current", SEED]
        diff = {k: new[k] - cur[k] for k in new}
        print(f"\npaired bootstrap, {name} minus current, seed {SEED}:")
        for label, d, groups in (
            ("DE test", diff["DE"], np.zeros(len(diff["DE"]))),
            (
                "DE with distance",
                diff["DE"][has_distance],
                np.zeros(has_distance.sum()),
            ),
            ("PL test", diff["PL"], np.zeros(len(diff["PL"]))),
            ("validation", diff["SI"], city),
            *((c, diff["SI"][city == c], city[city == c]) for c in np.unique(city)),
        ):
            b = paired_bootstrap(d, groups)
            print(
                f"  {label:17s} n={b['n']:5d} mean {b['mean']:+.2f}"
                f" CI {b['lo']:+.2f} to {b['hi']:+.2f}"
                f" P(not better) {b['p_not_better']:.3f}"
                f" better on {b['better_on']}/{b['n']}"
            )
        means = [errors[name, s]["SI"].mean() for s in MODEL_SEEDS]
        base = [errors["current", s]["SI"].mean() for s in MODEL_SEEDS]
        print(f"  mean over seeds: {np.mean(base):.1f} -> {np.mean(means):.1f}")


if __name__ == "__main__":
    main()
