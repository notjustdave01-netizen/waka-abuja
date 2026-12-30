import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';
import { IndexedDbWakaRepository } from '../storage/indexedDbRepository';
import { WakaProvider } from '../storage/WakaContext';

function renderApp(initialEntries = ['/']) {
  const repo = new IndexedDbWakaRepository();
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <WakaProvider repository={repo}>
        <AppRoutes />
      </WakaProvider>
    </MemoryRouter>
  );
}

describe('Waka 3.0 App integration flows', () => {
  beforeEach(async () => {
    localStorage.clear();
    const repo = new IndexedDbWakaRepository();
    await repo.clearAllData();
  });

  it('plans a journey, opens step-by-step instructions, and progresses manually through Guided Trip Mode', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    await user.click(screen.getByRole('button', { name: /find my way/i }));

    expect(await screen.findByText(/car-hailing comparison/i)).toBeInTheDocument();

    const viewBtns = screen.getAllByRole('button', { name: /view instructions/i });
    await user.click(viewBtns[0]);

    expect(await screen.findByText(/step-by-step street instructions/i)).toBeInTheDocument();
    expect(screen.getByText(/fare intelligence/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start journey/i }));
    expect(await screen.findByText(/step 1 of/i)).toBeInTheDocument();

    // Advance manually through first step
    await user.click(screen.getByRole('button', { name: /i'm at this landmark/i }));
    expect(await screen.findByText(/step 2 of/i)).toBeInTheDocument();
  });

  it('saves a journey offline and displays it on the Saved page', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    await user.click(screen.getByRole('button', { name: /find my way/i }));
    const saveButtons = await screen.findAllByRole('button', { name: /☆ save/i });
    await user.click(saveButtons[0]);

    const savedNav = screen.getAllByRole('link', { name: /saved/i })[0];
    await user.click(savedNav);

    expect(await screen.findByText(/saved journeys \(1\)/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /plan again/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /reverse journey/i })).toBeInTheDocument();
  });

  it('validates community observations and transitions statuses in Pilot Review Workspace', async () => {
    const user = userEvent.setup();
    renderApp(['/community']);

    // Submit empty -> validation error
    const submitBtn = await screen.findByRole('button', {
      name: /save observation draft locally/i,
    });
    await user.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter both origin and destination/i);

    await user.type(screen.getByLabelText(/origin \*/i), 'Utako');
    await user.type(screen.getByLabelText(/destination \*/i), 'Gwarinpa');
    await user.type(screen.getByLabelText(/exact boarding landmark \*/i), 'Utako Market Gate');
    await user.type(screen.getByLabelText(/exact alighting landmark \*/i), 'Charlie Boy Flyover');
    await user.type(screen.getByLabelText(/fare actually paid/i), '350');

    await user.click(screen.getByRole('button', { name: /save observation draft locally/i }));
    expect(await screen.findByText(/saved locally on this device/i)).toBeInTheDocument();

    // Open Pilot Review Workspace tab
    await user.click(screen.getByRole('tab', { name: /pilot review workspace/i }));
    const matches = await screen.findAllByText(/utako → gwarinpa/i);
    expect(matches.length).toBeGreaterThanOrEqual(1);

    const statusSelect = screen.getByLabelText(/review status/i);
    await user.selectOptions(statusSelect, 'reviewed');
    await waitFor(() => expect(statusSelect).toHaveValue('reviewed'));
  });

  it('switches to Verified Mode and shows honest empty state for unverified corridors', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    await user.click(screen.getByRole('button', { name: /switch to verified mode/i }));
    await user.click(screen.getByRole('button', { name: /find my way/i }));

    expect(await screen.findByText(/no recorded route for this corridor yet/i)).toBeInTheDocument();
  });
});
