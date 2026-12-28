# Roomzy: Project Design

Describes the first version as built (2026-12-28). Decisions and their reasons are in [CONTEXT.md](../CONTEXT.md), terms in [GLOSSARY.md](../GLOSSARY.md).

## Problem and intended users

Students searching for a rental apartment must compare asking rents, apartment characteristics and locations across separate listings. A low asking rent may come with a poor location, while a more expensive apartment may better match the student's needs. Listings alone do not provide a consistent comparison.

Roomzy is a mobile application that helps students evaluate apartments they have found. It estimates monthly rent from an apartment's characteristics and presents a separate, personal suitability score. The application supports a decision; an estimate does not establish the correct market price or guarantee that a listing is genuine.

The primary user is a student seeking an apartment near a university or another chosen destination. A secondary use is comparing two apartments before arranging viewings.

## Scope

The first version follows one complete journey: set preferences, enter an apartment, get its Analysis, save it, and compare it with another apartment.

- Students type apartment details, or fill most of them in from a listing picture and check them. Listings are not imported from a link or a portal.
- Coverage is Maribor and Ljubljana. Elsewhere there is no estimated rent; the rest of the Analysis still works.
- Rent is EUR per month, excluding utilities and deposits.
- Preferences, Settings and saved apartments stay on the device. There are no accounts and no synchronization.
- The backend computes the whole Analysis in one request. Model training runs separately.
- The app is available in English and Slovenian, in a light and a dark theme.

## Main functionality

| Feature | Behavior |
| --- | --- |
| Preferences | Budget, target size, destination, desired amenities and the weight of each score component. All optional. They have their own tab; the first launch shows them on a welcome screen that can be skipped. |
| Apartment entry | Asking rent, size, rooms and location are required. Floor, building floors, year built, balcony and lift are optional and can stay unknown. Furnished and parking can be ticked. |
| Fill in from a picture | A screenshot or a camera photo of one listing fills the empty fields of the form. The student checks them, picks the location and starts the Analysis. |
| Estimated rent | A rent from the ML model with its likely range and model version, or the reason there is none. |
| Explanation | How much size, rooms, floor, building age, balcony and lift, and location moved this estimate. Model-wide importance is shown separately. |
| Suitability score | 0 to 10 from affordability, location, size and amenities, each shown with its weight. |
| Location results | Walking and cycling time to the destination; groceries, transit stops, pharmacies and gyms within 1 km, with the walking distance to the nearest. |
| Saved apartments | Stored on the device with their latest Analysis, readable offline. Marked outdated when preferences change, and can be re-analyzed or deleted. |
| Compare | Two saved apartments side by side on the same criteria. |
| Settings | Theme (light or dark) and language (English or Slovenian), each following the phone until the student chooses. Never part of an Analysis. |

## Estimated rent and suitability are separate

The estimated rent answers: "What monthly rent does the model predict for this apartment?" The asking rent is compared with it afterwards and is never a model input.

The suitability score answers: "How well does this apartment match this student's preferences?" A favourable rent difference does not raise the score; affordability compares the asking rent with the student's budget.

## Quality requirements

- Entered details survive a failed analysis or an app restart, and the analysis can be retried.
- Saved apartments are readable without a connection; a new Analysis needs one.
- Requests are validated in the app and again on the server.
- Missing data is shown as unavailable with a reason, never as zero, and is never invented.
- Only the inputs needed for the analysis are sent, and a listing picture only when the student chooses one. The student's live location is not used.
- A listing picture and its text are not kept; only the form values are (decision 13).
- Nothing read from a picture is guessed: what can't be read stays empty. How well pictures are read has not been measured yet (#89, #93).

See [user scenarios](USER-SCENARIOS.md), [wireframes](PROTOTYPE.md), [technical design](TECHNICAL-DESIGN.md) and the [model card](MODEL-CARD.md).
