// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLE_TEXT } from '@shared/textFormat';
import type { TeacherApi } from '../api';
import { NEW_TEMPLATE, WorksheetEditor } from './WorksheetEditor';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const source = () => screen.getByLabelText('Treść karty w formacie tekstowym') as HTMLTextAreaElement;
const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

function setup(api: TeacherApi | null = null, text = EXAMPLE_TEXT) {
  render(
    <WorksheetEditor initialText={text} api={api} deploymentId="DEPLOY_ID_1234567890abc" onBack={() => {}} onSaved={() => {}} />,
  );
}

describe('WorksheetEditor', () => {
  it('pokazuje błędy parsera z numerem linii i blokuje tryb wizualny', async () => {
    setup(null, NEW_TEMPLATE);
    fireEvent.input(source(), { target: { value: '# T\n\n? Pytanie bez odpowiedzi' } });
    await screen.findByText(/Linia 3: Dodaj odpowiedzi/);
    tab('Wizualnie');
    await screen.findByText(/Najpierw popraw błędy/);
  });

  it('synchronizuje tryb wizualny z tekstem', async () => {
    setup();
    tab('Wizualnie');
    const title = (await screen.findByDisplayValue('Ułamki – powtórka')) as HTMLInputElement;
    fireEvent.input(title, { target: { value: 'Nowy tytuł' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Dodaj pytanie' }));
    tab('Tekst');
    expect(source().value).toMatch(/^# Nowy tytuł\n/);
    // nowe (puste) pytanie wyboru trafia na koniec
    expect(source().value).toMatch(/\n\?\n\+ \n- \n$/);
  });

  it('edytuje kryteria e-maila w trybie wizualnym', async () => {
    setup(null, '# Poczta\n\n?@ Napisz\npliki: a.pdf\ntemat ~ wycieczka');
    tab('Wizualnie');
    const value = (await screen.findByDisplayValue('wycieczka')) as HTMLInputElement;
    // Separator „|” nie znika w trakcie pisania.
    fireEvent.input(value, { target: { value: 'wycieczka | ' } });
    expect(value.value).toBe('wycieczka | ');
    fireEvent.input(value, { target: { value: 'wycieczka | (puste)' } });
    await screen.findByText(/\(puste\) działa tylko z „dokładnie”/);
    fireEvent.input(value, { target: { value: 'wycieczka | wyjazd' } });
    fireEvent.click(screen.getByRole('button', { name: '+ dodaj kryterium' }));
    const values = screen.getAllByPlaceholderText('słowo lub fraza');
    fireEvent.input(values[1], { target: { value: 'pozdrawiam' } });
    tab('Tekst');
    expect(source().value).toContain('?@ Napisz\npliki: a.pdf\ntemat ~ wycieczka | wyjazd\ntreść ~ pozdrawiam\n');
  });

  it('zapisuje przez API i pokazuje link dla uczniów', async () => {
    const api = { save: vi.fn().mockResolvedValue({ id: 'abc123def456' }) } as unknown as TeacherApi;
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    setup(api);
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz i udostępnij' }));
    await screen.findByRole('heading', { name: 'Link dla uczniów' });
    const [ws, text] = (api.save as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(ws.questions).toHaveLength(9);
    expect(text).toContain('# Ułamki – powtórka');
    const link = screen.getByDisplayValue(/k\.html\?a=DEPLOY_ID_1234567890abc&k=abc123def456/);
    expect(link).toBeTruthy();
  });

  it('nie zapisuje karty z błędami walidacji', async () => {
    const api = { save: vi.fn() } as unknown as TeacherApi;
    setup(api);
    tab('Wizualnie');
    fireEvent.click(screen.getByRole('button', { name: '+ Dodaj pytanie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz i udostępnij' }));
    await screen.findByText(/Pytanie 10: Brak treści pytania/, { selector: 'p' });
    expect(api.save).not.toHaveBeenCalled();
  });
});
