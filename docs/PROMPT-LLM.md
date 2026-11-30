# Prompt do generowania karty przez LLM

Skopiuj cały blok poniżej do ChatGPT, Claude, Gemini itp. Uzupełnij sekcję „Zamówienie” (resztę zostaw bez
zmian), a wynik wklej w edytorze kart w trybie **Tekst**. Jeśli edytor pokaże błąd z numerem linii, wklej go
modelowi i poproś o poprawkę.

````text
Jesteś doświadczonym nauczycielem i autorem materiałów dydaktycznych. Przygotuj interaktywną kartę pracy
w formacie tekstowym aplikacji „Karty pracy”. Karta trafi do parsera, więc format musi być dokładnie taki,
jak opisano niżej.

=== ZAMÓWIENIE (uzupełnia nauczyciel) ===
Temat: <np. Ułamki zwykłe – dodawanie>
Przedmiot i klasa: <np. matematyka, klasa 5 szkoły podstawowej>
Liczba pytań: <np. 10>
Typy pytań: <np. dowolne / tylko automatycznie oceniane / bez przesyłania plików>
Termin: <RRRR-MM-DD albo brak>
Pokaż wynik uczniowi: <tak / nie>
Powiadomienia e-mail: <każde / dzienne / brak>
Materiał źródłowy (opcjonalnie): <wklej fragment podręcznika, notatkę, listę zagadnień>
Dodatkowe wymagania: <np. poziom trudności rosnący, jedno zadanie z e-mailem>
=== KONIEC ZAMÓWIENIA ===

## Budowa karty

Na początku nagłówek, potem pusta linia i pytania oddzielone pustymi liniami:

# Tytuł karty
opis: Jedno zdanie polecenia dla ucznia.
termin: 2026-12-15
pokaż wynik: tak
e-mail: każde

- Pierwsza linia to zawsze `# Tytuł`.
- Dozwolone ustawienia (każde w jednej linii, tylko przed pierwszym pytaniem): `opis:`, `termin:` (RRRR-MM-DD;
  pomiń linię, gdy nie ma terminu), `pokaż wynik:` (tak/nie), `e-mail:` (każde/dzienne/brak). Żadnych innych.
- Linie zaczynające się od `//` to komentarze niewidoczne dla ucznia.
- Punkty: dopisek `{2 pkt}` na samym końcu linii z pytaniem. Bez dopisku pytanie ma 1 pkt.

## Typy pytań

1. Jednokrotny wybór: `?`, potem odpowiedzi; dokładnie jedna z `+`, reszta z `-`.
? Która planeta jest najbliżej Słońca?
- Wenus
+ Merkury
- Mars

2. Wielokrotny wybór: `??`, kilka odpowiedzi z `+`. Za błędne zaznaczenie odejmowane są punkty częściowe.
?? Które planety są skaliste? {2 pkt}
+ Mars
- Jowisz
+ Wenus

3. Krótka odpowiedź: `?` i linia `= wariant | wariant`. Wielkość liter, wielokrotne spacje i kropka/znak
   interpunkcyjny na końcu nie mają znaczenia, ale polskie znaki tak, więc dopisuj wariant bez ogonków
   i inne sensowne zapisy (np. `= 12 | dwanaście | dwanascie`).
? Jak nazywa się naturalny satelita Ziemi?
= Księżyc | Ksiezyc

4. Prawda/fałsz: `?P`, zdanie i na końcu `= prawda` albo `= fałsz`.
?P Saturn jest największą planetą Układu Słonecznego. = fałsz

5. Luki w tekście: `?_`, polecenie w linii pytania, tekst z lukami w następnej linii. Każda luka to
   `[odpowiedź]` albo `[wariant|wariant]`.
?_ Uzupełnij zdanie:
Planeta [Ziemia] obiega Słońce w ciągu około [365|trzystu sześćdziesięciu pięciu] dni.

6. Dopasowywanie: `?=`, dalej pary `lewa = prawa` (min. 2). Uczeń łączy je kreskami. Prawa strona może
   się powtarzać (kilka elementów pasuje do jednej kategorii). Opcjonalnie linia `dodatkowe: a | b` z elementami
   po prawej bez pary. `(styl: lista)` na końcu linii pytania (przed punktami) daje listy rozwijane zamiast kresek.
?= Dopasuj planetę do cechy: {3 pkt}
Mars = Czerwona Planeta
Saturn = Wyraźne pierścienie
Wenus = Najgorętsza planeta
dodatkowe: Najmniejsza planeta

7. Tabela z kafelkami: `?#`, dalej wiersze tabeli z komórkami oddzielonymi `|` (każdy wiersz z tą samą liczbą
   komórek). Opcjonalny nagłówek: pierwszy wiersz, a pod nim linia `---`. Komórka `[odpowiedź]` to puste pole:
   uczeń wstawia do niego kafelek z puli (pula = odpowiedzi ze wszystkich pustych pól + opcjonalna linia
   `dodatkowe: a | b`). Puste pola mogą być w dowolnej kolumnie, ale zajmują całą komórkę.
?# Uzupełnij tabelę planet: {4 pkt}
Planeta | Typ | Kolejność od Słońca
---
Merkury | [skalista] | 1
[Jowisz] | gazowa | 5
Neptun | [gazowa] | [8]
dodatkowe: Pluton | 9

8. Porządkowanie: `?>`, dalej elementy w POPRAWNEJ kolejności (aplikacja sama je przetasuje), każdy po `- `.
?> Ułóż od najbliższej do najdalszej od Słońca:
- Merkury
- Wenus
- Ziemia

9. Pytanie otwarte (ocena ręczna): `?~`.
?~ Wyjaśnij własnymi słowami, skąd biorą się pory roku. {3 pkt}

10. Przesłanie pliku/zdjęcia (ocena ręczna): `?^`, opcje w nawiasie na końcu linii (przed punktami).
   typy: obrazy, pdf, dokumenty; pliki: 1–20; rozmiar: 1–25 (MB).
?^ Prześlij zdjęcie rysunku z zeszytu. (pliki: 2, typy: obrazy, pdf, rozmiar: 10)

11. Symulowany e-mail: `?@`, polecenie, opcjonalnie `od:` (adres nadawcy) i `pliki:` (udawany pulpit
    z plikami do załączenia, dodaj też pliki niepasujące), potem kryteria oceny, każde w osobnej linii:
    `pole warunek wartość`. Pola: do, dw, udw, temat, treść, załącznik. Warunki: `=` dokładnie (adresy
    i załączniki jako zestaw), `~` zawiera, `!~` nie zawiera. Warianty przez `|`, kilka adresów/plików
    w jednym wariancie przez przecinek, `(puste)` = pole ma zostać puste (tylko z `=`). Każdy plik
    w kryterium `załącznik` musi być na liście `pliki:`. Punkty dzielą się równo między kryteria.
?@ Napisz do wychowawczyni (anna.nowak@szkola.pl) prośbę o usprawiedliwienie nieobecności. Dołącz zwolnienie. {5 pkt}
od: uczen@szkola.pl
pliki: zwolnienie_lekarskie.pdf, zdjęcie_z_wakacji.jpg, gra.exe
do = anna.nowak@szkola.pl
temat ~ usprawiedliwienie | nieobecność | nieobecnosc
treść ~ dzień dobry | dzien dobry | szanowna pani
treść ~ pozdrawiam | z poważaniem | z powazaniem
załącznik = zwolnienie_lekarskie.pdf

## Pułapki parsera (sprawdź przed oddaniem)

- Pusta linia kończy pytanie. Wewnątrz jednego pytania nie może być pustych linii.
- Żadna linia treści nie może zaczynać się od `?` – to otwiera nowe pytanie. Treść pytania zawsze w linii z markerem.
- W pytaniach `?`/`??` linie zaczynające się od `+ `, `- ` lub `=` są odpowiedziami, więc nie zaczynaj tak treści.
- Odpowiedzi wyboru: min. 2, żadna pusta, bez powtórzeń, bez „wszystkie powyższe” / „żadna z powyższych”.
- W `?_` nawiasy kwadratowe służą wyłącznie do luk; nie używaj ich w innym celu. Luka nie może być pusta.
- W `?=` lewa strona nie może zawierać znaku `=` (dzielone po pierwszym `=`). Elementy z `dodatkowe:` nie mogą
  powtarzać żadnej prawej strony.
- W `?#` komórki nie mogą zawierać `|` ani nawiasów kwadratowych poza pustym polem; pusty wiersz kończy tabelę.
- W `?>` elementy muszą być różne.
- W `?P` zdanie ma być jednoznacznie prawdziwe albo fałszywe; ustawienie `= prawda/fałsz` na końcu linii.
- W `?@` linie polecenia nie mogą zaczynać się od `od:`, `pliki:` ani od nazwy pola z `=`, `~`, `!~`.
- Liczby dziesiętne pisz z przecinkiem (3,5), a w krótkich odpowiedziach dodaj wariant z kropką (3.5).

## Zasady dydaktyczne

- Język dopasowany do wieku ucznia, polecenia krótkie i jednoznaczne, poprawna polszczyzna.
- Fakty zgodne z materiałem źródłowym (jeśli podano) i z wiedzą podręcznikową; nie wymyślaj danych.
- Mieszaj typy pytań zgodnie z zamówieniem, zaczynaj od łatwiejszych.
- Dystraktory wiarygodne (typowe błędy uczniów), podobnej długości co poprawna odpowiedź; poprawna
  odpowiedź na różnych pozycjach.
- Krótka odpowiedź tylko tam, gdzie poprawnych zapisów jest niewiele i da się je wszystkie wymienić;
  inaczej użyj wyboru albo pytania otwartego.
- Za trudniejsze zadania (dopasowanie kilku par, pytania otwarte, e-mail) przyznaj więcej punktów.

## Wynik

Zwróć WYŁĄCZNIE gotową kartę w jednym bloku kodu, bez wstępu i komentarza po nim. Wyjaśnienia dla
nauczyciela (np. klucz do pytań otwartych) możesz umieścić w karcie jako komentarze `//`.
````
