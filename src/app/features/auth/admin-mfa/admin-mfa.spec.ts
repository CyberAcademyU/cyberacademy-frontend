import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AdminMfaApi } from '../../../core/services/admin-mfa';
import { AuthService } from '../../../core/services/auth';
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
        initialize: () => Promise.resolve(), isAuthenticated: () => true, isAdmin: () => true, logout: vi.fn(),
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
