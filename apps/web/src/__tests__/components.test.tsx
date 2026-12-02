import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '@/components/shared/data-table';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe('StatCard', () => {
  it('renders label, value and hint', () => {
    render(<StatCard label="Patients" value={42} hint="this month" />);
    expect(screen.getByText('Patients')).toBeInTheDocument();
    expect(screen.getByTestId('stat-Patients')).toHaveTextContent('42');
    expect(screen.getByText('this month')).toBeInTheDocument();
  });
});

describe('StatusBadge', () => {
  it('humanises statuses', () => {
    render(<StatusBadge status="IN_PROGRESS" />);
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });
});

describe('DataTable', () => {
  afterEach(() => vi.unstubAllGlobals());
  const rows = [
    { id: '1', name: 'Aarav' },
    { id: '2', name: 'Diya' },
  ];
  const columns = [{ header: 'Name', cell: (r: { name: string }) => r.name }];

  it('renders the server-provided first page without fetching', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    wrap(<DataTable resource="t1" path="/things" columns={columns} initial={{ data: rows, meta: { page: 1, limit: 10, total: 2, totalPages: 1 } }} />);
    expect(screen.getByText('Aarav')).toBeInTheDocument();
    expect(screen.getByText('Diya')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fetches the next page through the API envelope', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ success: true, data: [{ id: '3', name: 'Kabir' }], meta: { page: 2, limit: 10, total: 11, totalPages: 2 } })));
    vi.stubGlobal('fetch', fetchSpy);
    wrap(<DataTable resource="t2" path="/things" columns={columns} initial={{ data: rows, meta: { page: 1, limit: 10, total: 11, totalPages: 2 } }} />);
    await userEvent.click(screen.getByRole('button', { name: /next page/i }));
    await waitFor(() => expect(screen.getByText('Kabir')).toBeInTheDocument());
    expect(String((fetchSpy.mock.calls[0] as unknown[])[0])).toBe('/api/things?page=2&limit=10');
  });

  it('shows an empty state', () => {
    wrap(<DataTable resource="t3" path="/things" columns={columns} emptyText="No patients" initial={{ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 1 } }} />);
    expect(screen.getByText('No patients')).toBeInTheDocument();
  });
});
