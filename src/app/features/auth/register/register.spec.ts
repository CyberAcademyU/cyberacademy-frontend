import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { RegisterComponent } from './register';
import { AuthService } from '../../../core/services/auth';
import { EMPTY, of } from 'rxjs';
import { vi } from 'vitest';

describe('Register', () => {
  let component: RegisterComponent;
  let fixture: ComponentFixture<RegisterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();

    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('requires confirmation before sending the registration', () => {
    const register = vi.spyOn(TestBed.inject(AuthService), 'register').mockReturnValue(EMPTY);
    component.registerForm.setValue({ firstName: 'Ana', lastName: 'Pérez', email: 'ana@example.com' });
    component.onSubmit();
    expect(component.confirming()).toBe(true);
    expect(register).not.toHaveBeenCalled();
    component.confirmRegistration();
    expect(register).toHaveBeenCalledWith({ firstName: 'Ana', lastName: 'Pérez', email: 'ana@example.com' });
  });
  it('continua a verificación aunque el servidor no devuelva datos de cuenta', () => {
    vi.spyOn(TestBed.inject(AuthService), 'register')
      .mockReturnValue(of({ success: true, message: 'Si necesitas verificar tu correo, recibirás un código.', timestamp: new Date().toISOString() }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.registerForm.setValue({ firstName: 'Ana', lastName: 'Pérez', email: 'ana@example.com' });
    component.onSubmit();
    component.confirmRegistration();
    expect(navigate).toHaveBeenCalledWith(['/auth/verify-otp'], { queryParams: { email: 'ana@example.com' } });
  });
});
