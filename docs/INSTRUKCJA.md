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
| `?=` + linie `lewa = prawa` | dopasuj pary | automatycznie, częściowe punkty |
| `?>` + elementy w poprawnej kolejności | uporządkuj | automatycznie, częściowe punkty |
| `?~` | pytanie otwarte | ręcznie (w arkuszu) |
| `?^` | prześlij plik lub zdjęcie | ręcznie |

- Pytania oddzielasz pustą linią.
- Punkty ustawiasz dopiskiem `{2 pkt}` na końcu linii z pytaniem. Domyślnie pytanie ma 1 punkt.
- Linie zaczynające się od `//` to komentarze, których uczeń nie zobaczy.
- Ustawienia na górze: `termin` (ostatni dzień, włącznie), `pokaż wynik` (czy uczeń widzi punkty po wysłaniu),
  `e-mail` (`każde`, `dzienne` albo `brak`).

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
  odpowiedzi są oznaczone: ✓ dobrze, ◐ częściowo, ✗ źle, ✎ do Twojej oceny. Kolumna „Ocena ręczna” jest
  przeznaczona na Twoje punkty.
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
