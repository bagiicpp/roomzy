// English and Slovenian UI strings; the phone's language picks one until the student chooses in Settings.
// No plural helper: every counted string is phrased so the noun does not depend on the number
// (e.g. "Shranjenih stanovanj: {n}"). Add one (n % 100 rule) if a string ever needs it.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

export const en = {
  'tab.home': 'Home',
  'tab.analyze': 'Analyze',
  'tab.saved': 'Saved',
  'screen.preferences': 'Preferences',
  'screen.compare': 'Compare',
  'screen.apartment': 'Apartment',
  'screen.settings': 'Settings',

  'settings.theme': 'Theme',
  'settings.language': 'Language',
  'settings.sameAsPhone': 'Same as phone',
  'settings.light': 'Light',
  'settings.dark': 'Dark',

  'common.yes': 'Yes',
  'common.no': 'No',
  'common.notSure': 'Not sure',
  'common.notSet': 'Not set',
  'common.notGiven': 'Not given',
  'common.unavailable': 'Unavailable',
  'common.noData': 'No data',
  'common.noScore': 'No score',
  'common.required': 'Required',
  'common.perMonth': '{value} / mo',
  'common.outOf10': '{value} / 10',
  'common.basedOn': 'Based on {n} of {total} components',
  'common.minutes': '{n} min',
  'common.hours': '{h} h',
  'common.hoursMinutes': '{h} h {n} min',
  'common.excludingUtilities': 'Excluding utilities and deposit.',
  'common.outdated': 'Outdated: your preferences changed since this Analysis.',
  'common.analyzeApartment': 'Analyze an apartment',
  'common.cancel': 'Cancel',
  'common.ok': 'OK',
  'common.waking': 'The server is waking up. This can take about a minute.',
  'common.compare': 'Compare',
  'common.rooms': 'Rooms',
  'common.floor': 'Floor',
  'common.buildingFloors': 'Building floors',
  'common.yearBuilt': 'Year built',
  'common.size': 'Size',
  'common.rent': 'Rent',
  'common.askingRent': 'Asking rent',
  'common.estimatedRent': 'Estimated rent',
  'common.suitabilityScore': 'Suitability score',
  'common.analysis': 'Analysis',
  'common.amenities': 'Amenities',
  'common.location': 'Location',
  'common.destination': 'Destination',
  'common.retry': 'Retry',

  'amenity.balcony': 'Balcony',
  'amenity.lift': 'Lift',
  'amenity.furnished': 'Furnished',
  'amenity.parking': 'Parking',

  'component.affordability': 'Affordability',
  'component.size': 'Size',
  'component.location': 'Location',
  'component.amenities': 'Amenities',
  'unavailable.preference_not_set': 'Set in preferences',
  'unavailable.data_unavailable': 'No data',
  'unavailable.destination_not_set': 'Set a destination in preferences to see travel times.',
  'unavailable.travel_provider_unavailable': 'Travel times are temporarily unavailable.',
  'unavailable.services_provider_unavailable': 'Nearby services are temporarily unavailable.',
  'mode.walk': 'Walk',
  'mode.bike': 'Bike',
  'mode.transit': 'Public transport',
  'mode.car': 'Car',
  'category.grocery': 'Grocery store',
  'category.transit_stop': 'Public transport stop',
  'category.pharmacy': 'Pharmacy',
  'category.gym': 'Gym',
  'group.size': 'Size',
  'group.rooms': 'Rooms',
  'group.floor': 'Floor',
  'group.buildingAge': 'Building age',
  'group.balconyAndLift': 'Balcony and lift',
  'group.location': 'Location',

  'home.title': 'Smarter renting starts here.',
  'home.noPrefsTitle': 'No preferences yet',
  'home.noPrefsBody': 'Set your budget, destination and amenities to get a suitability score for each apartment.',
  'home.intro': 'See whether an asking rent is in line with the estimate, and how well the apartment fits you.',
  'home.yourPreferences': 'Your preferences',
  'home.budget': 'Budget',
  'home.budgetValue': '{value}/month',
  'home.recent': 'Recently saved',
  'home.seeAll': 'See all',

  'saved.title': 'Saved apartments',
  'saved.emptyTitle': 'Nothing saved yet',
  'saved.emptyBody': 'Analyze an apartment and save it to see it here.',
  'saved.rentLine': 'Asking: {asking} · Estimated: {estimated}',
  'saved.score': 'Score {value} / 10',
  'saved.outdated': 'Outdated',

  'compare.needTwo': 'Save at least two apartments to compare them. You have {n} saved.',
  'compare.pick': 'Pick two saved apartments to compare.',
  'compare.change': 'Pick others',
  'compare.characteristics': 'Characteristics',
  'compare.score': 'Score',
  'compare.toDestination': '{mode} to destination',
  'compare.withinKm': '{n} within 1 km',
  'compare.askingVsEstimate': 'Asking vs estimate',
  'compare.better': '{value}, better value',
  'compare.legend': 'marks the better value. Rows with no data for either apartment are hidden.',
  'compare.note': 'Rents exclude utilities and deposit. Services counted within 1 km.',

  'apartment.deleteTitle': 'Delete apartment?',
  'apartment.deleteBody': '{label} and its Analysis are removed from this phone.',
  'apartment.delete': 'Delete',
  'apartment.reanalyze': 'Re-analyze',
  'apartment.incomplete': 'Part of this Analysis was unavailable. Re-analyze to try again.',
  'apartment.reanalyzeFailed.connection':
    'Could not re-analyze. The saved Analysis is kept; check your connection and try again.',
  'apartment.reanalyzeFailed.server':
    'Could not re-analyze: the server has a problem. The saved Analysis is kept; try again later.',

  'analyze.saveFailedTitle': 'Could not save',
  'analyze.saveFailedBody': 'The apartment was not saved. Try again.',
  'analyze.save': 'Save apartment',
  'analyze.saved': 'Saved',
  'analyze.openSaved': 'Open Saved',
  'analyze.edit': 'Edit',
  'analyze.another': 'Analyze another',
  'analyze.askingRentLabel': 'Asking rent, € per month',
  'analyze.sizeLabel': 'Size, m²',
  'analyze.moreDetails': 'More details',
  'analyze.moreDetailsHint': 'Optional. More details, more accurate estimate.',
  'analyze.failed.connection':
    'Could not analyze this apartment. Your input is kept; check your connection and try again.',
  'analyze.failed.server':
    'Could not analyze this apartment: the server has a problem. Your input is kept; try again later.',
  'analyze.submit': 'Analyze',
  'analyze.clear': 'Clear form',

  'picture.title': 'Fill in from a picture',
  'picture.privacy': 'The picture is sent to our server and not kept.',
  'picture.choose': 'Choose a screenshot',
  'picture.take': 'Take a photo',
  'picture.mark': 'From the picture',
  'picture.markNo': 'From the picture: no',
  'picture.check': 'Check the values read from the picture',
  'picture.checkUtilities': 'Check that this rent excludes utilities.',
  'picture.utilitiesIncluded': 'The listing says this rent includes utilities. Enter it without them.',
  'picture.filled': 'Filled in from the picture. Check the values.',
  'picture.nothingNew': 'Nothing new to fill in: what we read is already filled in or does not fit the form.',
  'picture.failed.nothing_read': 'We could not read anything from this picture. Try a sharper one.',
  'picture.failed.picture_not_accepted': 'This picture cannot be used. Try another one.',
  'picture.failed.picture_too_large': 'This picture is too large. Try another one.',
  'picture.failed.reader_busy': 'The reader is busy. Try again in a moment.',
  'picture.failed.reader_failed': 'The picture could not be read. This is a problem on our side; try again later.',
  'picture.failed.rate_limited': 'Too many pictures at once. Wait a minute and try again.',
  'picture.failed.connection': 'The picture was not sent. Check your connection and try again.',
  'picture.failed.server': 'Reading pictures is not working right now. This is a problem on our side; try again later.',
  'picture.failed.open': 'The camera or your pictures could not be opened.',
  'picture.cameraDenied': 'Roomzy has no access to the camera. You can still choose a screenshot.',
  'picture.openSettings': 'Open phone settings',

  'preferences.welcome': 'Welcome to Roomzy',
  'preferences.welcomeBody':
    'Tell us what you are looking for to get a suitability score. Every field is optional, and you can change them later.',
  'preferences.budgetLabel': 'Rent budget, € per month',
  'preferences.targetSizeLabel': 'Target size, m²',
  'preferences.desiredAmenities': 'Desired amenities',
  'preferences.weights': 'Score weights',
  'preferences.weightsHint':
    'How much each part counts toward the suitability score. They are relative, so they need not add up to 100.',
  'preferences.reset': 'Reset to defaults',
  'preferences.save': 'Save preferences',
  'preferences.saved': 'Preferences saved',
  'preferences.skip': 'Skip for now',

  'validation.wholeEuros': 'Enter whole euros from 1 to {max}.',
  'validation.size': 'Enter a size above 0 and up to {max} m².',
  'validation.location': 'Search for an address and place the pin.',
  'validation.floor': 'The floor cannot be above the building floors.',
  'validation.year': 'Enter a year from {min} to {max}.',

  'location.address': 'Address',
  'location.search': 'Search for an address',
  'location.searching': 'Searching',
  'location.searchFailed.connection': 'Address search failed. Check your connection and try again.',
  'location.searchFailed.server': 'Address search is not working right now. This is a problem on our side; try again later.',
  'location.none': 'No address found.',
  'location.use': 'Use address {label}',
  'location.mapLabel': 'Map. Move it to place the pin on the apartment.',
  'location.adjust': 'Adjust location',
  'location.confirm': 'Confirm',
  'location.hint': 'Move the map until the pin is on the apartment.',
  'location.city': 'City: {city}',
  'location.outside':
    'Outside coverage (Maribor and Ljubljana): no estimated rent will be given for this location.',

  'stepper.decrease': 'Decrease {label}',
  'stepper.increase': 'Increase {label}',
  'stepper.value': '{label}: {value}',

  'view.likelyRange': 'Likely {low} – {high}',
  'view.rentBasis': 'Per month, excluding utilities and deposit.',
  'view.whyEstimate': 'Why this estimate',
  'view.whyBody':
    "How each factor moved this apartment's estimated rent. This is not the suitability score.",
  'view.startingPoint': 'Starting point: {size} m² at the average rent per m² in this city',
  'view.sizeEffect': 'Size (changes the rent per m²)',
  'view.noScoreComputed': 'No suitability score could be computed.',
  'view.fit.good': 'Good fit for you',
  'view.fit.partial': 'Partial fit for you',
  'view.fit.poor': 'Poor fit for you',
  'view.unknownAmenities': 'Amenities not known: {list}',
  'view.weight': 'weight {n}%',
  'view.locationSection': 'Location and nearby services',
  'view.travel': 'Travel to your destination',
  'view.otherCity': 'Your destination is in another city: {city}.',
  'view.nearby': 'Nearby services',
  'view.noneWithinKm': 'None within 1 km',
  'view.nearest': 'Nearest: {value}',
  'view.walkMeters': '{n} m walk',
  'view.analyzedAt': 'Analyzed {date}',
  'view.model': ' · Model {version}',
  'view.outsideCoverage': 'Roomzy only estimates rent in Maribor and Ljubljana.',
  'view.estimateUnavailable': 'The estimate is temporarily unavailable.',
  'view.range.above': 'Above the likely range',
  'view.range.within': 'Within the likely range',
  'view.range.below': 'Below the likely range',
  'view.smallFlat': 'Estimates for apartments under {n} m² are less precise.',
  'view.rentMatches': 'Asking rent matches the estimate',
  'view.rentAbove': 'Asking rent is {value} above estimate',
  'view.rentBelow': 'Asking rent is {value} below estimate',

  'importance.title': 'Across all apartments',
  'importance.body':
    'Model-wide, not about this apartment: the estimate relies most on {list}.',
  'importance.error': 'Typical error: ±{value} / month',
};

export type Key = keyof typeof en;

export const sl: Record<Key, string> = {
  'tab.home': 'Domov',
  'tab.analyze': 'Analiza',
  'tab.saved': 'Shranjeno',
  'screen.preferences': 'Preference',
  'screen.compare': 'Primerjava',
  'screen.apartment': 'Stanovanje',
  'screen.settings': 'Nastavitve',

  'settings.theme': 'Tema',
  'settings.language': 'Jezik',
  'settings.sameAsPhone': 'Enako kot telefon',
  'settings.light': 'Svetla',
  'settings.dark': 'Temna',

  'common.yes': 'Da',
  'common.no': 'Ne',
  'common.notSure': 'Ne vem',
  'common.notSet': 'Ni nastavljeno',
  'common.notGiven': 'Ni podano',
  'common.unavailable': 'Ni na voljo',
  'common.noData': 'Ni podatkov',
  'common.noScore': 'Brez ocene',
  'common.required': 'Obvezno',
  'common.perMonth': '{value} / mes.',
  'common.outOf10': '{value} / 10',
  'common.basedOn': 'Na podlagi {n} od {total} delov ocene',
  'common.minutes': '{n} min',
  'common.hours': '{h} h',
  'common.hoursMinutes': '{h} h {n} min',
  'common.excludingUtilities': 'Brez obratovalnih stroškov in varščine.',
  'common.outdated': 'Zastarelo: tvoje preference so se spremenile od te analize.',
  'common.analyzeApartment': 'Analiziraj stanovanje',
  'common.cancel': 'Prekliči',
  'common.ok': 'V redu',
  'common.waking': 'Strežnik se prebuja. To lahko traja približno minuto.',
  'common.compare': 'Primerjaj',
  'common.rooms': 'Sobe',
  'common.floor': 'Nadstropje',
  'common.buildingFloors': 'Nadstropij stavbe',
  'common.yearBuilt': 'Leto izgradnje',
  'common.size': 'Velikost',
  'common.rent': 'Najemnina',
  'common.askingRent': 'Oglaševana najemnina',
  'common.estimatedRent': 'Ocenjena najemnina',
  'common.suitabilityScore': 'Ocena primernosti',
  'common.analysis': 'Analiza',
  'common.amenities': 'Ugodnosti',
  'common.location': 'Lokacija',
  'common.destination': 'Cilj',
  'common.retry': 'Poskusi znova',

  'amenity.balcony': 'Balkon',
  'amenity.lift': 'Dvigalo',
  'amenity.furnished': 'Opremljeno',
  'amenity.parking': 'Parkirišče',

  'component.affordability': 'Cenovna dostopnost',
  'component.size': 'Velikost',
  'component.location': 'Lokacija',
  'component.amenities': 'Ugodnosti',
  'unavailable.preference_not_set': 'Nastavi v preferencah',
  'unavailable.data_unavailable': 'Ni podatkov',
  'unavailable.destination_not_set': 'Nastavi cilj v preferencah, da vidiš čase potovanja.',
  'unavailable.travel_provider_unavailable': 'Časi potovanja so začasno nedostopni.',
  'unavailable.services_provider_unavailable': 'Storitve v bližini so začasno nedostopne.',
  'mode.walk': 'Peš',
  'mode.bike': 'S kolesom',
  'mode.transit': 'Javni prevoz',
  'mode.car': 'Z avtomobilom',
  'category.grocery': 'Trgovina z živili',
  'category.transit_stop': 'Postajališče javnega prevoza',
  'category.pharmacy': 'Lekarna',
  'category.gym': 'Fitnes',
  'group.size': 'Velikost',
  'group.rooms': 'Sobe',
  'group.floor': 'Nadstropje',
  'group.buildingAge': 'Starost stavbe',
  'group.balconyAndLift': 'Balkon in dvigalo',
  'group.location': 'Lokacija',

  'home.title': 'Pametnejši najem se začne tukaj.',
  'home.noPrefsTitle': 'Preferenc še ni',
  'home.noPrefsBody':
    'Nastavi proračun, cilj in ugodnosti, da dobiš oceno primernosti za vsako stanovanje.',
  'home.intro': 'Preveri, ali se oglaševana najemnina ujema z oceno in kako dobro ti stanovanje ustreza.',
  'home.yourPreferences': 'Tvoje preference',
  'home.budget': 'Proračun',
  'home.budgetValue': '{value}/mesec',
  'home.recent': 'Nazadnje shranjeno',
  'home.seeAll': 'Prikaži vse',

  'saved.title': 'Shranjena stanovanja',
  'saved.emptyTitle': 'Še nič ni shranjenega',
  'saved.emptyBody': 'Analiziraj stanovanje in ga shrani, da se prikaže tukaj.',
  'saved.rentLine': 'Oglaševana: {asking} · Ocenjena: {estimated}',
  'saved.score': 'Ocena {value} / 10',
  'saved.outdated': 'Zastarelo',

  'compare.needTwo': 'Za primerjavo shrani vsaj dve stanovanji. Shranjenih stanovanj: {n}.',
  'compare.pick': 'Izberi dve shranjeni stanovanji za primerjavo.',
  'compare.change': 'Izberi drugi dve',
  'compare.characteristics': 'Lastnosti',
  'compare.score': 'Ocena',
  'compare.toDestination': '{mode} do cilja',
  'compare.withinKm': '{n} v radiju 1 km',
  'compare.askingVsEstimate': 'Oglaševana glede na oceno',
  'compare.better': '{value}, boljša vrednost',
  'compare.legend': 'označuje boljšo vrednost. Vrstice brez podatkov za obe stanovanji so skrite.',
  'compare.note':
    'Najemnine ne vključujejo obratovalnih stroškov in varščine. Storitve so preštete v radiju 1 km.',

  'apartment.deleteTitle': 'Izbrišem stanovanje?',
  'apartment.deleteBody': 'Stanovanje {label} in njegova analiza bosta odstranjena s tega telefona.',
  'apartment.delete': 'Izbriši',
  'apartment.reanalyze': 'Ponovno analiziraj',
  'apartment.incomplete': 'Del te analize ni bil na voljo. Analiziraj ponovno, da poskusiš še enkrat.',
  'apartment.reanalyzeFailed.connection':
    'Ponovna analiza ni uspela. Shranjena analiza je ohranjena; preveri povezavo in poskusi znova.',
  'apartment.reanalyzeFailed.server':
    'Ponovna analiza ni uspela: na strežniku je prišlo do težave. Shranjena analiza je ohranjena; poskusi pozneje.',

  'analyze.saveFailedTitle': 'Shranjevanje ni uspelo',
  'analyze.saveFailedBody': 'Stanovanje ni bilo shranjeno. Poskusi znova.',
  'analyze.save': 'Shrani stanovanje',
  'analyze.saved': 'Shranjeno',
  'analyze.openSaved': 'Odpri shranjena',
  'analyze.edit': 'Uredi',
  'analyze.another': 'Analiziraj drugo',
  'analyze.askingRentLabel': 'Oglaševana najemnina, € na mesec',
  'analyze.sizeLabel': 'Velikost, m²',
  'analyze.moreDetails': 'Več podrobnosti',
  'analyze.moreDetailsHint': 'Neobvezno. Več podrobnosti, natančnejša ocena.',
  'analyze.failed.connection':
    'Stanovanja ni bilo mogoče analizirati. Vnos je ohranjen; preveri povezavo in poskusi znova.',
  'analyze.failed.server':
    'Stanovanja ni bilo mogoče analizirati: na strežniku je prišlo do težave. Vnos je ohranjen; poskusi pozneje.',
  'analyze.submit': 'Analiziraj',
  'analyze.clear': 'Počisti obrazec',

  'picture.title': 'Izpolni iz slike',
  'picture.privacy': 'Slika gre na naš strežnik in se ne shrani.',
  'picture.choose': 'Izberi posnetek zaslona',
  'picture.take': 'Fotografiraj',
  'picture.mark': 'S slike',
  'picture.markNo': 'S slike: ne',
  'picture.check': 'Preveri vrednosti, prebrane s slike',
  'picture.checkUtilities': 'Preveri, da najemnina ne vključuje stroškov.',
  'picture.utilitiesIncluded': 'Po oglasu najemnina že vključuje stroške. Vnesi jo brez njih.',
  'picture.filled': 'Izpolnjeno s slike. Preveri vrednosti.',
  'picture.nothingNew': 'Nič novega za izpolniti: prebrano je že vpisano ali pa ne ustreza obrazcu.',
  'picture.failed.nothing_read': 'S te slike nismo mogli ničesar prebrati. Poskusi z ostrejšo.',
  'picture.failed.picture_not_accepted': 'Te slike ni mogoče uporabiti. Poskusi z drugo.',
  'picture.failed.picture_too_large': 'Ta slika je prevelika. Poskusi z drugo.',
  'picture.failed.reader_busy': 'Bralnik je zaseden. Poskusi znova čez trenutek.',
  'picture.failed.reader_failed': 'Slike ni bilo mogoče prebrati. Težava je na naši strani; poskusi pozneje.',
  'picture.failed.rate_limited': 'Preveč slik naenkrat. Počakaj minuto in poskusi znova.',
  'picture.failed.connection': 'Slika ni bila poslana. Preveri povezavo in poskusi znova.',
  'picture.failed.server': 'Branje slik trenutno ne deluje. Težava je na naši strani; poskusi pozneje.',
  'picture.failed.open': 'Kamere ali slik ni bilo mogoče odpreti.',
  'picture.cameraDenied': 'Roomzy nima dostopa do kamere. Posnetek zaslona lahko še vedno izbereš.',
  'picture.openSettings': 'Odpri nastavitve telefona',

  'preferences.welcome': 'Dobrodošli v Roomzyju',
  'preferences.welcomeBody':
    'Povej nam, kaj iščeš, da dobiš oceno primernosti. Vsa polja so neobvezna in jih lahko pozneje spremeniš.',
  'preferences.budgetLabel': 'Proračun za najemnino, € na mesec',
  'preferences.targetSizeLabel': 'Ciljna velikost, m²',
  'preferences.desiredAmenities': 'Želene ugodnosti',
  'preferences.weights': 'Uteži ocene',
  'preferences.weightsHint':
    'Koliko posamezen del šteje v oceno primernosti. Uteži so relativne, zato se jim ni treba seštevati v 100.',
  'preferences.reset': 'Ponastavi na privzeto',
  'preferences.save': 'Shrani preference',
  'preferences.saved': 'Preference so shranjene',
  'preferences.skip': 'Preskoči zaenkrat',

  'validation.wholeEuros': 'Vnesi cele evre od 1 do {max}.',
  'validation.size': 'Vnesi velikost nad 0 in do {max} m².',
  'validation.location': 'Poišči naslov in postavi označevalec.',
  'validation.floor': 'Nadstropje ne more biti višje od števila nadstropij stavbe.',
  'validation.year': 'Vnesi leto od {min} do {max}.',

  'location.address': 'Naslov',
  'location.search': 'Poišči naslov',
  'location.searching': 'Iskanje',
  'location.searchFailed.connection': 'Iskanje naslova ni uspelo. Preveri povezavo in poskusi znova.',
  'location.searchFailed.server': 'Iskanje naslova trenutno ne deluje. Težava je na naši strani; poskusi pozneje.',
  'location.none': 'Naslova nismo našli.',
  'location.use': 'Uporabi naslov {label}',
  'location.mapLabel': 'Zemljevid. Premakni ga, da označevalec postaviš na stanovanje.',
  'location.adjust': 'Prilagodi lokacijo',
  'location.confirm': 'Potrdi',
  'location.hint': 'Premikaj zemljevid, dokler označevalec ni na stanovanju.',
  'location.city': 'Mesto: {city}',
  'location.outside':
    'Zunaj pokritosti (Maribor in Ljubljana): za to lokacijo ocenjena najemnina ne bo podana.',

  'stepper.decrease': 'Zmanjšaj: {label}',
  'stepper.increase': 'Povečaj: {label}',
  'stepper.value': '{label}: {value}',

  'view.likelyRange': 'Verjetno {low} – {high}',
  'view.rentBasis': 'Na mesec, brez obratovalnih stroškov in varščine.',
  'view.whyEstimate': 'Zakaj ta ocena',
  'view.whyBody':
    'Kako je posamezen dejavnik vplival na ocenjeno najemnino tega stanovanja. To ni ocena primernosti.',
  'view.startingPoint': 'Izhodišče: {size} m² po povprečni najemnini na m² v tem mestu',
  'view.sizeEffect': 'Velikost (spremeni najemnino na m²)',
  'view.noScoreComputed': 'Ocene primernosti ni bilo mogoče izračunati.',
  'view.fit.good': 'Dobro ti ustreza',
  'view.fit.partial': 'Delno ti ustreza',
  'view.fit.poor': 'Slabo ti ustreza',
  'view.unknownAmenities': 'Neznane ugodnosti: {list}',
  'view.weight': 'utež {n} %',
  'view.locationSection': 'Lokacija in storitve v bližini',
  'view.travel': 'Pot do tvojega cilja',
  'view.otherCity': 'Tvoj cilj je v drugem mestu: {city}.',
  'view.nearby': 'Storitve v bližini',
  'view.noneWithinKm': 'Nič v radiju 1 km',
  'view.nearest': 'Najbližje: {value}',
  'view.walkMeters': '{n} m peš',
  'view.analyzedAt': 'Analizirano {date}',
  'view.model': ' · Model {version}',
  'view.outsideCoverage': 'Roomzy ocenjuje najemnino samo v Mariboru in Ljubljani.',
  'view.estimateUnavailable': 'Ocena je začasno nedostopna.',
  'view.range.above': 'Nad verjetnim razponom',
  'view.range.within': 'V verjetnem razponu',
  'view.range.below': 'Pod verjetnim razponom',
  'view.smallFlat': 'Ocene za stanovanja, manjša od {n} m², so manj natančne.',
  'view.rentMatches': 'Oglaševana najemnina ustreza oceni',
  'view.rentAbove': 'Oglaševana najemnina je {value} nad oceno',
  'view.rentBelow': 'Oglaševana najemnina je {value} pod oceno',

  'importance.title': 'Pri vseh stanovanjih',
  'importance.body':
    'Velja za celoten model, ne za to stanovanje: ocena se najbolj opira na {list}.',
  'importance.error': 'Tipična napaka: ±{value} / mesec',
};

export type LanguageChoice = 'system' | 'en' | 'sl';
/** A translatable message, for text that is held in state: t(...message). */
export type Message = [key: Key, params?: Record<string, string | number>];

const STORAGE_KEY = 'language';
// Hermes ships Intl.
const phoneLocale = () => Intl.DateTimeFormat().resolvedOptions().locale;

function translator(choice: LanguageChoice) {
  const phone = phoneLocale();
  const phoneSlovenian = phone.toLowerCase().startsWith('sl');
  const slovenian = choice === 'system' ? phoneSlovenian : choice === 'sl';
  // Dates follow the phone's own format, unless the student chose the other language.
  const locale = slovenian === phoneSlovenian ? phone : slovenian ? 'sl-SI' : 'en-GB';
  const dictionary: Record<Key, string> = slovenian ? sl : en;

  function t(key: Key, params?: Record<string, string | number>): string {
    return dictionary[key].replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? `{${name}}`));
  }

  /** In the app language: 3.6 in English, 3,6 in Slovenian. */
  function decimal(value: number, digits?: number): string {
    const text = digits === undefined ? String(value) : value.toFixed(digits);
    return slovenian ? text.replace('.', ',') : text;
  }

  /** Whole euros in the app language: €440 in English, 440 € in Slovenian. */
  function euros(cents: number): string {
    const whole = Math.round(Math.abs(cents) / 100);
    const sign = cents < 0 && whole > 0 ? '−' : '';
    return slovenian ? `${sign}${whole}\u00a0€` : `${sign}€${whole}`;
  }

  /** With a plus when positive, e.g. +€20. */
  function signedEuros(cents: number): string {
    return Math.round(cents / 100) > 0 ? `+${euros(cents)}` : euros(cents);
  }

  /** Minutes, or hours and minutes from one hour on. */
  function duration(minutes: number): string {
    const total = Math.round(minutes);
    const h = Math.floor(total / 60);
    const n = total % 60;
    if (h === 0) return t('common.minutes', { n });
    return n === 0 ? t('common.hours', { h }) : t('common.hoursMinutes', { h, n });
  }

  const dateTime = (iso: string) => new Date(iso).toLocaleString(locale);

  return { choice, phone, t, decimal, euros, signedEuros, duration, dateTime };
}

export type I18n = ReturnType<typeof translator>;

let current = translator((Storage.getItemSync(STORAGE_KEY) as LanguageChoice | null) ?? 'system');
const listeners = new Set<() => void>();

function apply(choice: LanguageChoice) {
  current = translator(choice);
  listeners.forEach((listener) => listener());
}

export function setLanguage(choice: LanguageChoice) {
  Storage.setItemSync(STORAGE_KEY, choice);
  apply(choice);
}

// The phone's language can change while the app is in the background.
AppState.addEventListener('change', (state) => {
  if (state === 'active' && phoneLocale() !== current.phone) apply(current.choice);
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The strings and number formats of the app language. Every component that shows text takes them from
 * here, so a language change re-renders it without losing its state.
 */
export function useI18n(): I18n {
  return useSyncExternalStore(subscribe, () => current);
}
