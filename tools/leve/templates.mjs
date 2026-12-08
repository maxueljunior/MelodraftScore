// Item L10a2: MuseScore's score templates (share/templates, as the desktop app installs them), in one file of the
// engine's data folder, res/templates.json, which the New score dialog downloads only when its tab "Create from
// template" opens. Each template is an .mscx folder (the score and its style, mixer and view settings; its thumbnail is
// left out: the dialog draws its preview, and a score made from it is saved with a thumbnail of its own).
//   { categories: [English title], templates: [{ category: index, title, path, files: { name: text } }] }
// In categories.json's order (TemplatesRepository::readTemplates); `title` is what TemplatesModel lists (the template's
// meta title: MscMetaReader takes the first title text, then the workTitle tag), `path` the .mscx's path in the
// folder, and `files` the folder's text files by their path in it.
//   node tools/leve/templates.mjs <share/templates> <res folder>
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const [source, out] = process.argv.slice(2);
if (!source || !out) {
  console.error('usage: node templates.mjs <share/templates> <res folder>');
  process.exit(1);
}

const list = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? list(full) : [full];
  });

/** XML text as MscMetaReader's readText leaves it, then simplified (whitespace runs to one space) */
const unescape = (text) =>
  text
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

function metaTitle(xml) {
  // (a <Text> may have its <eid> first)
  const text = /<Text>(?:(?!<\/Text>)[\s\S])*?<style>(?:title|2)<\/style>(?:(?!<\/Text>)[\s\S])*?<text>([\s\S]*?)<\/text>/.exec(xml);
  if (text) return unescape(text[1]);
  const tag = /<metaTag name="workTitle">([\s\S]*?)<\/metaTag>/.exec(xml);
  return tag ? unescape(tag[1]) : '';
}

const categories = JSON.parse(readFileSync(join(source, 'categories.json'), 'utf8'));
const pack = { categories: categories.map((c) => c.title), templates: [] };
categories.forEach((category, index) => {
  for (const path of category.files) {
    const folder = dirname(join(source, path));
    const files = {};
    for (const file of list(folder).sort()) {
      const name = relative(folder, file).split('\\').join('/');
      if (name.startsWith('Thumbnails/')) continue;
      files[name] = readFileSync(file, 'utf8');
    }
    const title = metaTitle(files[path.split('/').pop()]);
    // TemplatesModel::load lists only templates with a title
    if (title) pack.templates.push({ category: index, title, path: path.split('/').pop(), files });
  }
});
const json = JSON.stringify(pack);
writeFileSync(join(out, 'templates.json'), json);
console.log(`${pack.templates.length} templates in ${pack.categories.length} categories, ${(json.length / 1e6).toFixed(2)} MB, in ${join(out, 'templates.json')}`);
