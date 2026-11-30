# Karty pracy – instrukcja dla nauczyciela

Za pomocą tego narzędzia przygotujesz kartę pracy w kilka minut i wyślesz uczniom link. Każdy uczeń przechodzi
pytania po kolei na telefonie albo komputerze. Gdy skończy, jego wyniki trafiają:

- na **Twój e-mail**: po każdym zgłoszeniu albo w jednym podsumowaniu dziennie,
- do **folderu na Twoim Dysku Google**: raport PDF ucznia, jego pliki i zdjęcia oraz kopia odpowiedzi,
- do **arkusza Google**, w którym cała klasa jest w jednej tabeli (osobna zakładka dla każdej karty).

Dane uczniów nie trafiają nigdzie indziej niż na Twoje konto Google.

---

## 1. Jednorazowa konfiguracja (ok. 5 minut)

1. Otwórz stronę edytora kart i kliknij **📋 Kopiuj kod skryptu**.
2. Wejdź na <https://script.google.com/home/projects/create>. Zaloguj się kontem, na które mają trafiać wyniki.
3. Usuń całą zawartość pliku `Kod.gs`, wklej skopiowany kod i zapisz (Ctrl+S). Możesz też zmienić nazwę
   projektu, np. na „Karty pracy”.
4. Na pasku u góry wybierz funkcję **`setup`** i kliknij **Uruchom**.
   - Google poprosi o uprawnienia. Kliknij „Sprawdź uprawnienia”, wybierz swoje konto, następnie
     „Zaawansowane” i „Przejdź do projektu (niebezpieczne)”. To standardowy komunikat dla własnych skryptów.
   - W **Dzienniku wykonania** pojawi się linia `TOKEN NAUCZYCIELA: …`. Skopiuj token.
5. Kliknij **Wdróż → Nowe wdrożenie**, przy „Wybierz typ” wybierz zębatkę, a potem **Aplikacja internetowa**.
   - Wykonaj jako: **Ja**
   - Kto ma dostęp: **Każdy**
   - Kliknij **Wdróż** i skopiuj **adres URL aplikacji internetowej** (kończy się na `/exec`).
6. Wróć do edytora kart, wklej adres i token, a potem kliknij **Połącz**.

Na Twoim Dysku pojawi się folder **„Karty pracy”** z arkuszem **„Karty pracy – wyniki”**.

> **Konto szkolne (Google Workspace).** Administrator może blokować opcję „Każdy”. Wtedy uczniowie zobaczą
> ekran logowania. Najprościej użyć prywatnego konta Google albo poprosić administratora o zgodę.

> **Zgubiony token?** W edytorze Apps Script uruchom funkcję `showToken`. Funkcja `resetToken` tworzy nowy token.

### Aktualizacja skryptu

Gdy pojawi się nowa wersja, ponownie wklej kod do `Kod.gs`. Następnie wybierz **Wdróż → Zarządzaj wdrożeniami**,
kliknij ołówek, ustaw **Wersja: Nowa wersja** i wybierz **Wdróż**. Adres URL się nie zmienia.

---

## 2. Tworzenie karty

Kliknij **+ Nowa karta**. Kartę możesz pisać na dwa sposoby i przełączać się między nimi w dowolnym momencie:

- **Wizualnie**: klikasz „Dodaj pytanie”, wybierasz typ, wpisujesz treść i zaznaczasz poprawne odpowiedzi.
- **Tekst**: piszesz albo wklejasz kartę w prostym formacie. To najszybszy sposób, gdy pytania masz już
  w innym dokumencie.

> **Karta z pomocą AI.** Gotowy prompt dla ChatGPT, Claude albo Gemini, który tworzy kartę w tym formacie:
> [PROMPT-LLM.md](PROMPT-LLM.md). Wynik wklejasz w trybie **Tekst**.

### Format tekstowy

```
# Ułamki – powtórka
opis: Rozwiąż wszystkie zadania.
termin: 2026-12-15
pokaż wynik: tak
e-mail: każde

? Ile to 1/2 + 1/4?
- 2/6
+ 3/4

?? Które ułamki są większe od 1/2?
+ 3/4
- 1/3
+ 5/8

? Zapisz słownie ułamek 1/2.
= jedna druga | połowa

?P Ułamek 2/4 to to samo co 1/2. = prawda

?_ Uzupełnij: 1/2 = [2/4] = [4/8]

?= Dopasuj:
1/2 = 0,5
1/4 = 0,25

?> Uporządkuj od najmniejszego:
- 1/8
- 1/4
- 1/2

?~ Wyjaśnij własnymi słowami, czym jest ułamek. {2 pkt}

?^ Prześlij zdjęcie rozwiązania z zeszytu. (pliki: 3, typy: obrazy, pdf, rozmiar: 10)
```

| Zapis | Typ pytania | Jak oceniane |
|---|---|---|
| `?` z jednym `+` | jednokrotny wybór | automatycznie |
| `??` albo `?` z kilkoma `+` | wielokrotny wybór | automatycznie, częściowe punkty (za błędne zaznaczenie odejmowany jest punkt częściowy) |
| `?` z linią `= …` | krótka odpowiedź (warianty oddzielone `\|`) | automatycznie, bez znaczenia wielkości liter i kropki na końcu |
| `?P … = prawda/fałsz` | prawda / fałsz | automatycznie |
| `?_` + `[odpowiedź]` | luki w tekście | automatycznie, częściowe punkty |
| `?=` + linie `lewa = prawa` | dopasuj pary (kreskami albo z listy) | automatycznie, częściowe punkty |
| `?#` + wiersze `a \| [b]` | tabela z kafelkami do wstawienia | automatycznie, częściowe punkty |
| `?>` + elementy w poprawnej kolejności | uporządkuj | automatycznie, częściowe punkty |
| `?~` | pytanie otwarte | ręcznie (w arkuszu) |
| `?^` | prześlij plik lub zdjęcie | ręcznie |
| `?@` + kryteria | napisz e-mail (symulowana poczta) | automatycznie według kryteriów, częściowe punkty |

- Pytania oddzielasz pustą linią.
- Punkty ustawiasz dopiskiem `{2 pkt}` na końcu linii z pytaniem. Domyślnie pytanie ma 1 punkt.
- Linie zaczynające się od `//` to komentarze, których uczeń nie zobaczy.
- Ustawienia na górze: `termin` (ostatni dzień, włącznie), `pokaż wynik` (czy uczeń widzi punkty po wysłaniu),
  `e-mail` (`każde`, `dzienne` albo `brak`).

### Dopasowywanie (`?=`)

Uczeń łączy elementy kreskami: stuka element po lewej, potem pasujący po prawej (albo przeciąga kreskę od kropki).
Ponowne stuknięcie tej samej pary usuwa połączenie.

```
?= Przyporządkuj zwierzę do gromady: {3 pkt}
pies = ssak
kot = ssak
wróbel = ptak
dodatkowe: ryba | płaz
```

- Ta sama prawa strona może pasować do kilku elementów z lewej (tu: „ssak”). Uczeń zobaczy ją raz i dostanie
  podpowiedź, że może poprowadzić do niej kilka kresek.
- `dodatkowe:` to elementy po prawej bez pary, oddzielone `|`. Utrudniają zgadywanie metodą eliminacji.
- `(styl: lista)` na końcu linii z `?=` (przed punktami) pokazuje zamiast kresek listy rozwijane.
- Punkty dzielą się po równo między elementy z lewej.

Więcej przykładów: [przyklady/dopasowania-i-tabele.txt](przyklady/dopasowania-i-tabele.txt).

### Tabela z kafelkami (`?#`)

Każda komórka w nawiasach kwadratowych to puste pole. Jej treść staje się kafelkiem, który uczeń wstawia
w pole stuknięciami (kafelek, potem pole) albo przeciągając. Puste pola mogą być w dowolnej kolumnie.

```
?# Uzupełnij tabelę: {3 pkt}
Państwo | Stolica | Kontynent
---
Polska | [Warszawa] | Europa
[Egipt] | Kair | [Afryka]
dodatkowe: Rzym | Azja
```

- Komórki oddzielasz znakiem `|`. Każdy wiersz musi mieć tyle samo komórek.
- Linia `---` pod pierwszym wierszem robi z niego nagłówek (opcjonalnie). Działa też zapis tabeli z Markdownu
  (`| a | b |` i `|---|---|`).
- Puste pole zajmuje całą komórkę: `[Warszawa]`, a nie `ok. [5] mln`.
- `dodatkowe:` to kafelki, które nie pasują nigdzie, oddzielone `|`.
- Jeśli dwa pola mają tę samą odpowiedź, uczeń dostanie dwa takie same kafelki.
- Punkty dzielą się po równo między puste pola.

Więcej przykładów: [przyklady/dopasowania-i-tabele.txt](przyklady/dopasowania-i-tabele.txt).

### Zadanie „Napisz e-mail” (`?@`)

Uczeń widzi zwykłe okno nowej wiadomości: Od, Do, DW/UDW, Temat, treść, przycisk **📎 Załącz plik** i **Wyślij**.
Nic nie jest naprawdę wysyłane ani sprawdzane w trakcie pisania. Uczeń może wpisać cokolwiek, a ocenę wystawia
serwer według Twoich kryteriów. Po kliknięciu „Wyślij” uczeń przechodzi do następnego pytania i może jeszcze
wrócić, żeby poprawić wiadomość.

```
?@ Napisz do wychowawczyni prośbę o usprawiedliwienie nieobecności. Dołącz zwolnienie. {6 pkt}
od: uczen@szkola.pl
pliki: zwolnienie_lekarskie.pdf, zdjęcie_z_wakacji.jpg, gra.exe
do = anna.nowak@szkola.pl
dw = sekretariat@szkola.pl
udw = (puste)
temat ~ usprawiedliwienie | nieobecność
treść ~ dzień dobry | szanowna pani
treść ~ pozdrawiam
załącznik = zwolnienie_lekarskie.pdf
```

- `od:` to stały adres nadawcy, który uczeń widzi w wiadomości (opcjonalnie).
- `pliki:` to udawany „pulpit”, z którego uczeń wybiera załączniki. Warto dodać pliki, które nie pasują do zadania.
- Każda kolejna linia to jedno kryterium: pole (`do`, `dw`, `udw`, `temat`, `treść`, `załącznik`), warunek i wartość.
  - `=` oznacza dokładną zgodność. Przy adresach i załącznikach liczy się zestaw, kolejność nie ma znaczenia.
    `(puste)` oznacza, że pole ma zostać puste.
  - `~` oznacza „zawiera”. Przy adresach i załącznikach wymaga, żeby te pozycje były na liście, ale inne też mogą być.
  - `!~` oznacza „nie zawiera”, np. `treść !~ siema` albo `załącznik !~ gra.exe`.
- Warianty oddzielasz znakiem `|` (wystarczy jeden), a kilka adresów lub plików w jednym wariancie przecinkiem.
- Wielkość liter i kropka na końcu nie mają znaczenia. Polskie znaki mają: jeśli dopuszczasz „dzien dobry”,
  dopisz to jako wariant.
- Punkty dzielą się po równo między kryteria. W raporcie PDF przy wiadomości ucznia widać każde kryterium
  z ✓ albo ✗, więc łatwo poprawić ocenę ręcznie.
- Pusta wiadomość dostaje 0 punktów, także za kryteria typu `udw = (puste)`.

Pełny przykład: [przyklady/usprawiedliwienie-email.txt](przyklady/usprawiedliwienie-email.txt).

**👁 Podgląd ucznia** otwiera kartę tak, jak zobaczy ją uczeń. W podglądzie nic nie jest zapisywane.

---

## 3. Wysłanie uczniom

Kliknij **Zapisz i udostępnij**. Dostaniesz:

- **link**, który wyślesz przez dziennik elektroniczny, Teams albo komunikator,
- **kod QR**. Przycisk „QR na rzutnik” pokazuje go na cały ekran, a uczniowie skanują go telefonem.

Uczeń wpisuje imię, nazwisko i klasę, potem odpowiada na pytania po kolei. Wysłać kartę może dopiero wtedy, gdy
odpowie na wszystkie pytania. Postęp zapisuje się w przeglądarce, więc odświeżenie strony nie kasuje pracy. Jeśli
kilku uczniów korzysta z jednego tabletu, po wysłaniu jest przycisk „Nowy uczeń na tym urządzeniu”.

---

## 4. Wyniki

- **Arkusz „Karty pracy – wyniki”** ma jedną zakładkę na każdą kartę i jeden wiersz na ucznia. W kolumnach pytań
  odpowiedzi są oznaczone: ✓ dobrze, ◐ częściowo, ✗ źle, ✎ do Twojej oceny. Obok punktów jest kolumna
  „Procent (auto)” z wynikiem z zadań ocenianych automatycznie. Ten procent jest też w e-mailu i w raporcie PDF.
  Kolumna „Ocena ręczna” jest przeznaczona na Twoje punkty.
- **Folder karty** (`Karty pracy / <tytuł> – wyniki / <klasa> <uczeń>`) zawiera raport PDF, przesłane pliki
  i `odpowiedzi.json`.
- **Udostępnienie folderu linkiem**: na liście kart zaznacz „link do folderu”. Każdy, kto ma link, może wtedy
  przeglądać wyniki tej karty. Udostępnienie **wyłącza się samo** 7 dni po terminie karty (albo 7 dni od
  włączenia, gdy karta nie ma terminu).

## 5. Zamykanie karty

Karta zamyka się sama po terminie. Uczeń, który zaczął wcześniej, ma jeszcze 2 godziny na wysłanie. Możesz też
zamknąć kartę ręcznie przyciskiem **Zamknij** na liście kart i otworzyć ją ponownie przyciskiem **Otwórz**.

## Limity

- Darmowe konto Google pozwala wysłać ok. **100 e-maili dziennie** (konto Workspace ok. 1500). Przy większej liczbie
  uczniów ustaw `e-mail: dzienne`. Gdy limit się wyczerpie, powiadomienia trafią do jutrzejszego podsumowania.
- Zdjęcia są automatycznie zmniejszane w telefonie ucznia przed wysłaniem (dłuższy bok 1600 px).
- Jeden plik może mieć maksymalnie 25 MB, a domyślny limit to 10 MB.
