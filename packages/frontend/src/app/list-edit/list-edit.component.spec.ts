import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Store } from '@ngrx/store';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { Item } from '../shared/models';
import { updateItem } from '../state/item/item.actions';
import { selectAllItems } from '../state/item/item.reducer';
import { ListEditComponent } from './list-edit.component';

describe('ListEditComponent rename', () => {
  const item: Item = {
    id: '1',
    name: 'Milk',
    active: true,
    description: '1 L',
    groupId: 'dairy',
    modified: new Date(),
  };
  let items: BehaviorSubject<Item[]>;
  let dispatch: jasmine.Spy;
  let input: HTMLInputElement;
  let save: HTMLButtonElement;
  let closed: Promise<unknown>;

  beforeEach(() => {
    items = new BehaviorSubject([item]);
    dispatch = jasmine.createSpy('dispatch');
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ listId: 'home' })) } },
        {
          provide: Store,
          useValue: {
            dispatch,
            select: (selector: unknown) => (selector === selectAllItems ? items : of([])),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ListEditComponent);
    fixture.detectChanges();
    dispatch.calls.reset();
    const table: HTMLElement = fixture.nativeElement;
    expect(table.querySelector('input')).toBeNull();
    table.querySelector<HTMLButtonElement>('button[aria-label="Rename Milk"]')!.click();
    TestBed.tick();
    const dialog = TestBed.inject(MatDialog).openDialogs[0];
    closed = firstValueFrom(dialog.afterClosed());
    const element = document.getElementById(dialog.id)!;
    input = element.querySelector('input')!;
    save = element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  });

  function typeName(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    TestBed.tick();
  }

  it('prefills the name and prevents unchanged or blank saves', async () => {
    expect(input.value).toBe('Milk');
    expect(save.disabled).toBeTrue();
    typeName('   ');
    expect(save.disabled).toBeTrue();
    typeName('Cream');
    save.form!.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    await closed;
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('trims the new name and keeps the latest group', async () => {
    const latest = { ...item, groupId: 'other' };
    items.next([latest]);
    typeName('  Cream ');
    save.click();
    await closed;
    expect(dispatch).toHaveBeenCalledOnceWith(updateItem({ ...latest, name: 'Cream' }, 'home'));
  });
});
