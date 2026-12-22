# Escrever cantando ou tocando: resultado da prova L26e1

22/12/2026. Prova feita sem mexer no app, neste branch descartável. A meta era **95% das notas certas** e até 2% de notas a mais.

## Resposta curta

- **Tocar a nota: passou.** 99,6% das notas certas, com a oitava, e 0,7% de notas a mais. Em sala, 97,5% certas e 2,9% a mais, um pouco acima do limite.
- **Cantar: não passou.** 83% das notas certas. Nas notas com mais de 0,3 segundo, 92%.
- **Conversa vira nota.** Toda gravação de fala escreveu alguma coisa, perto de 146 notas por minuto. O microfone só pode ouvir com o botão apertado.
- **É rápido:** a nota certa aparece cerca de 0,13 segundo depois de tocada. O detector tem 33 KB, não custa nada e o áudio não sai do aparelho.

## Os números

Pessoas e instrumentos que o detector nunca tinha ouvido:

| | Som limpo | Sala | Microfone longe |
|---|---|---|---|
| Tocar (7 instrumentos, 1.008 notas) | **99,6%** | 97,5% | 86,6% |
| Cantar (14 pessoas, 757 notas), descontando a afinação da pessoa | **82,6%** | 81,1% | 75,0% |
| Cantar, sem descontar | 76,8% | 74,4% | 69,4% |

Cantando, o acerto depende de quanto a nota dura (som limpo):

| Menos de 0,15 s | De 0,15 a 0,3 s | Mais de 0,3 s |
|---|---|---|
| 65% | 83% | 92% |

## O que isso ensina

1. **O canto erra porque a voz humana fica entre duas notas.** Nas gravações de ajuste, em 49 de 70 notas erradas o detector ouviu a altura certa, com menos de meio semitom de diferença; a pessoa é que estava no meio do caminho.
2. **Nem músicos concordam.** Os dois que anotaram as gravações só escreveram a mesma nota em 73% dos casos. A tabela conta só as notas em que os dois concordam.
3. **O resultado muda muito de pessoa para pessoa:** de 63% a 95%.
4. **Cantar nota por nota deve ir melhor** que estas gravações, que são canções com letra. Isso não foi medido.
5. **Notas repetidas:** tocando, nenhuma se perdeu com som limpo; cantando, 10% das repetidas emendaram na anterior.

## Recomendação

Vale construir para **quem toca um instrumento**. Para quem canta, só como ajuda, com correção fácil.

## Limites

- As melodias tocadas foram montadas com notas soltas, gravadas em estúdio e cortadas a cada nova nota. Uma pessoa tocando ligado, ou com o celular por perto, deve ir pior.
- Só um som por vez: piano e violão com acordes não foram testados.
- O canto veio de só 29 pessoas, em 7 idiomas, nenhuma em português.
- As regras saíram das gravações de treino (15 pessoas e 7 instrumentos) e foram congeladas antes da conta final.
- O microfone do iPhone não foi testado.
- O Basic Pitch, que o plano deixava de reserva para o caso de o canto não passar, não foi medido: a prioridade passou a ser a fala.

## Como repetir

```bash
python montar_canto.py <pasta>
```
```bash
PITCHY=<pasta>/node_modules/pitchy/index.js node provar_canto.mjs ouvir <pasta> 0 1
```
```bash
node provar_canto.mjs contar <pasta> --half prova --each
```

Gravações, fora do Git: vocadito (`zenodo.org/records/5578807`) e TinySOL (`zenodo.org/records/3685367`), as duas CC BY 4.0. Detector de altura: `pitchy` 4.1.0, MIT.
