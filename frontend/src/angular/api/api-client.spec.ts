import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL, ApiClient } from './api-client';

const expired = 'header.' + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 5 })) + '.signature';

describe('Angular API session', () => {
  let api: ApiClient;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api/v1' }],
    });
    api = TestBed.inject(ApiClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('rotates once when ordinary requests run concurrently', async () => {
    api.startSession({ accessToken: expired, refreshToken: 'old-refresh' });
    const first = api.get('/assets');
    const second = api.get('/employees');
    const refresh = http.expectOne('/api/v1/auth/refresh');
    expect(refresh.request.body).toEqual({ refreshToken: 'old-refresh' });
    refresh.flush({ accessToken: 'next-access', refreshToken: 'next-refresh' });
    await vi.waitFor(() => {
      const current = http.match(request => ['/api/v1/assets', '/api/v1/employees'].includes(request.url));
      expect(current).toHaveLength(2);
      for (const request of current) {
        expect(request.request.headers.get('Authorization')).toBe('Bearer next-access');
        request.flush({ content: [] });
      }
    });
    await Promise.all([first, second]);
    expect(api.refreshToken).toBe('next-refresh');
  });

  it('keeps a new sign-in when a former session refresh fails late', async () => {
    api.startSession({ accessToken: expired, refreshToken: 'former-refresh' });
    const old = api.get('/auth/me').catch(error => error);
    const refresh = http.expectOne('/api/v1/auth/refresh');
    api.startSession({ accessToken: 'new-access', refreshToken: 'new-refresh' });
    refresh.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await old).toBeInstanceOf(Error);
    expect(api.refreshToken).toBe('new-refresh');
  });

  it('clears tokens when a refresh is rejected', async () => {
    api.startSession({ accessToken: expired, refreshToken: 'former-refresh' });
    const result = api.get('/auth/me').catch(error => error);
    http.expectOne('/api/v1/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect((await result).message).toBe('Session expired');
    expect(api.accessToken).toBeNull();
    expect(api.refreshToken).toBeNull();
  });
});
