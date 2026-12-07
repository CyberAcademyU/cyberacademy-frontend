import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { adminGuard } from './core/guards/admin-guard';
import { studentGuard } from './core/guards/student-guard';
import { nativeEntryGuard } from './core/guards/native-entry-guard';

export const routes: Routes = [
  // Páginas públicas: portada y catálogo de módulos
  {
    path: '',
    pathMatch: 'full',
    // En la app va directo al login o al panel; en la web muestra la portada.
    canActivate: [nativeEntryGuard],
    title: 'CyberAcademy · Aprende ciberseguridad',
    loadComponent: () => import('./features/landing/intro').then(m => m.IntroComponent)
  },
  {
    path: 'explorar',
    title: 'Módulos · CyberAcademy',
    loadComponent: () => import('./features/landing/explore').then(m => m.ExploreComponent)
  },
  // Módulo de Autenticación
  {
    path: 'auth',
    children: [
      {
        path: 'admin-mfa',
        title: 'Verificación administrativa · CyberAcademy',
        loadComponent: () => import('./features/auth/admin-mfa/admin-mfa').then(m => m.AdminMfaComponent)
      },
      {
        path: 'google-details',
        title: 'Completa tu registro · CyberAcademy',
        loadComponent: () => import('./features/auth/google-details/google-details').then(m => m.GoogleDetailsComponent)
      },
      {
        path: 'login',
        loadComponent: () => import('./features/auth/login/login').then(m => m.LoginComponent)
      },
      {
        path: 'recuperar-contrasena',
        loadComponent: () => import('./features/auth/password-reset/password-reset').then(m => m.PasswordResetComponent)
      },
      {
        path: 'register',
        loadComponent: () => import('./features/auth/register/register').then(m => m.RegisterComponent)
      },
      {
        path: 'verify-otp',
        loadComponent: () => import('./features/auth/verify-otp/verify-otp').then(m => m.VerifyOtpComponent)
      }
    ]
  },
  // Módulo de Paneles Protegidos
  {
    path: 'dashboard',
    children: [
      {
        path: 'messages',
        canActivate: [studentGuard],
        title: 'Mensajes · CyberAcademy',
        loadComponent: () => import('./features/messages/inbox').then(m => m.MessageInboxComponent)
      },
      {
        path: 'student',
        canActivate: [authGuard],
        loadComponent: () => import('./features/dashboard/student/student').then(m => m.StudentComponent)
      },
      {
        path: 'leaderboard',
        canActivate: [authGuard],
        title: 'Clasificación · CyberAcademy',
        loadComponent: () => import('./features/leaderboard/leaderboard').then(m => m.LeaderboardComponent)
      },
      {
        path: 'profile',
        canActivate: [authGuard],
        title: 'Mi perfil · CyberAcademy',
        loadComponent: () => import('./features/profile/profile').then(m => m.ProfileComponent)
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/dashboard/admin/admin').then(m => m.AdminDashboardComponent)
      }
    ]
  },
  // Cualquier otra ruta no encontrada vuelve a la portada
  {
    path: '**',
    redirectTo: ''
  }
];
