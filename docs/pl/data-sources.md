# Źródła Danych i Cache

[English](../data-sources.md) | Polski

`wtr.` korzysta z publicznych źródeł danych pogodowych i lokalizacyjnych. Dane zewnętrzne są pobierane przez route handlery Next.js, a UI pokazuje brak danych jawnie zamiast uzupełniać je estymacją.

## IMGW

| Dane                             | Źródło                                                 |
| -------------------------------- | ------------------------------------------------------ |
| Bieżąca analiza IMGW Hybrid      | `https://meteo.imgw.pl/api/v1/forecast/fcapi`          |
| Prognoza godzinowa IMGW ALARO    | `https://meteo.imgw.pl/api/v1/forecast/fcapi?m=alaro`  |
| Dane synoptyczne                 | `https://danepubliczne.imgw.pl/api/data/synop`         |
| Pojedyncza stacja synoptyczna    | `https://danepubliczne.imgw.pl/api/data/synop/id/{id}` |
| Dane hydrologiczne               | `https://danepubliczne.imgw.pl/api/data/hydro/`        |
| Ostrzeżenia meteorologiczne      | `https://danepubliczne.imgw.pl/api/data/warningsmeteo` |
| Ostrzeżenia hydrologiczne        | `https://danepubliczne.imgw.pl/api/data/warningshydro` |
| Dane meteorologiczne             | `https://danepubliczne.imgw.pl/api/data/meteo/`        |
| Lista produktów                  | `https://danepubliczne.imgw.pl/api/data/product`       |
| Lista obrazów radaru             | `https://meteo.imgw.pl/api/radars/v1/list/{sri\|cmax}` |
| Katalog zobrazowań satelitarnych | `https://tilesources-a.imgw.pl/vector/tms.xml`         |
| Katalog wyładowań PERUN          | `https://tilesources-a.imgw.pl/vector/tms.xml`         |
| Katalog prognoz temperatury      | `https://tilesources-a.imgw.pl/vector/tms.xml`         |
| Punktowe prognozy ICON i ALARO   | `https://forecastapi.imgw.pl/get`                      |
| Punktowe prognozy GFS            | `https://fcapi-gfs.imgw.pl/get`                        |
| Granice powiatów ostrzegawczych  | `https://meteo.imgw.pl/dyn/data/out1proc.json?v=1.2`   |
| Zlewnie ostrzegawcze             | `https://meteo.imgw.pl/dyn/data/zlew.json?v=1.38`      |

IMGW jest traktowane jako źródło bieżących pomiarów, hydro i ostrzeżeń. Prognoza modelowa jest w interfejsie rozdzielona od pomiarów.

IMGW jest używane tylko dla lokalizacji w Polsce. Dla lokalizacji globalnych oficjalne ostrzeżenia IMGW, dane hydrologiczne IMGW, TERYT i powiatowe filtrowanie ostrzeżeń są niedostępne.

### Bieżące pomiary na mapie

Warstwa `Teraz` pobiera przez `/api/imgw/meteo` pomiary ze stacji meteorologicznych IMGW i udostępnia dwa produkty: temperaturę powietrza oraz średnią prędkość i kierunek wiatru. Wartości są obserwacjami punktowymi, a nie interpolowaną mapą warunków pomiędzy stacjami. Kliknięcie markera otwiera szczegóły rekordu, w tym dostępne odczyty wilgotności, maksymalnej prędkości i porywu wiatru, opadu 10-minutowego oraz temperatury gruntu. Każdy parametr zachowuje własny czas pomiaru; wartości niedostępne nie są estymowane, a odczyt starszy o ponad dwie godziny od najnowszego parametru stacji jest jawnie oznaczany jako starszy.

UI odrzuca rekordy bez poprawnych współrzędnych, wartości albo czasu pomiaru. Dla wybranego produktu zachowuje pomiary nie starsze niż dwie godziny względem najnowszego rekordu w tej samej odpowiedzi. Etykiety są wybierane ponownie po przesunięciu i zmianie skali mapy z zachowaniem minimalnych odstępów oraz niższego limitu na urządzeniach mobilnych. Jednostki temperatury i wiatru respektują ustawienia użytkownika.

### Radar IMGW

Widok `/map` korzysta z obrazów radarowych udostępnianych przez publiczny frontend `meteo.imgw.pl`. Aplikacja obsługuje dwa produkty w jednej warstwie `Radar`:

- `SRI` - szacowane natężenie opadu przy powierzchni w `mm/h`, domyślny produkt dla użytkownika,
- `CMAX` - maksymalna odbiciowość radarowa w całej kolumnie atmosfery w `dBZ`.

CMAX nie jest bezpośrednim pomiarem natężenia deszczu przy powierzchni i nie jest prezentowany jako synonim SRI. Route handler `/api/map/radar` waliduje produkt, normalizuje listę klatek oraz wymusza HTTPS dla allowlistowanych hostów obrazów IMGW. Same obrazy są pobierane przez przeglądarkę bezpośrednio z IMGW, aby serwer aplikacji nie pośredniczył w transferze dużych plików.

### Modelowa temperatura na mapie

Warstwa `Temperatura` pokazuje prognozę temperatury powietrza na wysokości 2 metrów. Nie jest pomiarem stacyjnym i pozostaje oddzielona od obserwacyjnej warstwy `Teraz`. Obsługiwane są modele publikowane przez frontend IMGW:

- `ICON 2.5 km` dla Polski i części Europy Środkowej,
- `ALARO 4 km` dla szerszego obszaru Europy Środkowej,
- `GFS 0.25°` dla szerszego zasięgu i dalszego horyzontu.

Tryb `Automatyczny` preferuje ICON w jego domenie, następnie ALARO, a poza domenami regionalnymi wybiera GFS. Wybór dotyczy całej warstwy, dlatego aplikacja nie tworzy mozaiki modeli z niespójnymi wartościami na granicach domen. Kliknięcie mapy pobiera wartość punktową z tego samego modelu i dla czasu najbliższego wybranej klatce. Dane źródłowe są w kelwinach, normalizacja zwraca stopnie Celsjusza, a UI respektuje ustawienie `°C` lub `°F`.

Kafelki mają maksymalną natywną skalę 7 i przy większym zbliżeniu są powiększane przez Leaflet. Dostępna warstwa nie jest pełnym globalnym produktem Windy: zasięg GFS publikowany w katalogu IMGW obejmuje Europę i jej otoczenie. Pełny ICON-EU lub ECMWF wymagałby osobnego procesu przetwarzania danych GRIB i generowania kafelków.

### Modelowy wiatr na mapie

Warstwa `Wiatr` pokazuje prognozę wiatru na wysokości 10 metrów jako kolorowe pole prędkości i animowane cząstki poruszające się zgodnie ze składowymi `u` i `v`. Kliknięcie mapy interpoluje wektor w najbliższych komórkach tej samej siatki i pokazuje prędkość w jednostce użytkownika oraz meteorologiczny kierunek, z którego wieje wiatr.

Tryb `Automatyczny` korzysta z regionalnego DWD ICON-EU 7 km dla zbliżeń w domenie europejskiej, z globalnego NOAA GFS 0.25° dla szerokiego widoku kontynentu i z GFS poza domeną ICON-EU. Zapobiega to pobieraniu wielu ciężkich chunków regionalnego modelu wtedy, gdy dodatkowa rozdzielczość nie jest widoczna w danej skali. Ręczny wybór modelu nie jest nadpisywany. ICON-EU jest odczytywany z publicznego archiwum Icechunk/Zarr przygotowanego przez dynamical.org, natomiast dla GFS serwer pobiera wyłącznie składowe `UGRD` i `VGRD` oraz widoczny wycinek przez NOAA NOMADS Grib Filter. ECMWF nie jest używany, ponieważ publiczny dostęp do pełnego pola operacyjnego nie zapewnia tu równie prostego, bezkluczowego kontraktu dla aplikacji.

Route handler nie wysyła do klienta surowego GRIB-a. Normalizuje obie siatki do wspólnego kontraktu, ogranicza liczbę punktów zależnie od obszaru i koduje składowe jako `Int16` w Base64. Widok ICON-EU jest dzielony na stabilne kafelki zgodne z natywnym układem chunków źródła. Kafelki zachowują wspólną siatkę próbkowania, są pobierane równolegle i składane progresywnie w przeglądarce, dlatego przesunięcie mapy ponownie wykorzystuje nakładające się fragmenty. UI rysuje złożone pole na Canvas i wykorzystuje `leaflet-wind` do adwekcji cząstek. Animację można wyłączyć; jest też automatycznie pomijana przy systemowej preferencji ograniczonego ruchu.

### Zobrazowania satelitarne

Warstwa `Satelita` korzysta z produktów Meteosat publikowanych przez oficjalny frontend IMGW jako kafelki TMS:

- `Chmury` - `mtg-hrv-eurol`,
- `Kolor` - `mtg-natural-color`,
- `Mikro` - `mtg-day-night-microphysics`,
- `Para wodna` - `mtg-wv-63`.

Route handler `/api/map/satellite` pobiera katalog TMS, przyjmuje wyłącznie produkty z allowlisty i zwraca maksymalnie 24 najnowsze klatki. Źródłowy timestamp pozostaje częścią adresu kafelka, natomiast czas prezentowany użytkownikowi uwzględnia 10-minutowe przesunięcie stosowane przez frontend IMGW dla produktów MTG. Kafelki i legendy są pobierane bezpośrednio z serwerów IMGW, bez proxy dużych plików przez wtr.

Zobrazowania obejmują obszar Meteosat udostępniany przez IMGW, a nie cały świat. UI zachowuje atrybucję IMGW-PIB, OpenStreetMap i EUMETSAT. Warunki dalszego wykorzystania danych satelitarnych zależą od kategorii produktu i zastosowania; przed wdrożeniem komercyjnym należy zweryfikować aktualną politykę danych EUMETSAT.

Mapa bazowa korzysta z kafli OpenStreetMap i pokazuje wymaganą atrybucję. Przed wdrożeniem o większym ruchu należy sprawdzić aktualną politykę publicznego serwera kafli albo skonfigurować dedykowanego dostawcę.

### Wyładowania PERUN

Warstwa `Wyładowania` korzysta z przezroczystych kafelków `lightnings-5-minute-base-*` publikowanych przez frontend IMGW. Route handler `/api/map/lightning` odczytuje katalog TMS, waliduje ścisły format identyfikatorów i zwraca maksymalnie 96 najnowszych klatek, czyli około 8 godzin historii przy typowym interwale 5 minut. Kafelki są pobierane przez przeglądarkę bezpośrednio z serwerów IMGW.

PERUN jest systemem detekcji i lokalizacji wyładowań działającym dla Polski i jej otoczenia. Warstwa przedstawia obserwacje, a nie prognozę lub oficjalne ostrzeżenie. Publiczne kafelki nie udostępniają aplikacji osobnych rekordów z polaryzacją, typem i dokładnymi parametrami każdego wyładowania, dlatego UI nie wyświetla takich szczegółów ani liczników.

### Mapa ostrzeżeń

Warstwa `Ostrzeżenia` łączy komunikaty z publicznych endpointów `warningsmeteo` i `warningshydro` z oficjalnymi geometriami używanymi przez frontend IMGW. Ostrzeżenia meteorologiczne są przypisywane do powiatów po kodach TERYT, a hydrologiczne do zlewni po `kod_zlewni`. Aplikacja nie wyznacza obszarów na podstawie opisów komunikatów ani nie zastępuje ich uproszczonymi granicami województw.

Filtry `Moje woj.` korzystają z województwa zapisanej lokalizacji. Pozostałe filtry działają na rodzaju zjawiska albo stopniu ostrzeżenia. Kliknięcie obszaru pokazuje wszystkie aktualne i nadchodzące komunikaty przypisane do tej geometrii, z zachowaniem najwyższego aktywnego stopnia jako koloru obszaru.

### Granice administracyjne mapy

Nakładka granic korzysta bezpośrednio z globalnych kafli wektorowych OpenStreetMap Shortbread. Renderer odczytuje liniowe obiekty `boundaries`: `admin_level=2` jako granice państw oraz `admin_level=4` jako województwa, stany i inne regiony pierwszego poziomu. Regiony są dorysowywane od skali kontynentalnej/krajowej, a przy większym oddaleniu pozostają czytelne granice państw.

Nakładka stosuje pojedyncze linie bez obwódki i poświaty. Jest renderowana wyłącznie nad kryjącymi zobrazowaniami temperatury, wiatru, radaru i satelity oraz pozostaje niezależna od suwaka pokrycia. Warstwy przezroczyste, takie jak PERUN, korzystają z granic widocznych już na mapie bazowej, dzięki czemu nie powstają podwójne ani świecące kontury. Atrybucja OpenStreetMap pozostaje widoczna na mapie.

## Open-Meteo

Open-Meteo Forecast API (`https://api.open-meteo.com/v1/forecast`) dostarcza pełny 7-dniowy horyzont prognozy, prawdopodobieństwo opadu i fallback, jeśli IMGW ALARO nie odpowiada. Poza Polską dostarcza także modelowe warunki bieżące dla dashboardu.

Open-Meteo Geocoding API (`https://geocoding-api.open-meteo.com/v1/search`) służy do globalnego wyszukiwania miejscowości. Wynik zawiera m.in. `countryCode`, `admin1`, `admin2`, `timezone` i współrzędne, które aplikacja zapisuje w modelu lokalizacji.

Przed większym, publicznym lub komercyjnym wdrożeniem należy sprawdzić aktualne warunki korzystania, limity i licencję Open-Meteo albo zastąpić usługę własnym dostawcą.

## Capabilities per Region

| Capability            | Polska                         | Global                       |
| --------------------- | ------------------------------ | ---------------------------- |
| Bieżące warunki       | IMGW Hybrid + fallback `synop` | Open-Meteo model             |
| Prognoza godzinowa    | IMGW ALARO + Open-Meteo        | Open-Meteo                   |
| Prognoza dzienna      | IMGW ALARO/Open-Meteo          | Open-Meteo                   |
| Oficjalne ostrzeżenia | IMGW                           | niedostępne                  |
| Filtrowanie powiatowe | TERYT                          | niedostępne                  |
| Briefy                | tak                            | tak, bez oficjalnych alertów |
| Push alerty oficjalne | IMGW                           | niedostępne                  |

## Nominatim / OpenStreetMap

Opcjonalny reverse geocoding GPS korzysta z publicznego endpointu:

```text
https://nominatim.openstreetmap.org/reverse
```

Wywołanie następuje wyłącznie po zgodzie użytkownika. Interfejs pokazuje atrybucję OpenStreetMap. Pozycja GPS jest zaokrąglana do trzech miejsc po przecinku, czyli około 100 metrów.

Przed wdrożeniem o większym ruchu należy sprawdzić aktualną politykę użycia publicznej instancji Nominatim albo użyć własnej usługi.

## Cache

| Dane                                | Cache                                      |
| ----------------------------------- | ------------------------------------------ |
| IMGW Hybrid                         | 120 sekund, `stale-while-revalidate=300`   |
| Modelowe warunki bieżące Open-Meteo | 120 sekund, `stale-while-revalidate=300`   |
| Prognoza modelowa                   | 900 sekund, `stale-while-revalidate=1800`  |
| Proxy IMGW `danepubliczne.imgw.pl`  | 300 sekund, `stale-while-revalidate=600`   |
| Pomiary warstwy `Teraz`             | przez cache proxy IMGW                     |
| Lista klatek radaru IMGW            | 60 sekund, `stale-while-revalidate=300`    |
| Katalog klatek satelitarnych IMGW   | 60 sekund, `stale-while-revalidate=300`    |
| Katalog klatek wyładowań PERUN      | 60 sekund, `stale-while-revalidate=300`    |
| Katalog temperatury modelowej       | 300 sekund, `stale-while-revalidate=900`   |
| Punktowa temperatura modelowa       | 900 sekund, `stale-while-revalidate=1800`  |
| Katalog modelowej prognozy wiatru   | 300 sekund, `stale-while-revalidate=900`   |
| Pole modelowej prognozy wiatru      | 6 godzin; stale fallback do 48 godzin      |
| Geometrie obszarów ostrzegawczych   | 24 godziny, `stale-while-revalidate=7 dni` |
| Wyszukiwanie miejscowości           | 24 godziny, `stale-while-revalidate=7 dni` |
| Reverse geocoding                   | 24 godziny, `stale-while-revalidate=7 dni` |

Pobrania bieżącej analizy IMGW Hybrid i modelowych warunków bieżących Open-Meteo omijają trwały Data Cache Next.js. Dwuminutowy cache pozostaje na odpowiedzi route handlera, a service worker zachowuje ostatnią poprawną odpowiedź do użycia offline. Dzięki temu wpis zachowany przez poprzedni build nie może zastąpić aktualnych warunków po zmianie lokalizacji.

Service worker dodatkowo może cache'ować odpowiedzi `GET` dla `/api/imgw/*`, `/api/imgw-current`, `/api/current-weather`, `/api/forecast`, `/api/map/temperature`, `/api/map/wind`, `/api/map/radar`, `/api/map/satellite`, `/api/map/lightning` i `/api/map/warning-areas`, aby ostatnio pobrane metadane i geometrie były dostępne przy problemach z siecią. Zewnętrzne obrazy radaru oraz kafelki temperatury, satelitarne, PERUN i granic Shortbread nie są dodawane do nieograniczonego cache service workera; ich dostępność offline zależy od cache HTTP przeglądarki.

Pola wiatru mają dodatkowy cache serwerowy: pamięć procesu oraz opcjonalne, skompresowane pliki w `WTR_WIND_CACHE_PATH` (domyślnie `./data/wind-cache`). Cache deduplikuje równoległe żądania i może zwrócić ostatnią poprawną siatkę przez maksymalnie 48 godzin, gdy dostawca chwilowo nie odpowiada. Katalog jest ograniczony do 1536 plików, aby pomieścić stabilne kafelki kilku terminów.

Odczyty ICON-EU współdzielą również ograniczony pamięciowy cache surowych zakresów Icechunk/Zarr. Jego domyślny limit wynosi 96 MiB i można go zmienić przez `WTR_WIND_BYTE_CACHE_MB`. Jest szczególnie istotny przy przełączaniu terminów, ponieważ natywny chunk ICON-EU zawiera wszystkie 93 kroki prognozy. Po pełnym pobraniu bieżącego pola klient bez blokowania interfejsu przygotowuje sąsiednie terminy dla tych samych kafelków.

## Ograniczenia Źródeł

- Endpoint IMGW Hybrid jest częścią publicznego frontendu `meteo.imgw.pl`, ale nie jest opisany w stabilnej dokumentacji `danepubliczne.imgw.pl`.
- Endpoint listy obrazów radaru także jest częścią publicznego frontendu `meteo.imgw.pl`, a nie stabilnie wersjonowanej dokumentacji API.
- Katalog TMS oraz adresy kafelków satelitarnych są elementem publicznego frontendu IMGW, a nie stabilnie wersjonowanym API; parser i allowlista izolują ewentualną zmianę formatu od UI.
- Kafelki wyładowań PERUN pochodzą z tego samego niewersjonowanego katalogu frontendu IMGW i mogą wymagać dostosowania parsera, jeśli IMGW zmieni nazwy albo sposób publikacji produktu.
- Kafelki temperatury oraz punktowe endpointy ICON, ALARO i GFS pochodzą z publicznego frontendu IMGW, nie ze stabilnie wersjonowanego API. Zmiana nazw produktów, tokenu frontendu albo formatu odpowiedzi może wymagać aktualizacji integracji.
- Pliki geometrii powiatów i zlewni pochodzą z publicznego frontendu IMGW, ale nie są stabilnie wersjonowanym API. Route handler waliduje ich strukturę i zwraca kontrolowany błąd, gdy format przestaje być obsługiwany.
- Publiczny endpoint synoptyczny IMGW zwraca najnowszy pomiar, a nie historię odczytów.
- IMGW ALARO zwykle dostarcza krótszy horyzont godzinowy niż 7 dni; Open-Meteo uzupełnia dalszy zakres.
- `wtr.` nie generuje fikcyjnych danych pogodowych.
