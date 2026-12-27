// "What do you want to do?" (item L45): the file of the small model of the app's language. Portuguese and English share one;
// each other language has its own, taught apart, so teaching one never changes the answers in another.
import german from '../models/ask-small-de.bin?url';
import spanish from '../models/ask-small-es.bin?url';
import french from '../models/ask-small-fr.bin?url';
import japanese from '../models/ask-small-ja.bin?url';
import chinese from '../models/ask-small-zh.bin?url';
import small from '../models/ask-small.bin?url';

const OWN: Partial<Record<string, string>> = { es: spanish, fr: french, de: german, ja: japanese, zh: chinese };
export const modelUrl = (lang: string): string => OWN[lang] ?? small;
