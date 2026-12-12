// What the recorder's "find:<text>" does in the real app (Esc, Esc, Ctrl+F, Ctrl+A and the text typed, then Enter), as the
// page does it (item L10i2, SearchPopupModel::search): the text is searched at each key typed, by the engine
// (leve_select_action "find <text>"), and a measure is chosen on the staff of the selection before (the input state's),
// not on staff 1. The callers do their own Esc, Esc (they keep the changes it makes); this is the rest. Item L10i7.
// Returns what the last search said ({ found, ... }), or null when the engine says nothing.
export function findLikeApp(call, json, text) {
  let reply = null;
  for (let end = 1; end <= text.length; end++) {
    reply = json(call('leve_select_action', 'number', ['string'], [`find ${text.slice(0, end)}`]));
  }
  return reply;
}
