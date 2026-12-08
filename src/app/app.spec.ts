import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { AdminMfaApi, AdminMfaState } from './core/services/admin-mfa';
import { authGuard } from './core/guards/auth-guard';
import { AuthService } from './core/services/auth';
import { User } from './core/models/user.model';

@Component({ template: '' })
class TestPage {}

describe('App', () => {
  const student = { id: '1', firstName: 'Ana', lastName: 'Pérez', email: 'ana@example.com', role: 'STUDENT' } as User;
  const admin = { ...student, role: 'ADMIN' } as User;
  let status: AdminMfaState;
  const mfa = { status: () => Promise.resolve(status) };

  beforeEach(async () => {
    status = { enabled: true, enforced: true, enrolled: true, verified: false, canEnroll: false };
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: '', component: TestPage },
          { path: 'auth', children: [
            { path: 'login', component: TestPage },
            { path: 'verify-otp', component: TestPage },
            { path: 'admin-mfa', component: TestPage },
          ] },
          { path: 'dashboard', children: [
            { path: 'student', component: TestPage, canActivate: [authGuard] },
            { path: 'profile', component: TestPage, canActivate: [authGuard] },
          ] },
        ]),
        { provide: AdminMfaApi, useValue: mfa },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('keeps Rocu off login and email verification, but shows it in a student dashboard', async () => {
    const fixture = TestBed.createComponent(App);
    const auth = TestBed.inject(AuthService);
    vi.spyOn(auth, 'initialize').mockResolvedValue(undefined);
    const router = TestBed.inject(Router);
    const chat = () => (fixture.nativeElement as HTMLElement).querySelector('ca-chatbox');
    fixture.detectChanges();
    await router.navigateByUrl('/auth/login');
    fixture.detectChanges();
    expect(chat()).toBeNull();

    auth.currentUserSignal.set(student);
    await router.navigateByUrl('/auth/verify-otp');
    fixture.detectChanges();
    expect(chat()).toBeNull();

    await router.navigateByUrl('/dashboard/student');
    fixture.detectChanges();
    expect(chat()).not.toBeNull();

    auth.currentUserSignal.set(null);
    fixture.detectChanges();
    expect(chat()).toBeNull();
  });

  it('keeps Rocu hidden for an admin with a cookie until MFA passes, including direct profile entry', async () => {
    const fixture = TestBed.createComponent(App);
    const auth = TestBed.inject(AuthService);
    vi.spyOn(auth, 'initialize').mockResolvedValue(undefined);
    const router = TestBed.inject(Router);
    const chat = () => (fixture.nativeElement as HTMLElement).querySelector('ca-chatbox');
    fixture.detectChanges();
    auth.currentUserSignal.set(admin);

    await router.navigateByUrl('/dashboard/profile');
    fixture.detectChanges();
    expect(router.url).toBe('/auth/admin-mfa');
    expect(chat()).toBeNull();

    status = { ...status, verified: true };
    await router.navigateByUrl('/dashboard/profile');
    fixture.detectChanges();
    expect(chat()).not.toBeNull();
  });

  it('should render the router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });
});
