// "What do you want to do?" (item L48): the catalog against the app's menus, the dictionary, and the model's answers with it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MENUS, type MenuEntry } from '../../leve/src/menuData';
import { buildCatalog, entryOfItem } from '../../leve/src/ask/askCatalog';
import { THEMES } from '../../leve/src/ask/askData';
import { askTitle, HINTS } from '../../leve/src/ask/askOpen';
import { GONE, mix, type Guess } from '../../leve/src/ask/askMix';
import { mayComeAhead } from '../../leve/src/ask/askAhead';
import { asAsked } from '../../leve/src/ask/askFold';
import { AskModel } from '../../leve/src/ask/askModel';
import { AskWords } from '../../leve/src/ask/askWords';
import { paletteOf, placeOf } from '../../leve/src/ask/askPlaces';
import { ASK_TEXTS } from '../../leve/src/ask/askTexts';
import { OTHERS, titlesIn } from './askTitles';

const missing: string[] = [];
const catalog = buildCatalog(MENUS, (id) => missing.push(id));
const words = new AskWords(catalog);
const ids = new Set(catalog.map((entry) => entry.id));
/** Whether the function comes in the place of one the model learned and the app no longer has (askMix.ts) */
const inItsPlace = (id: string, kinds: string[]) => Object.entries(GONE).some(([gone, instead]) => kinds.includes(gone) && instead.includes(id));

describe('the search\'s catalog', () => {
  it('names only actions the menus have, each function once and in a theme', () => {
    expect(missing).toEqual([]);
    expect(ids.size).toBe(catalog.length);
    const themed = new Set<string>(Object.values(THEMES).flat());
    expect([...themed].filter((id) => !ids.has(id))).toEqual([]);
    expect(catalog.filter((entry) => !entry.cannot && !themed.has(entry.id)).map((entry) => entry.id)).toEqual([]);
    for (const entry of catalog.filter((e) => e.cannot)) expect(ids.has(entry.help!), entry.id).toBe(true);
  });

  it('has every action of the menus that works (what is left out, by name)', () => {
    const covered = new Set(catalog.flatMap((entry) => [entry.id, ...(entry.items ?? []).map((item) => item.code)]));
    const all: string[] = [];
    const walk = (list: (MenuEntry | 0)[]) => {
      for (const entry of list) if (entry) Array.isArray(entry.sub) && entry.sub.length ? walk(entry.sub) : all.push(entry.c);
    };
    walk(MENUS);
    expect([...new Set(all)].filter((code) => !covered.has(code))).toMatchSnapshot();
  });
});

describe('the dictionary alone', () => {
  const first = (text: string) => words.search(text).found[0]?.id;
  it('a slur asked by its name alone is the slur, with the tie beside it, and Draw only when drawing is asked for', () => {
    const said = words.search('ligadura');
    expect([said.found[0].id, said.others?.[0]?.id]).toEqual(['add-slur', 'b-prolongar']);
    expect(first('desenhar uma ligadura')).toBe('b-desenhar');
  });
  it('finds a function by its name, by another word and with a typing mistake', () => {
    expect(first('digitação')).toBe('fingering-text');
    expect(first('numero dos dedos')).toBe('fingering-text');
    expect(first('digitaçao')).toBe('fingering-text');
    expect(first('transpose')).toBe('transpose');
    expect(words.search('').kind).toBe('empty');
    expect(words.search('xyzw qqq').kind).toBe('none');
  });
  it('takes the item that was named', () => {
    const entry = catalog.find((e) => e.id === 'g-intervalos')!;
    const item = words.itemSaid(entry, 'quinta acima')!;
    expect(item.name.pt).toBe('Quinta acima');
    expect(entryOfItem(entry, item)).toMatchObject({ whole: true, path: { pt: ['Adicionar', 'Intervalos', 'Quinta acima'] } });
  });
});

describe('Draw with the pen, taught to the models after the rest (tools/leve/busca/acrescenta.mjs)', () => {
  const WANTED: Record<string, string[]> = {
    pt: ['desenhar as notas', 'escrever à mão', 'quero escrever com a caneta', 'apple pencil', 'caneta do tablet', 'travar o zoom', 'mover sem dar zoom'],
    en: ['draw the notes', 'handwriting', 'write with the pen', 'stylus', 'lock the zoom', 'move without zooming'],
    es: ['dibujar las notas', 'escribir a mano', 'escribir con el lápiz', 'apple pencil', 'bloquear el zoom', 'mover sin hacer zoom'],
    fr: ['dessiner les notes', 'écrire à la main', 'stylet', 'apple pencil', 'verrouiller le zoom', 'déplacer sans zoomer'],
    de: ['Noten zeichnen', 'von Hand schreiben', 'Handschrift', 'Apple Pencil', 'Zoom sperren', 'bewegen ohne zu zoomen'],
    ja: ['音符を手書き', '手書き入力', 'ペンで書く', 'ズームを固定', 'ズームせずに動かす'],
    zh: ['手写音符', '手写输入', '用笔写', '锁定缩放', '左右移动不缩放'],
  };
  it.each(Object.entries(WANTED))('is found with the small model too: %s', async (lang, texts) => {
    const other = lang === 'pt' || lang === 'en' ? null : OTHERS[lang as keyof typeof OTHERS];
    const known = other ? new AskWords(buildCatalog(MENUS, undefined, other, titlesIn(lang as keyof typeof OTHERS)), other.words) : words;
    const model = await AskModel.from(new Blob([readFileSync(`leve/src/models/ask-small${other ? `-${lang}` : ''}.bin`)]));
    for (const text of texts) {
      expect(known.search(text).found[0]?.id, text).toBe('b-desenhar');
      expect(mix(text, known, known.search(text), model.guess(text)).found[0]?.id, text).toBe('b-desenhar');
    }
  });
});

describe('the sound of the chord symbols, taught to the models after the rest (item L55)', () => {
  const WANTED: Record<string, string[]> = {
    pt: ['trocar o instrumento dos acordes', 'acordes no órgão', 'cifras com outro som', 'som dos acordes'],
    en: ['change the instrument of the chords', 'chords on the organ', 'chord symbols with another sound', 'sound of the chords'],
    es: ['cambiar el instrumento de los acordes', 'acordes en el órgano', 'cifrados con otro sonido'],
    fr: ["changer l'instrument des accords", "accords à l'orgue", 'accords avec un autre son'],
    de: ['das Instrument der Akkorde ändern', 'Akkorde auf der Orgel', 'Akkordsymbole mit anderem Klang'],
    ja: ['コードの楽器を変える', 'コードをオルガンで', 'コード記号を別の音で'],
    zh: ['换和弦的乐器', '用管风琴弹和弦', '和弦符号用别的音色'],
  };
  it.each(Object.entries(WANTED))('is found with the small model too: %s', async (lang, texts) => {
    const other = lang === 'pt' || lang === 'en' ? null : OTHERS[lang as keyof typeof OTHERS];
    const known = other ? new AskWords(buildCatalog(MENUS, undefined, other, titlesIn(lang as keyof typeof OTHERS)), other.words) : words;
    const model = await AskModel.from(new Blob([readFileSync(`leve/src/models/ask-small${other ? `-${lang}` : ''}.bin`)]));
    for (const text of texts) {
      expect(known.search(text).found[0]?.id, text).toBe('d-som-acordes');
      expect(mix(text, known, known.search(text), model.guess(text)).found[0]?.id, text).toBe('d-som-acordes');
    }
  });
});

describe('how to begin, now without the guide "Your first score" (item L72)', () => {
  // The models still know the guide, which the app does not have: what helps comes in its place, never nothing nor a place that is gone
  const HELP = ['file-new', 'online-handbook'];
  const WANTED: Record<string, { start: string[]; learn: string[] }> = {
    pt: { start: ['como começo', 'como começar', 'não sei por onde começar', 'sou iniciante', 'primeira vez aqui'], learn: ['tutorial', 'onde tem um tutorial', 'me ensina', 'me ensina a usar', 'aprender a usar'] },
    en: { start: ['how do i start', 'getting started', 'i am a beginner'], learn: ['tutorial', 'where is a tutorial', 'teach me to use it'] },
    es: { start: ['cómo empezar', 'por dónde empiezo', 'soy nuevo'], learn: ['tutorial', 'enséñame a usarlo'] },
    fr: { start: ['comment commencer', 'par où je commence', 'je suis nouveau'], learn: ['tutoriel', 'apprends-moi à l’utiliser'] },
    de: { start: ['wie fange ich an', 'womit fange ich an', 'ich bin neu hier'], learn: ['Tutorial', 'bring mir bei, wie man es benutzt'] },
    ja: { start: ['始め方', 'どこから始める', '初めてです'], learn: ['チュートリアル', '使い方を教えて'] },
    zh: { start: ['怎么开始', '从哪里开始', '我是新来的'], learn: ['教程', '教我怎么用'] },
  };
  it.each(Object.entries(WANTED))('leads to New score or to the handbook: %s', async (lang, { start, learn }) => {
    const other = lang === 'pt' || lang === 'en' ? null : OTHERS[lang as keyof typeof OTHERS];
    const known = other ? new AskWords(buildCatalog(MENUS, undefined, other, titlesIn(lang as keyof typeof OTHERS)), other.words) : words;
    const model = await AskModel.from(new Blob([readFileSync(`leve/src/models/ask-small${other ? `-${lang}` : ''}.bin`)]));
    const ask = (text: string) => mix(text, known, known.search(text), model.guess(text)).found.map((entry) => entry.id);
    for (const text of start) expect(ask(text)[0], text).toBe('file-new');
    for (const text of learn) expect(HELP, text).toContain(ask(text)[0]);
  });
});

describe('Google Drive and OneDrive, where the models still say that no score is kept online (item L84d)', () => {
  const SAVE = 'file-save-to-cloud';
  const OPEN = 'a-nuvem-abrir';
  const HOW = 'a-nuvem-como';
  const WANTED: Record<string, [string, string][]> = {
    pt: [['salvar na nuvem', SAVE], ['google drive', SAVE], ['salvar no onedrive', SAVE], ['abrir do google drive', OPEN], ['continuar em outro aparelho', OPEN], ['onde fica o arquivo', HOW], ['desligar o google drive', HOW]],
    en: [['save to the cloud', SAVE], ['onedrive', SAVE], ['save to google drive', SAVE], ['open from google drive', OPEN], ['open on another computer', OPEN], ['where is my file', HOW], ['turn off google drive', HOW]],
    es: [['guardar en la nube', SAVE], ['google drive', SAVE], ['abrir desde google drive', OPEN], ['desactivar google drive', HOW], ['dónde está mi archivo', HOW]],
    fr: [['enregistrer dans le cloud', SAVE], ['google drive', SAVE], ['ouvrir depuis google drive', OPEN], ['désactiver google drive', HOW], ['où est mon fichier', HOW]],
    de: [['in der Cloud speichern', SAVE], ['Google Drive', SAVE], ['aus Google Drive öffnen', OPEN], ['Google Drive abschalten', HOW], ['wo ist meine Datei', HOW]],
    ja: [['クラウドに保存', SAVE], ['Google Drive', SAVE], ['Google Driveから開く', OPEN], ['Google Driveをオフにする', HOW], ['ファイルはどこ', HOW]],
    zh: [['保存到云端', SAVE], ['Google Drive', SAVE], ['从谷歌云盘打开', OPEN], ['关闭谷歌云盘', HOW], ['我的文件在哪里', HOW]],
  };
  it.each(Object.entries(WANTED))('are found with the small model too: %s', async (lang, texts) => {
    const other = lang === 'pt' || lang === 'en' ? null : OTHERS[lang as keyof typeof OTHERS];
    const known = other ? new AskWords(buildCatalog(MENUS, undefined, other, titlesIn(lang as keyof typeof OTHERS)), other.words) : words;
    const model = await AskModel.from(new Blob([readFileSync(`leve/src/models/ask-small${other ? `-${lang}` : ''}.bin`)]));
    for (const [text, id] of texts) {
      expect(known.search(text).found[0]?.id, text).toBe(id);
      expect(mix(text, known, known.search(text), model.guess(text)).found[0]?.id, text).toBe(id);
    }
  });
  it('said in other words, show the three, for the models take them as one', async () => {
    const model = await AskModel.from(new Blob([readFileSync('leve/src/models/ask-small.bin')]));
    for (const text of ['como paro de usar o google drive', 'is my music private in google drive', 'put this score on onedrive', 'keep my songs in my google account']) {
      const { kind, found } = mix(text, words, words.search(text), model.guess(text));
      expect(kind, text).toBe('unsure');
      expect(found.map((entry) => entry.id).sort(), text).toEqual([HOW, OPEN, SAVE].sort());
    }
  });
});

describe('the small model', async () => {
  const model = await AskModel.from(new Blob([readFileSync('leve/src/models/ask-small.bin')]));
  const ask = (text: string) => {
    const guess: Guess = model.guess(text);
    return mix(text, words, words.search(text), guess);
  };
  it.each([
    ['tá alto demais pra eu cantar', 'transpose'],
    ['cada músico com a sua folha', 'parts'],
    ['cada dó de uma cor pros alunos', 'pr-cor'],
    ['quero tocar mais devagar pra treinar', 'b-velocidade'],
    ['the piano is louder than the voice', 'toggle-mixer'],
  ])('understands "%s"', (text, id) => {
    const answer = ask(text);
    expect(answer.kind).toBe('sure');
    expect(answer.found[0].id).toBe(id);
  });
  it('answers every example the search itself gives', () => {
    const right = ['transpose', 'toggle-mixer', 'parts', 'pr-cor', 'fingering-text', 'time-delete'];
    for (const { examples } of [ASK_TEXTS.pt, ASK_TEXTS.en]) {
      expect(examples.length).toBe(right.length);
      examples.forEach((text, i) => expect(ask(text).found.map((entry) => entry.id), text).toContain(right[i]));
    }
  });
  it('answers the examples its button gives on a phone', () => {
    for (const list of [HINTS.pt!, HINTS.en!]) {
      expect(list.map((text) => ask(text.replace(/^(Ex\.:|E\.g\.) /, '')).found[0]?.id)).toEqual(['transpose', 'lyrics', 'time-delete']);
    }
  });
  it.each(['fermata', 'fermatta', 'onde fica a fermata', 'como faz a fermata', 'fermata na pausa', 'add a fermata here', 'pause sign over the note'])('the fermata is not an articulation: "%s"', (text) => {
    const [found] = ask(text).found;
    expect(found.id).toBe('p-fermata');
    expect(found.path.pt).toEqual(['Paletas', 'Adicionar paletas', 'Respirações e pausas', 'Fermata']);
  });
  it('says what the app does not do, and what is not about it', () => {
    expect(ask('faz uma música pra mim').kind).toBe('cannot');
    expect(ask('que horas são').kind).toBe('none');
    expect(ask('best phone to buy').kind).toBe('none');
  });
  it('is not a search of the internet: another subject finds no function, or only the nearest, said so', () => {
    for (const text of ['receita de bolo de chocolate', 'quem descobriu o brasil', 'previsão do tempo amanhã', 'who was beethoven', 'tell me a joke']) expect(ask(text).kind, text).toBe('none');
    expect(ask('história da bossa nova')).toMatchObject({ kind: 'unsure', weak: true });
    expect(ask('tá alto demais pra eu cantar').weak).toBeFalsy();
  });
  it('reads what musicians write in the forums (item L48c): a program\'s name, all in capitals, a sound from outside', () => {
    const real = (text: string) => ask(asAsked(text));
    expect(real('COMO OCULTAR PAUSAS NO MUSESCORE 4').found[0].id).toBe('k-ocultar');
    expect(real('MuseScore 3: how do I write triplets').found.map((entry) => entry.id)).toContain('triplet');
    for (const text of ['Where can I find a strings soundfont without vibrato', 'usar o Kontakt com o Melodraft', 'Guitar VST problem']) expect(real(text), text).toMatchObject({ kind: 'cannot', found: [{ id: 'x-vst' }] });
    // Not a promise: the app does not teach theory
    expect(real('learn music theory').kind).not.toBe('sure');
    // Click and Draw, that hang from the pencil on a phone (item L73)
    for (const text of ['modo clicar', 'click mode']) expect(real(text).found[0].id, text).toBe('note-input');
    for (const text of ['onde fica o Desenhar no celular', 'handwriting on my phone']) expect(real(text).found[0].id, text).toBe('b-desenhar');
  });
  it('leaves out only the names of programs', () => {
    expect(['MuseScore', 'transpor no Sibelius', 'how to add a tie in MuseScore 3?', 'grand finale', 'compasso 4/4 no MuseScore', 'D.C.', 'MIDI'].map(asAsked)).toEqual(['MuseScore', 'transpor', 'how to add a tie ?', 'grand finale', 'compasso 4/4', 'D.C.', 'MIDI']);
  });
  it('knows every function of the catalog', () => {
    const sums = (model as unknown as { meta: { kinds: string[] } }).meta.kinds;
    expect([...ids].filter((id) => !sums.includes(id) && !inItsPlace(id, sums))).toEqual([]);
  });
});

/** In each language with a file of its own: what the dictionary finds by itself, what the model understands (the examples of the
 *  panel first, in their order), and what is refused */
const IN_OTHERS = {
  es: {
    alone: [['digitación', 'fingering-text'], ['digitacion', 'fingering-text'], ['digitacoin', 'fingering-text'], ['calderón', 'p-fermata'], ['guardar como', 'file-save-as'], ['guardar', 'file-save'], ['compases por línea', 'measures-per-system'], ['quitar un compás', 'time-delete'], ['anacrusa', 'd-compasso']],
    fifth: ['quinta ascendente', 'Añadir', 'Intervalos', 'Quinta ascendente'],
    examples: ['está muy alto para mi voz', 'el piano suena más fuerte que la voz', 'cada músico con su hoja', 'cada do de un color para los alumnos', 'quiero marcar los dedos', 'borrar un compás'],
    song: 'hazme una canción',
    fermata: ['dónde está el calderón', 'fermata'],
    refused: ['qué hora es', 'receta de tortilla'],
    foreign: 'pentagramas sin notas',
  },
  fr: {
    alone: [['doigté', 'fingering-text'], ['doigte', 'fingering-text'], ['doitgé', 'fingering-text'], ['point d’orgue', 'p-fermata'], ['enregistrer sous', 'file-save-as'], ['enregistrer', 'file-save'], ['mesures par ligne', 'measures-per-system'], ['enlever une mesure', 'time-delete'], ['anacrouse', 'd-compasso'], ['œuvre en braille', 'toggle-braille-panel']],
    fifth: ['quinte au-dessus', 'Ajouter', 'Intervalles', 'Quinte au-dessus'],
    examples: ['c’est trop haut pour ma voix', 'le piano couvre la voix', 'chaque musicien avec sa feuille', 'chaque do d’une couleur pour les élèves', 'je veux noter les doigts', 'effacer une mesure'],
    song: 'fais-moi une chanson',
    fermata: ['où est le point d’orgue', 'fermata'],
    refused: ['quelle heure est-il', 'recette de crêpes'],
    foreign: 'portées sans notes',
  },
  de: {
    alone: [['Fingersatz', 'fingering-text'], ['fingersaetze', 'fingering-text'], ['Fingrsatz', 'fingering-text'], ['Fermate', 'p-fermata'], ['speichern unter', 'file-save-as'], ['speichern', 'file-save'], ['Takte pro Zeile', 'measures-per-system'], ['einen Takt löschen', 'time-delete'], ['Auftakt', 'd-compasso'], ['schließen', 'file-close'], ['schliessen', 'file-close']],
    fifth: ['quinte darüber', 'Hinzufügen', 'Intervalle', 'Quinte darüber'],
    examples: ['das ist zu hoch für meine Stimme', 'das Klavier übertönt den Gesang', 'jeder Musiker mit seinem Blatt', 'jedes C in einer Farbe für die Schüler', 'ich will die Finger eintragen', 'Takt löschen'],
    song: 'schreib mir ein Lied',
    fermata: ['wo ist die Fermate', 'fermata'],
    refused: ['wie spät ist es', 'Rezept für Pfannkuchen'],
    foreign: 'Zeilen ohne Noten',
  },
  ja: {
    alone: [['運指', 'fingering-text'], ['指番号を書きたい', 'fingering-text'], ['フェルマタ', 'p-fermata'], ['フェルマータ', 'p-fermata'], ['名前を付けて保存', 'file-save-as'], ['保存', 'file-save'], ['1行の小節数', 'measures-per-system'], ['小節を削除したい', 'time-delete'], ['弱起', 'd-compasso'], ['取り消したい', 'action://notation/undo'], ['４分音符', 'b-duracao'], ['ﾊﾟｰﾄ譜', 'parts']],
    fifth: ['5度上', '追加', '音程', '5度上'],
    examples: ['私の声には高すぎる', 'ピアノが歌より大きい', '奏者ごとに自分の楽譜', '生徒のためにドの音に色を付ける', '指番号を書きたい', '小節を消す'],
    song: '私のために曲を作って',
    fermata: ['フェルマータはどこ', 'fermata'],
    refused: ['今何時', 'パンケーキの作り方'],
    foreign: '音符のない譜表',
  },
  zh: {
    alone: [['指法', 'fingering-text'], ['我想写指法', 'fingering-text'], ['延音记号', 'p-fermata'], ['延长记号怎么放', 'p-fermata'], ['另存为', 'file-save-as'], ['保存', 'file-save'], ['每行小节数', 'measures-per-system'], ['怎么删除小节', 'time-delete'], ['弱起', 'd-compasso'], ['低音谱号', 'p-clave'], ['４分音符', 'b-duracao']],
    fifth: ['上方五度', '添加', '音程', '上方 五度'],
    examples: ['这个调对我来说太高了', '钢琴比人声还响', '每个乐手一份自己的谱子', '给学生把每个 do 涂上颜色', '我想标上手指', '删除小节'],
    song: '帮我写一首歌',
    fermata: ['延长记号在哪里', 'fermata'],
    refused: ['现在几点了', '煎饼怎么做'],
    foreign: '没有音符的谱表',
  },
};
describe.each(Object.entries(IN_OTHERS) as [keyof typeof IN_OTHERS, (typeof IN_OTHERS)['es']][])('in another language: %s', async (lang, its) => {
  const other = OTHERS[lang];
  const lost: string[] = [];
  const own = buildCatalog(MENUS, (id) => lost.push(id), other, titlesIn(lang));
  const known = new AskWords(own, other.words);
  const model = await AskModel.from(new Blob([readFileSync(`leve/src/models/ask-small-${lang}.bin`)]));
  const ask = (text: string) => mix(text, known, known.search(text), model.guess(text));

  it('has every function, name, place and explanation, in the same order, and the same items', () => {
    expect(lost).toEqual([]);
    expect(own.map((entry) => entry.id)).toEqual(catalog.map((entry) => entry.id));
    const rows = other.says.trim().split('\n');
    expect(rows.length).toBe(catalog.length);
    own.forEach((entry, i) => {
      expect(entry.what.own, entry.id).toBeTruthy();
      expect(entry.phrases.length, entry.id).toBeGreaterThan(1);
      expect(entry.path.own!.length, entry.id).toBe(entry.path.pt.length);
      expect({ name: entry.name.pt, path: entry.path.pt, menu: entry.menu, whole: entry.whole }).toEqual({ name: catalog[i].name.pt, path: catalog[i].path.pt, menu: catalog[i].menu, whole: catalog[i].whole });
      for (const text of [entry.name.own!, ...entry.path.own!]) expect(text, entry.id).not.toMatch(/&\w|\(&/);
      expect((entry.items ?? []).map((item) => item.name.pt)).toEqual((catalog[i].items ?? []).map((item) => item.name.pt));
      for (const item of entry.items ?? []) expect(item.name.own, `${entry.id}: ${item.name.en}`).toBeTruthy();
    });
  });
  it('has every text the search shows, and no phrase of it in the other languages', () => {
    expect(Object.keys(other.texts)).toEqual(Object.keys(ASK_TEXTS.en));
    expect(Object.keys(other.texts.themes).sort()).toEqual(Object.keys(THEMES).sort());
    expect(known.search(its.foreign).found[0]?.id).toBe('s-pautas-vazias');
    expect(words.search(its.foreign).found.map((e) => e.id)).not.toContain('s-pautas-vazias');
  });
  it('finds a function by the words alone, with and without accents, and with a typing mistake', () => {
    for (const [text, id] of its.alone) expect(known.search(text).found[0]?.id, text).toBe(id);
    expect(known.search('').kind).toBe('empty');
    expect(known.search('xyzw qqq').kind).toBe('none');
    const intervals = own.find((e) => e.id === 'g-intervalos')!;
    const [said, ...path] = its.fifth;
    expect(entryOfItem(intervals, known.itemSaid(intervals, said)!)).toMatchObject({ whole: true, path: { own: path } });
  });
  it.each([
    ...its.examples.map((text, i) => [text, ['transpose', 'toggle-mixer', 'parts', 'pr-cor', 'fingering-text', 'time-delete'][i]]),
    // (what it says on the first visits, without its "E.g.")
    ...HINTS[lang].map((hint, i) => [hint.replace(/^(Ej\.: |Ex\. : |Z\. B\. |例: |例如：)/, ''), ['transpose', 'lyrics', 'time-delete'][i]]),
    ...its.fermata.map((text) => [text, 'p-fermata']),
  ])('understands "%s"', (text, id) => {
    expect(ask(text).found[0]?.id).toBe(id);
  });
  it('says that it only finds what is in Melodraft', () => {
    const { title, begin, beginHint, unknown, nearHint, modelReadyMore, unknownHint } = other.texts;
    for (const said of [title, begin, beginHint, unknown, nearHint, modelReadyMore, unknownHint('x')]) expect(said).toContain('Melodraft');
    expect(askTitle(lang)).toBe(title);
  });
  it('gives those examples itself', () => {
    expect(other.texts.examples).toEqual(its.examples);
  });
  it('says what the app does not do, and what is not about it', () => {
    expect(ask(its.song).kind).toBe('cannot');
    for (const text of its.refused) expect(ask(text).kind, text).toBe('none');
  });
  it('its model knows every function of the catalog', () => {
    const { kinds } = (model as unknown as { meta: { kinds: string[] } }).meta;
    expect([...ids].filter((id) => !kinds.includes(id) && !inItsPlace(id, kinds))).toEqual([]);
  });
});

describe('what the search can open', () => {
  it('names commands, panels and palettes the app has', () => {
    const main = readFileSync('leve/src/main.ts', 'utf8');
    const palettes = readFileSync('leve/src/palettes.ts', 'utf8');
    for (const entry of catalog.filter((e) => !e.whole && !e.cannot)) {
      const place = placeOf(entry.id, entry.path.pt);
      if (place && 'command' in place) expect(main.includes(`'${place.command}'`) || main.includes(`  ${place.command}: {`), place.command).toBe(true);
      if (place && 'panel' in place && place.panel === 'palettes' && entry.id !== 'p-adicionar') expect(palettes, entry.id).toContain(`['${paletteOf(entry.path.en)}', `);
    }
  });
});

describe('the AI downloaded ahead (askAhead.ts)', () => {
  it('only where 17 MB cost the person nothing', () => {
    expect(mayComeAhead({ effectiveType: '4g' }, false)).toBe(true);
    expect(mayComeAhead(undefined, false)).toBe(true); // Firefox and Safari on a computer
    expect(mayComeAhead({ effectiveType: '4g', type: 'wifi' }, true)).toBe(true);
    expect(mayComeAhead({ effectiveType: '4g', type: 'cellular' }, true)).toBe(false);
    expect(mayComeAhead(undefined, true)).toBe(false); // an iPhone does not say
    expect(mayComeAhead({ effectiveType: '3g', type: 'wifi' }, true)).toBe(false);
    expect(mayComeAhead({ effectiveType: '4g', saveData: true }, false)).toBe(false);
  });
});
