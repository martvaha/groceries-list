import { Routes } from '@angular/router';
import { canActivate, redirectLoggedInTo, redirectUnauthorizedTo } from '@angular/fire/auth-guard';

import { HomeComponent } from './home/home.component';
import { AuthComponent } from './auth/auth.component';
import { ListsContainerComponent } from './lists-container/lists-container.component';
import { AppShellComponent } from './app-shell/app-shell.component';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  // This routes only purpose is to make AppShell more easily testable
  { path: 'shell', component: AppShellComponent },
  {
    path: 'home',
    component: HomeComponent,
    children: [
      { path: '', redirectTo: 'lists', pathMatch: 'full' },
      {
        path: 'lists',
        component: ListsContainerComponent,
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
      },
      {
        // Logged-in users have no business on the login page: send them to their lists.
        path: 'login',
        component: AuthComponent,
        ...canActivate(() => redirectLoggedInTo(['home', 'lists'])),
      },
      {
        path: 'list',
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
        loadChildren: () => import('./list/list.routes').then((m) => m.LIST_ROUTES),
      },
      {
        path: 'profile',
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
        loadChildren: () => import('./profile/profile.routes').then((m) => m.PROFILE_ROUTES),
      },
      {
        path: 'edit',
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
        loadChildren: () => import('./list-edit/list-edit.routes').then((m) => m.LIST_EDIT_ROUTES),
      },
      {
        path: 'item',
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
        loadChildren: () => import('./item-edit/item-edit.routes').then((m) => m.ITEM_EDIT_ROUTES),
      },
      {
        path: 'share',
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
        loadChildren: () => import('./list-share/list-share.routes').then((m) => m.LIST_SHARE_ROUTES),
      },
      {
        // No auth guard: the invite component handles unauthenticated users itself by
        // showing an inline sign-in card that redirects back to the invite after login.
        path: 'invite',
        loadChildren: () => import('./list-invite/list-invite.routes').then((m) => m.LIST_INVITE_ROUTES),
      },
      {
        path: 'members',
        ...canActivate(() => redirectUnauthorizedTo(['home', 'login'])),
        loadChildren: () => import('./list-members/list-members.routes').then((m) => m.LIST_MEMBERS_ROUTES),
      },
      {
        path: 'legal',
        loadChildren: () => import('./legal/legal.routes').then((m) => m.LEGAL_ROUTES),
      },
    ],
  },
];
