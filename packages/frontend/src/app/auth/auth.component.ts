import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { MatIconModule } from '@angular/material/icon';
import { environment } from '../../environments/environment';
import { State } from '../state/app.reducer';
import { login } from '../state/user/user.actions';
import { User } from './auth.service';
import { UserAvatarComponent } from '../user/user-avatar/user-avatar.component';

@Component({
  standalone: true,
  imports: [RouterLink, MatIconModule, UserAvatarComponent],
  selector: 'app-auth',
  templateUrl: './auth.component.html',
  styleUrls: ['./auth.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthComponent {
  private store = inject<Store<State>>(Store);

  appName = environment.appName;
  readonly redirect = input('home');

  // Stand-in account for the hero demo card, rendered by the real
  // app-user-avatar inside an inert subtree so its menu never opens.
  readonly demoUser: User = { uid: 'demo', displayName: 'Maria', photoURL: 'assets/demo-avatar.png' };

  logIn(provider: 'google' | 'facebook') {
    // Component input binding writes undefined when the route does not provide
    // a redirect value, so keep an explicit fallback for the login page.
    const redirect = this.redirect() ?? ['home', 'lists'];
    this.store.dispatch(login({ redirect, provider }));
  }
}
