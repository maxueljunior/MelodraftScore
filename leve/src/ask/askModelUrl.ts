// "What do you want to do?" (item L45): the file of the small model of the app's language. Portuguese and English share one;
// each other language has its own, taught apart, so teaching one never changes the answers in another.
import spanish from '../models/ask-small-es.bin?url';
import small from '../models/ask-small.bin?url';

export const modelUrl = (lang: string): string => (lang === 'es' ? spanish : small);
