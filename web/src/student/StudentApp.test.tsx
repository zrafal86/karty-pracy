// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseWorksheet } from '@shared/textFormat';
import { createDemoStudentApi, type StudentApi } from '../api';
import { StudentApp } from './StudentApp';

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});
afterEach(cleanup);

const next = () => fireEvent.click(screen.getByRole('button', { name: /Dalej|Podsumowanie/ }));

async function start(api: StudentApi) {
  render(<StudentApp api={api} worksheetId="demo" storageKey="test" />);
  await screen.findByRole('heading', { name: 'Ułamki – powtórka' });
  fireEvent.input(screen.getByLabelText('Imię i nazwisko'), { target: { value: 'Jan Kowalski' } });
  fireEvent.input(screen.getByLabelText('Klasa'), { target: { value: '4b' } });
  fireEvent.click(screen.getByRole('button', { name: /Zaczynamy/ }));
  await screen.findByText('Pytanie 1 z 9');
}

/** Sortuje listę „uporządkuj” przyciskami ▲ do zadanej kolejności. */
function sortOrdering(target: string[]) {
  for (let i = 0; i < target.length; i++) {
    for (;;) {
      const items = [...document.querySelectorAll('.ordering .item')].map((e) => e.textContent);
      const at = items.indexOf(target[i]);
      if (at === i) break;
      fireEvent.click(screen.getAllByRole('button', { name: 'W górę' })[at]);
    }
  }
}

describe('StudentApp', () => {
  it('przeprowadza ucznia przez całą kartę i wysyła odpowiedzi', async () => {
    const api = createDemoStudentApi();
    const submit = vi.spyOn(api, 'submit');
    await start(api);

    fireEvent.click(screen.getByLabelText('3/4')); // q1
    next();
    fireEvent.click(await screen.findByLabelText('3/4')); // q2
    fireEvent.click(screen.getByLabelText('5/8'));
    next();
    fireEvent.click(await screen.findByRole('button', { name: 'Prawda' })); // q3
    next();
    fireEvent.input(await screen.findByPlaceholderText('Twoja odpowiedź'), { target: { value: 'Połowa' } }); // q4
    next();
    fireEvent.input(await screen.findByLabelText('Luka 1'), { target: { value: '2/4' } }); // q5
    fireEvent.input(screen.getByLabelText('Luka 2'), { target: { value: '4/8' } });
    next();
    await screen.findByText('Pytanie 6 z 9'); // q6 – kreski: lewy, potem prawy (albo odwrotnie)
    const btn = (name: string) => screen.getByRole('button', { name });
    fireEvent.click(btn('1/2'));
    fireEvent.click(btn('0,1'));
    fireEvent.click(btn('0,5')); // zmiana zdania: 1/2 → 0,5 (dwa kliknięcia po prawej = zmiana zaznaczenia)
    fireEvent.click(btn('1/2 – połączone z: 0,1'));
    fireEvent.click(btn('0,25'));
    fireEvent.click(btn('1/4'));
    fireEvent.click(btn('1/10'));
    fireEvent.click(btn('0,1'));
    expect(document.querySelectorAll('.ml-item.linked')).toHaveLength(6);
    next();
    await screen.findByText('Pytanie 7 z 9'); // q7
    sortOrdering(['1/8', '1/4', '1/2']);
    next();
    fireEvent.input(await screen.findByPlaceholderText('Twoja odpowiedź'), { target: { value: 'Część całości' } }); // q8
    next();
    await screen.findByText('Pytanie 9 z 9'); // q9 – plik
    const input = document.querySelector('input[type=file]:not([capture])') as HTMLInputElement;
    const file = new File(['%PDF-1.4'], 'zeszyt.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    fireEvent.change(input);
    await screen.findByText(/zeszyt\.pdf/, { selector: '.file.ok span' });
    next();

    await screen.findByText(/Odpowiedziałeś\(-aś\) na wszystkie pytania/);
    fireEvent.click(screen.getByRole('button', { name: 'Wyślij do nauczyciela' }));
    await screen.findByRole('heading', { name: 'Wysłane!' });
    expect(document.querySelector('.score strong')?.textContent).toBe('7');

    const sent = submit.mock.calls[0][0];
    expect(sent.student).toEqual({ name: 'Jan Kowalski', className: '4b' });
    expect(Object.keys(sent.answers)).toHaveLength(9);
    expect(sent.answers.q9).toMatchObject({ type: 'file', files: [{ name: 'zeszyt.pdf' }] });
  });

  it('nie pozwala wysłać niepełnej karty i pokazuje braki', async () => {
    await start(createDemoStudentApi());
    for (let i = 0; i < 9; i++) next();
    await screen.findByText(/Brakuje odpowiedzi/);
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
    expect(screen.getByRole('button', { name: 'Wyślij do nauczyciela' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: /Pytanie 3:/ }));
    await screen.findByText('Pytanie 3 z 9');
  });

  it('odrzuca niedozwolony typ pliku', async () => {
    await start(createDemoStudentApi());
    for (let i = 0; i < 8; i++) next();
    await screen.findByText('Pytanie 9 z 9');
    const input = document.querySelector('input[type=file]:not([capture])') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'program.exe', { type: 'application/x-msdownload' })] });
    fireEvent.change(input);
    await screen.findByText(/typ pliku nie jest dozwolony/);
  });

  it('zapamiętuje postęp po odświeżeniu', async () => {
    await start(createDemoStudentApi());
    fireEvent.click(screen.getByLabelText('3/4'));
    next();
    await screen.findByText('Pytanie 2 z 9');
    cleanup();
    render(<StudentApp api={createDemoStudentApi()} worksheetId="demo" storageKey="test" />);
    await screen.findByText('Pytanie 2 z 9');
    fireEvent.click(screen.getByRole('button', { name: /Wstecz/ }));
    expect((screen.getByLabelText('3/4') as HTMLInputElement).checked).toBe(true);
  });

  it('symulowana poczta: wypełnienie, załącznik z pulpitu, „Wyślij” i ocena', async () => {
    const text = readFileSync(resolve(process.cwd(), 'docs/przyklady/usprawiedliwienie-email.txt'), 'utf8');
    const api = createDemoStudentApi(parseWorksheet(text).worksheet);
    const submit = vi.spyOn(api, 'submit');
    render(<StudentApp api={api} worksheetId="demo" storageKey="mail" />);
    await screen.findByRole('heading', { name: 'E-mail do wychowawczyni' });
    fireEvent.input(screen.getByLabelText('Imię i nazwisko'), { target: { value: 'Jan Kowalski' } });
    fireEvent.input(screen.getByLabelText('Klasa'), { target: { value: '4b' } });
    fireEvent.click(screen.getByRole('button', { name: /Zaczynamy/ }));
    await screen.findByText('Pytanie 1 z 1');

    expect(screen.getByText('uczen@szkola.pl')).toBeTruthy();
    // Brak walidacji: dowolny tekst w polu „Do”.
    fireEvent.input(screen.getByLabelText('Do'), { target: { value: 'anna.nowak@szkola.pl' } });
    fireEvent.click(screen.getByRole('button', { name: 'DW/UDW' }));
    fireEvent.input(screen.getByLabelText('DW'), { target: { value: 'sekretariat@szkola.pl' } });
    fireEvent.input(screen.getByLabelText('Temat'), { target: { value: 'Usprawiedliwienie' } });
    fireEvent.input(screen.getByLabelText('Treść wiadomości'), { target: { value: 'Dzień dobry,\n…\nPozdrawiam' } });

    fireEvent.click(screen.getByRole('button', { name: /Załącz plik/ }));
    fireEvent.click(screen.getByRole('button', { name: /gra\.exe/ }));
    fireEvent.click(screen.getByRole('button', { name: /Załącz plik/ }));
    fireEvent.click(screen.getByRole('button', { name: /zwolnienie_lekarskie\.pdf/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Usuń załącznik gra.exe' }));

    fireEvent.click(screen.getByRole('button', { name: /Wyślij ➤/ }));
    await screen.findByText(/Odpowiedziałeś\(-aś\) na wszystkie pytania/);
    fireEvent.click(screen.getByRole('button', { name: 'Wyślij do nauczyciela' }));
    await screen.findByRole('heading', { name: 'Wysłane!' });
    expect(document.querySelector('.score strong')?.textContent).toBe('6');
    expect(submit.mock.calls[0][0].answers.q1).toMatchObject({
      type: 'email',
      attachments: ['zwolnienie_lekarskie.pdf'],
      sent: true,
    });
  });

  it('tabela z kafelkami: wstawianie, przenoszenie i odkładanie kafelków', async () => {
    const text = [
      '# Stolice',
      '',
      '?# Uzupełnij {2 pkt}',
      'Państwo | Stolica',
      '---',
      'Polska | [Warszawa]',
      '[Niemcy] | Berlin',
      'dodatkowe: Rzym',
    ].join('\n');
    const api = createDemoStudentApi(parseWorksheet(text).worksheet);
    const submit = vi.spyOn(api, 'submit');
    render(<StudentApp api={api} worksheetId="demo" storageKey="tabela" />);
    await screen.findByRole('heading', { name: 'Stolice' });
    fireEvent.input(screen.getByLabelText('Imię i nazwisko'), { target: { value: 'Jan Kowalski' } });
    fireEvent.input(screen.getByLabelText('Klasa'), { target: { value: '4b' } });
    fireEvent.click(screen.getByRole('button', { name: /Zaczynamy/ }));
    await screen.findByText('Pytanie 1 z 1');
    expect(screen.getByRole('columnheader', { name: 'Stolica' })).toBeTruthy();

    // kafelek → pole
    fireEvent.click(screen.getByRole('button', { name: 'Rzym' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pole 1 (puste)' }));
    // pole → kafelek (odwrotna kolejność)
    fireEvent.click(screen.getByRole('button', { name: 'Pole 2 (puste)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Warszawa' }));
    // zamiana miejscami dwóch wypełnionych pól
    fireEvent.click(screen.getByRole('button', { name: 'Pole 1: Rzym' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pole 2: Warszawa' }));
    // „×” odkłada Rzym do puli, potem Niemcy na jego miejsce
    fireEvent.click(screen.getByRole('button', { name: 'Wyczyść pole 2' }));
    expect(screen.getByRole('button', { name: 'Rzym' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Niemcy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pole 2 (puste)' }));
    expect(screen.queryByRole('button', { name: 'Niemcy' })).toBeNull();

    next();
    await screen.findByText(/Odpowiedziałeś\(-aś\) na wszystkie pytania/);
    fireEvent.click(screen.getByRole('button', { name: 'Wyślij do nauczyciela' }));
    await screen.findByRole('heading', { name: 'Wysłane!' });
    expect(document.querySelector('.score strong')?.textContent).toBe('2');
    expect(submit.mock.calls[0][0].answers.q1).toEqual({ type: 'table', values: ['Warszawa', 'Niemcy'] });
  });

  it('dopasowywanie w stylu „lista” zostaje przy listach rozwijanych', async () => {
    const text = ['# Lista', '', '?= Dopasuj (styl: lista)', 'a = 1', 'b = 2'].join('\n');
    render(<StudentApp api={createDemoStudentApi(parseWorksheet(text).worksheet)} worksheetId="demo" storageKey="lista" />);
    await screen.findByRole('heading', { name: 'Lista' });
    fireEvent.input(screen.getByLabelText('Imię i nazwisko'), { target: { value: 'Jan Kowalski' } });
    fireEvent.input(screen.getByLabelText('Klasa'), { target: { value: '4b' } });
    fireEvent.click(screen.getByRole('button', { name: /Zaczynamy/ }));
    await screen.findByText('Pytanie 1 z 1');
    expect(screen.getAllByRole('combobox')).toHaveLength(2);
  });

  it('pokazuje komunikat, gdy karta jest zamknięta', async () => {
    const api: StudentApi = {
      ...createDemoStudentApi(),
      getSheet: () => Promise.reject(new Error('Ta karta pracy jest już zamknięta')),
    };
    render(<StudentApp api={api} worksheetId="x" storageKey="t2" />);
    await screen.findByText(/już zamknięta/);
  });
});
