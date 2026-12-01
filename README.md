# 🐐 Kozia Mafia

Gra imprezowa na telefony inspirowana formatem „Mafia IRL”. Host (admin) prowadzi rozgrywkę z panelu, gracze dołączają przez link i grają w przeglądarce telefonu.

```
client/   React + Vite + Tailwind (PWA) → Vercel
server/   Node + Express + Socket.io + MongoDB → Render
```

## Uruchomienie lokalne

```bash
# 1. Backend
cd server
cp .env.example .env        # ustaw ADMIN_PASSWORD (MONGODB_URI opcjonalnie)
npm install
npm run dev                 # http://localhost:4000

# 2. Frontend
cd client
cp .env.example .env        # SERVER_URL=http://localhost:4000
npm install
npm run dev                 # http://localhost:5173 (też w sieci LAN – patrz adres „Network”)
```

Panel hosta: `/admin`. Test silnika gry: `cd server && npm test`.

Żeby przetestować na telefonach w tej samej sieci Wi‑Fi, ustaw w `client/.env` adres IP komputera, np. `SERVER_URL=http://192.168.1.20:4000`. Wibracje i powiadomienia działają w pełni dopiero na HTTPS (czyli po wdrożeniu).

## Wdrożenie

### 1. MongoDB Atlas
Załóż darmowy klaster M0, utwórz użytkownika bazy i skopiuj connection string (`mongodb+srv://…/kozia-mafia`). W „Network Access” dodaj `0.0.0.0/0` (Render nie ma stałego IP).

### 2. Klucze powiadomień push
```bash
cd server && npm run vapid
```
Zapisz `Public Key` i `Private Key`.

### 3. Backend → Render
New → Blueprint → wskaż repozytorium (plik `render.yaml`) **albo** New → Web Service z `Root Directory: server`, `Build: npm install`, `Start: npm start`.
Zmienne środowiskowe:

| Zmienna | Wartość |
|---|---|
| `MONGODB_URI` | connection string z Atlasa |
| `ADMIN_PASSWORD` | hasło do panelu hosta |
| `JWT_SECRET` | długi losowy ciąg |
| `CLIENT_URL` | adres z Vercela, np. `https://kozia-mafia.vercel.app` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | z kroku 2 |
| `GAME_TTL_DAYS` | (opcjonalnie) po ilu dniach bez aktywności gra jest usuwana – domyślnie 14, `0` wyłącza |

> **Koszty: całość mieści się w darmowych planach** (Render Free + Atlas M0 + Vercel Hobby = 0 zł).
> - Darmowy Render usypia serwer po 15 min bez ruchu. Dopóki ktokolwiek ma otwartą grę (gracz albo panel hosta), aplikacja co 10 min „szturcha” serwer, więc nie zaśnie w trakcie rozgrywki, a po imprezie sam przechodzi w uśpienie. Przed startem wystarczy otworzyć panel hosta ~1 min wcześniej (pierwsze wybudzenie trwa do ~1 min).
> - Płatny plan Starter nie jest potrzebny. Jeśli mimo to chcesz go na czas wyjazdu – włącz go tylko na ten okres i potem wróć do Free (rozliczenie jest proporcjonalne).
> - Z MongoDB gra przetrwa uśpienie i restart serwera. Bez niej (tylko pamięć) uśpienie serwera kasuje grę – na imprezę ustaw `MONGODB_URI`.

### 4. Frontend → Vercel
New Project → repozytorium → `Root Directory: client`, framework Vite. Zmienna: `SERVER_URL=https://<twoj-serwis>.onrender.com` (po zmianie zrób Redeploy – adres jest wpisywany w build). `vercel.json` obsługuje routing SPA i service workera.

## Jak grać

1. Host loguje się na `/admin`, tworzy grę (nazwa, hasło, liczba mafiozów) i udostępnia link/QR. Jeśli host też gra, wpisuje swój nick w polu „Ja też gram” – trafia od razu do aplikacji gracza (szczegóły niżej).
2. Gracze otwierają link → animowane intro z wibracją → nick + hasło → poczekalnia (warto włączyć powiadomienia).
3. Host klika **Rozpocznij grę** → losowanie ról, powiadomienie, ostrzeżenie o ochronie telefonu, samouczek, odsłonięcie roli (przytrzymaj kartę).
4. Każdy dzień składa się z faz (domyślnie przełącza je **autopilot**, host może też sterować ręcznie):
   - **Mini-gry**: ⚔️ Wojna i 🍎 Targ (nagroda: nominacja na Szeryfa/Ochroniarza), 4 gry zręcznościowe (nagroda: karty).
   - **🏛️ Obrady miasta**: wszyscy głosują, najwięcej głosów = eliminacja (remis/wstrzymanie = nikt).
   - **🌙 Noc mafii**: mafia wybiera ofiarę (głosy na żywo + tajny czat), Ochroniarz chroni.
5. Gra kończy się automatycznie: brak mafii → wygrywają Obywatele; mafii tyle co obywateli → wygrywa Mafia.
6. **Nowa gra:** na ekranie końcowym host klika „Nowa gra” (albo w panelu `/admin` „Nowa gra (ci sami gracze)”). Wszyscy wracają do poczekalni pod tym samym linkiem, role, karty i kronika są czyszczone, a po starcie każdy znów przechodzi samouczek i odsłania nową rolę.

### Autopilot (gra toczy się sama)
Domyślnie włączony w nowych grach. Serwer sam prowadzi grę i przełącza rundy i etapy mini-gier:
- **Dzień 1 (otwarcie):** po kolei mini-gry o wszystkie wolne role (Wojna → Szeryf, Targ → Ochroniarz, Wyścig → Medyk), a zaraz potem **pierwsza noc mafii** – w dniu 1 nie ma obrad.
- **Kolejne dni:** poranek → mini-gra (o karty albo o rolę, która się zwolniła) → dyskusja → **obrady miasta** → wyniki → noc → kolejny dzień. Każdy etap ma licznik widoczny u góry ekranu u wszystkich graczy.
- Gdy wszyscy już zdecydowali (oddali głosy, mafia zgodnie wybrała cel i Ochroniarz kogoś chroni, wszyscy obstawili/podali ceny/zagrali), licznik skraca się do 8 s.
- Mini-gry są losowane: najpierw o wolne role, potem o niezdobyte karty. Liczbę mini-gier dziennie od dnia 2 (0–3), wszystkie czasy i listę gier w losowaniu ustawia się w panelu.
- Kto nie zdąży: w Wojnie pojedynek przepada, w Pakcie liczy się współpraca, w Wyścigu żetony są rozkładane losowo, w Pokerze następuje czekanie/pas, a zwycięzca, który nie nominuje w czasie, nominuje sam siebie.
- **Jestem gotowy** – każdy gracz biorący udział w etapie może kliknąć przycisk obok licznika (widać np. 5/7). Gdy gotowi są wszyscy żywi uczestnicy, odliczanie kończy się od razu; kliknięcie ponownie cofa gotowość. Przycisku nie ma, gdy czeka się na ruch jednej osoby (tura w Wyścigu, ruch w Pokerze, nominacja).
- **Zasady przed każdą mini-grą:** gdy mini-gra startuje, każdy telefon pokazuje animowane intro (kurtyna, tytuł, nagroda) i zasady krok po kroku. Serwer daje na to osobny czas (domyślnie 30 s, `0` wyłącza przerwę); gdy wszyscy klikną „Rozumiem – gram!”, gra rusza od razu. Zasady wszystkich mini-gier są też w zakładce *Zasady*.
- **Dalej teraz** pomija bieżący licznik (działa też przy wyłączonym autopilocie – wtedy gra jest prowadzona tylko tym przyciskiem albo klasycznie z panelu).
- Gry zapisane przed wprowadzeniem autopilota startują z nim wyłączonym.

### Host też gra
- Przy tworzeniu gry wpisz swój nick w „Ja też gram” albo w poczekalni panelu kliknij **Dołącz jako gracz**. Można też w trakcie dać „panel hosta w aplikacji” dowolnemu graczowi (klik w gracza w panelu).
- Host dostaje losową rolę jak każdy. W aplikacji gracza w poczekalni widzi zaproszenie (QR, hasło), liczbę mafiozów, ustawienia autopilota i przycisk startu, a w trakcie gry – **koronę** w nagłówku: autopilot, „Dalej teraz”, ogłoszenia, przerwanie mini-gry, zakończenie gry.
- Panel hosta w aplikacji **nie pokazuje ról, głosów ani wyników innych** i nie pozwala eliminować, nadawać ról ani kart. Panel `/admin` nadal pokazuje wszystko – grając, nie zaglądaj do niego (tylko w awarii).

### Role specjalne
- **⭐ Szeryf** – raz dziennie sprawdza, czy gracz jest mafią.
- **💪 Ochroniarz** – co noc chroni jedną osobę (także siebie).
- **💉 Medyk** – raz na całą grę może w dzień wskrzesić jednego wyeliminowanego gracza (gra o tę rolę: 🏇 Wyścig).
Każdą z tych ról może dostać mafioza. Nominacja jest publiczna.

### Karty (każda może zostać zdobyta raz na grę) i gry o nie
| Karta | Gra zręcznościowa | Działanie |
|---|---|---|
| ✌️ Podwójny Głos | **Kozi Poker** – Texas Hold'em wszystkich graczy przy jednym stole; największy stos, gdy host zamknie stół | głos x2 w najbliższych obradach (aktywacja w dzień) |
| 🔎 Sprawdzenie | **Pamięć Capo** – najdłuższa zapamiętana sekwencja | sprawdza rolę jednego gracza |
| 🛡️ Immunitet | **Kozi Blackjack** – każdy ma 100 żetonów, gra przeciw krupierowi (lub nie gra); najwięcej żetonów, gdy host zamknie kasyno | nie można na Ciebie głosować w najbliższych obradach |
| 🦺 Ochrona przed Mafią | **Strzelnica Don Kozła** – trafiaj kapelusze, omijaj mleko (20 s) | mafia nie może Cię wyeliminować najbliższej nocy |
| 🚫 Weto | **Kozi Pakt** – gra o zaufaniu i zdradzie (opis niżej) | unieważnia najbliższe (lub trwające) głosowanie miasta – nikt nie odpada; anonimowo |
| 🧲 Kradzież | **Kieszonkowiec** – 5 rund refleksu: gdy strażnik się odwróci, łap portfel (za wcześnie = 0 pkt w rundzie) | zabiera wybranemu graczowi losową nieużytą kartę (anonimowo; jeśli nie ma kart – przepada) |

W grach zręcznościowych każdy gracz ma jedną próbę; zwycięzca dostaje kartę w tajemnicy.

**Kozi Poker** (No-Limit Texas Hold'em) liczony jest na serwerze: 1000 żetonów na start, ciemne 10/20 podwajane co 10 rozdań, pule poboczne przy all-in, karty przeciwników widać tylko przy odkryciu na końcu. Kolejne rozdanie startuje, gdy ktoś przy stole (albo host) kliknie „Następne rozdanie”. Host może „wymusić ruch” gracza, który zwleka (czekanie lub pas). Zamknięcie stołu w trakcie rozdania zwraca stawki; remis na szczycie rozstrzyga losowanie.

**Kozi Blackjack** liczony jest na serwerze (uczciwe losowanie). Zasady: min. zakład 5, krupier dobiera do 17, blackjack płaci 3:2, podwojenie na dwóch pierwszych kartach, bez splitu. Gracz sam decyduje, ile i czy w ogóle gra. Gdy host kończy grę, otwarte rozdania są zwracane, a remis na szczycie rozstrzyga losowanie.

### Wojna
Każdy ma talię 2–A, każdej wartości używa raz. Losowe pary co rundę, wyższa karta = punkt, remis = WOJNA (kolejne karty, stawka +1). Najwięcej punktów po N rundach (ustawia host) = nominacja. Remis na szczycie rozstrzyga losowanie.

### Targ
6 owoców (przy mniejszej liczbie graczy mniej rodzajów, żeby każda grupa miała ≥2 osoby), każdy gracz ma 2 różne, rozkład zrównoważony. 4 rundy: negocjacje → tajne ceny $1–5 → wyniki. Popyt = liczba sprzedawców owocu; całość sprzedaje najniższa cena (remis = podział). Żetony: 🔄 Zmiana (ogłaszana publicznie) i 🤐 Sekret (ukrywa wyniki owocu, także cudzego) – po jednym, max 1 na rundę.

### Kozi Pakt (o Kartę Weto)
Kilka rund (domyślnie 4, ostatnia liczy się x2). Co rundę losowe pary (bez powtórek, jeśli się da) – pary są znane od razu, więc jest czas na rozmowy, obietnice i sojusze. Potem każdy w tajemnicy wybiera 🤝 Współpracę albo 🔪 Zdradę: obie współpraca 3:3, zdrada na współpracującego 5:0, obie zdrady 1:1. Kto się nie zdecyduje – współpracuje. Przy nieparzystej liczbie graczy ktoś pauzuje (+2).
- Wynik pary znają tylko jej członkowie, publicznie podawana jest wyłącznie **liczba zdrad** w rundzie – można więc kłamać, kto kogo wystawił.
- Raz na grę żeton **Va banque** podwaja własne punkty w rundzie.
- Sumy są tajne; najwięcej punktów (remis – losowanie) w sekrecie dostaje Kartę Weto.

### Wyścig (o Medyka)
Pies, Koń, Żółw, Zając i Orzeł. Każdy obstawia w tajemnicy 2 zwierzęta, a pozostałe 3 żetony trafiają do puli ruchu (im więcej osób obstawi zwierzę, tym mniej jego żetonów w puli). Tor: start, 12 pól, meta.
- W swojej turze gracz pobiera 3 losowe żetony z puli rundy i kładzie je na polach 1, 2 i 3. Gdy wszyscy skończą, na każdym polu rusza się zwierzę z **największą unikalną** liczbą żetonów (remisy odpadają) o tyle pól, ile wynosi numer pola.
- Kolejność graczy jest losowana na początku każdej rundy. Jedna osoba na rundę może spasować (nie pobiera żetonów) – w kolejnej rundzie rusza się ostatnia.
- W trakcie wyścigu każdy widzi panel **Twój zakład**: swoje dwa zwierzęta, ich pole i obecne miejsce oraz ile punktów dałyby, gdyby wyścig skończył się teraz.
- Koniec, gdy pierwsze zwierzę minie metę. Za obstawione zwierzęta: 1. miejsce +3, 2. +2, 3. +1, oba na podium +1. Oba na 1. i 2. miejscu = immunitet w najbliższych obradach. Najwięcej punktów nominuje Medyka, najmniej – zostaje ogłoszony kandydatem do eliminacji.

## Zapamiętywanie sesji
Token gracza i ostatni stan gry są w `localStorage` – odświeżenie lub zamknięcie przeglądarki nie wylogowuje. Gdy ktoś wyczyści dane, host w panelu (klik w gracza → **Link powrotu**) wysyła mu osobisty link powrotu.

## Ograniczenia przeglądarek
- **iPhone**: wibracje nie działają w Safari (ograniczenie Apple). Powiadomienia push działają tylko po dodaniu gry do ekranu początkowego (iOS 16.4+).