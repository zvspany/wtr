# Architektura i Przepływ Danych

[English](../architecture.md) | Polski

`wtr.` jest aplikacją Next.js App Router z komponentami React, cache'owaniem przez TanStack Query i stanem preferencji w Zustand.

## Struktura

```text
app/          routing, layout, route handlery i strony
components/   komponenty widoków, UI, stanów, prognozy, hydro i ostrzeżeń
hooks/        hooki TanStack Query
lib/          fetchery, normalizacja danych, Web Push, i18n, store i helpery
types/        typy danych IMGW, prognozy, lokalizacji i powiadomień
public/       manifest, service worker i ikony PWA
scripts/      worker powiadomień dla self-hostingu
docs/         dokumentacja techniczna
```

## Routing

Najważniejsze widoki:

- `/` - dashboard pogody, wyszukiwarka lokalizacji, hero, prognoza, briefy i ostrzeżenia regionalne,
- `/warnings` - pełny widok ostrzeżeń meteo i hydro,
- `/map` - interaktywna mapa pogodowa z bieżącymi pomiarami IMGW, modelową temperaturą ICON/ALARO/GFS, radarem, zobrazowaniami satelitarnymi Meteosat, wyładowaniami PERUN, ostrzeżeniami meteo i hydro oraz osią czasu,
- `/hydro` - stacje hydrologiczne,
- `/settings` - język, motyw, widoczność sekcji aplikacji i dashboardu, lokalizacja powiadomień i Web Push,
- `/station/[id]` - szczegóły stacji,
- `/station/meteo/[id]` - najnowsze dostępne pomiary czujników stacji meteorologicznej wybranej z mapy,
- `/offline` - fallback offline.

## Przepływ Danych

1. Komponenty UI wywołują hooki z `hooks/`.
2. Hooki używają TanStack Query i fetcherów z `lib/`.
3. Fetchery pobierają dane przez route handlery w `app/api/`.
4. Route handlery walidują parametry, odpytują zewnętrzne usługi, ustawiają cache i normalizują błędy.
5. Moduły w `lib/` normalizują odpowiedzi do typów z `types/`.
6. Komponenty prezentują loading, error, retry oraz empty states.

## Stan Aplikacji

Zustand w `lib/store.ts` przechowuje trwałe preferencje użytkownika w `localStorage`, m.in.:

- ulubione stacje SYNOP oraz pełne lokalizacje z nazwą, współrzędnymi i regionem,
- wybraną stację albo lokalizację,
- ustawienia powiadomień,
- tryb wyboru województwa dla alertów,
- widoczność opcjonalnych sekcji dashboardu,
- widoczność opcjonalnych sekcji aplikacji w nawigacji.

Język interfejsu jest przechowywany osobno w `localStorage` pod kluczem `wtr:language`.

## PWA i Offline

Manifest znajduje się w `public/manifest.json`, a service worker w `public/sw.js`.

Service worker:

- cache'uje powłokę aplikacji,
- obsługuje fallback `/offline` dla nawigacji i zapisuje udane nawigacje do cache,
- pozostawia nową wersję w stanie oczekiwania i aktywuje ją dopiero po potwierdzeniu aktualizacji w interfejsie,
- cache'uje statyczne assety Next.js, style, skrypty, fonty, obrazy, manifest i ikony,
- cache'uje wybrane odpowiedzi API: `/api/imgw/*`, `/api/imgw-current`, `/api/current-weather`, `/api/forecast`, `/api/map/temperature`, `/api/map/wind`, `/api/map/radar`, `/api/map/satellite`, `/api/map/lightning`,
- obsługuje zdarzenia `push` i kliknięcia w powiadomienia.

Rejestracja service workera działa w buildzie produkcyjnym.

Stan subskrypcji Web Push, deduplikacja wysyłek, heartbeat workera i ostatnie wyniki zadań powiadomień są przechowywane w tym samym pliku SQLite wskazanym przez `WTR_DATABASE_PATH`.

## i18n

Interfejs jest dostępny po polsku i angielsku. Teksty są w `lib/i18n.tsx`. Nazwy stacji i oryginalne treści IMGW nie są automatycznie tłumaczone.

## Warstwy Mapy

Definicje warstw i produktów mapowych są scentralizowane w `lib/weather-map.ts`, konfiguracja modeli temperatury w `lib/weather-map-temperature.ts`, a modeli wiatru w `lib/weather-map-wind.ts`. Warstwa określa identyfikator, tryb renderowania, domyślny produkt i dostępne produkty. `current` z produktami `temperature` i `wind` renderuje punktowe pomiary stacji IMGW. Osobna warstwa `temperature` renderuje kafelki prognozy ICON 2.5 km, ALARO 4 km albo GFS 0.25° i udostępnia odczyt punktowy zgodny z wybraną klatką. `wind` renderuje pole 10 m z ICON-EU lub GFS jako rastrowy Canvas i animację cząstek. `radar` z produktami `sri` i `cmax` jest renderowany jako rastrowa nakładka. `satellite` z produktami `clouds`, `color`, `microphysics` i `water-vapor` oraz pojedynczy produkt `lightning/perun` są renderowane jako kafelki Leaflet. `warnings` używa trybu GeoJSON i produktów `meteo` oraz `hydro`.

Geometrie warstwy ostrzeżeń pobiera `/api/map/warning-areas`. `lib/warning-area-resolution.ts` zawiera wspólne point-in-polygon oraz dopasowanie komunikatów po TERYT lub `kod_zlewni`; korzystają z niego mapa, endpoint `/api/warnings/point`, dashboard, briefy i worker powiadomień. `lib/weather-warning-map.ts` usuwa komunikaty wygasłe i wylicza stan oraz najwyższy stopień każdego obszaru. Filtry kategorii i stopnia działają przed połączeniem z geometrią, natomiast `Moje woj.` dodatkowo ogranicza widoczne obszary do województwa lokalizacji. UI otrzymuje znormalizowany dataset i nie interpretuje surowych pól IMGW.

Współdzielony renderer rozróżnia tryby `markers`, `image-overlay`, `tile`, `wind-field` i `geojson`. Warstwa pomiarowa wybiera etykiety na podstawie aktualnego obszaru, skali i kolizji ekranowych, dzięki czemu nie renderuje wszystkich stacji jednocześnie. Markery są dostępne z klawiatury i prowadzą do `/station/meteo/[id]`; powrót zachowuje wybrany produkt mapy. Kafelki satelitarne i PERUN są podwójnie buforowane, aby poprzednia klatka pozostała widoczna do załadowania kolejnej. Pole ICON-EU jest pobierane jako stabilne kafelki wyrównane do chunków źródła, składane progresywnie w hooku i wykorzystywane jednocześnie przez warstwę koloru, odczyt punktowy i animację. GFS zachowuje pojedynczy szybki wycinek widoku. W trybie automatycznym szeroki widok kontynentu korzysta z GFS, a zbliżenie w domenie europejskiej przełącza się na ICON-EU; ręczny wybór modelu pozostaje bez zmian. TanStack Query ponownie wykorzystuje wspólne kafelki po przesunięciu mapy i przygotowuje sąsiednie terminy po zakończeniu aktywnego pobrania. Każdy dataset przekazuje rendererowi własną rozdzielczość lub geometrię. Stan warstwy i produktu jest zapisany w adresie `/map?layer=...&product=...`; warstwa ostrzeżeń zapisuje także `filter=...`. Dane pobierają hooki TanStack Query przez właściwy route handler.

Na ekranach mobilnych `/map` korzysta z immersyjnego wariantu `AppShell`: mapa wypełnia przestrzeń między obszarami bezpiecznymi systemu i dolną nawigacją, a wybór warstwy, produktu, czasu oraz legendy działa jako nakładka. Na desktopie pozostaje standardowy nagłówek strony i panel kontrolek nad mapą.

Globalne granice państw i regionów pierwszego poziomu są pobierane jako kafle wektorowe OpenStreetMap Shortbread i rysowane lokalnie przez nieinteraktywną warstwę Leaflet. Nakładka znajduje się nad kryjącymi zobrazowaniami temperatury, wiatru, radaru i satelity, a jej pojedyncze linie pozostają niezależne od ustawienia pokrycia. Dla przezroczystego PERUN i warstw punktowych dodatkowa nakładka nie jest tworzona.

## Zasady Integracji

- Dane zewnętrzne przechodzą przez route handlery Next.js.
- IMGW pozostaje źródłem bieżących pomiarów, hydro i ostrzeżeń dla Polski.
- Poza Polską Open-Meteo jest źródłem modelowych bieżących warunków i prognozy.
- Prognoza modelowa jest opisana oddzielnie i nie jest przedstawiana jako pomiar IMGW ani oficjalny alert.
- Braki danych są pokazywane jawnie, bez generowania fikcyjnych wartości.
