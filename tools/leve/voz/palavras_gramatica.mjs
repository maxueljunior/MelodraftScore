// Item L26b: the words of the grammar, for pedacos.py.
import { Grammar } from '../../../leve/src/voice/grammar.ts';

console.log(JSON.stringify({ pt: new Grammar('pt').words, en: new Grammar('en').words }));
