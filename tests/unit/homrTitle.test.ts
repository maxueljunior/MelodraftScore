// Items L23m and L23m2: what homr keeps as the title and the composer of a page (tools/leve/conversao/servico/
// homr_patch.py, the same rules on the service and in the browser), run by Python on the texts read above the top staff.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';

// (each test starts Python a few times, slow with everything else running)
vi.setConfig({ testTimeout: 30_000 });

/** Each text: what it says, its height, and where it begins, from 0 to 1 of the page's width, and how sure RapidOCR was;
 *  then where it ends, and its place from the top (by default their order); the title first. */
type Text = [text: string, height: number, left: number, sure?: number, right?: number, top?: number];

const SCRIPT = `
import json, sys, types
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
names = {'re': __import__('re'), 'TextBox': object, 'eprint': lambda *a: None, 'tempo_of_words': lambda words: ('', 0)}
code = homr_patch.TITLE
for old, new in homr_patch.TITLE_DETECTION_L50 + homr_patch.TITLE_DETECTION_L23M4:
    code = code.replace(old, new)
exec(code, names)
out = []
for texts in json.load(sys.stdin):
    ranked = [types.SimpleNamespace(text=t, height=h, left=x * 1920, center=(x + s[1]) * 960 if len(s) > 1 else x * 1920, top=s[2] if len(s) > 2 else i, sure=(s or [1])[0],
                                    bottom=(s[2] if len(s) > 2 else i) + h,
                                    right=s[1] * 1920 if len(s) > 1 else x * 1920 + h * len(t) / 2) for i, (t, h, x, *s) in enumerate(texts)]
    for text in ranked: text.width = text.right - text.left
    title = names['_melodraft_title'](ranked, 1920, 400.0, 0.92 * 1920)
    out.append([str(title), title.composer, title.subtitle])
print(json.dumps(out))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (GitHub's machine has it; a computer without Python skips these)
const missing = spawnSync(python, ['--version']).status !== 0;

function read(pages: Text[][]): [string, string, string][] {
  return JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { input: JSON.stringify(pages), encoding: 'utf8' }));
}

const titles = (pages: Text[][]) => read(pages).map(([title, composer]): [string, string] => [title, composer]);

const page = (title: string, composer: string): Text[] => [[title, 90, 0.35], [composer, 40, 0.8]];

describe.skipIf(missing)('the title and the composer homr keeps', () => {
  it('keeps names with accents whole', () => {
    expect(titles([page('Élégie', 'Émile Waldteufel'), page('Humoreska č. 7', 'Antonín Dvořák'), page('Canção Nº 5', 'Antônio Carlos Gomes')]))
      .toEqual([['Élégie', 'Émile Waldteufel'], ['Humoreska č. 7', 'Antonín Dvořák'], ['Canção Nº 5', 'Antônio Carlos Gomes']]);
  });

  it('gives no title rather than a wrong one for other alphabets', () => {
    // As RapidOCR read РОМАНС, ΖΟΡΜΠΑΣ, a Hebrew title and さくらさくら
    expect(titles([page('POMAHC', '. '), page('ZOPMIIAΣ', 'Mη εδη'), page("'ワIU7'D U7 7ユ", "'"), page('さくらさくら', '滝廉太郎')]))
      .toEqual([['', ''], ['', ''], ['', ''], ['', '']]);
    // The same capitals in a Latin title, told by the composer
    expect(titles([page('MOMENT', 'Franz Schubert')])).toEqual([['MOMENT', 'Franz Schubert']]);
  });

  it('gives none for what is not a title', () => {
    expect(titles([page('Bbm7', ''), [['To Coda', 30, 0.5], ['CHORUS', 60, 0.1]]])).toEqual([['', ''], ['', '']]);
    // Texts found above inner pages and parts of old prints; and one RapidOCR was not sure of
    const inner = ['Violin I', 'atempo', 'REFRAIN. espress.', 'sotto voce.', 'Allegro moderato.', "L'istesso tempo, il canto marcato.", 'A Robbins Publication ANCHORS'];
    expect(titles([...inner.map((text) => page(text, 'sotto voce')), [['Brdeo S one', 90, 0.35, 0.55]]])).toEqual([...inner, ''].map(() => ['', '']));
    // (L23t) such words that lost their spaces, or with a letter read wrong
    const glued = ['pocof', 'conmoto', 'pocorit.', 'Sihluss.', 'Moderalo', 'Andanle'];
    expect(titles(glued.map((text) => page(text, '')))).toEqual(glued.map(() => ['', '']));
    // but not a name that looks like one
    const names = ['Violetta', 'Sonata', 'Canon', 'Coral', 'Tempest', 'Basso Nova', 'Organza', 'Harper', 'Partita', 'Celeste', 'Tenorio', 'Scored', 'Hornpipe', 'Tromba Blues'];
    expect(titles(names.map((text) => page(text, 'Samuel Barber'))).map(([title]) => title)).toEqual(names);
    // but a name with such a word in it
    expect(titles([page('Adagio for Strings', 'Samuel Barber')])).toEqual([['Adagio for Strings', 'Samuel Barber']]);
  });

  // Item L23x: an exercise's note to the player, over the staff
  it('gives none for an instruction over the staff', () => {
    const notes = [
      '(*) Mantener el arco siempre recto, sin levantar el codo. 4',
      '* Repeat each bar four times',
      'Conte em voz alta enquanto toca, sem parar nas barras.',
      'Play the first line slowly; then repeat it with a lighter bow.',
    ];
    expect(titles(notes.map((text) => page(text, '')))).toEqual(notes.map(() => ['', '']));
    const songs = ['If You Knew Susie, Like I Knew Susie', 'Nobody knows the trouble I see', "'Taint So, Honey, 'Taint So", 'Sonata in C, Op. 2', '(I Want To) Go Home', 'Ein feste Burg ist unser Gott'];
    expect(titles(songs.map((text) => page(text, 'Samuel Barber'))).map(([title]) => title)).toEqual(songs);
  });

  // Item L23o3: the page of a method, "STACCATO" over three lines of instructions, as RapidOCR read it
  it('gives the name of a lesson over its instructions', () => {
    const lines = (name: string, height = 48, left = 0.43, right = 0.57): Text[] => [
      ['As notas largas devem ser tocadas bem marcadas; as notas', 54, 0.18, 1, 0.77, 4],
      [name, height, left, 1, right, 1],
      ['prolongadas e as pontuadas devem ser tocadas bem articuladas.', 47, 0.18, 1, 0.82, 5],
      ['Moderato', 44, 0.07, 1, 0.17, 3],
    ];
    expect(titles([lines('STACCATO'), lines('ESCALA EM TERÇAS')])).toEqual([['STACCATO', ''], ['ESCALA EM TERÇAS', '']]);
    // not a word on one side, a small one, one that is not in capitals, nor such a word without instructions under it
    expect(titles([lines('STACCATO', 48, 0.1, 0.24), lines('STACCATO', 20), lines('Staccato'), [['STACCATO', 48, 0.43, 1, 0.57], ['Moderato', 44, 0.07]]]))
      .toEqual([['', ''], ['', ''], ['', ''], ['', '']]);
  });

  // Item L23o5: the headings of the book over the name of the lesson, taller than it
  it('gives the name closest to the music, not the headings of the book over it', () => {
    const book = (...names: [name: string, top: number, height: number][]): Text[] => [
      ...names.map(([name, top, height]): Text => [name, height, 0.4, 1, 0.6, top]),
      ['Play it near the frog, broadly, and well detached.', 65, 0.2, 1, 0.65, 516],
    ];
    expect(titles([
      book(['THE BOW', 16, 110], ['TEN SMALL STUDIES', 163, 65], ['LARGE STACCATO', 352, 58]),
      book(['THE BOW', 16, 110], ['LARGE STACCATO', 330, 70], ['FOR THE WHOLE ARM', 410, 56]),
      book(['LARGE STACCATO', 200, 70], ['J. S. BACH', 400, 56]),
    ])).toEqual([['LARGE STACCATO', ''], ['LARGE STACCATO', ''], ['LARGE STACCATO', '']]);
  });

  // Item L23o6: photos of the pages of a book, held by hand
  it('reads the title of a page cut on one side, or with a ring and a note beside it', () => {
    const cut = (...more: Text[]): Text[] => [
      ['THE BOW', 60, 0.56, 1, 0.72, 16], ['TEN SMALL STUDIES', 40, 0.52, 1, 0.76, 80], ['LARGE STACCATO', 44, 0.54, 1, 0.74, 200],
      ['Play it near the frog, broadly, and well detached.', 45, 0.2, 1, 0.75, 300], ...more,
    ];
    expect(titles([cut(), cut(['JJJJJ', 200, 0.01, 1, 0.03, 100])])).toEqual([['LARGE STACCATO', ''], ['LARGE STACCATO', '']]);
    // a fingering, taken for the title because of the tall ring
    expect(titles([[['2', 12, 0.484, 1, 0.493, 300], ['Gavotte', 78, 0.44, 1, 0.68, 60], ['wlllll', 400, 0.04, 1, 0.13, 0]]])).toEqual([['Gavotte', '']]);
    // but not a page read on its side, whose words stand on end
    expect(titles([[['to the end', 60, 0.5, 1, 0.55], ['and the same words flow', 240, 0.3, 1, 0.33]]])).toEqual([['', '']]);
    // a subtitle nearer the middle than the title over it, and the notes under them, taller when two lines are one
    expect(titles([[['(from the second suite)', 36, 0.42, 1, 0.6, 120], ['Gavotte', 80, 0.4, 1, 0.52, 20], ['Before the piece, play the SCALE OF G three times, slowly.', 95, 0.1, 1, 0.8, 200]]]))
      .toEqual([['Gavotte', '']]);
  });

  it('gives none for the ways to play a study', () => {
    expect(titles([page('Slow 1)With the whole bow 2)At the point 3)In the middle', ''), page('Antes de tocar este estudo, tocar a ESCALA DE SOL MAIOR.', '')])).toEqual([['', ''], ['', '']]);
  });

  // Item L23m4: a title printed in two lines
  it('joins the two lines of a title, and nothing else to it', () => {
    // two centred lines, as RapidOCR read "TRY THIS ONE OVER", and the lines under them
    const sheet = (first: string, second: string, height = 68, top = 151, ...more: Text[]): Text[] => [
      [first, 72, 0.25, 0.99, 0.73, 82], [second, height, 0.27, 0.95, 0.72, top], ...more,
    ];
    const under: Text = ['(Somewhere in France)', 63, 0.36, 0.97, 0.63, 212];
    expect(read([
      sheet('TRY THIS ONE OVER', "WE'RE GOING OVER", 68, 151, under),
      sheet('CANÇÃO DA SAUDADE', 'DO MEU SERTÃO'),
      sheet('When the Evening Comes', 'Over the Mountain'),
      // the second line is the one homr put first
      [['LONELY SAILOR', 80, 0.3, 0.99, 0.7, 175], ['THE BALLAD OF THE', 70, 0.27, 0.99, 0.73, 92]],
      sheet('A SONG OF THE GOOD-', 'BYE'),
    ]).map(([title, , subtitle]) => [title, subtitle])).toEqual([
      ["TRY THIS ONE OVER WE'RE GOING OVER", '(Somewhere in France)'],
      ['CANÇÃO DA SAUDADE DO MEU SERTÃO', ''],
      ['When the Evening Comes Over the Mountain', ''],
      ['THE BALLAD OF THE LONELY SAILOR', ''],
      ['A SONG OF THE GOOD-BYE', ''],
    ]);
    // too wide for one line of the page: the line break of the print; with a subtitle too, as before
    const wide = sheet('WHEN THE LOVED ONE COMES HOME', 'AGAIN TO ME OVER THE HILLS');
    const under2: Text = ['A Memory of Summer', 40, 0.4, 1, 0.6, 230];
    expect(read([wide, [...wide, under2]]).map(([title]) => title))
      .toEqual(['WHEN THE LOVED ONE COMES HOME\nAGAIN TO ME OVER THE HILLS', 'WHEN THE LOVED ONE COMES HOME']);
    const others = [
      'FOR VOICE AND PIANO', 'ARRANGED BY JOHN SMITH', 'DEDICATED TO MY MOTHER', 'VIOLIN SOLO', 'WALTZ SONG', 'WORDS AND MUSIC BY',
      '(SERENADE OF THE NIGHT)', 'FROM "THE PINK LADY"', 'C. ARTHUR PFEIFFER', 'OP. 9 No. 2', 'ANDANTE CON MOTO', 'A Dream of the Sea',
    ];
    expect(titles(others.map((line) => sheet('MORNING STAR', line))).map(([title]) => title)).toEqual(others.map(() => 'MORNING STAR'));
    expect(titles([
      sheet('MORNING STAR', 'A LITTLE PIECE', 46), // smaller letters
      sheet('MORNING STAR', 'THE GARDEN', 70, 210), // room between
      [['MORNING STAR', 72, 0.25, 0.99, 0.73, 82], ['THE GARDEN', 68, 0.55, 0.99, 0.9, 151]], // not one over the other
      sheet('WINTER SONGS', 'SPRING SONGS', 72, 150, ['SUMMER SONGS', 72, 0.25, 0.99, 0.73, 222]), // three such lines
      [['AT DAWN', 72, 0.25, 0.99, 0.73, 82], ['THE GARDEN', 68, 0.27, 0.8, 0.72, 151]], // not read with certainty
      [['(SERENADE OF THE NIGHT)', 72, 0.25, 0.99, 0.73, 82], ['THE GARDEN', 68, 0.27, 0.99, 0.72, 151]], // the line kept is itself in parentheses
    ]).map(([title]) => title)).toEqual(['MORNING STAR', 'MORNING STAR', 'MORNING STAR', 'WINTER SONGS', 'AT DAWN', '(SERENADE OF THE NIGHT)']);
  });

  it('takes a surname with its initials, or alone where the staff ends, as the composer', () => {
    const under = (name: string, right = 0.92, top = 200): Text[] => [['Gavotte', 80, 0.4, 1, 0.55, 20], [name, 36, right - 0.12, 1, right, top]];
    expect(titles([under('F.Schubert'), under('CHAS.A. YOUNG'), under('J. S. Bach'), under('Boccherini'), under('Boccherini', 0.75), under('Boccherini', 0.92, 10), under('Moderato'), under('ESCALA DE LA MENOR'), under('G Major')])
      .map(([, composer]) => composer)).toEqual(['F. Schubert', 'CHAS. A. YOUNG', 'J. S. Bach', 'Boccherini', '', '', '', '', '']);
  });

  it('takes the name alone as the composer', () => {
    const names = ['par MAURICE STRAKOSCH', 'Théodore Lack.Op. 12', 'Ludwig van Beethoven', 'Vieille chanson française', 'Music by HARRY ROSEY', 'Words by ALEX SULLIVAN'];
    expect(titles(names.map((name) => page('A Song', name))).map(([, composer]) => composer))
      .toEqual(['MAURICE STRAKOSCH', 'Théodore Lack', 'Ludwig van Beethoven', '', 'HARRY ROSEY', '']);
  });
});
