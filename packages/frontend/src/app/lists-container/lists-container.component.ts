import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { DialogService } from '../shared/dialog-service/dialog.service';
import { List } from '../shared/models';
import { Store } from '@ngrx/store';
import { State, selectLoading } from '../state/app.reducer';
import { addList, removeList, toggleFavorite } from '../state/list/list.actions';
import { selectAllLists } from '../state/list/list.reducer';
import { selectUser } from '../state/user/user.reducer';
import { FavoriteButtonComponent } from '../shared/favorite-button/favorite-button.component';

@Component({
  standalone: true,
  imports: [RouterLink, MatListModule, MatIconModule, MatButtonModule, MatMenuModule, FavoriteButtonComponent],
  selector: 'app-lists-container',
  templateUrl: './lists-container.component.html',
  styleUrls: ['./lists-container.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListsContainerComponent {
  private dialogService = inject(DialogService);
  private store = inject<Store<State>>(Store);

  private user = this.store.selectSignal(selectUser);

  lists = this.store.selectSignal(selectAllLists);
  loading = this.store.selectSignal(selectLoading);

  isListFavorited(list: List): boolean {
    const user = this.user();
    if (!user) return false;
    return list.favorites?.includes(user.uid) ?? false;
  }

  onToggleFavorite(list: List) {
    const isFavorite = this.isListFavorited(list);
    this.store.dispatch(toggleFavorite({ listId: list.id, isFavorite }));
  }

  addList() {
    const dialog = this.dialogService.input({
      data: { title: $localize`:@@lists.addTitle:Add list`, placeholder: $localize`:@@lists.titleLabel:List title` },
    });
    dialog.afterClosed().subscribe((name) => {
      if (!name) return;
      const list = { name } as List;
      this.store.dispatch(addList({ list }));
    });
  }

  deleteList(list: List) {
    const dialogRef = this.dialogService.confirm({
      data: {
        title: $localize`:@@lists.removeTitle:Remove list`,
        message: $localize`:@@lists.removeMessage:Are you sure you want to remove "${list.name}"?`,
      },
    });
    dialogRef.afterClosed().subscribe((resp) => {
      if (!resp) return;
      this.store.dispatch(removeList({ list }));
    });
  }
}
