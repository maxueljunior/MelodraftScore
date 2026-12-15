// Item L10q19: the names of QML's types and of the Qt object that a user's plugin's window reads (Text.WordWrap,
// Qt.AlignRight…), in its bindings as the page evaluates them (qmlWindow.ts) and in its script and its bindings in the
// engine's worker (pluginRuntime.ts).
import { buttonBoxModel } from './qmlTree';

/** Qt.rgba: the color's parts, whose text is Qt's ("#ff0000", and "#80ff0000" when it is seen through) */
const rgba = (r: number, g: number, b: number, a = 1): object => {
  const two = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, '0');
  return Object.defineProperty({ r, g, b, a }, 'toString', { value: () => `#${two(a) === 'ff' ? '' : two(a)}${two(r)}${two(g)}${two(b)}` });
};
/** Qt's values (besides the dates': qmlLocale.ts's QT_DATES) */
export const QT_VALUES = {
  AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignJustify: 8, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, AlignCenter: 132, AlignBaseline: 256,
  Horizontal: 1, Vertical: 2, LeftToRight: 0, RightToLeft: 1, Checked: 2, Unchecked: 0, PartiallyChecked: 1,
  PointingHandCursor: 13, ArrowCursor: 0, LeftButton: 1, RightButton: 2,
  rgba,
  resolvedUrl: (url: unknown) => String(url),
  platform: { os: 'wasm' },
};
/** ListView's orientations; in a delegate, also ListView.isCurrentItem and ListView.view */
export const LIST_VIEW = { Horizontal: 1, Vertical: 2 };
export const QML_TYPES: Record<string, unknown> = {
  Text: { AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignJustify: 8, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, WordWrap: 1, Wrap: 4, NoWrap: 0, WrapAnywhere: 3, ElideRight: 1, ElideNone: 3, PlainText: 0, RichText: 1, AutoText: 2, StyledText: 4, MarkdownText: 3 },
  Image: { Stretch: 0, PreserveAspectFit: 1, PreserveAspectCrop: 2, Tile: 3, TileVertically: 4, TileHorizontally: 5, Pad: 6 },
  ListView: LIST_VIEW,
  // (item L10q10: a ListView's section.criteria and section.labelPositioning)
  ViewSection: { FullString: 0, FirstCharacter: 1, InlineLabels: 1, CurrentLabelAtStart: 2, NextLabelAtEnd: 4 },
  FileDialog: { OpenFile: 0, OpenFiles: 1, SaveFile: 2 },
  ButtonBoxModel: buttonBoxModel(),
  ui: { theme: {} },
};
