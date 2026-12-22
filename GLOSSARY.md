# Roomzy

Roomzy helps students judge rental apartments they found, by estimating rent with an ML model and scoring how well each apartment fits their own preferences.

## Rent

**Asking rent**:
The monthly rent stated in a listing the student entered.
_Avoid_: price, listing price

**Estimated rent**:
The monthly rent the model predicts for an apartment from its characteristics; never derived from the asking rent.
_Avoid_: predicted price, price prediction, valuation

## Listing

**Listing picture**:
A screenshot or camera photo of one listing, used only to fill in the apartment form and never kept.
_Avoid_: scan, import, upload

## Suitability

**Preferences**:
The student's single profile of budget, target size, destination and desired amenities that a suitability score is measured against.
_Avoid_: settings, filters, profile

**Suitability score**:
A personal 0–10 measure of how well one apartment matches the student's preferences; not an objective quality rating.
_Avoid_: rating, apartment score, grade

**Score component**:
One criterion of the suitability score (affordability, size, location, amenities), each shown on its own.
_Avoid_: factor, sub-score

## App

**Settings**:
How the app looks and reads on this phone: its theme and language. Never part of an Analysis or a suitability score.
_Avoid_: preferences, profile, account

## Results

**Analysis**:
One snapshot of results (estimated rent, suitability score, location results) for one apartment at one point in time.
_Avoid_: evaluation, report, result

**Coverage**:
The cities where Roomzy gives an estimated rent: Maribor and Ljubljana. Outside them no estimated rent is given.
_Avoid_: region, supported area
