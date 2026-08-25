# Wewnętrzne Endpointy API

[English](../api.md) | Polski

Wszystkie zewnętrzne źródła danych są wywoływane przez route handlery Next.js w `app/api`. Dzięki temu aplikacja ma jedno miejsce na walidację parametrów, cache, normalizację błędów i obsługę ograniczeń przeglądarki.

Publiczny dokument OpenAPI dla integracji Open WebUI jest dostępny pod `GET /openapi.json`. Opisuje wyłącznie kompaktowy zestaw pięciu endpointów `/api/ai/*`: wyszukiwanie i odwrotne ustalanie lokalizacji, bieżącą pogodę, prognozę oraz ostrzeżenia IMGW dla punktu. AI API korzysta z tych samych funkcji serwerowych co pełne endpointy aplikacji, ale usuwa pola frontendowe i ogranicza prognozę godzinową do maksymalnie 48 godzin. Nie obejmuje endpointów administracyjnych, powiadomień, map ani surowych danych IMGW.

### Kompaktowe API dla AI

| Metoda | Endpoint                                                                                                                        | Przeznaczenie                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/ai/locations/search?query={query}&language={pl\|en}`                                                                      | Zwraca maksymalnie trzy dopasowane lokalizacje bez zduplikowanych pól administracyjnych.                                                  |
| `GET`  | `/api/ai/locations/reverse?latitude={lat}&longitude={lon}&language={pl\|en}`                                                    | Zwraca zwięzłą nazwę i kontekst administracyjny punktu.                                                                                   |
| `GET`  | `/api/ai/current-weather?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}`                                                    | Zwraca najważniejsze bieżące parametry bez technicznych metadanych źródła.                                                                |
| `GET`  | `/api/ai/forecast?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}&startDate={YYYY-MM-DD}&days={1..7}&detail={daily\|hourly}` | Zwraca agregaty dzienne albo wyłącznie godziny z żądanego zakresu; `days` domyślnie wynosi `1`, a wariant godzinowy ma limit 48 rekordów. |
| `GET`  | `/api/ai/warnings/point?latitude={lat}&longitude={lon}&kind={meteo\|hydro\|all}`                                                | Zwraca ostrzeżenia dotyczące punktu bez kodów TERYT, zlewni i innych pól matchingu.                                                       |

`GET /api/health` zwraca niecache'owany stan dostępności aplikacji. Klient używa go do odróżnienia braku internetu od niedostępnego serwera i do odświeżenia danych po ponownym połączeniu.

## Dane Pogodowe i Lokalizacje

| Metoda | Endpoint                                                                                                           | Przeznaczenie                                                                                                                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/current-weather?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}`                                          | Zwraca znormalizowane bieżące warunki. Dla `PL` używa IMGW Hybrid, dla `GLOBAL` modelowych warunków Open-Meteo.                                                                                                                           |
| `GET`  | `/api/forecast?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}`                                                 | Zwraca 7-dniową prognozę modelową dla współrzędnych. Dla `PL` łączy IMGW ALARO z Open-Meteo, dla `GLOBAL` używa Open-Meteo. Niepoprawne współrzędne zwracają `400`, awaria źródła `502`.                                                  |
| `GET`  | `/api/imgw-current?latitude={lat}&longitude={lon}`                                                                 | Pobiera surową lokalną analizę IMGW Hybrid dla współrzędnych. Niepoprawne współrzędne zwracają `400`, awaria źródła `502`.                                                                                                                |
| `GET`  | `/api/map/radar?product={sri\|cmax}`                                                                               | Zwraca znormalizowaną listę obrazów radaru IMGW, interwał, granice nakładki, legendę i metadane źródła. Nieobsługiwany produkt zwraca `400`, a awaria IMGW `502`.                                                                         |
| `GET`  | `/api/map/temperature?model={auto\|icon2k5\|alaro4k0\|gfs0d25}&latitude={lat}&longitude={lon}`                     | Zwraca klatki kafelkowe prognozy temperatury 2 m. Tryb `auto` dobiera ICON 2.5 km, ALARO 4 km albo GFS 0.25° na podstawie opcjonalnych współrzędnych.                                                                                     |
| `GET`  | `/api/map/temperature/point?model={icon2k5\|alaro4k0\|gfs0d25}&latitude={lat}&longitude={lon}&timestamp={ISO}`     | Zwraca modelową temperaturę dla punktu i klatki mapy w stopniach Celsjusza wraz z faktycznym czasem i modelem. UI przelicza wynik do jednostki użytkownika.                                                                               |
| `GET`  | `/api/map/wind?model={auto\|icon-eu\|gfs}&latitude={lat}&longitude={lon}`                                          | Zwraca katalog terminów prognozy wiatru na wysokości 10 m. Tryb `auto` wybiera ICON-EU w jego domenie i globalny GFS poza nią.                                                                                                            |
| `GET`  | `/api/map/wind/field?model={icon-eu\|gfs}&run={ISO}&timestamp={ISO}&bounds={south,west,north,east}&stride={1..16}` | Zwraca skompresowane pole składowych `u` i `v` dla widocznego obszaru lub stabilnego kafelka mapy. Opcjonalny `stride` ustala próbkowanie siatki; zakres żądania i wartość kroku są walidowane.                                           |
| `GET`  | `/api/map/satellite?product={clouds\|color\|microphysics\|water-vapor}`                                            | Zwraca znormalizowaną listę klatek kafelkowych Meteosat, interwał, granice, legendę i atrybucję źródła. Nieobsługiwany produkt zwraca `400`, a awaria katalogu IMGW `502`.                                                                |
| `GET`  | `/api/map/lightning`                                                                                               | Zwraca maksymalnie 96 najnowszych pięciominutowych klatek kafelkowych wyładowań wykrytych przez system PERUN, granice i metadane IMGW. Awaria katalogu albo brak użytecznych klatek zwraca `502`.                                         |
| `GET`  | `/api/map/warning-areas?kind={meteo\|hydro}`                                                                       | Zwraca znormalizowane oficjalne geometrie obszarów ostrzegawczych IMGW: powiaty TERYT dla `meteo` albo zlewnie ostrzegawcze dla `hydro`. Nieobsługiwany rodzaj zwraca `400`, a awaria lub niepoprawna odpowiedź IMGW `502`.               |
| `GET`  | `/api/warnings/point?latitude={lat}&longitude={lon}&kind={meteo\|hydro}`                                           | Ustala oficjalny obszar ostrzegawczy zawierający punkt i zwraca jego metadane oraz dotyczące go, niewygasłe ostrzeżenia. Dla `meteo` łączy powiat z ostrzeżeniami po TERYT, a dla `hydro` zlewnię po kodzie zlewni. Nie zwraca geometrii. |
| `GET`  | `/api/imgw/{path}`                                                                                                 | Proxy allowlistowanych endpointów IMGW `danepubliczne.imgw.pl`. Obsługuje kolekcje `synop`, `hydro`, `meteo`, `warningsmeteo`, `warningshydro`, `product` oraz szczegół `synop/id/{id}`. Nieobsługiwana ścieżka zwraca `404`.             |
| `GET`  | `/api/locations/search?query={query}&language={pl\|en}`                                                            | Wyszukuje miejscowości globalnie przez Open-Meteo Geocoding. Wyniki zawierają `countryCode`, `admin1`, `admin2`, `timezone` i region `PL` albo `GLOBAL`. Zapytania krótsze niż 2 znaki albo dłuższe niż 80 znaków zwracają pustą listę.   |
| `GET`  | `/api/locations/reverse?latitude={lat}&longitude={lon}&language={pl\|en}`                                          | Ustala nazwę miejsca dla pozycji GPS przez Nominatim / OpenStreetMap. Współrzędne są zaokrąglane do trzech miejsc po przecinku.                                                                                                           |

## Powiadomienia

Endpointy powiadomień działają w runtime Node.js, bo korzystają z `web-push` i lokalnego magazynu SQLite dla subskrypcji.

| Metoda   | Endpoint                            | Przeznaczenie                                                                                                                                                                                                                                                              |
| -------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/notifications/vapid-key`      | Zwraca publiczny klucz VAPID oraz informację, czy Web Push jest skonfigurowany.                                                                                                                                                                                            |
| `POST`   | `/api/notifications/subscriptions`  | Zapisuje lub aktualizuje subskrypcję Web Push dla urządzenia. Przyjmuje region `PL`/`GLOBAL`, preferencje ostrzeżeń i briefów, lokalizację, język oraz tryb obszaru `location` albo `province`; powiat dla trybu lokalizacji jest weryfikowany przestrzennie przez worker. |
| `DELETE` | `/api/notifications/subscriptions`  | Usuwa subskrypcję Web Push po jej endpointcie.                                                                                                                                                                                                                             |
| `POST`   | `/api/notifications/test`           | Wysyła powiadomienie testowe na wskazany endpoint subskrypcji.                                                                                                                                                                                                             |
| `POST`   | `/api/notifications/status`         | Zwraca stan workera, ostatnie wykonania zadań i historię briefów wyłącznie dla przekazanego, istniejącego endpointu subskrypcji.                                                                                                                                           |
| `POST`   | `/api/notifications/heartbeat`      | Chroniony endpoint zapisu sygnału aktywności workera powiadomień.                                                                                                                                                                                                          |
| `GET`    | `/api/notifications/check`          | Endpoint harmonogramu sprawdzający nowe ostrzeżenia meteorologiczne IMGW i wysyłający Web Push do pasujących subskrypcji.                                                                                                                                                  |
| `GET`    | `/api/notifications/daily-brief`    | Endpoint harmonogramu wysyłający raz dziennie poranny brief dla subskrypcji z włączoną opcją i zapisaną lokalizacją.                                                                                                                                                       |
| `GET`    | `/api/notifications/tomorrow-brief` | Endpoint harmonogramu wysyłający wieczorny brief z prognozą na kolejny dzień.                                                                                                                                                                                              |

## Autoryzacja Harmonogramu

Endpointy harmonogramu:

- `/api/notifications/check`
- `/api/notifications/daily-brief`
- `/api/notifications/tomorrow-brief`
- `/api/notifications/heartbeat`

w produkcji wymagają sekretu `NOTIFICATIONS_CRON_SECRET` przekazanego jednym z nagłówków:

```http
Authorization: Bearer <NOTIFICATIONS_CRON_SECRET>
x-cron-secret: <NOTIFICATIONS_CRON_SECRET>
```

Jeśli `NOTIFICATIONS_CRON_SECRET` nie jest ustawiony, endpointy harmonogramu są dostępne tylko poza `NODE_ENV=production`.

## Cache i Odpowiedzi

| Endpoint                     | Cache                                             |
| ---------------------------- | ------------------------------------------------- |
| `/api/forecast`              | `s-maxage=900`, `stale-while-revalidate=1800`     |
| `/api/current-weather`       | `s-maxage=120`, `stale-while-revalidate=300`      |
| `/api/imgw-current`          | `s-maxage=120`, `stale-while-revalidate=300`      |
| `/api/imgw/{path}`           | `s-maxage=300`, `stale-while-revalidate=600`      |
| `/api/map/radar`             | `s-maxage=60`, `stale-while-revalidate=300`       |
| `/api/map/temperature`       | `s-maxage=300`, `stale-while-revalidate=900`      |
| `/api/map/temperature/point` | `s-maxage=900`, `stale-while-revalidate=1800`     |
| `/api/map/wind`              | `s-maxage=300`, `stale-while-revalidate=900`      |
| `/api/map/wind/field`        | `s-maxage=1800`, `stale-while-revalidate=21600`   |
| `/api/map/satellite`         | `s-maxage=60`, `stale-while-revalidate=300`       |
| `/api/map/lightning`         | `s-maxage=60`, `stale-while-revalidate=300`       |
| `/api/map/warning-areas`     | `s-maxage=86400`, `stale-while-revalidate=604800` |
| `/api/locations/search`      | `s-maxage=86400`, `stale-while-revalidate=604800` |
| `/api/locations/reverse`     | `s-maxage=86400`, `stale-while-revalidate=604800` |

Route handlery zwracają kontrolowane odpowiedzi JSON. Błędy zewnętrznych usług są mapowane na czytelne statusy HTTP, zwykle `400`, `404`, `502` albo `503`.

## Szczególny Przypadek IMGW

Publiczne endpointy ostrzeżeń IMGW potrafią zwrócić HTTP `404` z treścią:

```json
{ "status": false, "message": "No products were found" }
```

Dla `warningsmeteo` i `warningshydro` aplikacja traktuje ten wariant jako poprawną pustą listę ostrzeżeń, a nie awarię źródła danych.
