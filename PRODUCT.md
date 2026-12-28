# Product

<!-- impeccable:product-schema 1 -->

Context for design work. `CONTEXT.md` and `GLOSSARY.md` win when they disagree with this file.

## Platform

adaptive

## Users

Students looking for a rental apartment near a university or another destination, in Maribor or Ljubljana.

They mainly use Roomzy while browsing listings: a listing is open on another screen or app, they type its details in or fill them in from a picture of it, and decide whether it is worth a message. Comparing two saved apartments before arranging viewings is a secondary use.

## Product Purpose

Listings alone give no consistent way to judge an apartment. Roomzy answers two separate questions about an apartment the student found:

- **Estimated rent:** what monthly rent does the model predict, and how does the asking rent compare?
- **Suitability score:** how well does the apartment match this student's own preferences?

Success means the student can tell the two answers apart, sees what each is based on, and can decide what to do with the listing. Roomzy supports the decision; it does not make it.

## Positioning

An estimate from a rent model the team trained itself, with the reasons behind each estimate, next to a score measured against the student's own preferences.

## Operating Context

- The journey: set preferences, enter an apartment, get its Analysis, save it, compare it with another.
- Details are typed from a listing, or filled in from a listing picture (a screenshot or a camera photo) and checked by the student. Listings are not imported from a link or a portal.
- Preferences have their own tab. Theme and language are Settings, on their own page, opened from Home.
- A new Analysis needs a connection, and the first request after a quiet period can take about a minute. Saved apartments open offline.
- Course project by two people. `bagiicpp` owns mobile.

## Capabilities and Constraints

- Estimated rent only in Maribor and Ljubljana. Elsewhere the rest of the Analysis still works.
- Rent is EUR per month, excluding utilities and deposits.
- Preferences, Settings and saved apartments stay on the device. No accounts, no synchronization.
- A listing picture is sent to our backend, read there and discarded; only form values come back. It fills empty fields only, never chooses the location or starts an Analysis, and no portal is named in the app.
- How well listing pictures are read has not been measured yet (#89, #93). Do not claim any accuracy.
- Preferences are optional, so any score component can be missing.
- Location providers can fail on their own; only their part is then unavailable.
- The released model includes the likely range (`pooled-2026-12-22`, #32).
- Built with Expo, Expo Router, NativeWind and React Native Reusables.
- Terms come from `GLOSSARY.md`: asking rent, estimated rent, listing picture, preferences, settings, suitability score, score component, Analysis, coverage.

## Brand Commitments

- Name: Roomzy.
- Motion should be fluent and aesthetic. The owner of mobile found the app before #71 rigid and very static.
- Look: "Painted beehives", chosen 2026-12-18 (#72). It replaces the look in `documentation/design/`.
- It must not look AI-made or corporate.
- The suitability score leads the result screen; the rent comparison comes second.

## Evidence on Hand

- Model data, errors and limits: `documentation/MODEL-CARD.md`.
- Designs: `documentation/design/`. Their numbers are examples, not results.
- Sample Analyses: `FIXTURES` in `mobile/src/lib/api.ts`.
- There are no testimonials, user numbers or user research. Do not invent any.

## Product Principles

1. **Describe, don't judge.** Say where the asking rent lies against the estimate. Never call a rent fair or unfair.
2. **Never hide a gap.** Missing data is shown as unavailable with its reason, never as zero, and a score says what it is based on.
3. **Keep the two answers apart.** A good rent never raises the suitability score.
4. **Respect the typing.** Students copy details from another screen, so input is kept through failures and restarts, and a listing picture never overwrites it.

## Accessibility & Inclusion

- WCAG AA contrast, in light and dark mode.
- Meaning is never carried by colour alone.
- Readable at 150 % text size.
- All text ships in English and Slovenian, and layouts fit the longer Slovenian words.
