import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { tokenStorage } from '@/services/apiClient';
import { assetService, assignmentService, authService, employeeService, notificationService } from '@/services/domainServices';
import type { AssetResponse, AssignmentResponse, AuthResponse, EmployeeResponse, PageResponse } from '@/types/api';

const account: AuthResponse = {
  accessToken: 'access', refreshToken: 'refresh', tokenType: 'Bearer', expiresInSeconds: 900,
  user: { id: 'user-id', username: 'operator', email: 'operator@example.test', employeeId: null, roles: ['IT_ADMIN'],
    permissions: ['ASSET_READ', 'ASSIGNMENT_READ', 'ASSIGNMENT_WRITE', 'EMPLOYEE_READ'], lastLoginAt: null },
};

function page<T>(...content: T[]): PageResponse<T> {
  return { content, page: 0, size: 20, totalPages: content.length ? 1 : 0, totalElements: content.length, first: true, last: true };
}

function open(path: string) {
  vi.spyOn(notificationService, 'unreadCount').mockResolvedValue(0);
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  tokenStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('AssetFlow routes and assignments', () => {
  it('signs in and returns the user to the original protected page', async () => {
    const login = vi.spyOn(authService, 'login').mockResolvedValue(account);
    vi.spyOn(assignmentService, 'listActive').mockResolvedValue(page());
    open('/assignments');

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Username or email'), 'operator');
    await user.type(screen.getByLabelText('Password'), 'password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Assignments' })).toBeVisible();
    expect(login).toHaveBeenCalledWith('operator', 'password');
    expect(screen.getByRole('button', { name: 'Assign equipment' })).toBeVisible();
  });

  it('blocks restricted routes and hides links while restoring an employee session', async () => {
    tokenStorage.setTokens('access', 'refresh');
    vi.spyOn(authService, 'me').mockResolvedValue({ ...account.user, roles: ['EMPLOYEE'], permissions: ['DEPARTMENT_READ'] });
    const load = vi.spyOn(assetService, 'list').mockResolvedValue(page());
    open('/assets');

    expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Assets' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My equipment' })).toBeVisible();
    expect(load).not.toHaveBeenCalled();
  });

  it('keeps the assignment form open after an API failure and refreshes the list on retry', async () => {
    tokenStorage.setTokens('access', 'refresh');
    vi.spyOn(authService, 'me').mockResolvedValue(account.user);
    const list = vi.spyOn(assignmentService, 'listActive').mockResolvedValue(page());
    vi.spyOn(assetService, 'list').mockResolvedValue(page({ id: 'asset-id', assetTag: 'LT-01', name: 'Laptop' } as AssetResponse));
    vi.spyOn(employeeService, 'list').mockResolvedValue(page({ id: 'employee-id', fullName: 'Alex Lee', employeeCode: 'EMP-01' } as EmployeeResponse));
    const assign = vi.spyOn(assignmentService, 'assign')
      .mockRejectedValueOnce(new Error('The asset is temporarily unavailable'))
      .mockImplementationOnce(async () => {
        const record = {
          id: 'assignment-id', assetId: 'asset-id', assetTag: 'LT-01', assetName: 'Laptop', employeeId: 'employee-id',
          employeeName: 'Alex Lee', assignmentDate: '2026-02-01', status: 'ACTIVE',
        } as AssignmentResponse;
        list.mockResolvedValue(page(record));
        return record;
      });
    open('/assignments');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Assign equipment' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Assign equipment' }));
    await dialog.findByRole('option', { name: /LT-01/ });
    await dialog.findByRole('option', { name: /Alex Lee/ });
    await user.selectOptions(dialog.getByLabelText('Available asset'), 'asset-id');
    await user.selectOptions(dialog.getByLabelText('Employee'), 'employee-id');
    await user.click(dialog.getByRole('button', { name: 'Review assignment' }));
    expect(dialog.getByRole('region', { name: 'Review assignment' })).toHaveTextContent('Alex Lee');
    expect(assign).not.toHaveBeenCalled();
    await user.click(dialog.getByRole('button', { name: 'Assign equipment' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('The asset is temporarily unavailable');
    await user.click(dialog.getByRole('button', { name: 'Assign equipment' }));

    expect(await screen.findByRole('link', { name: 'LT-01 · Laptop' })).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(assign).toHaveBeenLastCalledWith(expect.objectContaining({ assetId: 'asset-id', employeeId: 'employee-id' }));
  });
});
