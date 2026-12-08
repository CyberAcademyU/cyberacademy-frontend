import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { adminGuard } from '../../../core/guards/admin-guard';
import { AdminMfaApi, AdminMfaState } from '../../../core/services/admin-mfa';
import { AuthService } from '../../../core/services/auth';
import { ProfileService } from '../../../core/services/profile';
import { AdminMfaComponent } from './admin-mfa';

describe('AdminMfaComponent', () => {
  const setup = (enrolled: boolean) => {
    const api = {
      status: vi.fn().mockResolvedValue({
        enabled: true, enforced: enrolled, enrolled, verified: false, canEnroll: !enrolled,
      }),
      enroll: vi.fn().mockResolvedValue({ secret: 'TEST_BASE32' }),
      confirm: vi.fn().mockResolvedValue(['r-test-recovery']),
      verify: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({ imports: [AdminMfaComponent], providers: [
      provideRouter([]),
      { provide: AdminMfaApi, useValue: api },
      { provide: AuthService, useValue: {
        initialize: () => Promise.resolve(), isAuthenticated: () => true, isAdmin: () => true, sessionVersion: () => 0, logout: vi.fn(),
      } },
    ] });
    const fixture = TestBed.createComponent(AdminMfaComponent);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    return { fixture, page: fixture.componentInstance, api, navigate };
  };

  it('can enroll and clears the setup key before showing recovery codes', async () => {
    const { page, api, navigate } = setup(false);
    await page.ngOnInit();
    page.password = 'test-only-password';
    await page.enroll();
    expect(api.status).toHaveBeenCalledOnce(); // Direct entry (no router handoff).
    expect(api.enroll).toHaveBeenCalledOnce();
    expect(page.password).toBe('');
    expect(page.key()).toBe('TEST_BASE32');
    page.code = '111222';
    await page.confirm();
    expect(api.confirm).toHaveBeenCalledWith('111222');
    expect(page.key()).toBe('');
    expect(page.backup()).toEqual(['r-test-recovery']);
    expect(navigate).not.toHaveBeenCalled();
    await page.leave();
    expect(page.backup()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith('/dashboard/admin');
  });

  it('stays out of the panel after a rejected second factor', async () => {
    const { page, api, navigate } = setup(true);
    await page.ngOnInit();
    api.verify.mockRejectedValueOnce({ error: { message: 'Código inválido o vencido.' } });
    page.code = '000000';
    await page.verify();
    expect(page.failure()).toBe('Código inválido o vencido.');
    expect(navigate).not.toHaveBeenCalled();
    page.code = '123456';
    await page.verify();
    expect(navigate).toHaveBeenCalledWith('/dashboard/admin');
  });
});

@Component({ template: '' })
class EmptyPage {}

describe('admin MFA navigation', () => {
  const challengeStatus: AdminMfaState = {
    enabled: true, enforced: true, enrolled: true, verified: false, canEnroll: false,
  };

  function setup(changeSession = false) {
    const api = { status: vi.fn().mockResolvedValue(challengeStatus) };
    let sessionVersion = 1;
    let initialized = 0;
    TestBed.configureTestingModule({ providers: [
      provideRouter([
        { path: '', component: EmptyPage },
        { path: 'dashboard/admin', component: EmptyPage, canActivate: [adminGuard] },
        { path: 'auth/admin-mfa', component: AdminMfaComponent },
      ]),
      { provide: AuthService, useValue: {
        isAuthenticated: () => true,
        isAdmin: () => true,
        sessionVersion: () => sessionVersion,
        initialize: async () => { if (++initialized === 2 && changeSession) sessionVersion++; },
      } },
      { provide: ProfileService, useValue: {} },
      { provide: AdminMfaApi, useValue: api },
    ] });
    return api;
  }

  it('uses one status request for guard and prompt but fetches again on direct entry and retry', async () => {
    const api = setup();
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/dashboard/admin', AdminMfaComponent);
    await harness.fixture.whenStable();
    expect(page.state()).toEqual(challengeStatus);
    expect(api.status).toHaveBeenCalledTimes(1);
    await harness.navigateByUrl('/');
    const direct = await harness.navigateByUrl('/auth/admin-mfa', AdminMfaComponent);
    await harness.fixture.whenStable();
    expect(direct.state()).toEqual(challengeStatus);
    expect(api.status).toHaveBeenCalledTimes(2);
    await direct.load();
    expect(api.status).toHaveBeenCalledTimes(3);
  });

  it('gets fresh status when the session changes before the prompt initializes', async () => {
    const api = setup(true);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/dashboard/admin', AdminMfaComponent);
    await harness.fixture.whenStable();
    expect(page.state()).toEqual(challengeStatus);
    expect(api.status).toHaveBeenCalledTimes(2);
  });

  it('lets the prompt retry the status request when the guard request failed', async () => {
    const api = setup();
    api.status.mockRejectedValueOnce(new Error('Network unavailable'));
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/dashboard/admin', AdminMfaComponent);
    await harness.fixture.whenStable();
    expect(page.state()).toEqual(challengeStatus);
    expect(api.status).toHaveBeenCalledTimes(2);
  });
});
