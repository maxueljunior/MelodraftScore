# Ações do MuseScore Studio 4.7.6

Gerado por `tools/generate-parity-actions.mjs` a partir do código-fonte. Marque `[x]` só depois de verificar contra o app real. Sem nota, a marca vale para a versão com Verovio; `— só WebAssembly` indica que foi verificada apenas na versão WebAssembly; `— só na entrada de notas` indica que a ação funciona no modo de entrada de notas, mas ainda não sobre uma seleção fora dele.

**139 de 533 feitas.**

## Notação (424)

Fonte: `src/notationscene/internal/notationuiactions.cpp`

- [x] `notation/copy` &Copy — só WebAssembly
- [x] `notation/cut` Cu&t — só WebAssembly
- [x] `notation/paste` Past&e — só WebAssembly
- [x] `notation/delete` De&lete
- [x] `notation/cancel` — só WebAssembly
- [ ] `put-note` Put note
- [ ] `remove-note` Remove note
- [ ] `next-element` Next element
- [ ] `prev-element` Previous element
- [x] `notation-move-right` Next chord / Shift text right — só WebAssembly
- [x] `notation-move-left` Previous chord / Shift text left
- [x] `notation-move-right-quickly` Next measure / Shift text right quickly — só WebAssembly
- [ ] `notation-move-left-quickly` Previous measure / Shift text left quickly
- [ ] `up-chord` Up note in chord
- [ ] `down-chord` Down note in chord
- [ ] `top-chord` Top note in chord
- [ ] `bottom-chord` Bottom note in chord
- [x] `first-element` First element — só WebAssembly
- [ ] `last-element` Last element
- [ ] `move-up` Move to staff above
- [ ] `move-down` Move to staff below
- [ ] `next-track` Next staff or voice
- [ ] `prev-track` Previous staff or voice
- [ ] `next-frame` Next frame
- [ ] `prev-frame` Previous frame
- [ ] `next-system` Next system
- [ ] `prev-system` Previous system
- [ ] `select-next-chord` Add next chord to selection
- [x] `select-prev-chord` Add previous chord to selection — só WebAssembly
- [ ] `move-left` Move chord/rest left
- [ ] `move-right` Move chord/rest right
- [ ] `toggle-snap-to-previous` Snap to &previous
- [ ] `toggle-snap-to-next` Snap to &next
- [x] `pitch-up` Up
- [x] `pitch-down` Down
- [x] `pitch-down-octave` Down octave
- [x] `pitch-up-octave` Up octave
- [ ] `double-duration` Double duration
- [ ] `half-duration` Halve duration
- [ ] `inc-duration-dotted` Double selected duration (dotted)
- [ ] `dec-duration-dotted` Halve selected duration (dotted)
- [ ] `notation-paste-half` Paste &half duration
- [ ] `notation-paste-double` Paste &double duration
- [ ] `notation-paste-special` Paste special
- [ ] `notation-swap` &Swap with clipboard
- [ ] `toggle-visible` Toggle visibility of elements
- [x] `notation-select-all` Select &all — só WebAssembly
- [ ] `notation-select-section` Select sectio&n
- [ ] `select-similar` Similar
- [ ] `select-similar-staff` Similar on this staff
- [ ] `select-similar-range` Similar in this range
- [ ] `select-dialog` More…
- [ ] `edit-style` &Style…
- [ ] `page-settings` &Page settings…
- [x] `load-style` &Load style… — só WebAssembly (item 2e5b2: pelo seletor do navegador, começando na pasta Styles de Preferences > Folders; real-keys.mscz com MuseJazz.mss carregado e salvo é o do app real, arquivo por arquivo)
- [x] `save-style` S&ave style… — só WebAssembly (item 2e5b2: o seletor de salvar do navegador, começando na pasta Styles, sem nome; o .mss salvo é o do app real, byte a byte)
- [ ] `transpose` &Transpose…
- [ ] `explode` &Explode
- [ ] `implode` &Implode
- [ ] `add-fretboard-diagram` Add &fretboard diagram
- [ ] `realize-chord-symbols` Realize &chord symbols
- [ ] `extend-to-next-note` Extend to next note
- [ ] `time-delete` Remove selected ran&ge
- [ ] `slash-fill` Fill with &slashes
- [ ] `slash-rhythm` Toggle rhythmic sl&ash notation
- [ ] `pitch-spell` &Optimize enharmonic spelling
- [ ] `pitch-spell-sharps` Respell pitches with &sharps
- [ ] `pitch-spell-flats` Respell pitches with &flats
- [ ] `reset-groupings` Regroup &rhythms
- [ ] `resequence-rehearsal-marks` Resequence re&hearsal marks
- [ ] `unroll-repeats` U&nroll repeats
- [ ] `copy-lyrics-to-clipboard` Copy &lyrics to clipboard
- [ ] `del-empty-measures` Remove empty trailing meas&ures
- [x] `parts` Parts — só WebAssembly (item 5d: Open all, Open selected, Create new part, Duplicate, Rename, Reset e Delete, com as perguntas; cada parte do arquivo salvo igual à do app real)
- [x] `view-mode-page` Page view — só WebAssembly
- [ ] `view-mode-float` Floating
- [x] `view-mode-continuous` Continuous view (horizontal) — só WebAssembly
- [x] `view-mode-single` Continuous view (vertical) — só WebAssembly
- [x] `find` &Find / Go to
- [ ] `staff-properties` Staff/Part properties…
- [ ] `staff-text-properties` Staff text properties…
- [ ] `system-text-properties` System text properties…
- [ ] `measure-properties` Measure properties…
- [ ] `measures-per-system` Measures per s&ystem…
- [ ] `voice-x12` Exchange voice &1-2
- [ ] `voice-x13` Exchange voice 1-3
- [ ] `voice-x14` Exchange voice 1-&4
- [ ] `voice-x23` Exchange voice &2-3
- [ ] `voice-x24` Exchange voice 2-4
- [ ] `voice-x34` Exchange voice &3-4
- [x] `system-break` Add/remove system break — só WebAssembly (item 5d: Enter numa nota de uma parte, só nela; o `.mscx` igual ao do app real; tirar a quebra não foi testado)
- [ ] `page-break` Add/remove page break
- [ ] `apply-system-lock` Add/remove system lock
- [ ] `move-measure-to-prev-system` Move measure to previous system
- [ ] `move-measure-to-next-system` Move measure to next system
- [ ] `make-into-system` Create system from selection
- [ ] `section-break` Add/remove section break
- [ ] `split-measure` &Split measure before selected note/rest
- [ ] `join-measures` &Join selected measures
- [ ] `insert-measure` &Insert one measure before selection
- [ ] `insert-measures` Insert &before selection…
- [ ] `insert-measures-after-selection` Insert &after selection…
- [ ] `insert-measures-at-start-of-score` Insert at &start of score…
- [ ] `append-measure` Insert &one measure at end of score
- [ ] `append-measures` Insert at &end of score…
- [ ] `insert-hbox` Insert &horizontal frame
- [ ] `insert-vbox` Insert &vertical frame
- [ ] `insert-textframe` Insert &text frame
- [ ] `insert-fretframe` Insert &fretboard diagram legend
- [ ] `append-hbox` &Horizontal frame
- [ ] `append-vbox` &Vertical frame
- [ ] `append-textframe` &Text frame
- [ ] `append-fretframe` &Fretboard diagram legend
- [ ] `acciaccatura` Acciaccatura
- [ ] `appoggiatura` Appoggiatura
- [ ] `grace4` Grace: quarter
- [ ] `grace16` Grace: 16th
- [ ] `grace32` Grace: 32nd
- [ ] `grace8after` Grace: 8th after
- [ ] `grace16after` Grace: 16th after
- [ ] `grace32after` Grace: 32nd after
- [ ] `beam-auto` Auto beam
- [ ] `beam-none` No beam
- [ ] `beam-break-left` Break beam left
- [ ] `beam-break-inner-8th` Break inner beams (8th)
- [ ] `beam-break-inner-16th` Break inner beams (16th)
- [ ] `beam-join` Join beams
- [ ] `beam-feathered-decelerate` Feathered beam, decelerate
- [ ] `beam-feathered-accelerate` Feathered beam, accelerate
- [ ] `add-brackets` Add brackets to accidental
- [ ] `add-braces` Add braces to element
- [ ] `add-parentheses` Add parentheses to element
- [ ] `interval1` &Unison
- [ ] `interval2` Se&cond above
- [ ] `interval3` Thir&d above
- [ ] `interval4` Fou&rth above
- [ ] `interval5` Fift&h above
- [ ] `interval6` Si&xth above
- [ ] `interval7` Seve&nth above
- [ ] `interval8` Octave &above
- [ ] `interval9` Ninth abov&e
- [ ] `interval10` Tenth above
- [ ] `interval-2` &Second below
- [ ] `interval-3` &Third below
- [ ] `interval-4` F&ourth below
- [ ] `interval-5` &Fifth below
- [ ] `interval-6` S&ixth below
- [ ] `interval-7` Se&venth below
- [ ] `interval-8` Octave &below
- [ ] `interval-9` Ninth belo&w
- [ ] `interval-10` Tenth below
- [x] `note-c`
- [x] `note-d`
- [x] `note-e`
- [x] `note-f`
- [x] `note-g`
- [x] `note-a`
- [x] `note-b`
- [x] `chord-c`
- [x] `chord-d`
- [x] `chord-e`
- [x] `chord-f`
- [x] `chord-g`
- [x] `chord-a`
- [x] `chord-b`
- [ ] `insert-c`
- [ ] `insert-d`
- [ ] `insert-e`
- [ ] `insert-f`
- [ ] `insert-g`
- [ ] `insert-a`
- [ ] `insert-b`
- [ ] `rest` Rest
- [ ] `rest-TAB` Rest
- [ ] `fret-0`
- [ ] `fret-1`
- [ ] `fret-2`
- [ ] `fret-3`
- [ ] `fret-4`
- [ ] `fret-5`
- [ ] `fret-6`
- [ ] `fret-7`
- [ ] `fret-8`
- [ ] `fret-9`
- [ ] `fret-10`
- [ ] `fret-11`
- [ ] `fret-12`
- [ ] `fret-13`
- [ ] `fret-14`
- [ ] `add-8va` Ottava 8va &alta
- [ ] `add-8vb` Ottava 8va &bassa
- [x] `add-dynamic` &Dynamic — só WebAssembly (item 5b: o `.mscx` igual ao do app real)
- [x] `add-hairpin` &Crescendo — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Shift+, , que antes não fazia nada na web)
- [x] `add-hairpin-reverse` &Diminuendo — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Shift+. , que antes não fazia nada na web)
- [ ] `add-noteline` &Note-anchored line
- [ ] `chord-tie` Add tied note to chord
- [ ] `add-image` Image
- [ ] `title-text` &Title
- [x] `subtitle-text` &Subtitle — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Add > Text)
- [ ] `composer-text` &Composer
- [x] `poet-text` &Lyricist — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Add > Text)
- [ ] `part-text` &Part name
- [ ] `frame-text` Text
- [ ] `system-text` Syst&em text
- [x] `staff-text` St&aff text — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Add > Text; o Ctrl+T fica com o Chrome)
- [ ] `expression-text` E&xpression text
- [ ] `rehearsalmark-text` &Rehearsal mark
- [x] `instrument-change-text` &Instrument change — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Add > Text, antes recusado na web)
- [ ] `fingering-text` &Fingering
- [ ] `sticking-text` Stic&king
- [x] `chord-text` C&hord symbol — só WebAssembly (item 5c: o `.mscx` igual ao do app real)
- [ ] `roman-numeral-text` R&oman numeral analysis
- [ ] `nashville-number-text` &Nashville number
- [x] `lyrics` L&yrics — só WebAssembly (item 5c: o `.mscx` igual ao do app real)
- [ ] `figured-bass` Figured &bass
- [ ] `tempo` Tempo &marking
- [x] `duplet` &Duplet — só na entrada de notas
- [x] `triplet` &Triplet — só na entrada de notas
- [x] `quadruplet` &Quadruplet — só na entrada de notas
- [x] `quintuplet` Q&uintuplet — só na entrada de notas
- [x] `sextuplet` Se&xtuplet — só na entrada de notas
- [x] `septuplet` Se&ptuplet — só na entrada de notas
- [x] `octuplet` &Octuplet — só na entrada de notas
- [x] `nonuplet` &Nonuplet — só na entrada de notas
- [ ] `tuplet-dialog` Othe&r…
- [ ] `stretch-` &Decrease layout stretch
- [ ] `stretch+` &Increase layout stretch
- [ ] `reset-stretch` &Reset layout stretch
- [ ] `reset-text-style-overrides` Reset &text style overrides
- [ ] `reset-beammode` Reset &beams
- [ ] `reset` Reset s&hapes and positions
- [ ] `reset-to-default-layout` Reset entire score to &default layout
- [x] `zoomin` Zoom in — só WebAssembly
- [x] `zoomout` Zoom out — só WebAssembly
- [x] `zoom100` Zoom to 100% — só WebAssembly
- [x] `zoom-page-width` Zoom to page width — só WebAssembly
- [x] `zoom-whole-page` Zoom to whole page — só WebAssembly
- [x] `zoom-two-pages` Zoom to two pages — só WebAssembly
- [ ] `get-location` Accessibility: Get location
- [ ] `edit-element` Edit element
- [ ] `select-prev-measure` Select to beginning of measure
- [ ] `select-next-measure` Select to end of measure
- [ ] `select-begin-line` Select to beginning of line
- [ ] `select-end-line` Select to end of line
- [ ] `select-begin-score` Select to beginning of score
- [ ] `select-end-score` Select to end of score
- [ ] `select-staff-above` Add staff above to selection
- [ ] `select-staff-below` Add staff below to selection
- [ ] `scr-prev` Screen: Previous
- [ ] `scr-next` Screen: Next
- [ ] `page-prev` Page: Previous
- [ ] `page-next` Page: Next
- [ ] `page-top` Page: Top of first
- [ ] `page-end` Page: Bottom of last
- [ ] `help` Context sensitive help
- [ ] `repeat-sel` Repeat selection
- [ ] `toggle-score-lock` Lock/unlock all systems
- [ ] `toggle-system-lock` Lock/unlock selected system(s)
- [ ] `enh-both` Change enharmonic spelling (concert and transposed &pitch)
- [ ] `enh-current` Change enharmonic spelling (&current pitch mode only)
- [ ] `flip` Flip direction
- [ ] `flip-horizontally` Flip horizontally
- [ ] `concert-pitch` Concert pitch
- [x] `next-word` Next word — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Espaço na letra e nas cifras)
- [x] `next-text-element` Next text element — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Seta para a direita no fim de uma sílaba)
- [ ] `prev-text-element` Previous text element
- [x] `next-beat-TEXT` Advance cursor: next beat (chord symbols) — só WebAssembly (item 5c: o `.mscx` igual ao do app real; a tecla ;)
- [x] `prev-beat-TEXT` Advance cursor: previous beat (chord symbols) — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Shift+;, que antes não fazia nada na web)
- [ ] `advance-longa` Advance cursor: longa (chord symbols/figured bass)
- [ ] `advance-breve` Advance cursor: breve (chord symbols/figured bass)
- [ ] `advance-1` Advance cursor: whole note (chord symbols/figured bass)
- [ ] `advance-2` Advance cursor: half note (chord symbols/figured bass)
- [x] `advance-4` Advance cursor: quarter note (chord symbols/figured bass) — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Ctrl+5 pelo Playwright; pelo teclado do sistema não testado)
- [ ] `advance-8` Advance cursor: eighth note (chord symbols/figured bass)
- [ ] `advance-16` Advance cursor: 16th note (chord symbols/figured bass)
- [ ] `advance-32` Advance cursor: 32nd note (chord symbols/figured bass)
- [ ] `advance-64` Advance cursor: 64th note (chord symbols/figured bass)
- [x] `next-lyric-verse` Next lyric verse — só WebAssembly (item 5c: o `.mscx` igual ao do app real)
- [x] `prev-lyric-verse` Previous lyric verse — só WebAssembly (item 5c: o `.mscx` igual ao do app real)
- [x] `next-syllable` Next syllable — só WebAssembly (item 5c: o `.mscx` igual ao do app real; hífen)
- [x] `add-melisma` Add extension line — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Shift+-, que antes não fazia nada na web)
- [x] `add-lyric-verse` Add lyrics verse — só WebAssembly (item 5c: o `.mscx` igual ao do app real; Enter)
- [ ] `text-b` Bold face
- [ ] `text-i` Italic
- [ ] `text-u` Underline
- [ ] `text-s` Strikethrough
- [ ] `text-sub` Subscript
- [ ] `text-sup` Superscript
- [ ] `pitch-up-diatonic` Diatonic pitch up
- [ ] `pitch-down-diatonic` Diatonic pitch down
- [ ] `top-staff` Go to top staff
- [ ] `empty-trailing-measure` Go to first empty trailing measure
- [ ] `mirror-note` Mirror notehead
- [ ] `add-turn` Toggle turn
- [ ] `add-turn-inverted` Toggle inverted turn
- [ ] `add-turn-slash` Toggle turn with slash
- [ ] `add-turn-up` Toggle vertical turn
- [ ] `add-turn-inverted-up` Toggle vertical inverted turn
- [ ] `add-trill` Toggle trill
- [ ] `add-short-trill` Toggle short trill
- [ ] `add-mordent` Toggle mordent
- [ ] `add-haydn` Toggle Haydn ornament
- [ ] `add-tremblement` Toggle tremblement
- [ ] `add-prall-mordent` Toggle prall mordent
- [ ] `add-shake` Toggle shake
- [ ] `add-shake-muffat` Toggle shake (Muffat)
- [ ] `add-tremblement-couperin` Toggle tremblement appuyé (Couperin)
- [ ] `add-up-bow` Toggle up bow
- [ ] `add-down-bow` Toggle down bow
- [ ] `reset-style` Reset style
- [ ] `clef-violin` Add treble clef
- [ ] `clef-bass` Add bass clef
- [ ] `sharp2-post` Add double-sharp
- [ ] `sharp-post` Add sharp
- [ ] `nat-post` Add natural
- [ ] `flat-post` Add flat — WebAssembly, item 2e5a: com um atalho definido em Preferences > Shortcuts (Ctrl+Alt+K), a partitura salva é a do app real com as mesmas teclas; falta a ação pela paleta e pelo menu
- [ ] `flat2-post` Add double-flat
- [ ] `transpose-up` Transpose up
- [ ] `transpose-down` Transpose down
- [ ] `pitch-up-diatonic-alterations` Diatonic pitch up (keep degree alterations)
- [ ] `pitch-down-diatonic-alterations` Diatonic pitch down (keep degree alterations)
- [ ] `full-measure-rest` Full measure rest
- [ ] `toggle-mmrest` Toggle multimeasure rests
- [ ] `toggle-hide-empty` Toggle empty staves
- [ ] `set-visible` Set visible
- [ ] `unset-visible` Set invisible
- [ ] `toggle-autoplace` Toggle automatic placement for selected elements
- [ ] `autoplace-enabled` Toggle automatic placement for entire score
- [ ] `string-above` String above (TAB)
- [ ] `string-below` String below (TAB)
- [ ] `note-input` Note input
- [ ] `toggle-insert-mode` Insert/overwrite
- [x] `note-input-by-note-name` Input by note name — só WebAssembly
- [ ] `note-input-by-duration` Input by duration
- [ ] `note-input-rhythm` Rhythm only (not pitch)
- [ ] `note-input-repitch` Re-pitch existing notes
- [ ] `note-input-realtime-auto` Real-time (metronome)
- [ ] `note-input-realtime-manual` Real-time (foot pedal)
- [ ] `note-input-timewise` Insert
- [ ] `realtime-advance` Real-time advance
- [ ] `note-longa` Longa
- [ ] `note-breve` Double whole note
- [x] `pad-note-1` Whole note
- [x] `pad-note-2` Half note
- [x] `pad-note-4` Quarter note
- [x] `pad-note-8` Eighth note
- [x] `pad-note-16` 16th note
- [x] `pad-note-32` 32nd note
- [x] `pad-note-64` 64th note
- [ ] `pad-note-128` 128th note
- [ ] `pad-note-256` 256th note
- [ ] `pad-note-512` 512th note
- [ ] `pad-note-1024` 1024th note
- [ ] `pad-note-1-TAB` Whole note
- [ ] `pad-note-2-TAB` Half note
- [ ] `pad-note-4-TAB` Quarter note
- [ ] `pad-note-8-TAB` Eighth note
- [ ] `pad-note-16-TAB` 16th note
- [ ] `pad-note-32-TAB` 32nd note
- [ ] `pad-note-64-TAB` 64th note
- [ ] `pad-note-128-TAB` 128th note
- [ ] `pad-note-256-TAB` 256th note
- [ ] `pad-note-512-TAB` 512th note
- [ ] `pad-note-1024-TAB` 1024th note
- [x] `pad-dot` Augmentation dot
- [ ] `pad-dot2` Double augmentation dot
- [ ] `pad-dot3` Triple augmentation dot
- [ ] `pad-dot4` Quadruple augmentation dot
- [x] `pad-rest` Rest
- [ ] `next-segment-element` Accessibility: Next segment element
- [ ] `prev-segment-element` Accessibility: Previous segment element
- [x] `flat` Toggle flat
- [ ] `flat2` Toggle double-flat
- [x] `nat` Toggle natural
- [x] `sharp` Toggle sharp
- [ ] `sharp2` Toggle double-sharp
- [x] `tie` Tie
- [ ] `lv` Laissez vibrer
- [ ] `add-slur` Slur
- [x] `add-marcato` Marcato — só WebAssembly (item 5b: o `.mscx` igual ao do app real)
- [x] `add-sforzato` Accent — só WebAssembly (item 5b: o `.mscx` igual ao do app real)
- [x] `add-tenuto` Tenuto — só WebAssembly (item 5b: o `.mscx` igual ao do app real)
- [x] `add-staccato` Staccato — só WebAssembly (item 5b: o `.mscx` igual ao do app real)
- [ ] `cross-staff-beaming` Cross-staff beaming
- [ ] `tuplet` Tuplet
- [x] `voice-1` Voice 1
- [x] `voice-2` Voice 2
- [ ] `voice-3` Voice 3
- [ ] `voice-4` Voice 4
- [ ] `voice-assignment-all-in-instrument` All voices on instrument
- [ ] `voice-assignment-all-in-staff` All voices on staff
- [ ] `notation-context-menu`
- [ ] `insert-staff-type-change` Staff type change
- [ ] `notation-popup-menu`
- [ ] `standard-bend` Standard bend
- [ ] `pre-bend` Pre-bend
- [ ] `grace-note-bend` Grace note bend
- [ ] `slight-bend` Slight bend
- [ ] `dive` Dive
- [ ] `pre-dive` Pre-dive
- [ ] `dip` Dip
- [ ] `scoop` Scoop
- [ ] `hammer-on-pull-off` Hammer-on/pull-off
- [ ] `show-invisible` Show &invisible
- [ ] `show-unprintable` Show f&ormatting
- [ ] `show-frames` Show &frames
- [ ] `show-pageborders` Show page &margins
- [ ] `show-soundflags` Show sound flags
- [ ] `show-irregular` Mark i&rregular measures
- [x] `notation/undo` Undo
- [x] `notation/redo` Redo — só WebAssembly
- [ ] `show-element-bounding-rects` Show element bounding rectangles
- [ ] `color-element-shapes` Color element shapes
- [ ] `show-segment-shapes` Show segment shapes
- [ ] `color-segment-shapes` Color segment shapes
- [ ] `show-skylines` Show skylines
- [ ] `show-system-bounding-rects` Show system bounding rectangles
- [ ] `show-element-masks` Show element masks
- [ ] `show-line-attach-points` Show line-attach points
- [ ] `mark-empty-staff-visibility-overrides` Mark empty staff visibility overrides
- [ ] `mark-corrupted-measures` Mark corrupted measures
- [ ] `show-gap-rests` Show gap rests
- [ ] `check-for-score-corruptions` Check for score corruptions
- [ ] `edit-strings`

## Aplicativo e janelas (34)

Fonte: `src/appshell/internal/applicationuiactions.cpp`

- [ ] `quit` Quit — WebAssembly: feito no item 2b e conferido com o código-fonte; falta comparar com a janela do app real (tela bloqueada)
- [ ] `restart` Restart
- [x] `fullscreen` &Full screen — só WebAssembly (pelo menu View e `F11`, com a marca; em tela cheia, Ctrl+T, Ctrl+N, Ctrl+W, Ctrl+3, Ctrl+PgDn e Esc de um teclado de verdade chegam ao app; comparado com o app real; item 2f2)
- [ ] `about-musescore` &About MuseScore Studio…
- [ ] `about-qt` About &Qt…
- [ ] `about-musicxml` About &MusicXML…
- [ ] `online-handbook` Online &handbook
- [ ] `ask-help` As&k for help
- [ ] `accessibility-statement` Accessibility &statement
- [ ] `revert-factory` Revert to &factory settings
- [x] `dock-restore-default-layout` Restore the &default layout — só WebAssembly
- [x] `toggle-transport` &Playback controls — só WebAssembly (esconde e mostra a barra, com a marca; item 2f1)
- [x] `toggle-noteinput` &Note input — na WebAssembly desde o item 2f1 (esconde e mostra a barra, com a marca)
- [x] `toggle-palettes` &Palettes — só WebAssembly (pelo menu View, `F9` e o Close da aba; a ordem das abas e a aba atual comparadas com o app real; item 2f1)
- [x] `toggle-instruments` &Layout — só WebAssembly (pelo menu View, `F7` e o Close da aba; item 2f1)
- [x] `inspector` Propert&ies — só WebAssembly (pelo menu View, `F8` e o Close da aba; item 2f1)
- [x] `toggle-selection-filter` S&election filter — só WebAssembly (pelo menu View e o Close da aba; abre como aba do quadro da esquerda, com Select all apagado como no app real, e o filtro de Dynamics com Ctrl+A e Delete dá o arquivo do app real; item 2f7a)
- [x] `toggle-undo-history-panel` &History — só WebAssembly (pelos menus View e Edit e o Close do título; à direita da partitura, e voltar e avançar na lista dá o arquivo do app real; item 2f7a)
- [x] `toggle-navigator` &Navigator — só WebAssembly (pelo menu View, com a marca; embaixo da partitura, guardado no `ui_settings` do espaço de trabalho como no app real; item 2f7b)
- [x] `toggle-braille-panel` &Braille — só WebAssembly (pelo menu View e `Alt+F11`, com a marca; embaixo da partitura, guardado em `[score] braillestatus` do `MuseScore4.ini` como no app real; item 2f7b)
- [x] `toggle-timeline` Tim&eline — só WebAssembly (pelo menu View e `F12`; aba do quadro de baixo com o mixer, na mesma ordem e com a mesma aba atual do app real; clicar no compasso e Delete dá o arquivo do app real; item 2f7c)
- [x] `toggle-mixer` Mixer — só WebAssembly (pelo menu View, `F10` e o botão da barra; canais, seções, menus e sons comparados com o app real; o painel não pode ser redimensionado nem desacoplado)
- [x] `toggle-piano-keyboard` Piano &keyboard — só WebAssembly (pelo menu View e `P`; aba do quadro de baixo; notas pelas teclas, também uma preta, dão o arquivo do app real; item 2f7c)
- [x] `toggle-percussion-panel` Percussion — só WebAssembly (pelo menu View e `O`; aba do quadro de baixo com a barra Write, Preview, Layout e Customize kit; abre e fecha sozinho numa pauta de percussão como no app real; item 2f7c)
- [ ] `toggle-scorecmp-tool` Score comparison tool
- [x] `toggle-statusbar` &Status bar — só WebAssembly
- [x] `preference-dialog` &Preferences… — só WebAssembly
- [x] `copy` &Copy — só WebAssembly
- [x] `cut` Cu&t — só WebAssembly
- [x] `paste` Past&e — só WebAssembly
- [x] `undo` Undo
- [x] `redo` Redo — só WebAssembly
- [x] `delete` De&lete
- [x] `cancel` — só WebAssembly

## Projeto e arquivos (15)

Fonte: `src/project/internal/projectuiactions.cpp`

- [x] `file-open` &Open… — só WebAssembly (todos os formatos do diálogo do app real; desde o item 2g também as pastas `.mscx`, com a pasta pedida ao navegador, e a pasta aberta e salva como `.mscz` igual à conversão do app real; o arquivo salvo depois comparado com a conversão do app real; o diálogo nativo do navegador ainda não foi usado)
- [x] `file-new` &New… — só WebAssembly (item 5a: o diálogo com instrumentos, armadura, fórmula de compasso, andamento, título e compositor, feito com os mesmos cliques na janela do app real; o `.mscx` salvo é igual ao dele; item 2j: Create from template com os 41 modelos do app real, quatro partituras criadas de um modelo iguais às dele)
- [ ] `file-close` &Close — WebAssembly: feito no item 2b e conferido com o código-fonte; falta comparar com a janela do app real (tela bloqueada)
- [x] `file-save` &Save — só WebAssembly
- [ ] `file-save-as` Save &as… — WebAssembly, item 2g: o tipo "Uncompressed MuseScore folder (experimental)" no seletor do navegador, a pasta salva igual à do app real (`-o`), arquivo por arquivo; o resto de Save as falta comparar com a janela do app real
- [ ] `file-save-a-copy` Save a &copy… — WebAssembly, item 2g: com o tipo de pasta, a pasta igual à do app real e a partitura continua a mesma
- [ ] `file-save-selection` Save &selection…
- [ ] `file-save-to-cloud` Save to clo&ud…
- [ ] `file-publish` Publish to &MuseScore.com… — WebAssembly, item 2i2: fora da barra da aba Publish, esperando o usuário (exceção "Muse Hub, conta e publicação online", como o 2h)
- [ ] `file-share-audio` Share on &Audio.com… — WebAssembly, item 2i2: fora da barra da aba Publish, esperando o usuário (a mesma exceção)
- [ ] `file-export` &Export… — WebAssembly, item 2c: o diálogo e os formatos de partitura (PDF, PNG, SVG, MIDI, MusicXML, Braille, MEI, MNX, LRC), comparados com o app real (janela e `-o`); item 2c2: os de áudio (MP3, WAV, OGG, FLAC, AAC), comparados com o `-o`; item 2c3: MP4, comparado com o `--score-video` (FFmpeg 8.1 apontado no `MuseScore4.ini`); item 2i2: também pelo botão Export… da aba Publish, que abre o mesmo diálogo, como no app real
- [ ] `file-convert-to-score` Convert &file…
- [ ] `project-properties` Project propert&ies… — WebAssembly: feito no item 2b e conferido com o código-fonte; falta comparar com a janela do app real (tela bloqueada)
- [x] `print` &Print… — só WebAssembly (item 2i2: também pelo botão Print… da aba Publish)
- [ ] `clear-recent` &Clear list of recent files — WebAssembly: feito no item 2b e conferido com o código-fonte; falta comparar com a janela do app real (tela bloqueada)

## Reprodução (21)

Fonte: `src/playback/internal/playbackuiactions.cpp`

- [x] `play` Play — só WebAssembly (do início, de uma nota ou compasso selecionado, e continuando depois de uma pausa; som comparado com a exportação de áudio do app real, e cursor e tempo com a reprodução ao vivo dele; `play-from-selection`, Shift+Espaço, que não está nesta lista, também foi comparado)
- [ ] `play-from-selection` Play from selection
- [ ] `pause` Pause
- [x] `pause-and-select` Pause and select — só WebAssembly
- [ ] `stop` Stop
- [x] `rewind` Rewind — só WebAssembly (pelo botão da barra de reprodução)
- [x] `loop` Loop playback — só WebAssembly (loop a partir de uma seleção, ligar e desligar; marcadores e cursor comparados com a reprodução ao vivo do app real)
- [x] `metronome` Metronome — só WebAssembly (som comparado com a exportação de áudio do app real com o metrônomo ligado)
- [x] `playback-setup` Playback setup — só WebAssembly (pelo menu View e pelo menu do mixer; o diálogo é igual ao do app real sem Muse Sounds instalados)
- [ ] `midi-on` Enable MIDI input — WebAssembly, item 2e4a: a entrada MIDI pelo Web MIDI do navegador, e a opção "Enable MIDI input" de Preferences > Note input (desligada, as notas MIDI são ignoradas), com um teclado simulado; falta comparar com a entrada MIDI do app real (sem aparelho nem porta virtual neste computador); item 2e4c: Preferences > MIDI mappings (uma tecla ou um controle do teclado MIDI ligado a uma ação), o arquivo midi_mappings.xml igual ao do app real e a ação de uma tecla mapeada comparada com as mesmas ações pelas teclas no app real
- [ ] `midi-input-written-pitch` Written pitch
- [ ] `midi-input-sounding-pitch` Sounding pitch
- [x] `repeat` Play repeats — só WebAssembly (desligado: som comparado com a exportação do app real com a opção desligada)
- [x] `play-chord-symbols` Play chord symbols — só WebAssembly (ligado e desligado, comparados com a exportação do app real)
- [x] `toggle-hear-playback-when-editing` Hear playback when editing — só WebAssembly (o som do app real não foi gravado; ver `docs/EVIDENCE.md`)
- [ ] `pan` Pan score automatically
- [x] `countin` Enable count-in when playing — só WebAssembly (cursor comparado com a reprodução ao vivo do app real; o som da contagem do app real não foi gravado)
- [x] `loop-in` Set loop marker left — só WebAssembly (pelo menu da barra de reprodução, comparado ao vivo)
- [x] `loop-out` Set loop marker right — só WebAssembly (pelo menu da barra de reprodução, comparado ao vivo)
- [ ] `playback-reload-cache` Reload playback cache
- [ ] `clear-online-sounds-cache` Clear online sounds cache for this score

## Áudio (3)

Fonte: `src/framework/audio/main/internal/audiouiactions.cpp`

- [ ] `audio/dev/use-workermode`
- [ ] `audio/dev/use-drivermode`
- [ ] `audio/dev/use-workerrpcmode`

## Instrumentos (2)

Fonte: `src/instrumentsscene/internal/instrumentsuiactions.cpp`

- [x] `instruments` Add/remove instruments… — só WebAssembly (item 5a: pelo Layout > Add > New instrument, adicionar e remover, e Replace instrument no painel, com os mesmos cliques na janela do app real; o `.mscx` salvo é igual ao dele; item 7e: a tecla I abre "Add or remove instruments" no app real e na web, e numa tela de toque estreita o botão "Add/remove instruments" junto aos botões da gaveta abre o mesmo diálogo, `keys/instruments-check.mjs`)
- [x] `change-instrument` Select instrument… — só WebAssembly (item 5c: o `.mscx` igual ao do app real; o Select instrument… do menu de contexto)

## Paletas (6)

Fonte: `src/palette/internal/paletteuiactions.cpp`

- [x] `masterpalette` &Master palette… — só WebAssembly (pelo menu View e `Shift+F9`; o diálogo do app real, na frente da partitura como no Windows, e dentro da página no tablet; aplicar uma armadura e um acento por ele dá o arquivo do app real; item 2f7d)
- [ ] `palette-search` Palette search
- [ ] `time-signature-properties` Time signature properties…
- [ ] `customize-kit` Customize kit…
- [ ] `apply-current-palette-element` Apply current palette element
- [ ] `show-keys` Insert special characters…

## Plugins e extensões (2)

Fonte: `src/framework/extensions/internal/extensionsuiactions.cpp`

- [x] `manage-plugins` &Manage plugins… — só WebAssembly (item 2i4: Plugins > Manage plugins… abre Home > Plugins, como no app real)
- [ ] `extensions-show-apidump` Show API dump

## Espaços de trabalho (3)

Fonte: `src/framework/workspace/internal/workspaceuiactions.cpp`

- [x] `select-workspace` Select workspace — só WebAssembly
- [x] `configure-workspaces` Edit workspaces… — só WebAssembly
- [x] `create-workspace` Create new workspace — só WebAssembly

## Navegação por teclado (17)

Fonte: `src/framework/ui/internal/navigationuiactions.cpp`

- [ ] `nav-dev-show-controls`
- [ ] `nav-next-section`
- [ ] `nav-prev-section`
- [ ] `nav-next-panel`
- [ ] `nav-prev-panel`
- [ ] `nav-next-tab`
- [ ] `nav-prev-tab`
- [ ] `nav-right`
- [ ] `nav-left`
- [ ] `nav-up`
- [ ] `nav-down`
- [ ] `nav-escape`
- [ ] `nav-trigger-control`
- [ ] `nav-first-control`
- [ ] `nav-last-control`
- [ ] `nav-nextrow-control`
- [ ] `nav-prevrow-control`

## Várias janelas (1)

Fonte: `src/framework/multiwindows/internal/multiwindowsuiactions.cpp`

- [ ] `multiwindows-dev-show-info` &Multiinstances

## MuseSampler (2)

Fonte: `src/framework/musesampler/internal/musesampleruiactions.cpp`

- [ ] `musesampler-check` Check MuseSampler
- [ ] `musesampler-reload` Reload MuseSampler

## Atualizações (1)

Fonte: `src/framework/update/internal/updateuiactions.cpp`

- [ ] `check-update` Check for &update

## VST (2)

Fonte: `src/framework/vst/internal/vstuiactions.cpp`

- [ ] `vst-use-oldview` Use old view
- [ ] `vst-use-newview` Use new view
