---
name: Melodraft
description: A full score editor in a browser tab, presented as a two-ink LP jacket with the real app on its inner sleeve.
colors:
  jacket: "#1f3e9e"
  jacket-ink: "#19338a"
  jacket-deep: "#142a70"
  ink: "#0d1120"
  ink-soft: "#3c4256"
  paper: "#eeeae0"
  card: "#f7f5ee"
  on-jacket: "#ffffff"
  on-jacket-soft: "#d2dbf4"
  sticker: "#ff7a33"
  sticker-rim: "#ec6420"
  voice-1: "#0065bf"
  voice-2: "#007f00"
  voice-3: "#c53f00"
  voice-4: "#c31989"
  score-ink: "#000000"
typography:
  wordmark:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "calc(360 * var(--u))"
    fontWeight: 900
    lineHeight: 0.78
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 62"
  display:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "clamp(60px, 9vw, 132px)"
    fontWeight: 900
    lineHeight: 0.84
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 62"
  headline:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "clamp(36px, 3.6vw, 52px)"
    fontWeight: 900
    lineHeight: 1
    fontVariation: "'wdth' 62"
  tagline:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "calc(38 * var(--u))"
    fontWeight: 700
    lineHeight: 1.05
    fontVariation: "'wdth' 78"
  title:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "clamp(21px, 1.75vw, 25px)"
    fontWeight: 800
    lineHeight: 1.15
    fontVariation: "'wdth' 78"
  lead:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "clamp(20px, 1.9vw, 26px)"
    fontWeight: 700
    lineHeight: 1.2
    fontVariation: "'wdth' 84"
  body:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
  body-ja:
    fontFamily: "'Archivo Variable', 'Archivo', 'Hiragino Sans', 'Noto Sans JP', 'Noto Sans CJK JP', 'Hiragino Kaku Gothic ProN', 'Melodraft Yu Gothic', 'Yu Gothic', YuGothic, Meiryo, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
  body-zh:
    fontFamily: "'Archivo Variable', 'Archivo', 'PingFang SC', 'Noto Sans SC', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei', sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
  fine:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
    fontVariation: "'wdth' 110"
  label-spaced:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "13px"
    fontWeight: 800
    letterSpacing: "0.22em"
  label-catalog:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "11px"
    fontWeight: 700
    letterSpacing: "0.12em"
    fontVariation: "'wdth' 120"
  sticker-verb:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "calc(var(--d) * 0.273)"
    fontWeight: 900
    lineHeight: 0.86
    fontVariation: "'wdth' 62"
  side-letter:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "clamp(150px, 19vw, 300px)"
    fontWeight: 900
    lineHeight: 0.8
    fontVariation: "'wdth' 62"
  obi:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "clamp(22px, 2.6vw, 38px)"
    fontWeight: 900
    lineHeight: 1
    fontVariation: "'wdth' 62"
  app-list:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.3
  app-name:
    fontFamily: "'Archivo Variable', 'Archivo', 'Arial Narrow', sans-serif"
    fontSize: "16px"
    fontWeight: 800
    lineHeight: 1.2
    fontVariation: "'wdth' 84"
rounded:
  none: "0"
  record: "6px"
  pill: "999px"
  disc: "50%"
spacing:
  unit: "calc(min(100vw, 160svh) / 1440)"
  unit-narrow: "calc(min(100vw, 46.21svh) / 390)"
  gutter: "clamp(12px, 4vw, 56px)"
  card-pad: "clamp(36px, 5.5vw, 80px) clamp(20px, 5vw, 80px)"
  section: "clamp(56px, 7vw, 96px)"
  sleeve-pad: "clamp(24px, 3.4vw, 52px) clamp(18px, 3.4vw, 52px) clamp(28px, 3.4vw, 52px)"
  sleeve-gap: "clamp(24px, 3vw, 40px)"
  spine: "clamp(44px, 4.4vw, 64px)"
  rule-row: "16px 0 18px"
components:
  sticker:
    backgroundColor: "{colors.sticker}"
    textColor: "{colors.ink}"
    rounded: "{rounded.disc}"
    size: "calc(220 * var(--u))"
  sticker-narrow:
    backgroundColor: "{colors.sticker}"
    textColor: "{colors.ink}"
    rounded: "{rounded.disc}"
    size: "calc(156 * var(--m))"
  stamp:
    backgroundColor: "{colors.sticker}"
    textColor: "{colors.ink}"
    rounded: "{rounded.disc}"
    size: "clamp(150px, 15vw, 210px)"
  cover:
    backgroundColor: "{colors.jacket}"
    textColor: "{colors.on-jacket}"
    rounded: "{rounded.none}"
    width: "59vw"
  jacket-back:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "{spacing.card-pad}"
  obi:
    backgroundColor: "{colors.sticker}"
    textColor: "{colors.ink}"
    typography: "{typography.obi}"
    rounded: "{rounded.none}"
  vinyl:
    backgroundColor: "{colors.ink}"
    rounded: "{rounded.disc}"
    size: "clamp(220px, 30vw, 440px)"
  side-sleeve:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "{spacing.sleeve-pad}"
  question:
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    padding: "{spacing.rule-row}"
  question-hover:
    textColor: "{colors.jacket}"
  spine:
    backgroundColor: "{colors.jacket}"
    textColor: "{colors.on-jacket}"
    typography: "{typography.label-spaced}"
    width: "{spacing.spine}"
  supporter:
    backgroundColor: "{colors.jacket}"
    textColor: "{colors.on-jacket}"
    rounded: "{rounded.none}"
    padding: "clamp(32px, 4.4vw, 64px) clamp(24px, 4.4vw, 64px)"
  convert-insert:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "clamp(36px, 5vw, 72px) clamp(20px, 4.6vw, 72px)"
  support-insert:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "clamp(36px, 5vw, 72px) clamp(20px, 4.6vw, 72px)"
  pix-slip:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "24px"
  pix-copy:
    backgroundColor: "{colors.ink}"
    textColor: "#ffffff"
    rounded: "{rounded.none}"
    padding: "8px 16px"
    height: "48px"
  pix-copy-hover:
    backgroundColor: "{colors.jacket-deep}"
  convert-grip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 16px 0 12px"
    height: "44px"
  catalog-block:
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "9px 14px"
  record:
    backgroundColor: "#f5f5f5"
    rounded: "{rounded.record}"
    width: "calc(800 * var(--u))"
  record-toggle:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
    height: "40px"
  record-toggle-hover:
    backgroundColor: "{colors.jacket-deep}"
  menu-slip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "8px 0"
  menu-slip-item-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  footer:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    padding: "clamp(40px, 6vw, 72px) clamp(16px, 4vw, 56px) clamp(32px, 4vw, 48px)"
  consent-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "20px 20px 18px"
    width: "min(392px, calc(100vw - 24px))"
  consent-choice:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
    height: "48px"
  consent-choice-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
---

# Design System: Melodraft

## Overview

**Creative North Star: "A capa do disco"**

The site is an LP jacket printed in two inks, 1950s and 1960s style, and the real app comes out of it on the inner sleeve. Everything is built from the physical parts of a record: the cobalt card of the front cover, the black ink and the darker cobalt engraving printed on it, the cream paper of the inner sleeve, the card stock of the back cover, the catalogue band, the spine, the thumb notch, the track list, the paper sleeves of its sides, the liner notes, the vinyl, a paper obi, and one round tangerine sticker. There is no neutral page around the jacket. The layout follows how a jacket is made (opening edge, spine, back), not a page grid.

The density is that of a sleeve: a few very large condensed words, a few small widely spaced labels, and ruled lists in between. One type family does all the work by changing width. The only image is the product itself (a real capture and a real video of the app, and a real engraving from the app printed huge in jacket-ink on the cover); the vinyl behind the back cover is drawn, a part of the record and not a picture. One other picture is allowed, a supporter's own logo, on the label of the record in their gatefold. Motion is a card sliding over paper: weight, friction, settling, never a bounce. Only the obi runs at a constant speed, and the parts tied to the scroll move exactly as far as it does.

The direction refuses the category's habit: centred headline, two buttons, a screenshot in a browser frame, a row of equal cards. It must not look like a generic startup, like a copy of MuseScore, like a school or children's site, or like an old free-software site.

**Key Characteristics:**
- Two inks on cobalt card (black and jacket-ink), cream paper underneath, one tangerine sticker as the only action; the only other printed tangerine is the obi, the playback cursor and the notehead of the mark, and none of them is a control.
- One variable grotesque (Archivo): black and condensed for display, wide and spaced for labels; even the legal text is set in it.
- Geometry drawn in design pixels of a 1440 x 900 drawing (390 wide on narrow screens) and scaled, so the first screen holds its composition at any size.
- Proof is the real app only: capture, video, engraving. No testimonials, numbers or comparisons.
- Square corners on every printed part; the only rounding is the record (the app's windows), the round sticker, the vinyl, and the pill clip controls.

## Colors

A two-ink print palette, "Cobalt and tangerine" (the user's choice of 2026-11-17, which replaced the first teal and yellow; only the colours changed): flat cobalt card, black ink, a darker cobalt for printed engraving, two light stocks, and one tangerine, the color of the action and of three named parts that are not controls (the obi, the playback cursor and the notehead of the mark). The token names say what each colour is for (jacket, sticker), not its hue. The light version's app took it on 2026-11-19 (its icon and manifest too); the prototype's icon file keeps its teal; the marks drawn in the landing (the jacket icon, the header icon, the favicon) print in the jacket's cobalt.

### Primary
- **Jacket Cobalt** (jacket): the front cover card, the supporters' gatefolds, the spines of the back cover and the inserts, the scrollbar thumb, `accent-color`, `theme-color`, the icon marks, and the second ink on cream (display headings such as the liner-notes heading, side titles, the outlined side letters, track numbers, leads, links, the plus and the hovered title of a question, the liner notes before their ink comes up). Also the vinyl's label.
- **Engraving Cobalt** (jacket-ink): only the real app engraving printed under everything on the cover. It is a printed ink, never a fill or a text color.
- **Deep Cobalt** (jacket-deep): the hover state of the ink buttons, the play control on the record and the support slip's ("Copiar código Pix", "Support on Ko-fi"). Nothing else.

### Secondary
- **Sticker Tangerine** (sticker): the sticker and the stamp (the one action, "Open Melodraft"), the skip link, text selection, and focus rings drawn on cobalt or ink (never on paper, where it is 2.16:1); and three parts that are not controls: the obi's paper, the playback cursor line under a track, and the notehead of the mark. **Sticker Rim** (sticker-rim) is only the inset rim of the sticker.

### Neutral
- **Print Black** (ink): the cover wordmark, all text on cream, every rule (6px under headers, 2px above lists, 1px between rows), the catalogue box, the footer field, the vinyl, the words on the obi, default focus ring.
- **Faded Black** (ink-soft): secondary text: the "Phones: tested on an iPhone." half of the compatibility notice, track details, catalogue labels, small print.
- **Sleeve Paper** (paper): the inner sleeve and the whole page ground, the sleeves of the sides on the back cover, the vinyl's spindle hole, the menu slip, text on the footer and on the dark play control. Pinned by the direction contract as the inner-sleeve paper; it is deliberately cream, not white.
- **Card Stock** (card): the back of the jacket, the insert pages, the cookie banner.
- **On Jacket** (on-jacket): text printed white on the cobalt card (cover name, catalogue band, tagline, compact menu, spines) and on the vinyl's cobalt label, 9.4:1.
- **On Jacket Soft** (on-jacket-soft): the origin and licence note at the foot of the cover, and on a supporter's gatefold their project's name and the 1px rules between their links, 6.8:1.

Measured pairs: white on cobalt 9.4:1; cobalt on paper 7.8:1 and on card 8.6:1; ink on paper 15.6:1; faded black on paper 8.3:1; ink on tangerine 7.2:1 (sticker, stamp, obi, skip link, selection); tangerine on the ink footer 7.2:1; tangerine focus ring on cobalt 3.6:1. Every focus ring reaches 3:1 against what it is drawn on all the way round, in at least one of its tones (`scripts/check-focus.mjs`): where an ink ring would cross cobalt (2.0:1) it has a band of paper beside it (the sticker, the stamp on a guide's plate), or tangerine outside it (the notch).

### Named Rules
**The One Sticker Rule.** Tangerine is the action. It appears as the round sticker on the front, the same sticker stamped across the foot of the back cover and of each insert (and, on a guide page, across an edge of its plate), and as browser feedback (selection, focus on dark grounds, skip link): never a focus ring on paper, where it is 2.16:1. Beyond that it belongs to three named parts, none of them a control: the obi (a printed paper band, decoration only), the playback cursor (the line that runs under a track) and the notehead the pen writes in the mark (the user's choice of icon, 2026-12-17). Never a second tangerine button, badge or highlight. One stamp says another verb (the user's choice of 2026-12-21, task L63): the stamp of the Convert file insert reads "Convert / a file", with "free · no account" under it. It is the same action as every other sticker, opening the app, and it lands on the app's Home, where the Convert file band is; no sticker opens anything but the app, and every other one keeps "Open". The two guides about the Converter (task L69) carry that same stamp, for the same reason.

**The Two Inks Rule.** On the cobalt card only black (ink), white (on-jacket) and the engraving (jacket-ink) print. On cream only black, faded black and cobalt print. No gradients, no tints, no third hue. Three named exceptions, each real light or real ink on one real object, and none a licence for another surface: the sheen on the home page's sticker and stamp (none at rest), the holographic ring on the vinyl, the ink coming up in the home page's liner notes, and, on the Convert file insert's plate, the drawn phone photo and scan of a printed page (warm paper under uneven light, a scanner's grey; the caption says it is a drawing). That last one is the only gradient text the user approved: it ends in solid ink, and gradient text stays refused everywhere else. A supporter's logo keeps its own colours (La Folia's gold and black): it is their mark, reproduced, not an ink of ours, and nothing around it takes a colour from it. And on the live plates of the guides (task L69), the app's own selection blue (`#0065bf`) marks a bar or the place of the next note, because it is what the app shows there; it never leaves the plate.

**The Pinned Inks Rule.** The cover wordmark is ink on cobalt at 2.0:1, by the palette the user chose (with teal it was 2.99:1); it is `aria-hidden` and the accessible title is the `h1` tagline in white. Any wordmark-sized ink on cobalt must stay decorative and duplicated in real text.

## Typography

**Display Font:** Archivo Variable (self-hosted from `@fontsource-variable/archivo`, width axis, Latin preloaded), with Archivo and Arial Narrow
**Body Font:** the same family
**Label Font:** the same family, widened

**Character:** one grotesque that changes width instead of changing family: crushed to 62% width at weight 900 for anything shouted, opened to 106 to 120% width for anything read small or spaced.

### Hierarchy
- **Wordmark** (900, 360 design px, 0.78, width 62%, -0.02em): "Melo / draft" on the cover only, in ink, `aria-hidden`; under the pointer its letters widen to 84%.
- **Display** (900, clamp(60px, 9vw, 132px), 0.84, width 62%, uppercase): the back cover's heading; the same cut sets the liner-notes heading (52 to 96px, cobalt), the close (52 to 112px), insert headings (48 to 96px), entry headings (30 to 44px, cobalt), the cookie heading (30px). A capital's accent stands 0.89em above its line, so in Portuguese, Spanish, French and German the insert and entry headings take a line height of 0.96 instead of 0.86 and 0.92: it clears the letter above.
- **Headline** (900, clamp(36px, 3.6vw, 52px), 1, width 62%, uppercase): "Side A", "Side B" and "Side C" with the side title in cobalt.
- **Side letter** (900, clamp(150px, 19vw, 300px), 0.8, width 62%; clamp(84px, 22vw, 150px) at 860px and below): the huge A, B or C on each side's sleeve, a 2px cobalt outline with no fill, `aria-hidden`.
- **Obi** (900, clamp(22px, 2.6vw, 38px), 1, width 62%, uppercase): the words on the paper band, ink on tangerine.
- **Tagline** (700, 38 design px, 1.05, width 78%): the `h1` on the cover in white, one sentence set in 560 design px with `text-wrap: balance`: "A full score editor, in a browser tab." takes one line at 1440, a longer translation (and every phone) two or three balanced ones; also the compatibility notice (800, 34 design px, width 80%).
- **Title** (800, clamp(21px, 1.75vw, 25px), 1.15, width 78%): each track and each question of Side C.
- **Lead** (700, clamp(20px, 1.9vw, 26px), 1.2, width 84%, cobalt): the intro under a display heading, max 30 to 34ch.
- **Body** (400, 17px, 1.5): running text, liner notes in two columns of at least 15em (one column where two do not fit; 41 to 50 characters a line at 1280 to 1920), paragraphs running on between columns (orphans and widows 2), entries at 18px/1.55, max 58 to 72ch; track details 15.5px at width 106%, the answers of Side C 16.5px/1.5 at width 106%, max 60ch, both faded black.
- **Fine** (400, 13px, 1.5, width 110%): trademark and rights lines, faded black.
- **Label, spaced** (800, 13px, 0.22em, uppercase): spines, the cover name (0.2em), the compact menu (0.16em), the catalogue band (600, width 112%, 0.16em).
- **Label, catalogue** (700, 11px, width 120%, 0.12em, uppercase): catalogue terms and the menu's language group; their values are 900 at width 70%.

### Japanese and Chinese
Archivo has no CJK. Latin stays in Archivo; the rest falls to the visitor's own system gothic, nothing loaded from elsewhere: Japanese Hiragino Sans, Noto Sans JP / CJK JP, Hiragino Kaku Gothic ProN, Yu Gothic, Meiryo; Chinese PingFang SC, Noto Sans SC / CJK SC, Source Han Sans SC, Microsoft YaHei. Faces with a black weight come first; on Windows Japanese stops at Yu Gothic Bold, so the display lines render lighter there than on macOS or Linux. On Windows the running text (weights up to 500) takes Yu Gothic Medium, not the thin Regular, through a local-only `@font-face` family ("Melodraft Yu Gothic": Medium for 1 to 500, Bold for 600 to 1000); the 404 detail lines, the jacket's origin note, the footer's notices, the reading text of the inserts (`.entry__body`) and the running text of the back cover (track details, the answers of Side C, the liner notes in their two columns, the small print, the close) also break by phrase (the origin note with `palt`, which wins back the line the phrase breaks would cost it on a low phone); the two liner-note columns still end level (measured at 1440 and 1366). "GPL-3.0", "MuseScore Studio 4.7.6", "MuseScore Limited", "Muse Group", the hyphenated "sign-up" and "código-fonte" and the file name "THIRD-PARTY-NOTICES.txt" never break across a line on any page (`NoBreak.astro`, `unbreakableParts`, global `.nowrap`); the second sentence of the back cover's last line ("Phones: tested on an iPhone.") is one unit too, so on a phone the line breaks between its two sentences; and a download size never parts from its unit or from the word for "about" (no-break spaces in the text, every language: "about 5 MB", "約 11 MB"). In Japanese a Latin word or a number stays on the line of the particle after it (a no-break space in `ja.ts`: "Melodraft も", "Muse Group とは", "Safari では"; a word joiner between "）" and "は"), and the text that breaks by phrase also takes `overflow-wrap: break-word`, so a joined run wider than its column ("THIRD-PARTY-NOTICES.txt）は、" at 320 px) breaks rather than running out. On a phone up to 380px wide the Japanese answers of Side C take the width under their number too, so "MuseScore Studio 4.7.6 の" fits its line. A full-width stop (。！？) carries its own space: where the markup joins two sentences (the back cover’s last line), no space follows it. The download note takes `text-wrap: pretty`, and in Chinese, which Chrome's "pretty" does not reach, its last sentence breaks only at punctuation (`keep-all` on `.compat__last`), so "打开。" never sits alone on the last line. Display lines, the sticker and the stamp take `font-feature-settings: 'palt'`; Japanese display lines break with `word-break: auto-phrase`, Chinese cover line with `keep-all`. Display sizes come down for CJK (for example the back heading to clamp(44px, 6vw, 88px) at line-height 1) because each glyph is a full em.

### French
A no-break space before : ; ? ! and » and after « on every page (`fr.ts`), never a plain one, so the mark never starts a line ("ni offre payante :" at 352 px).

### Long Words
A heading never breaks inside a word without a hyphen. A word wider than its column carries a soft hyphen at its joint ("Notensatz-programm", "Platten-text", "Confiden-tialité"); a short piece after a real hyphen is held by a word joiner (".mscz-Datei", "est-elle"). `check-nobreak.mjs` finds the breaks inside a word.

### Named Rules
**The Width Axis Rule.** Hierarchy is made with width and weight of the one family, never with a second typeface. Shouting is 900 at 62%; reading small is 400 to 700 at 104 to 120%.

**The Latin Tracking Rule.** Spaced capitals are a Latin habit. Wherever a label carries Japanese or Chinese, its letter-spacing goes to 0 (0.02em on the compact menu).

## Layout

The first screen is a stage drawn at 1440 x 900 and scaled by one design pixel, `--u` = min(100vw, 160svh) / 1440; on narrow or portrait screens (max-aspect-ratio 1/1 or max-width 760px) it is drawn at 390 wide with `--m` = min(100vw, 46.21svh) / 390. Every position and size on the stage is a multiple of one of these, with floors in rem on the cover line (1.25rem), the origin note (0.6875rem), the compatibility notice (1.125rem and 0.75rem), so zooming in never makes them smaller. The words on the first screen are never cut: the jacket's words block grows with its text (a longer translation, the rem floors, a reader's own WCAG 1.4.12 spacing), upward from its foot on a wide screen (over the decorative wordmark), and on a narrow one the script measures it (`--words-room`) and the jacket grows downward by what keeps the origin note 46 design px above its foot, the app and the notice moving down with its foot (on a tablet held upright the app's larger slice gives up that height first, down to 70); on a low phone held upright (under 700px, where the drawing is narrower than the screen) the words take up to 72px of the spare width. The compatibility notice is measured too (`--compat-room`; with reduced motion on a narrow screen its two short lines as well, `--plays-room`, and the app under them moves down when a translation takes a third): on a wide screen, where it would pass the foot of the screen at rest or pulled out, it rises into the paper under the app and the app gives up height to stay clear of it; only if even that is not enough (very large text spacing) does the stage grow past the screen instead of cutting it. A short screen (landscape up to 500px tall, or up to 760 x 600, or 320px wide or less: a phone on its side, a laptop zoomed to 200%) gets the **still** layout: the 390 drawing sized by the width (`--m` = min(100vw, 390px) / 390), laid out in the page's flow (a one-column grid), the jacket growing until its words fit, the app already out under it and the clip waiting for a press, as in reduced motion; from 620px wide the words sit beside the wordmark. On its side and short (landscape up to 500px tall, from 620px wide: a phone held sideways, a laptop at 200%) the sticker is on the first screen too: the band is no taller than 100svh less half the sticker less 10px, the sticker crosses its foot at the right, the words sit on the foot (46 design px above it, clear of the notch) and clear of the sticker's column, and the wordmark gives way to them, sized by the band's height and by the width left beside 280px of words; words that still do not fit make the band taller rather than cut, and then the sticker stays where it is drawn, on the first screen, wholly on the band. The phone notice's two short lines ("Plays on desktop, tablet and phone. / Phones: tested on an iPhone.", 20 design px) sit on the first screen too, in the strip of paper under the band, left of the sticker's column; the download note stays under the app. The sticker's small line breaks only at its dot.

Wide: the jacket is the left 59vw, full height, with the thumb notch on its right edge at 43%; the record (800 x 520) sits half under it; the sticker (220) crosses the opening edge low on the cover; the menu is printed top right on the sleeve, in the paper beside the jacket (a size container from 24 design px past the jacket's edge to the right margin; the gaps between its links are 6.5cqi, 18 to 34px), and where that paper is too narrow for the full menu in the page's language (an iPad on its side, a small laptop, a Chromebook zoomed in) it becomes the compact "Menu" on the paper, centred on the jacket's top band, so it never prints over the cobalt; the compatibility notice is placed from the jacket's edge so a wider screen cannot cover it. Pulled out, the stage (the record, the clip's controls and the notice, on their shared left edge) lies 100 design px past the jacket's edge; on a window wider than the drawing, or one whose height holds the record back (1366 x 657, 1920 x 1080), it moves right until the paper on its two sides is even, and where the drawing already fills the paper (1440 x 900, 1024 x 768) nothing moves. The section is 170svh tall with a sticky 100svh stage, so scrolling drives the pull.

Narrow: the jacket is on top (600 design px tall, full width) with the notch on its bottom edge at 34%, the menu folds into a compact "Menu" in the cover's top band, the record slides down from under the jacket, and the sticker (156) crosses the jacket's foot on the right. The record (as wide as the screen less two margins, capped at 412 design px) and the notice under it keep the jacket's own left margin (16 design px), so the first screen has one left edge; 70 design px of the record show under the jacket on a phone, and 35% of its height on a tablet held upright (portrait, 700px wide or more), with the whole notice still on the first screen; there the origin note in Japanese and German, the two that run a line longer, takes 236 design px of the words' width instead of making the jacket taller and the app's slice smaller. Pulled out, the jacket rises by 300 design px plus the row the clip's controls take under the record, so the notice lands under the controls. On a tablet held upright the pulled-out record comes up to 12 design px under the jacket's foot and widens as it comes, from the 412 cap to both margins (as far as leaves the notice whole on the screen); the sticker rides up 68 design px more than the foot, so it still crosses the foot (by 10 design px, into the paper between foot and app) without covering the app's top bar; the record's width moves, not a scale, so the app's picture stays sharp. At rest nothing changes. On a narrow screen, focus that enters the pulled-out jacket (Shift+Tab from the notch reaches its Menu) brings it home, as a press on it does, so the focus is never above the screen.

Right after the stage come the people who use and approve of it, on the sleeve's paper: a display heading and one gatefold per supporter, as wide as the back card (max 1328px). Below them lies the Convert file insert (as wide, with its stamp half over its foot), the support insert under it, then the obi crosses the page from edge to edge, and under it the page is the back of the jacket: a card (max 1328px; inserts 1180px) on the paper, the vinyl half out behind its top right, with a cobalt spine column (44 to 64px) on the left, a header of display heading plus lead beside a boxed catalogue, three sides one under the other (clamp(24px, 3vw, 40px) apart), each a sleeve of paper with the tracks of A and B in two columns of at least 22em (one where two do not fit), liner notes in a 4fr / 8fr split, and the stamp half over the card's bottom edge. Page gutter clamp(12px, 4vw, 56px). From 861px wide and 760px tall, where motion is allowed and Side A and Side B both fit the screen below the place they stop at (`scripts/sides.ts` measures them, in every language), the sides stack as the page scrolls: each stops near the top of the screen (20px, 42px, 64px) and the next slides over it, like records filed in a crate; elsewhere (a tablet on its side, where the two columns fold into one) they follow each other straight, in the flow, because a stopped side taller than the screen would be covered before its last tracks showed. At 860px the header and notes stack and the side letters come down in size, the side headings keeping clear of them; at 560px the spine turns horizontal across the top of the card and drops its middle line.

**The Jacket Construction Rule.** Composition follows the parts of the jacket (opening edge, spine, back, insert), not a 12-column page grid. There is no neutral page area: the ground is always the sleeve's paper.

## Elevation & Depth

Depth is physical layering of card on paper, conveyed by soft, wide shadows in the ink's hue. Nothing is lifted for decoration; each shadow belongs to a real object lying on another.

### Shadow Vocabulary
- **Jacket on sleeve** (`filter: drop-shadow(calc(16 * var(--u)) 0 calc(24 * var(--u)) rgb(0 0 0 / 0.42))`; narrow: `0 calc(14 * var(--m)) calc(20 * var(--m))`): the cover's shadow falls onto the sleeve and into the notch.
- **Record** (`0 calc(18 * var(--u)) calc(40 * var(--u)) rgb(13 17 32 / 0.22), 0 2px 4px rgb(13 17 32 / 0.12)`): the app capture lying on the paper; stronger (0.34) when it lies on the jacket in reduced motion.
- **Back card / insert / supporter's gatefold** (`0 24px 48px rgb(13 17 32 / 0.18), 0 2px 6px rgb(13 17 32 / 0.12)`).
- **Side sleeve** (`0 -1px 0 rgb(13 17 32 / 0.08), 0 -16px 36px -22px rgb(13 17 32 / 0.4)`): cast upward, onto the sleeve it slides over.
- **Die-cut** (`inset 0 10px 18px rgb(0 0 0 / 0.6)` on the record in a supporter's gatefold, the card's edge over it) and **fold** (`inset 22px 0 22px -22px rgb(13 17 32 / 0.55)` beside a 1px ink line at 50%; turned to the top edge at 860px and below).
- **Obi** (`0 10px 24px rgb(13 17 32 / 0.18)`) and **vinyl** (`0 18px 40px rgb(13 17 32 / 0.35)`).
- **Sticker** (`0 calc(var(--d) * 0.027) calc(var(--d) * 0.064) rgb(0 0 0 / 0.3)` plus an inset rim in sticker-rim): deepens on hover.
- **Slip** (`0 14px 28px rgb(13 17 32 / 0.22)`) and **cookie card** (`0 18px 40px rgb(13 17 32 / 0.24), 0 2px 6px rgb(13 17 32 / 0.14)`).

### Named Rules
**The Card On Paper Rule.** Shadows are soft and offset only as a lit object would cast them. No hard offset shadows, no glows, no glass. The light on the sticker and on the vinyl stays on their own surface; it never spills around them.

## Shapes

Printed parts are square: cover, back card, inserts, the sides' sleeves, the obi, catalogue box, rules, menu slip, cookie card and its buttons all have 0 radius. The thumb notch is a half-disc cut from the cover's opening edge with a radial mask (radius 50 design px; 34 narrow), and a half-disc of sleeve paper sits under the hole so the notch shows paper, not the app. The sticker and stamp are full discs tilted -9deg; the vinyl is a full disc with a round cobalt label and a spindle hole. The obi is tilted -2deg. Where the sides stack, A lies at -0.3deg and B at 0.35deg, and C, the one read longest, lies straight, because text on a turned card renders softer. The record carries the app window's own 6px rounding, and the play control is a pill. Rules are the main line work: 6px under headers and above notes, 2px above lists and around the catalogue, 1px between rows (on Sides A and B, set in two columns, each track has its own 1px rule above it and the list has none). The playback cursor is a 3px line on the row's rule.

## Components

### Sticker and Stamp (primary action)
The only call to action, a round tangerine sticker. Three lines stacked and centred: verb (900, width 62%, uppercase, 4em), name with an inline arrow (900, width 70%, 2em), note "free · no sign-up" (700, min 11px; at most 80% of the disc wide, breaking only at its dot, so a longer translation such as "kostenlos · ohne Anmeldung" takes two lines inside the disc). On a small cover sticker (under ~154px, where that floor makes the note relatively larger) the verb gives way by twice what the note gained, so a long verb (ÖFFNEN, OUVRIR) stays inside the circle. Sized by one variable `--d` with type at `--d * 0.0682`: 220 design px on the cover, 156 on narrow, clamp(150px, 15vw, 210px) as the stamp on the back and on the Convert file insert, clamp(132px, 12vw, 170px) on inserts. Tilted -9deg, crossing an edge (the cover's opening edge, the jacket's foot, the card's bottom edge). The words never leave the disc: where a reader's own text spacing (WCAG 1.4.12) or the small line's floor would push a line out, a script (`scripts/sticker-fit.ts`) brings the face's type down (`--fit`, in steps of 4%, to 0.72), and only if that is not enough lets the small line's phrases break at their spaces too (`data-loose`, down to 0.5); the disc keeps its size, and where everything fits nothing is written. Hover, only where the pointer hovers: rotate +4deg (stamp to -4deg), scale 1.04, deeper shadow, eased by `--ease-card` over 0.35 to 0.45s. On the home page the sticker and the stamp are also magnetic, with a mouse and motion allowed: within 0.95 of its width from the centre the disc is drawn toward the pointer (by up to 28% of the distance, `translate` only, so the link keeps its place in the page), and a white sheen (54% at most, gone by 46% of the gradient's radius) lights the paper where the pointer is; at rest the disc is flat tangerine. The stamps of the inserts stay still. Active: scale 0.98. Focus: 3px ink outline at 5px offset; on the cover sticker, which crosses the jacket's edge, a 5px band of paper fills the gap under the outline (`0 0 0 5px` before its shadows, also while hovered), so the ink always has paper beside it (15.6:1) and the band stands out on the cobalt (7.8:1). The stamps lie on the card, where the ink ring alone is enough.

### The Jacket (cover)
Flat cobalt card, 59vw wide (full width and 600 design px tall when narrow). Top band: the mark (white rounded square; the pen and the note: a fountain pen whose barrel is an eighth note's stem, in cobalt, writing a tangerine notehead, with the nib's slit and hole cut out: `landing/brand/melodraft-icon.svg`, drawn by `landing/src/components/Mark.astro`), "MELODRAFT" spaced, and the catalogue band "MLD 4.8.0 · FREE EDITION" at the right (the edition hides under 560px). Under everything, the app's real engraving huge in jacket-ink. Over it, the ink wordmark; with a mouse and motion allowed, each letter widens from 62% to 84% on the width axis by how near the pointer is (within 0.95em), from its left edge, pushing the rest of its line along by `translate`, while each letter's box stays locked at its resting width, so nothing shifts. At the foot, the tagline `h1` and the origin note as one flex block, so a longer translation pushes the note down. As the jacket slides aside, tagline, note and band fade (`1 - 3p`) and a vertical spine prints in (`3p - 2`), from 120 design px down to 20 above the sticker's top (on a screen shorter than the drawing, an iPad on its side, it would otherwise run under the sticker).

### The Inner Sleeve and the Record
The paper behind the jacket. The record is the real app in three windows of one score, at one scale: a computer's fills the 800 x 520, and a tablet's (236 wide, running off the foot) and a phone's (117) lie on it at the right, where the jacket never covers them at rest, each in a plain ink edge (7 and 4.5 design px, no brand) with the record's own soft shadow; those edges are the only thing drawn over the captures. It is an AVIF/WebP still crossfading (0.6s) to a looping video of the three playing the same four bars together once pulled out; at 600px wide and under, where three windows would be too small to read, the video is a second cut of the same take, a camera over the same arrangement that stops on each window's score, a bar on the computer's, a bar on the tablet's, two on the phone's, landing on the bar lines (with reduced motion the still arrangement plays there too) (the poster is not in the HTML: the script sets it when the clip starts loading, at the width chosen for the still); the video has the app's own sound of the same bars and always starts muted. Two pill controls side by side in the corner, sound on/off and play/pause (ink on paper, 40px, hover deep cobalt only where the pointer hovers, the default ink focus ring (they stand on paper, where tangerine would be 2.16:1), the label saying what the press will do and no `aria-pressed` beside it), appear only when out; for the keyboard they come right after the notch (Tab: notch, sound, play, sticker); a long translation on a phone wraps the pair onto two lines. On every screen the pair sits under the record, never over its score or the app's status bar; the script measures the row (`--controls-room`). On narrow screens it keeps to the record's right edge (36px and 13px type). On a wide screen the pair and the notice under it share one left edge, 30 design px apart. Pulled out, it is the notice's own edge or, where the pair ending at the record's right edge would start further left (a smaller window, a longer translation), the pair's, and the notice moves left to meet it (`--controls-width`, measured; each button as wide as its longer label, so a press never moves the edge). With no motion the sticker stays beside the notice, so the pair starts at the notice's edge and, where it is wider than the record's room right of that edge (1024 x 768 in German), takes two rows; the notice comes down as far as the 30 take, never past its floor. On a wide screen the pulled-out record grows by up to 12% and the notice drops under it and its controls (30 design px clear: the controls belong to the record, the notice is the next group), as far as 16 above the foot of the screen: the growth is what leaves that room (1.12 at 1440 x 900, less on a short laptop window, never below 1, the record's height giving way only past that); the record's screen (`.record__screen`) carries the rounding, the clip and the shadow, so the controls can sit outside it. The sound control never starts the clip. On narrow screens the image is cropped (scale 1.35 from bottom right) to the tablet's and the phone's staves while under the jacket, and shows whole once out. Under it, the compatibility notice: "Plays on desktop, tablet and phone." in ink, "Phones: tested on an iPhone." in faded black, and the download note.

### Thumb Notch
A transparent circular button over the notch, `cursor: grab`, labelled for screen readers, `aria-pressed` with a fixed label and `aria-controls` the record; mouse hover or press latches the pull. Focus: 3px tangerine outline inset over a 3px ink ring inside it (`box-shadow: inset 0 0 0 6px`): half the ring lies on cobalt, half on paper, and one of the two tones stands out on each (tangerine on cobalt 3.6:1, ink on paper 7:1 and up). Hidden in reduced motion.

### Catalogue Block
A 2px ink box of rows separated by 1px rules: term in the catalogue label style (faded black), value in 900 at width 70%, uppercase. Rows: number, edition, sign-up, licence.

### Spine
A cobalt column on the left edge of the back card and of each insert, white spaced capitals (13px, 800, 0.22em) set vertically, rotated 180deg with `text-orientation: sideways` so CJK lies on its side like Latin; each line centred across the column's width (`align-items: center`; the spans' inline padding is the room at the column's ends). Horizontal across the top under 560px.

### Used and Approved By
Who uses Melodraft and approves of it, right after the first screen so it is seen (`Supporters.astro`, the list in `src/supporters.ts`, the words in `home.supporters`; "supporter" is only the code's and this file's word for such a person, never the page's, and does not mean a sponsor). Heading in ink at the liner-notes size (52 to 96px), one line on a wide screen and two or three on a phone, where its line height opens from .84 to .98 so a tail or an accent clears the line beside it; in English it is completed by the names under it ("Used and approved by"). Each supporter is a gatefold of the jacket's cobalt card lying open on the paper, square, straight, two leaves (5fr / 7fr) with a fold between them. The left leaf is die-cut like a single's sleeve: a round hole (up to 440px; 380px stacked) shows an ink record with six faint grooves, and the supporter's own round logo is its label, at 84% of the hole, cut out along its edge and never redrawn or recoloured. The right leaf prints, in white, the name (900, width 62%, uppercase, clamp(56px, 6.9vw, 100px); clamp(56px, 11.5vw, 96px) stacked) with the project under it at the headline size in on-jacket-soft; two short lines in the lead style (who they are; that they use and recommend Melodraft); the text (17px/1.5, max 62ch); and the links, each a platform symbol (20px, in the text's white; a globe for their own site), the place's name (19px, 800, width 78%) and the address or handle, underlined, two to a line between 1px rules (one at 560px and below). Hover thickens the underline; focus is the tangerine ring. At 860px and below the gatefold opens downward, the record above the fold. No tangerine, no call to action, no empty place for a next supporter. The text says only what the person wrote about themselves and that they use and recommend Melodraft, which has to be true of each one; no quote is made up, and nothing speaks of sponsoring, donating or helping the project. Names are never translated.

### The Convert file insert
Task L63 (the user's choice of 2026-12-21, direction B, "In your hand"; `Convert.astro`, `scripts/convert.ts`, the words in `home.convert`). An insert of card stock between who uses it and the obi, built like the back card: a cobalt spine at the left ("Convert file" and "MLD 4.8.0 · Photo · PDF · Audio"; across the top at 560px and below, the first line only), then two columns (5fr / 7fr; one at 860px and below, in the order heading, plate, list, YouTube). Left: the display heading (56 to 86px, line height .9 so an accent clears the comma above it; 40 to 64px in Japanese and Chinese) and the cobalt lead (the heading's words that say it is AI, "with AI.", take the second ink, cobalt, and never break across a line; AI is said in words only, never with a sparkle, a glow or a third hue, and only of the converter; the same sentence is a cobalt link with a drawn down arrow, 700 at 1.1 of the note's size, at the head of the download note on the first screen, and in the link preview it takes that note's place at 25px 800: task L65), then the list D1 to D5 (a photo of a printed score, a PDF, a piano recording, another instrument or a voice, the sound of another tab), set like a track list: 2px ink rule, rows split by 1px rules, a cobalt "D1" column, title and faded detail, and a catalogue label "Beta" on the three audio rows (the app calls them a beta; under the words at 560px and below). Each row is a button with `aria-pressed`: the pressed one is cobalt and has the playback cursor under it (3px tangerine, drawn left to right in 0.7s), and it changes what lies left of the line. Right: the plate (3:2; 4:3 at 860px, 8:9 at 560px; 1px ink border, square), split by a 3px ink line: left of it what goes in, right of it the score on white, the app's own engraving (`convert-band.webp`, the four bars of the app's Home band, for piano; `convert-melody.webp`, its melody on one staff, for the instrument that is not a piano), drawn by the app's engine at 240 dpi (`scripts/proof/convert-band.mjs`). What goes in: the same engraving as a phone photo of a printed page (tilted, warm, soft), as a scanned PDF (straight, grey), or a recording's waveform in ink on card (piano: bursts that die away; another instrument: notes that swell and fade; a tab: the tab drawn as a browser draws it, with its speaker). Tags at the top corners: what goes in in a card box with a 2px ink border, "Score" in cobalt with white. The handle is an ink pill (44px, the two arrows and "Drag") with a paper rim and an ink ring, a `role="slider"` (0 to 100, its value said as "Photo 41%, score 59%"); its focus ring is ink, 7px out, over a band of paper. The line and the handle move by `translate` (container units), the two sides by `clip-path`: nothing reflows. The insert is far below the first screen, so its inside carries `content-visibility: auto` (with its own height as `contain-intrinsic-size`), its script rides in the home page's pointer-effects file, and nothing in it is measured before the first paint: the first screen's LCP and CLS stay as they were. Under the plate, the caption: "Drag the line." in ink, what the two sides show, and that it is a drawing made from the app's engraving. Under that, a 6px ink rule and "From a YouTube video? There is no link to paste." in cobalt display (30 to 40px) beside the two ways (a file you have; the tab's sound in Chrome or Edge on a computer), and the small print of what goes to the conversion service, which agrees with the privacy page and links to its section. The stamp ("Convert / a file", see the One Sticker Rule) hangs half over the insert's foot at the right.

Motion: the line moves as a card on paper does, a critically damped spring (stiffer while a hand holds it); a mouse or a pen takes it at once, anywhere on the plate; a finger takes it only once it moves sideways (`touch-action: pan-y`: up or down, the page scrolls), and a tap sends it there; the keyboard moves it with the arrows (2, 10 with Shift), Page Up and Down, Home and End. The first time the plate is in view the line passes once by itself (to 92%, to 9%, back to the middle, 3.4 s, smootherstep), and when a row changes what goes in it slides over to show it and comes back (1.35 s); never once the visitor has moved it. With reduced motion the line stands in the middle and goes at once where it is sent. Without the script the plate stands at the middle with the photo, and the handle is hidden.

### The Support Insert
Tasks L67 and L68 (mockups approved on 2026-12-24; `Support.astro`, `scripts/pix.ts`, words, code, QR and the Ko-fi address in `src/support.ts`). One insert in every language, with one of two ways to give and never both: a Pix on `/pt-br/`, because it needs a bank account in Brazil, and Ko-fi in the other six (its slip is described last). In Portuguese: an insert of card stock at `#apoie`, between the Convert file insert and the obi, built like the one above it: cobalt spine ("Apoie o Melodraft" and "Pix"; across the top at 560px and below, the first line only), then 7fr / 4fr. Left: the display heading (48 to 86px, line height .98), the cobalt lead in the owner's first person, a paragraph, and what the money pays as a ruled list (2px ink rule, 1px between rows, title 800 beside its detail). Right: the slip, plain white because the QR needs it, with a soft shadow: heading 28px, one line of how, the QR in ink, the ink button "Copiar código Pix" (48px, full width), the key in bold and the name the bank shows. The button is ink, never tangerine: that is only for opening the app. Pressed, it says "Código copiado" with a drawn check for 4 seconds, and a cobalt line under it (`role="status"`) says where to paste; where the browser refuses, or runs no script, the code itself shows in a 1px ink box, selected. At 860px and below the slip goes under the list with the QR beside the button; at 560px and below there is no QR (a phone cannot scan its own screen) and the button is the way. Nothing moves by itself. "Apoiar" ("Support us", "Apoyar", "Soutenir", "Unterstützen", "支援する", "支持我们") is the last link of the menu and the first of the footer's; on the home page's sleeve the menu then has four links in every language, with gaps of what the paper leaves (18 to 34px) and 15px type where that is too little, before it gives way to the Menu control (from about 1210px of window in Spanish to 1363px in German; Chinese keeps 16px down to 915px). In the other pages' header "Who uses it" gives way first (919 to 999px, by language) and the support last (789 to 869px). No word promises that a paid plan or ads will never come.

The Ko-fi slip, at `#support`: the spine's second line says "Ko-fi"; the same white slip holds a heading with the least amount and how ("From US$3, by card", broken at its comma), one line on who chooses the amount, an ink link with a drawn arrow pointing out ("Support on Ko-fi"), the address in bold and "Opens in a new tab." With no QR to fill it, beside the reasons it is printed larger: heading 34 to 46px (26 to 34px in Japanese and Chinese), text 17px, link 60px tall. At 860px and below it is the compact slip, words and link side by side; at 560px and below, one under the other. It is a plain link (`target="_blank" rel="noopener"`): no button, script, frame, colour or logo of Ko-fi's. Japanese and Chinese headings come down to 40 to 64px, as on the insert above.

### The Obi
A band of tangerine paper across the page between the first screen and the back card, as on a Japanese pressing: tilted -2deg, wider than the page so the screen's edges cut it, its short facts in ink ("MLD 4.8.0", "Free", "No sign-up") with a small ring, the record's spindle hole, before each. The words slide to the left once, the first time the band comes into view, and come to rest within 5 seconds (a third of one of three equal runs, 4.6s, easing out), so nothing on the page moves by itself for longer without a control (WCAG 2.2.2). It is `aria-hidden` and not a control: each fact is said in full elsewhere on the page.

### The Vinyl
The record itself, not the app window: a black disc (clamp(220px, 30vw, 440px)) behind the top right of the back card, the card covering its lower half. The grooves are drawn on a canvas, with a ring of 180 strokes that light up in rainbow colors on two opposite sides, the way light runs across a pressing; the light rests at the upper right and turns toward the mouse, and the disc leans toward it. The label is cobalt with the app's mark, set above and to the left of the spindle's hole so the hole falls clear under the nib and the flag, and a ring of spaced white text. As the page scrolls the disc slides out (from 6% to 48% of its height above the card's edge) and the label makes three turns over the whole page. `aria-hidden`, no pointer events.

### The Sides (A, B and C)
Each side is an inner sleeve: sleeve paper on the back card, square, with its letter printed huge at the top right as a 2px cobalt outline (55% opacity, `aria-hidden`), cut by the sleeve's edge, with room of its own: the lists of A and B start under it, the one of C ends beside it, and at 860px and below all three start under it (`scripts/check-motion.mjs`). Heading: "Side A" in ink plus the side title in cobalt, headline style. List: rows split by 1px rules, each row a 3.2em number column ("A1", cobalt, wide, tabular) and title over detail; A and B in two columns (max 1040px), C in one (max 52em, always short of the letter; 2px ink rule on top). Where a pointer hovers, the playback cursor runs under the track: a 3px tangerine line from left to right (0.7s, `--ease-card`), the way it runs over the score. It marks the row being read; on A and B the row is not a link.

### Side C: the questions
Nine questions as tracks "C1" to "C9", each a native `<details name="faq">`, so one is open at a time and it works without a script. The whole row is the control: number, question in the title style, and a cobalt plus (16px, 2.4 stroke) at the right that turns 135deg into a cross when open (0.45s). Hover: the question turns cobalt. Focus: the default 3px ink outline at 3px offset. Open: the answer grows to its height (0.5s, where the browser can animate to an auto size) under the question, on the title's left edge, and the playback cursor stays under the row.

### Liner Notes
A 6px ink rule, heading in cobalt display at left (4fr), prose in two real columns at right (8fr; 15em minimum: two at 1280 and up and in the stacked layout at 820, one at 1024 and on a phone), links in cobalt 800 turning ink on hover, and the trademark line as fine print under a 1px rule. On the home page the ink comes up as the notes scroll in: each paragraph is printed in cobalt and goes over to ink line after line (a narrow sweep clipped to the text, tied to the scroll). Cobalt is 8.6:1 on the card, so it reads at every moment, and it ends in solid ink. With reduced motion, forced colors, or a browser without scroll-driven animation, the notes are plain ink from the start. This is an approved exception for this one text, not a pattern to reuse.

### Insert pages (open source, privacy, cookie policy, guides, 404)
The back card's construction reused: spine, card stock, header with heading, cobalt lead and catalogue (the lead right under the heading even where the catalogue is the taller side, as on the privacy page: what the catalogue leaves over goes under the lead), then ruled entries with a cobalt display heading at left and reading text (18px/1.55, max 62ch) at right, and the stamp across the foot. The source link is a large condensed cobalt link with an arrow that moves 4px on hover, kept on its last word's line. The contact of the privacy page and the cookie policy sits between list rules, the name set like a track title and the address as a cobalt link. The cookie policy lists what is kept in the browser like a track list: a 2px ink rule, then per item the name in the wide cut (20px, 800, width 112%), what it is for, and two facts under the catalogue's labels, with 1px rules between; plain lists there have small square cobalt markers. The choice (both pages) is a box with a 2px ink border: the answer in cobalt and an ink button that reopens the banner. The 404 page is the same insert ("Not on this record", catalogue "Track 404"), with its two ways on (home page, app) as track rows whose whole row is the link, the arrow kept on the last word.

A **guide** (`[guide].astro`: one page for one thing people search for) is the same insert with a **plate** between the header and the entries: a real capture of the app doing what the page says (`landing/scripts/proof/guides.mjs`), square-cornered with a 1px ink rule and a caption in faded black. The stamp appears twice, as on the home page: across the plate's top edge, near the top of the page, and across the insert's foot. It never covers the control the page says to press: on the export guide it crosses the plate's left edge near the foot, over the app's rail of panels. On a phone the plate is a square window on the capture, from a point chosen per picture, so the score can be recognised. Steps are numbered in cobalt (900, width 70%); they are the only numbered text, because their order matters. The last entry is the page's question, set as its heading.

Three guides open on a **live plate** instead (task L69; `components/plates/`, `styles/plates.css`), and their capture of the app comes after the first entry, without a stamp. It is one object with a 1px ink rule: a deck of card stock on top (60px) with its controls in ink (the pill of the clip controls; arrows and an underlined word where there is a second one), and white paper for the music under it, engraved by the app itself and set in ink. The stamp crosses the header's rule and the deck's right end, never the music; at 760px and below the deck keeps only signs and short counts beside it. The header of these pages is lower (the lead on two lines), and at 860px and below the catalogue block goes under the plate, so the first screen of a phone shows the thing at work. Nothing sounds until it is asked for, and each plate moves by itself once at most:
- **Photo and score** (`PlateScan`): the simulated photo at left (45fr) and what the Converter wrote from it at right (55fr), one over the other on a phone, with the first two systems only. The score is whole from the start; the first time most of it is in view, the page is read bar by bar (540ms each, about 5 seconds): the bar lights up in the photo and its notes print on the empty staves. Then a bar chosen on either side, or with the two arrows, lights up on both. Tags "Photo" and "Score" as on the Convert file insert.
- **Recording and score** (`PlateAudio`): the waveform as 120 strokes of ink, cobalt up to the playback cursor (tangerine, 3px, over the waveform and over the staff), and the score under it. Whole at rest; while it plays, each note prints when it is heard. The waveform is a native slider; a press on a bar plays from it.
- **Staff and piano** (`PlatePen`): four bars with "Ode to Joy" in pale notes (`#b9bdc9`), the next one in cobalt, black once written, and a piano of two octaves (one on a phone, each key as wide as a finger). The key that plays the next pale note has a cobalt bar on its foot. Pointer, glide, touch, arrows and the letters A to G; the key's name in the reader's language goes under its letter. The first bar writes itself once, in silence. "Hear it" is an outline while there is nothing to hear.

The captions say what each thing is: a simulated photo, a recording made with the app's own piano, a score nobody corrected. With reduced motion, without a script and in print, the music is simply there. Three components of 21st.dev were the reference for the behaviour (Compare Reveal, Matte Scrub Slider, Keys); the code is written here, in Astro, with no library.

### The Singles
The guides' list on the home page, between the liner notes and the close: a 2px ink rule, "Singles" in cobalt at the side-heading size with its line in faded black, and the links set like the liner notes' links, in two columns of at least 15em. The same links make a row in every footer, above the languages.

### The Vitrine's wall (vitrine.melodraft.com)

The Vitrine is a surface of its own, chosen by the owner on 2026-12-31 among five drawn versions ("2. Mural"). It keeps this file's inks and Archivo, and departs from the record: a **white** ground, a wall of pictures of different sizes, round corners (22px a tile, 14px its tag and the fields, 28px a large card, pills for buttons and filters), headings in sentence case at 800 and width 86%, no tilt, no stamp and no paper shadow. Its source of truth is `vitrine/src/client/style.css`.

- **Inks of the interface:** cobalt (the chosen filter, the search button, the foot), sky `#d2dbf4` (the search field, hover, notices), card for large cards, ink for text, tangerine for the one action.
- **Inks of the drawings:** seven grounds a person picks from: Cobalt `#1f3e9e`, Wine `#7c1f38`, Green `#1c5a45`, Mustard `#e2ae35`, Cream `#e6e0d1`, Sky `#d2dbf4` and Black (ink). They colour only the fourteen drawings (`vitrine/src/art.ts`), never the interface. Tangerine is not among them.
- The tiles are the content, not a layout for it: this is the one place of the brand where a grid of tiles is right.

The rest is in `.impeccable/surfaces/vitrine.md`.

Where the site shows a piece of it (the home page's "Apareça na Vitrine"), that piece is a window onto the wall: white ground, round tiles and the Vitrine's drawings, while the field, the choices and the button beside it stay square, as on the rest of the site. In the app's notice after an export and at the end of the guides only the drawing comes along, on the card or the cobalt.

### Navigation
- **Full** (on the sleeve, and as the header of the other pages): ink, 16px 600, underline on hover and on the current page; the language picker is a `details` with a caret that turns 180deg.
- **The link to who uses it** ("Who uses it") is in every compact menu and, from 900px up, in the header of the other pages. The sleeve's full menu leaves it out: the paper beside the jacket has no room for a fourth link in six of the seven languages, and the section comes right after that screen.
- **Both drop-downs** (the language picker and the compact Menu) close as a menu does: Escape closes the open one and returns the focus to its control, a click or tap outside closes it, and opening one closes the other.
- **Header of the other pages**: the mark before "MELODRAFT", as on the jacket, here on its cobalt card (the pen white, the notehead tangerine): 42px beside the 20px name, 34px beside 18px under 560px.
- **Full**, current language: the short name (no region in brackets: "Português", not "Português (Brasil)"); the lists keep the full names.
- **Compact** (in the cover's top band under 760px or portrait; on the sleeve's paper on a wide screen where the full menu does not fit beside the jacket): one "MENU" in white spaced capitals (on paper: ink), 40px tall, tangerine focus ring on cobalt.
- **Slip** (both drop-downs): a slip of sleeve paper with a 1px ink border and a soft shadow; items in the wide cut (width 112%); hover and focus invert to paper on ink; current item 800. The compact slip holds the links and a two-column language list under a spaced "Languages" label, each column as wide as its names (the slip's spare width shared between them), so no name breaks.

### Footer
The ink field at the bottom of every page: "MLD 4.8.0" in condensed paper-colored display, the mandatory notices (free; built from MuseScore Studio 4.7.6 under GPL-3.0; not affiliated; MuseScore trademark line at 78% paper), links that turn tangerine on hover, a cookie-settings button set like the links, and three rows under faint rules: Melodraft's own profiles ("Follow Melodraft" and Instagram, TikTok, YouTube, each by its platform symbol and its name, 900 at width 62%, uppercase, 26 to 32px, the one row set large; one under the other at 480px and below), the guides, and every language. Tangerine focus rings.

### Cookie Banner
Only built when Analytics is configured. A small card-stock card with a 2px ink border fixed bottom right (max 392px), not a modal; condensed uppercase heading, body with a cobalt link to the cookie policy, and two answers of exactly the same size and weight (square, 2px ink border, transparent, hover inverts to card on ink, focus cobalt ring). Slides up 14px over 0.6s on entry. On the home page under 560px the foot of the first screen is full (sticker, its small line, the phone notice), so the card lies at the top instead, under the jacket's band (60 design px, at least 52px), over the decorative wordmark, and slides down into place; it steps aside (`visibility: hidden`) while the jacket's Menu is open.

### Motion: the pull
Scrolling the 170svh section, or pointing at the notch, slides the app out of the sleeve. Progress `--p` (0 to 1) is driven by a critically damped spring (stiffness 70, damping 2·√70): starts with the hand, carries weight, settles with no bounce. The record tilts with velocity (clamped to ±2.2deg) and lifts by `sin(πp) · 14` design px; at `p > 0.9` it is "out" and the video plays, below 0.6 it is back and pauses. All CSS transitions use `--ease-card` (cubic-bezier(0.16, 1, 0.3, 1)). With `prefers-reduced-motion`, nothing slides: the app already lies out on the jacket's opening edge at nearly its pulled size on wide screens (below the jacket on narrow), the jacket keeps its words, the video waits for a press, the sticker stays on top, and every transition is removed.

### Motion: the back cover and the pointer
The effects that follow the pointer (the wordmark, the magnetic sticker and stamp, the vinyl's light and lean) run only with a mouse on `(hover: hover) and (pointer: fine)`; each eases toward its target at a frame-rate independent rate (6 to 12 per second) and settles back when the pointer leaves. The parts tied to the scroll (the vinyl sliding out and turning, the ink of the liner notes) need `animation-timeline: view()`; without it they stand in their final state. Write them as longhands, never in the `animation` shorthand: the build's minifier puts the timeline inside it and the browser drops the rule (`scripts/check-motion.mjs` looks at the built page). They move by `translate`, `rotate`, `scale`, paint, or inside a locked box, so nothing around them shifts; only an opening answer pushes the page down. With `prefers-reduced-motion`, the obi stands still, the vinyl is half out with its light at rest, the sides lie straight in the flow, the liner notes are in ink, and the playback cursor, the plus and the answers change at once.

### Browser surface
Selection is ink on tangerine (also inside the footer). Focus is a 3px ink outline at 3px offset by default, tangerine on cobalt and ink grounds, cobalt on the cookie buttons; a ring that crosses both grounds is two tones (the notch, the sticker). Scrollbar is cobalt on paper; `accent-color` cobalt; `color-scheme: light`; `theme-color` #1f3e9e. A skip link in tangerine jumps to the back cover.

## Do's and Don'ts

### Do:
- **Do** make every new surface a part of the record (a card, an insert, a slip, a label) lying on the sleeve paper (#eeeae0), with square corners and a soft card-on-paper shadow.
- **Do** keep tangerine for the one action, the sticker and stamp, tilted -9deg and crossing an edge, sized by one `--d`; the obi, the playback cursor and the notehead of the mark are the only other parts printed in it, and none is a control.
- **Do** set every heading in Archivo 900 at width 62%, uppercase on cream, and every small label wide and spaced; drop the tracking when the label is Japanese or Chinese.
- **Do** use ink rules (6px, 2px, 1px) to structure content, the way a sleeve prints its track list and catalogue.
- **Do** show the product only through real captures, real video and real engraving from the app.
- **Do** print the mandatory notices on every page: free, built from MuseScore Studio 4.7.6, GPL-3.0, not affiliated with or endorsed by Muse Group, and the trademark line.
- **Do** move things like a card on paper with `--ease-card` or the critically damped spring, let what follows the pointer ease toward it and settle back, and give every motion a reduced-motion state where the result is already in place.

### Don't:
- **Don't** add eyebrows or kickers above headings; the only small text over a heading is a record part with its own job (the catalogue band, the side label).
- **Don't** use cards as layout structure (rows of equal feature cards, grids of tiles); content is listed and ruled.
- **Don't** show MuseScore as a logo, a mark or in a title; it appears only in text, to say where the code comes from.
- **Don't** add a second typeface, a third ink, gradients, gradient text, or icon glyphs; the only exceptions are the three the Two Inks Rule names, and the only icons are the app icon, the sticker arrow, the caret, the play/pause shapes, the speaker (with waves, or crossed out), the plus that turns on Side C and the platform symbols, all inline SVG. The platform symbols (`PlatformIcon.astro`: Instagram, TikTok, YouTube, and a globe for a person's own site) are the networks' official shapes, never redrawn, in the one colour of the text beside them, always with the name and hidden from screen readers; they stand only beside a link to a profile.
- **Don't** put the app in a browser-frame mockup, or use a centred headline with two buttons.
- **Don't** use hard offset shadows, glows or glass.
- **Don't** let the cover's jacket-ink engraving become a fill or text color.
- **Don't** load fonts or Analytics from another company before consent; Archivo is self-hosted and CJK uses the visitor's system fonts.

## App surface (light version)

The light version's app (`leve/`, plan in `docs/LEVE.md`) is a second surface of the same brand, in Operate mode. It keeps this world's inks, paper, type family and square corners, and takes the arrangement of a desktop score editor: direction B, "Trilho", chosen by the owner on 2026-11-16 (reference `.impeccable/mocks/leve/direcao-b.html`, contract in `.impeccable/surfaces/leve-index-html.md`). The landing's rules above hold for the landing; this section says where the app departs from them and why. The source of truth is `leve/src/style.css`.

### App tokens
- **Inks and stocks:** the same tokens and values as the landing ("Cobalt and tangerine", in the app since L3l on 2026-11-19): `jacket`, `jacket-deep`, `ink`, `ink-soft`, `paper`, `card`, `on-jacket`, `on-jacket-soft`, `sticker`, `sticker-rim`, plus `rule` (ink at 22%) for the hairlines between rows and groups, and white for the score's pages, the search field and the zoom box when focused. Cobalt also fills the scrollbar thumb, `accent-color`, the caret, the drop outline, the progress and slider fills, the lit meters, a pressed Solo, and the playback cursor (cobalt at 62% over the page); `jacket-deep` the loop markers and the hover of the ink-filled dialog action. The app has no dark theme, like the landing (`color-scheme: light`). Measured pairs: white on cobalt 9.4:1; on-jacket-soft on cobalt 6.8:1; ink on tangerine 7.2:1 (play icon, "Open other…", selection); tangerine on ink 7.2:1 ("Open other…" hovered); tangerine focus ring on cobalt 3.6:1 and on ink 7.2:1; the play disc's rim on card 3.0:1; cobalt on card 8.6:1 and on paper 7.8:1. Tangerine never prints as text or a focus ring on card or paper (2.2 to 2.4:1).
- **The score's own colors** `voice-1` to `voice-4` (#0065bf, #007f00, #c53f00, #c31989): the engine's selection colors of the four voices, fixed in every theme and written as they are. Only for what is drawn over the pages as the desktop draws it (the range selected, the lasso, the input cursor, the Navigator's frame, the marks the desktop has in pink); never for the interface.
- **Hit size** `--hit`: 32px with a mouse on a wide screen; 44px at 1100px and below or on any coarse pointer. Bars: menu band 40px (48 on touch), toolbar 48px (56), note input bar 44px (52), status bar 30px (44), rail items 60px (64), rail 80px wide, panel 300px (320 over the score on a tablet).
- **Type:** Archivo Variable only, 13px/1.3 (15px at 1100px and below); menu titles 13.5px; the panels' lists and their notes 14px (`app-list`: the Palettes panel's headers, hints and popups, as the desktop's palettes); panel and dialog names 16px 800 (`app-name`); panel names and recent names 800 at width 84%; spaced labels 11px 800, 0.14em, width 110 to 114%; the Home heading 34px 900 at width 62%, uppercase; numbers in tabular figures.
- **Depth:** the score's pages lie on the desk paper with `0 18px 40px` ink at 20%; menus and the toast use the shared `--shadow`; the panel over the score on a tablet casts `14px 0 28px` to the right.
- **Motion:** 150ms colour changes, 200ms for the play control and the toast, `cubic-bezier(0.16, 1, 0.3, 1)`; the band of a wait goes round at one speed (1.4s, `linear`); the staff of a save moves while the file is on its way and stops a second after it is kept; nothing moves with `prefers-reduced-motion`.

### App components
- **Menu band:** cobalt, the logo (the pen and the note: a fountain pen whose barrel is an eighth note's stem, in cobalt, writing a tangerine notehead; the shapes of `landing/brand/melodraft-icon.svg`, with the nib's slit and hole cut out) in a white rounded square (the one rounded tile, 6px), MuseScore's eight menus as a real `menubar`, the catalogue mark (Melodraft's own version, "MLD 4.8.0", from `landing/src/version.ts`) in spaced on-jacket-soft, a button to Help > What's new. Hover and open invert to ink on card; focus is a tangerine ring. At 1100px and below the menus fold into one "Menu" button and the areas (Home, Score, Publish) move into the band.
- **Sign of a save** (L87, `saveStage.ts`): one for this device, Google Drive and OneDrive, in the menu band and never over the score: a field of `jacket-deep` beside the search, or over it where the band has no room, with the search's magnifier left where it still takes the press. A staff with four tangerine noteheads says the state by itself: loose in the air while the file is on its way, pulled tight and closed by the final barline once it is kept, hanging from one end with its notes out of colour when it is not; a download ends in an arrow, not a barline. Two short lines: the state (800) and the place. The whole sentence is in the toast for a screen reader, and on the screen only when it says more than the sign. 2s on the screen, 1.1s when a save comes soon after another; with reduced motion, each state drawn already in place. An automatic copy shows nothing.
- **Toolbar:** card stock; areas as text tabs with a 3px rule under the current one; the open scores as tabs (name, close cross) on a 3px ink rule; playback in the middle with the round tangerine play control (the screen's one tangerine action, 40px, 44 on touch, an inset rim in sticker-rim) and the readout in tabular bold; undo and redo, print and an outlined "Export" button at the right.
- **Note input bar:** one row of 20px stroke icons, grouped by 1px rule separators, voices as bold numerals.
- **Rail:** 80px card column, icon over a short name (11.5px 600, width 88%), the open panel's item inverted to card on ink; on a phone it becomes the bottom bar, with "More" holding the rest.
- **Ways to write on a phone** (L73; upright and on its side): one pencil at the end of the playback toolbar, with a note or a scribble on it for the way it writes; a tap writes, another ends. Its ways hang under it (a card slip, 48px, the one that is on in `jacket`) until the next touch, never in the bar of the durations. The bar at the bottom is the one of the way in use, in a row of its own under the score, never over it: the durations from the 16th on, or the pen's bar. What a mode says lies on the score for 3.5 to 9 seconds and moves nothing.
- **Phone on its side** (601px wide and up, 500px tall or less, a finger; L23z): the height goes to the score. No status bar (as upright), a 48px toolbar, the note input bar at the bottom on one row and only with a selection or note input, bands without their hints, and "How does your score look?" in one line at the score's foot. Up to 820px, Export is only its icon.
- **Panel:** card stock, name 16px 800, a 2px ink rule under the header, content below.
- **Original beside the score** (L23n, only on a score converted from a photo or a PDF): a card pane beside the score, under it on an upright tablet and a phone, name 16px 800 with the file's name in ink-soft, icon buttons for zoom, fit and close; the pages on paper; the shared edge drags with a 3px cobalt bar. The selected measure is marked in `jacket` (2px line, 16% fill), the one under the mouse in a dashed 1px line. Over a page that gave the score no music, one line of 600 weight says so (L80), cover or not; a question is asked only when that page has staves.
- **Progress of a conversion** (L27, `convertProgress.css`): the person's own page (or sound) on the desk paper, the steps beside it, under it on a phone. A staff found has a 1px `accent` line, the one being read 2px with a light that crosses it, the ones read a 20% fill; with nothing known of where, a line goes down the page. Step going on: 17px 800, full dot that beats; done: check mark; to come: empty dot, ink-soft. The 6px bar shows only a share that was counted. With reduced motion nothing moves. With the window closed, the slip below.
- **Slip of a conversion** (L27b, `convertTray.css`): a card slip at the score's foot with the person's own page, small and white in every theme, the step in 800, what is counted in ink-soft, and a 4px `accent-ink` bar along its foot, only with something counted. In the line, the number of those before it lies over the page in `accent`, 25px 850 (17px for three digits), and rolls down as it falls. At the end a tangerine disc with a check on the page's corner, the ink-filled "Open" and a cross; a failure has an ink disc with "!", and its answers under the words. It folds into a 44px button of the menu band, off the music, and by itself while a phone's note keys or the rating are where it goes. Messages show clear of it (`--slip`).
- **What went wrong, and the file with it** (L23g, L30, `convertFile.css`'s `.cv-feedback`): after "Bad" the slip has the words, what goes with them in 13px ink-soft, and under a hairline the box that also sends the file, never ticked, its name in 700 and what goes, for what and for how long under it. The box is there only when the service takes files. What became of it takes the form's place: the title says it, then the code in 17px 800 with the link, or the ink-filled "Retry" when trying again can help.
- **Slip that stays** (L29, `notice.ts`; the slip of an opening that takes long, L4q, is the same card): what is missing in 800, what to do in ink-soft, over the moving band while the app tries by itself, or with the ink-filled action at the right ("Try again", "Reload") when there is something to press. Never a dialog: what is open goes on. The band's fill is `accent-ink`. Home scrolls clear of it and messages show over it (`--notice`).
- **Screen of a page that did not open** (L29, `guard.ts`): the same card in the middle of the empty page, with none of the app's files: its colors are written in it, for the four themes, and its action is tangerine, the only one on the screen. The card comes 1.5s after the first miss; until then, the bare ground.
- **Notes to check** (L23o, only on a converted score with notes the converter was unsure of): a card band under the score, where the search's is (which covers it while open), a 1px ink rule over it; the count 14px 700 with an ink-soft hint until the first step, previous and next, "It is right" with its check mark, close. Each note has a 2px `sticker-rim` ring on the page, a shape the notation has not, so the color never tells it alone; the current one is 3px with a 26% `sticker` fill. The rings are of the screen: never saved, printed or exported.
- **Support** (L39, L39b, `support.ts`, `supportPage.css`, `supportAsk.ts`; by Pix in Portuguese (Brazil), on Ko-fi in the other six languages, never the two together; the page's words, the code and the address read from the site's `landing/src/support.ts`): the rail's fourth Home item, a stroke heart, always there. Three places, none of them tangerine and none a dialog.
  - *The page:* Home's heading, the lead 20px 700 at width 88% in `accent-ink` (the app's one lead), the costs as a list ruled 2px over it and 1px between rows, and beside it a 320px card slip with a 1px ink border: the QR, the ink-filled "Copy" button across it, the key in 700. The QR is always ink on white with its four modules of margin, in every theme: a camera reads it, not an eye. Under 860px the slip goes between the reasons and the costs; on a phone there is no QR, which nobody can point the same phone at. Copied: a check mark in the button for 4s, what to do next under it, both announced. Refused by the browser: the code itself in a 1px box, already selected. With Ko-fi the same slip has no QR: the ink-filled button across it is a plain link with an arrow out, the address in 700 and "Opens in a new tab" under it; under 860px the button goes beside the words. Nothing of Ko-fi's own (no button, logo, script or frame).
  - *The strip on Home:* the guide's strip without its picture (`.g-strip.bare`), directly over the recent scores and only with some; the cross puts it away for good.
  - *After "Good":* the rating's own slip changes its words ("Apoiar com Pix", or the rail's own word in the other languages, ink-filled; "Agora não" outlined). It waits, hidden, under any other notice and while notes or a text are written, never takes the keyboard, and "Agora não", the cross or Esc keep it away for 90 days.
- **What is new** (L46, `leve/src/news/`): the one place of the app that is a record, because it is seen once in each version and asks for nothing. *The popup:* a modal 780px wide in two parts, the cobalt jacket (250px; on an upright phone, a band on top) with the name in 900 at width 62% and the version, and the sheet with 2 to 4 things, a 24px drawing, 17px 800 and 14px ink-soft, split by 1px rules, over "See all" and the ink-filled "Close", which has the keyboard. The disc comes out of the jacket once (1.5s) while its cream label turns to -9deg and stops, the light on the grooves staying still; with reduced motion it is already there. No tangerine: Home has its own behind it. *The page* (Help > What's new, or the bar's number): Home's heading over a 2px rule, and each version with its number 44px 900 in `accent-ink` and its month at the left (on top at 720px and below), the same rows and a list of the rest under a 2px rule.
- **Status bar:** card stock under a 1px ink rule; message in ink-soft, page indicator, view mode and zoom (minus, editable percentage box, plus).
- **Menus (pop-ups):** a card slip with a 1px ink border and the shared shadow, items `--hit` tall with a check column, the title, the shortcut at 75% and a chevron for submenus; hover and focus invert to card on ink; the keyboard letter is underlined while the keyboard is in use.
- **Home:** the uppercase condensed heading, a search field (white, 1px ink border), an outlined "New score" and the tangerine rectangular "Open other…" (Home's one tangerine action, ink text and border), the recent scores as a table ruled 2px over the header and 1px between rows with a small picture of page 1, a dashed drop area, and the mandatory notice as fine print.
- **Dialogs:** a card slip with a 1px ink border and the shared shadow over the page dimmed with ink at 42%; the name 16px 800 over a 2px ink rule, a close cross; spaced labels over hairlines for the sections; selects white with a 1px ink border; the action an ink-filled button (tangerine stays the play control's), Cancel outlined. On a phone it takes the whole screen, one column, the two buttons side by side at the bottom.
- **Switched off:** whatever the engine cannot do yet stays in its place at 40% opacity with `aria-disabled`, says "Not available yet" on hover and in a toast when pressed.

### Where the app departs from the landing, and why
- **Icons:** the app has a stroke icon set (inline SVG, 20px, stroke 1.6, round caps) because a score editor's toolbars are icon toolbars; the landing's "no icon glyphs" rule stays for the landing.
- **Tangerine:** one tangerine action per screen, not one per site: the round play control on the score, the rectangular "Open other…" on Home. Never both on one screen, never as a highlight.
- **Shape:** square corners everywhere except the logo tile and the round play control.
- **Density:** many small controls in bars, as in a desktop program; the record and jacket metaphors are not used inside the app.
