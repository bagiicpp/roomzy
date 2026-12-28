# Roomzy: User Scenarios

Describes the first version as built (2026-12-28).

## Actors and scope

The primary actor is a student evaluating rental apartments. Supporting systems are the Roomzy backend with the rent model and its text recognition, and the location providers it calls (Photon, Overpass, OpenRouteService). A team member prepares training data and trains the model outside the application.

These key scenarios fulfil the assignment's scenario alternative to a use-case diagram. Scope is set in the [project design](PROJECT-DESIGN.md).

## UC-01: Set preferences

**Goal:** Make the suitability score reflect the student's needs.

**Precondition:** The application is open. No account is required.

1. On first launch a welcome screen with the preferences opens by itself; later the student opens the Preferences tab, also from the card on Home.
2. They enter any of: monthly budget, target size, destination, desired amenities. On the tab they may also change how much each score component counts.
3. They save. The welcome screen then closes to Home; the tab says the preferences are saved.

**Result:** Preferences stay on the device and are used for later analyses.

**Alternatives:** The welcome screen can be skipped. Invalid values get a message at the field. A preference left empty makes its score component unavailable; the other components still count. Changing preferences marks saved Analyses as outdated.

## UC-02: Analyze an apartment

**Goal:** Compare an apartment's asking rent with the estimated rent and see how well the apartment fits.

**Precondition:** The student knows the apartment's asking rent, size, rooms and location.

1. The student opens Analyze.
2. They search for the address, pick a result and adjust the pin on the map if needed.
3. They enter asking rent, size and rooms, and any details they know: floor, building floors, year built, balcony, lift, furnished, parking. Or they first fill in the form from a picture (UC-06) and check it.
4. They submit the form.
5. The result shows the asking rent, the estimated rent with its likely range, the difference, the explanation, the suitability score and the location results.

**Result:** The student can save the apartment, edit the input or analyze another one.

**Alternatives:** Invalid fields are marked. Outside Maribor and Ljubljana, or when the model is unavailable, the result says why there is no estimated rent and still shows the rest. If the request fails, the form keeps its content and offers a retry. A location provider that fails makes only its own part unavailable.

## UC-03: Understand the result

**Goal:** See the reasons behind the Analysis.

**Precondition:** A new or saved Analysis is open.

1. The student reads how much each group of characteristics moved the estimated rent up or down from a typical rent for that size and city.
2. They can also see which characteristics matter most to the model overall, labelled as model-wide.
3. They read each score component with its value and weight.
4. They read the travel times to their destination and the services within 1 km.

**Result:** The student can tell the estimated rent, the suitability score and the location results apart.

**Alternatives:** Anything missing is shown as unavailable with the reason, for example no destination set.

## UC-04: Save and manage apartments

**Goal:** Keep an apartment for later.

**Precondition:** An Analysis is shown.

1. The student saves the apartment from the result.
2. It appears in Saved with its asking rent, estimated rent and suitability score.
3. The student can reopen it, also offline, or delete it.
4. They can re-analyze it at any time. If preferences have changed since, it is marked outdated; if part of the Analysis was unavailable, the screen suggests re-analyzing.

**Result:** Saved apartments survive a restart.

**Alternatives:** A failed save is reported. A failed re-analysis keeps the stored Analysis. Deleting asks for confirmation and removes the apartment with its Analysis. An apartment can't be saved without an Analysis, and a saved apartment's details can't be edited.

## UC-05: Compare two apartments

**Goal:** Choose which apartment fits better.

**Precondition:** At least two apartments are saved.

1. The student opens Compare from Saved.
2. They pick two apartments.
3. Roomzy shows rents, characteristics, score components, travel times and nearby services side by side.

**Result:** Both apartments are compared on the same criteria.

**Alternatives:** With fewer than two saved apartments the screen says so and offers to analyze one. Missing values are shown as unavailable. Outdated Analyses are marked.

## UC-06: Fill in the form from a listing picture

**Goal:** Type less of what is already on the student's screen.

**Precondition:** The Analyze form is open, the backend is reachable and the student has a screenshot of a listing, or the listing in front of the camera.

1. The student chooses a screenshot or takes a photo.
2. The app shrinks the picture and sends it to the backend, which reads it, returns form values and discards it.
3. The values fill the empty fields only, each marked as read from the picture. An address goes into the address search.
4. The student checks the values, corrects them, and picks the location from the search.
5. They submit the form (UC-02).

**Result:** The form is partly filled in. Nothing is analyzed until the student asks, and neither the picture nor its text is kept.

**Alternatives:** What can't be read stays empty, and an amenity the listing doesn't mention stays unknown. The location is never chosen automatically. The app says whether the listing says the rent includes utilities, or asks the student to check that it excludes them. If the camera is refused, a screenshot can still be chosen. A picture that can't be used or read, a busy reader or a lost connection gets a message, and the form keeps its content. A second picture fills only the fields still empty. One picture is handled at a time.

## UC-07: Change the theme or language

**Goal:** Choose how Roomzy looks and reads on this phone.

**Precondition:** The application is open.

1. The student opens Settings with the gear on Home.
2. They choose the theme (same as phone, light, dark) or the language (same as phone, English, Slovenian).

**Result:** The app changes at once and keeps the choice on the phone. Settings are never part of an Analysis or a suitability score.
