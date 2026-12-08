import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SessionPolicyService } from './core/services/session-policy';
import { NavigationEnd, PRIMARY_OUTLET, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ChatboxComponent } from './chatbox/chatbox';
import { MessageNotificationsComponent } from './features/messages/message-notifications';
import { AuthService } from './core/services/auth';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ChatboxComponent, MessageNotificationsComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly sessionPolicy = inject(SessionPolicyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly inDashboard = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => this.router.parseUrl(event.urlAfterRedirects)
      .root.children[PRIMARY_OUTLET]?.segments[0]?.path === 'dashboard'),
  ), { initialValue: false });
  protected readonly showRocu = computed(() => this.auth.isAuthenticated() && this.inDashboard());
  title = 'CyberAcademy';
}
