// The name Home shows for a recent score (leve/src/recent.ts, item L5l17 of docs/LEVE.md), as the desktop's start
// screen (RecentScoresModel::makeItem): the suffix of every file that is not a .mscz.
import { describe, expect, it } from 'vitest';
import { recentNameOf } from '../../leve/src/recent';

describe('recentNameOf', () => {
  it('drops the suffix of a .mscz, of any version and in any case (io::suffix in lower case)', () => {
    expect(recentNameOf('triumph.mscz')).toBe('triumph');
    expect(recentNameOf('reunion.mscz')).toBe('reunion');
    expect(recentNameOf('Old.MSCZ')).toBe('Old');
    // completeBaseName: only the last suffix goes
    expect(recentNameOf('a.b.mscz')).toBe('a.b');
  });

  it('keeps the suffix of every other file: imports, an .mscx and a backup', () => {
    expect(recentNameOf('song.musicxml')).toBe('song.musicxml');
    expect(recentNameOf('instrument_channels.mid')).toBe('instrument_channels.mid');
    expect(recentNameOf('parts.mscx')).toBe('parts.mscx');
    expect(recentNameOf('song.mscz~')).toBe('song.mscz~');
    expect(recentNameOf('no suffix')).toBe('no suffix');
  });
});
