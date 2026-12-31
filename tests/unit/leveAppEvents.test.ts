import { beforeEach, describe, expect, it } from 'vitest';
import { allowEvents, appEvent, eventsAllowed, formatOf, pluginName, refusalReason, sendEventsTo, type AppEvent } from '../../leve/src/appEvents';
import { PLUGINS } from '../../leve/src/pluginCatalog';
import { OPEN_SUFFIXES } from '../../leve/src/protocol';

// The app's own events in Analytics (item L22 of docs/LEVE.md): sent only with the yes, and never anything of a score.
describe("the app's events", () => {
  let sent: [AppEvent, Record<string, string>][];
  const sink = (name: AppEvent, params: Record<string, string>) => void sent.push([name, params]);
  beforeEach(() => {
    sent = [];
    allowEvents(false);
  });

  it('go nowhere without the yes, and are not kept for later', () => {
    appEvent('score_new');
    appEvent('export', { formato: 'pdf' });
    sendEventsTo(sink);
    expect(sent).toEqual([]);
    allowEvents(true);
    sendEventsTo(sink);
    expect(sent).toEqual([]);
    // (and Convert file asks how the score looks only with the yes: item L23c)
    expect(eventsAllowed()).toBe(true);
    allowEvents(false);
    expect(eventsAllowed()).toBe(false);
  });

  it('go with their parameters once the yes is given', () => {
    allowEvents(true);
    sendEventsTo(sink);
    appEvent('score_new');
    appEvent('score_open', { formato: 'musicxml' });
    appEvent('export', { formato: 'mp3' });
    appEvent('play');
    appEvent('plugin_run', { plugin: 'colornotes' });
    appEvent('convert_start', { tipo: 'pdf', onde: 'navegador' });
    appEvent('score_convert', { tipo: 'pdf', onde: 'servico' });
    appEvent('convert_fail', { tipo: 'imagem', onde: 'servico', motivo: 'cheio' });
    appEvent('convert_rating', { nota: 'boa', tipo: 'pdf' });
    appEvent('support_open', { onde: 'boa' });
    appEvent('support_copy');
    appEvent('support_kofi');
    appEvent('vitrine_offer');
    appEvent('vitrine_open', { onde: 'exportar' });
    expect(sent).toEqual([
      ['score_new', {}],
      ['score_open', { formato: 'musicxml' }],
      ['export', { formato: 'mp3' }],
      ['play', {}],
      ['plugin_run', { plugin: 'colornotes' }],
      ['convert_start', { tipo: 'pdf', onde: 'navegador' }],
      ['score_convert', { tipo: 'pdf', onde: 'servico' }],
      ['convert_fail', { tipo: 'imagem', onde: 'servico', motivo: 'cheio' }],
      ['convert_rating', { nota: 'boa', tipo: 'pdf' }],
      ['support_open', { onde: 'boa' }],
      ['support_copy', {}],
      ['support_kofi', {}],
      ['vitrine_offer', {}],
      ['vitrine_open', { onde: 'exportar' }],
    ]);
  });

  it('done while Google is being loaded wait for it, and a no forgets them', () => {
    allowEvents(true);
    appEvent('score_open', { formato: 'mscz' });
    appEvent('play');
    sendEventsTo(sink);
    expect(sent).toEqual([
      ['score_open', { formato: 'mscz' }],
      ['play', {}],
    ]);

    sent = [];
    allowEvents(false);
    allowEvents(true);
    appEvent('play');
    allowEvents(false);
    sendEventsTo(sink);
    appEvent('play');
    expect(sent).toEqual([]);
  });

  it('stop at a no, and start again at a new yes', () => {
    allowEvents(true);
    sendEventsTo(sink);
    appEvent('play');
    allowEvents(false);
    appEvent('play');
    expect(sent).toHaveLength(1);
    allowEvents(true);
    sendEventsTo(sink);
    appEvent('score_new');
    expect(sent.map(([name]) => name)).toEqual(['play', 'score_new']);
  });

  it('name each format by a fixed list, never by what the file is called', () => {
    for (const suffix of OPEN_SUFFIXES) expect(formatOf(suffix)).toMatch(/^[a-z0-9]+$/);
    expect(['xml', 'mxl', 'musicxml', 'MXL'].map(formatOf)).toEqual(['musicxml', 'musicxml', 'musicxml', 'musicxml']);
    expect(['mid', 'midi', 'kar'].map(formatOf)).toEqual(['midi', 'midi', 'midi']);
    expect(['mscz', 'mscz~', 'mscx'].map(formatOf)).toEqual(['mscz', 'mscz', 'mscx']);
    expect(['pdf', 'png', 'svg', 'wav', 'mp4', 'brf'].map(formatOf)).toEqual(['pdf', 'png', 'svg', 'wav', 'mp4', 'braille']);
    expect(formatOf('my-secret-song')).toBe('outro');
    expect(formatOf('toString')).toBe('outro');
  });

  it("name a built-in plugin, and not one the person installed", () => {
    const names = PLUGINS.map((plugin) => pluginName(plugin.uri, true));
    expect(names).toEqual(['colornotes', 'courtesy_accidentals', 'lilyrics', 'mirror-intervals-3', 'notenames', 'newretrograde', 'tuning']);
    expect(pluginName('musescore://extensions/my-own-plugin', false)).toBe('usuario');
  });
});

describe('why a conversion gave no score (item L28b)', () => {
  it('is one of a closed list, whatever the service says', () => {
    expect(['queue_full', 'daily_limit', 'too_slow', 'bad_request', 'no_file', 'too_many_pages', 'internal', 'coral.pdf', 'toString', undefined, 3].map(refusalReason))
      .toEqual(['cheio', 'limite', 'lento', 'envio', 'envio', 'arquivo', 'erro', 'erro', 'erro', 'erro', 'erro']);
  });
});
