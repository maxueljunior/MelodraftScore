// Item L10i: the score's context menu (NotationContextMenuModel, notationcontextmenumodel.cpp): its items by the kind of
// element the right button, a finger held or the keyboard opened it on (makeItemsByElementType), from what the engine
// says of the element and the selection (ContextMenuState). Each item is the app's menu item for its action; its title
// is the action's or the one the model gives it (menuData.ts's CONTEXT_MENU, by name).
import type { MenuItem, MenuNode } from './menus';
import type { ContextMenuState } from './protocol';

export interface ContextMenuHost {
  /** The item of CONTEXT_MENU named `name` (an action's code, or the model's own title's name), as a menu item that
   *  runs its action; `checked` for the snaps' toggles. */
  item: (name: string, checked?: boolean) => MenuItem;
  /** The title of a submenu of CONTEXT_MENU ("menu-select", "menu-add", "menu-insert-measures", "menu-move-measures"). */
  title: (name: string) => string;
  /** Format > Style at the element's page (makeEditStyle's args): the item, which runs it there. */
  editStyle: (style: ContextMenuState['style']) => MenuItem;
  /** The notation is shown as pages (ViewMode::PAGE), where the measures may move between systems. */
  pageView: () => boolean;
}

/** The items of the context menu for `state`, separators where the model puts them (none first, last or twice). */
export function contextMenuNodes(state: ContextMenuState, host: ContextMenuHost): MenuNode[] {
  const { item, title } = host;
  const sub = (name: string, items: MenuNode[]): MenuItem => ({ label: title(name), sub: () => items });

  const copyPaste = (): MenuNode[] => ['action://notation/cut', 'action://notation/copy', 'action://notation/paste', 'notation-swap', 'action://notation/delete'].map((code) => item(code));

  // makeSelectItems
  const selectItems = (): MenuNode[] => {
    if (state.single) return [item('select-similar'), item('select-similar-staff'), item('select-dialog')];
    if (state.current && state.range) return [item('select-similar-range'), item('select-dialog')];
    if (state.current) return [item('select-dialog')];
    return [];
  };
  const withSelect = (list: MenuNode[]): MenuNode[] => {
    const select = selectItems();
    if (select.length) list.push(sub('menu-select', select));
    return list;
  };

  // makeElementItems
  const elementItems = (): MenuNode[] => {
    const list = copyPaste();
    if (state.editing) return list;
    withSelect(list);
    if (state.current && state.editable) list.push('sep', item('edit-element'));
    list.push('sep', host.editStyle(state.style));
    return list;
  };
  // makeElementInFretBoxItems
  const inFretBoxItems = (): MenuNode[] => {
    const list: MenuNode[] = [item('action://notation/copy'), item('hide'), 'sep'];
    const select = selectItems();
    if (select.length) list.push(sub('menu-select', select), 'sep');
    list.push(host.editStyle(state.style));
    return list;
  };

  let list: MenuNode[];
  switch (state.kind) {
    case 'measure':
      list = [
        ...['action://notation/cut', 'action://notation/copy', 'action://notation/paste', 'notation-swap'].map((code) => item(code)),
        'sep',
        item('clear-measures'),
        item('delete-measures'),
        'sep',
        ...(state.drumset ? [item('customize-kit')] : []),
        item('staff-properties'),
        'sep',
        sub('menu-insert-measures', [item('insert-after'), item('insert-before'), 'sep', item('insert-start'), item('insert-end')]),
        ...(host.pageView() ? [sub('menu-move-measures', [item('to-prev-system'), item('to-next-system')])] : []),
        item('create-system'),
        'sep',
        item('measure-properties'),
      ];
      break;
    case 'page':
      list = [item('edit-style'), item('page-settings'), item('load-style')];
      break;
    case 'staff-text':
      list = [...elementItems(), 'sep', item('staff-text-properties')];
      break;
    case 'system-text':
      list = [...elementItems(), 'sep', item('system-text-properties')];
      break;
    case 'timesig':
      list = [...elementItems(), 'sep', item('time-signature-properties')];
      break;
    case 'instrument-name':
      list = [...elementItems(), 'sep', item('staff-properties')];
      break;
    case 'harmony':
      list = state.inFretBox
        ? inFretBoxItems()
        : [...elementItems(), 'sep', ...(state.current && !state.linkedFret ? [item('add-fretboard-diagram')] : []), item('realize-chord-symbols')];
      break;
    case 'fret':
      list = state.inFretBox ? inFretBoxItems() : [...elementItems(), ...(state.fretHarmony ? [] : ['sep' as const, item('add-chord-symbol')])];
      break;
    case 'instrument-change':
      list = [...elementItems(), 'sep', item('change-instrument')];
      break;
    case 'vbox':
      list = [
        ...elementItems(),
        'sep',
        sub('menu-add', ['frame-text', 'title-text', 'subtitle-text', 'composer-text', 'poet-text', 'part-text', 'add-image'].map((code) => item(code))),
      ];
      break;
    case 'hbox':
      list = [...elementItems(), 'sep', sub('menu-add', [item('frame-text'), item('add-image')])];
      break;
    case 'hairpin':
      list = elementItems();
      if (state.snapPrev !== null && state.snapNext !== null) list.push('sep', item('toggle-snap-to-previous', state.snapPrev), item('toggle-snap-to-next', state.snapNext));
      break;
    case 'gradual-tempo':
      list = elementItems();
      if (state.snapNext !== null) list.push('sep', item('toggle-snap-to-next', state.snapNext));
      break;
    case 'text':
      // makeTextItems: a repeat's play count (a text on a barline) has only Select and the style
      list = !state.playCount ? elementItems() : state.editing ? [] : [...withSelect([]), 'sep', host.editStyle(state.style)];
      break;
    default:
      list = elementItems();
  }
  // (the separators between items only)
  return list.filter((node, at) => node !== 'sep' || (at > 0 && list[at - 1] !== 'sep' && at < list.length - 1 && list.slice(at + 1).some((n) => n !== 'sep')));
}
