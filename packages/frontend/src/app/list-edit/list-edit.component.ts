import { Component, OnInit, inject } from '@angular/core';
import { map } from 'rxjs/operators';
import { AsyncPipe } from '@angular/common';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { Observable } from 'rxjs';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DialogService } from '../shared/dialog-service/dialog.service';
import { State } from '../state/app.reducer';
import { Store } from '@ngrx/store';
import { getGroups } from '../state/group/group.actions';
import { getItems, deleteItem, updateItem } from '../state/item/item.actions';
import { selectAllItems } from '../state/item/item.reducer';
import { Item, Group } from '../shared/models';
import { selectAllGroups } from '../state/group/group.reducer';
import { takeValue } from '../shared/utils';

@Component({
  standalone: true,
  imports: [AsyncPipe, MatSelectModule, MatButtonModule, MatIconModule, MatTooltipModule],
  selector: 'app-list-edit',
  styleUrls: ['./list-edit.component.scss'],
  templateUrl: './list-edit.component.html',
})
export class ListEditComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private store = inject<Store<State>>(Store);
  private dialogService = inject(DialogService);

  private listId!: Observable<string>;
  public items$!: Observable<Item[]>;
  public groups$!: Observable<Group[]>;

  ngOnInit() {
    this.listId = this.route.paramMap.pipe(map((params: ParamMap) => params.get('listId') as string));

    this.store.dispatch(getGroups());
    this.store.dispatch(getItems());

    this.items$ = this.store.select(selectAllItems);
    this.groups$ = this.store.select(selectAllGroups);
  }

  renameLabel(item: Item) {
    return $localize`:@@listEdit.renameLabel:Rename ${item.name}`;
  }

  deleteLabel(item: Item) {
    return $localize`:@@listEdit.deleteLabel:Delete ${item.name}`;
  }

  renameItem(item: Item) {
    const listId = takeValue(this.listId);
    const dialog = this.dialogService.input({
      width: '24rem',
      maxWidth: 'calc(100vw - 2rem)',
      data: {
        title: $localize`:@@listEdit.rename:Rename item`,
        placeholder: $localize`:@@common.name:Name`,
        initialValue: item.name,
        actionLabel: $localize`:@@common.save:Save`,
      },
    });

    dialog.afterClosed().subscribe((result) => {
      const name = result?.trim();
      if (!name || name === item.name || listId !== takeValue(this.listId)) return;

      // Keep changes synced from other shoppers while the dialog was open.
      const current = takeValue(this.items$).find((entry) => entry.id === item.id);
      if (current) this.store.dispatch(updateItem({ ...current, name }, listId));
    });
  }

  deleteItem(item: Item) {
    const dialogRef = this.dialogService.confirm({
      data: {
        title: $localize`:@@listEdit.deleteTitle:Delete item`,
        message: $localize`:@@listEdit.deleteMessage:Are you sure you want to delete item "${item.name}"?`,
      },
    });
    dialogRef.afterClosed().subscribe((resp) => {
      if (!resp) return;
      const listId = takeValue(this.listId);
      this.store.dispatch(deleteItem({ item, listId }));
    });
  }

  onSelectionChange(event: MatSelectChange, item: Item) {
    const groupId = event.value;
    const listId = takeValue(this.listId);
    this.store.dispatch(updateItem({ ...item, groupId }, listId));
  }
}
