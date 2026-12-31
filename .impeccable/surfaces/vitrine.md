# Vitrine (vitrine.melodraft.com)

- **Mode:** Experience on the wall and on a profile; Operate on sign-in, the profile form and the report.
- **World:** the inks and the typeface of DESIGN.md on a white ground. **Chosen by the owner on 2026-12-31**, "2. Mural",
  among five drawn versions, because the first one (a record shop: crate, sleeves, gatefold) "não ficou incrível": they asked
  for something modern and easy to use, in the colours we have. The record shop is an anti-reference now.
- **Thesis:** the people are the page. A wall of pictures, one for each person, and nothing between it and the visitor.
- **First view:** the bar with a large search, the filters as pills, and the wall. The first tile is the largest; the third
  is tangerine and invites to publish. With no profile yet, a drawing for each kind of person leads to publishing: never an
  invented person.
- **Pictures:** a photo or logo when the person has one; else one of fourteen drawings (`vitrine/src/art.ts`) in one of seven
  grounds. Both are served as images, so a tile treats them the same way.
- **The tag** (white, at the foot of a tile) holds the name, what they do, the city and the star. Nothing is written over a
  picture without it.
- **One tangerine action per view:** publish on the wall, the star on a profile, "Publish" on the form.
- **Search:** answers while one types, by name, city, kind and phrase. Without the script it is a plain form.
- **Motion:** tiles go from their old place to the new one when the search changes; the tile that was touched becomes the
  picture of the profile. With reduced motion everything is already in place.
- **Signing in:** Google, Microsoft (with "Hotmail, Outlook" written), Discord and e-mail come first; the device's own key is
  after them. A button is there only when its way works (`docs/VITRINE-LOGIN.md`).
- **What breaks it, and is tested** (`vitrine/tests/pages.test.ts`): eight sizes in seven languages, 0, 1, 2, 3 and 40 people,
  long names, letters twice as large, no script, a finger's targets, words out of a tile or under its star.
- **Detector:** its notes on radius, colour and type steps here are the departures written in DESIGN.md, "The Vitrine's wall".
