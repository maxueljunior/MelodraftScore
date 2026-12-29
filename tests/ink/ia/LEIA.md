# IA do Desenhar: a prova (2026-12-29)

Uma rede pequena (631 mil pesos, 0,67 MB) que diz o que é cada traço de um compasso (haste, cabeça, barra, sinal, pausa...) e quais traços andam juntos. `decode.py` monta as notas com isso, e `mix.ts` junta com o leitor de hoje: escreve quando é provável que esteja certo, pergunta quando não é. **Não está no app.** O resultado e o que falta estão em `docs/CANETA.md`, "A prova da IA".

Os desenhos (HOMUS e MUSCIMA++) e os modelos treinados ficam fora do repositório. Para repetir, com `D` uma pasta fora daqui e um Python com `torch numpy scipy scikit-image`:

1. `python3 tests/ink/muscima.py <MUSCIMA>/v2.0/data/annotations $D/mus`
2. `node tests/ink/run.mjs ia/scenes $D/teach/people.json people 5000 1 --teach` (e `hands.json hands 3000 1`)
3. `node tests/ink/run.mjs ia/homusMeasures <HOMUS> $D/teach/homusOdd.json odd 7000 77 --teach` e o mesmo com `$D/teach/odd.pens.json odd 1 1 --pens` (`teach` no lugar de `odd` deixa 10 músicos de fora, para ajustar)
4. `node tests/ink/run.mjs pages $D/mus --homus=<HOMUS> --dump=$D/dump/odd.json` (`--apart` para os pares; `--pens=teach` e `--pens=dev` para ajustar)
5. `INK_IA=$D python tests/ink/ia/train.py out=$D/Z1.pt min=45 page=6,13,17 pens=odd set=Odd` (um por grupo de páginas: `6,13,17`, `2,3,16`, `1,7,18,4,5,8,11`, `9,10,12,14,15,20`; cada um é medido só nas páginas que não viu)
6. `predict.py desenhos.json p.json modelo.pt page=...`, `decode.py desenhos.json p.json ia.json`
7. `pages ... --ai=ia.json --rows=linhas.json`, `fit.py pesos.json linhas.json:1` (nos ímpares) e `pages ... --ai=ia.json --weights=pesos.json --t=0.5`

`export.py` faz o arquivo do modelo para `net.mjs`, que o roda em JavaScript puro.

**Os músicos pares já foram vistos por esta IA.** Mudar algo por causa do que eles mostraram e medir neles de novo não é mais prova.

## A página das pessoas (`pagina/`)

`python3 tests/ink/ia/pagina/monta.py saida.html` monta uma página num arquivo só: dez compassos para copiar, com dedo, caneta ou mouse. No fim, a pessoa manda um arquivo com os traços; nada é enviado sozinho. `ia/pagina/pessoas` junta os arquivos, e `pages --set=pessoas` mede (a ordem das notas é o que conta, não o lugar exato). Os arquivos das pessoas ficam fora do repositório. Os contornos em `glifos.json` vêm da fonte Leland (SIL Open Font License 1.1).
