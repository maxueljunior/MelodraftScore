// A busca. Sem serviço externo: compara as palavras da pessoa com o dicionário (dados.js), aceitando erro de digitação.
var Busca = (() => {
  const limpa = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(.)\1{2,}/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  // Palavras que não dizem o que a pessoa quer
  const VAZIAS = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas num numa e ou que qual quais com para pra pro por pelo pela ' +
    'ao aos se eu me meu minha meus minhas seu sua voce quero queria preciso gostaria como faco fazer faz posso consigo tem ter ha onde fica cade ' +
    'colocar coloco botar boto bota adicionar adiciono inserir escrever escrevo usar uso cima isso esse essa este esta aqui ' +
    'the an of in on at to for and or with my your i me how do does can could is are be it its this that there where want need would like ' +
    'please add put insert write make use what which').split(' '));
  // Dizem com o quê ou para quem, e não o que a pessoa quer: pesam pouco quando a função não as conhece
  const CONTEXTO = new Set(('nota notas note notes partitura score musica music piano violao guitarra guitar violino violin flauta flute teclado keyboard ' +
    'aluno alunos aluna student students crianca criancas kids mao hand direita esquerda right left jeito').split(' '));
  const APAGA = /^(apag|tir[aeo]|remov|delet|exclu|limp|eras|clear)/;
  const raiz = (t) => t.length < 4 ? t : t.replace(/(z?inh[oa]s?)$/, 'o').replace(/(coes|cao)$/, 'ca').replace(/(oes|ao)$/, 'a').replace(/ns$/, 'm').replace(/([^s])s$/, '$1')
    .replace(/(ando|endo|indo|ings?)$/, '').replace(/[aeio]r?$/, '') || t;
  const partes = (s) => limpa(s).split(' ').filter(Boolean);
  const uteis = (s) => { const p = partes(s); const u = p.filter((t) => !VAZIAS.has(t)); return u.length ? u : p; };

  // Distância de edição, com troca de letras vizinhas (Damerau), que para cedo
  const distancia = (a, b, teto) => {
    if (Math.abs(a.length - b.length) > teto) return teto + 1;
    let ante = [], linha = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const nova = [i]; let menor = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, ante[j - 2] + 1);
        nova.push(v); menor = Math.min(menor, v);
      }
      if (menor > teto) return teto + 1;
      ante = linha; linha = nova;
    }
    return linha[b.length];
  };
  const semVogal = (t) => t.replace(/[aeiou]/g, '');
  const parecidas = new Map();
  const parecida = (q, t, fim) => {
    if (q === t) return 1;
    const chave = q + '|' + t + (fim ? '|' : '');
    let v = parecidas.get(chave);
    if (v !== undefined) return v;
    v = 0;
    if (/^\d/.test(q) || /^\d/.test(t)) v = 0;
    else if (raiz(q) === raiz(t) && raiz(q).length > 2) v = 0.96;
    else {
      const menor = Math.min(q.length, t.length);
      const teto = menor >= 8 ? 2 : menor >= 4 ? 1 : 0;
      const d = teto ? distancia(q, t, teto) : 9;
      if (d <= teto) v = d === 1 ? 0.88 : 0.76;
      else if (fim && q.length >= 3 && t.startsWith(q)) v = 0.8;
      // Escrito sem vogais, como em mensagem: "numrs"
      else if (q.length >= 3 && q.length < t.length && q[0] === t[0] && semVogal(q).length >= 3 && semVogal(q) === semVogal(t)) v = 0.8;
      if (v && q[0] !== t[0]) v -= 0.12;
    }
    parecidas.set(chave, v);
    return v;
  };

  let funcoes = [], peso = new Map(), maior = 1;
  const monta = (lista) => {
    funcoes = lista.map((f) => {
      const frases = f.frases.map((s) => ({ texto: limpa(s), tokens: uteis(s) }));
      // Palavras centrais: as que se repetem nas frases da função ("dedo" na Digitação)
      const vezes = new Map();
      for (const x of frases) for (const t of new Set(x.tokens.filter((t) => !CONTEXTO.has(t)).map(raiz))) vezes.set(t, (vezes.get(t) || 0) + 1);
      return { ...f, frases, tokens: new Set(frases.flatMap((x) => x.tokens)), centrais: new Set([...vezes].filter(([t, n]) => n >= 4).map(([t]) => t)) };
    });
    const conta = new Map();
    for (const f of funcoes) for (const t of new Set([...f.tokens].map(raiz))) conta.set(t, (conta.get(t) || 0) + 1);
    for (const f of funcoes) for (const t of f.centrais) if (conta.get(t) > 2) f.centrais.delete(t);
    maior = Math.log(1 + funcoes.length);
    peso = new Map([...conta].map(([t, n]) => [t, Math.max(0.25, Math.log(1 + funcoes.length / n) / maior)]));
  };
  const pesoDe = (t) => peso.get(raiz(t)) ?? null;

  const procura = (texto) => {
    const inteiro = limpa(texto);
    const q = uteis(texto);
    if (!inteiro) return { tipo: texto.trim() ? 'nada' : 'vazio', achados: [] };
    // O peso de cada palavra da pessoa: o da palavra do dicionário mais parecida; uma desconhecida pesa bastante
    const vocab = [...new Set(funcoes.flatMap((f) => [...f.tokens]))];
    const pq = q.map((t, i) => {
      const p = pesoDe(t); if (CONTEXTO.has(t)) return 0.2; if (p !== null) return p;
      let melhor = 0, w = 1.3;
      for (const v of vocab) { const s = parecida(t, v, i === q.length - 1); if (s > melhor) { melhor = s; w = pesoDe(v); } }
      return w;
    });
    const total = pq.reduce((a, b) => a + b, 0);
    const notas = funcoes.map((f) => {
      let cobreQ = 0;
      q.forEach((t, i) => { let m = 0; for (const v of f.tokens) m = Math.max(m, parecida(t, v, i === q.length - 1)); cobreQ += pq[i] * m; });
      cobreQ /= total;
      // Menos de metade do pedido reconhecido: responder seria chutar, a não ser que a palavra central da função esteja ali
      const central = [...f.centrais].some((c) => q.some((t) => raiz(t) === c || parecida(t, c, false) >= 0.88));
      let melhor = central ? Busca.CERTEZA : 0;
      if (central || cobreQ >= 0.42) for (const fr of f.frases) {
        if (fr.texto === inteiro || fr.tokens.join(' ') === q.join(' ') && fr.texto === fr.tokens.join(' ')) { melhor = 1.05; break; }
        let c = 0, s = 0;
        for (const v of fr.tokens) { const w = pesoDe(v); s += w; let m = 0; q.forEach((t, i) => { m = Math.max(m, parecida(t, v, i === q.length - 1)); }); c += w * m; }
        const cobreF = c / s;
        melhor = Math.max(melhor, cobreF ** 0.45 * cobreQ ** 0.55);
      }
      return { f, nota: melhor };
    }).filter((x) => x.nota > 0.3).sort((a, b) => b.nota - a.nota);
    const [um, dois] = notas;
    const perto = notas.filter((x) => !x.f.nao);
    if (!um || um.nota < Busca.TALVEZ) return { tipo: 'nada', achados: [] };
    // "Apagar os números dos dedos": o assunto é a Digitação, mas o pedido é apagar. As duas aparecem.
    if (q.some((t) => APAGA.test(t)) && q.length > 1 && um.nota <= 1 && !um.f.nao && !um.f.frases.some((x) => x.tokens.some((t) => APAGA.test(t)))) {
      const apagar = funcoes.find((f) => f.id === 'action://notation/delete');
      return { tipo: 'duvida', achados: [apagar, ...perto.filter((x) => x.f !== apagar).slice(0, 2).map((x) => x.f)], apagar: true };
    }
    const folga = um.nota - (dois?.nota ?? 0);
    // Uma palavra só, que serve a três funções ou mais ("compasso"): mostrar as opções
    const varios = q.length === 1 && um.nota <= 1 && funcoes.filter((f) => !f.nao && [...f.tokens].some((t) => raiz(t) === raiz(q[0]))).length >= 3;
    if (!varios && um.nota >= Busca.CERTEZA && (folga >= Busca.FOLGA || um.nota > 1)) {
      const outros = perto.filter((x) => x.f !== um.f && x.nota >= Busca.TALVEZ && q.some((t) => !CONTEXTO.has(t) && [...x.f.tokens].some((v) => parecida(t, v, false) >= 0.95))).slice(0, 2).map((x) => x.f);
      return { tipo: um.f.nao ? 'naofaz' : 'certo', achados: [um.f], outros };
    }
    const lista = perto.filter((x) => x.nota >= Math.max(Busca.TALVEZ, um.nota * 0.72)).slice(0, 4).map((x) => x.f);
    return lista.length ? { tipo: 'duvida', achados: lista } : { tipo: 'nada', achados: [] };
  };
  return { monta, procura, limpa, CERTEZA: 0.74, TALVEZ: 0.52, FOLGA: 0.07, notas: () => funcoes };
})();

// As funções prontas para a busca: o nome e o caminho saem do menu do app
var FUNCOES = (() => {
  const caminhos = new Map();
  const anda = (lista, ate) => { for (const m of lista) { if (!m) continue; const p = [...ate, m]; if (m.sub) anda(m.sub, p); else if (!caminhos.has(m.c)) caminhos.set(m.c, p); } };
  anda(MENUS, []);
  const linhas = (t) => t.trim().split('\n').map((l) => l.split('@'));
  const frases = (pt, en) => [...pt.split(';'), ...en.split(';')];
  const semPontos = (s) => s.replace(/(\.\.\.|…)$/, '');
  const saida = [];
  for (const [id, pt, en, fpt, fen] of linhas(FUNCOES_TXT)) {
    const p = caminhos.get(id);
    if (!p || p.at(-1).off) throw new Error('fora do menu: ' + id);
    saida.push({ id, menu: p.map((m) => m.c), nome: { pt: semPontos(p.at(-1).pt), en: semPontos(p.at(-1).en) }, caminho: { pt: p.map((m) => m.pt), en: p.map((m) => m.en) },
      serve: { pt, en }, frases: [semPontos(p.at(-1).pt), semPontos(p.at(-1).en), ...frases(fpt, fen)] });
  }
  for (const [id, cpt, cen, pt, en, fpt, fen] of linhas(FORA_TXT)) {
    const c = { pt: cpt.split('>'), en: cen.split('>') };
    saida.push({ id, nome: { pt: c.pt.at(-1), en: c.en.at(-1) }, caminho: c, serve: { pt, en }, frases: frases(fpt, fen) });
  }
  for (const [id, pt, en, ajuda, fpt, fen] of linhas(NAO_TXT)) saida.push({ id, nao: true, ajuda, serve: { pt, en }, frases: frases(fpt, fen) });
  return saida;
})();
Busca.monta(FUNCOES);
