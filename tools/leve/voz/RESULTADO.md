# Escrever falando: resultado da prova L26a1

22/12/2026. Prova feita sem mexer no app, neste branch descartável. A meta combinada era **95% das notas certas** e quase nenhuma nota escrita sem querer.

## Resposta curta

- **Português: não passou.** O melhor resultado foi 72% das notas certas, com som limpo e vozes que o teste nunca tinha ouvido.
- **Inglês: chegou perto, mas não passou.** O melhor foi 92%, com som limpo.
- **Notas escritas sem querer: passou.** Em conversa comum, cerca de 2% das frases, ou menos, escreveram algo com som limpo ou em sala (5% com microfone longe). Com gravações de pessoas de verdade, 1 de 300.
- **Falta medir o que mais importa:** o reconhecedor do navegador (Google e Apple) e uma pessoa de verdade ditando notas. Os dois não dão para testar aqui.

## Notas certas, por reconhecedor

Frases e vozes separadas só para a prova. "Sala" é um eco e um ruído leves. "Longe" é o microfone longe da boca.

| Reconhecedor | Português, limpo | Português, sala | Inglês, limpo | Inglês, sala |
|---|---|---|---|---|
| **Vosk**, roda no aparelho, só com as nossas palavras | **72%** | 66% | **92%** | 84% |
| Whisper grande, com lista de palavras (o mesmo modelo que o Cloudflare oferece) | 51% | 36% | 90% | não medido |
| Whisper grande, sem lista | 29% | não medido | 77% | não medido |
| Whisper pequeno, com lista | 53% | 53% | 87% | 83% |
| Whisper pequeno, sem lista | 6% | 6% | 65% | 54% |

Com o microfone longe, o Vosk cai para 41% em português e 70% em inglês.

As linhas do Vosk usam três velocidades de fala (282 notas em português e 423 em inglês por lugar). As do Whisper usam só a velocidade normal (94 notas por lugar), então uma diferença de poucos pontos entre linhas não quer dizer nada.

## O que isso ensina

1. **O problema é o nome das notas em português.** São palavras curtas que soam como outras: "sol" vira "sou", "dó semínima" vira "doce mínima", "sol e lá" vira "só ir lá". As mesmas vozes, falando frases comuns, têm só de 0% a 9% das palavras erradas.
2. **A lista de palavras muda tudo.** Sem ela, um reconhecedor geral quase não acerta em português. No navegador, só o Chrome e o Edge de computador aceitam essa lista. O iPhone e o Android não aceitam, e são justamente onde a voz mais ajudaria. É o maior risco do plano.
3. **A voz de quem fala pesa muito.** Com as duas vozes usadas para ajustar o teste, o Vosk chega a 88% nas mesmas frases, e o Whisper grande a 65%. Vozes diferentes dão resultados bem diferentes.
4. **Falar no ritmo (L26f) só parece possível em inglês.** O Vosk achou o lugar de todas as notas e acertou o nome em 97%, com erro de tempo de até 0,07 segundo. Em português achou o nome de só 28%.

## Recomendação

1. **Não construir a função ainda.**
2. **Fazer a página de teste do navegador (L26a2).** São uns 5 minutos do usuário no Chrome e no iPhone, lendo estas frases em voz alta. É a única medida que falta e pode mudar a conclusão, para melhor ou para pior.
3. **Se o português ficar abaixo de 90% ali, trocar a ordem:** fazer primeiro a etapa de cantar ou tocar a nota (L26e). Ela mede a altura do som, não a palavra. Por isso não depende do idioma, não manda áudio para ninguém e não custa nada. O acerto dela ainda não foi medido.
4. **Não lançar só em inglês por enquanto:** 92% é o número com som limpo, e em sala já cai para 84%.

O Whisper no Cloudflare continua fora: em português acerta menos que o Vosk, custa depois de uns 214 minutos por dia e manda o áudio para fora.

## Limites desta prova

- **As vozes são sintéticas**, e são poucas: quatro em português, seis em inglês. Não é certo que uma pessoa de verdade se saia melhor ou pior.
- **Não achei gravações livres de pessoas ditando notas.** As gravações de pessoas serviram só para contar notas escritas sem querer.
- As frases, o gabarito e o leitor que transforma fala em notas são do mesmo autor. Pessoas de verdade vão falar de jeitos que não previ.
- Uma regra do leitor em inglês ("an A flat") foi corrigida depois de ver uma frase da prova. Isso subiu o Vosk em inglês, limpo, de 90% para 92%. As outras regras saíram das frases de treino. As três últimas, do Whisper em português, foram escritas quando eu já tinha visto erros dele na prova; os números do Whisper pequeno não mudaram com elas.
- O leitor foi pouco ajustado para o Whisper: só com frases de treino. Um leitor que aceite palavras de som parecido ("sou" por "sol") pode melhorar o português. Quanto, não foi medido.
- O Whisper é só um substituto do reconhecedor do navegador. O do Google e o da Apple podem ser melhores ou piores.

## Tamanho e memória do Vosk

Modelo de 31 MB em português e 40 MB em inglês. No teste, fora do navegador, usou de 155 a 286 MB de memória e ouviu bem mais rápido que a fala (menos de 0,2 segundo de trabalho por segundo de áudio).

## Como repetir

Precisa de Python com `vosk`, `piper-tts`, `numpy` e `faster-whisper`, e dos modelos em `<pasta>/models` e `<pasta>/voices`, fora do Git.

```bash
python falar.py <pasta> pt pt_BR-jeff-medium
```
```bash
python ouvir.py <pasta> pt conversa <pasta>/wav/pt/pt_BR-jeff-medium/index.json saida.json
```
```bash
python ouvir_geral.py <pasta> pt small com <pasta>/wav/pt/pt_BR-jeff-medium/index.json saida.json
```
```bash
node contar.mjs pt saida.json --show
```
```bash
node ritmo.mjs saida.json
```

`node contar.mjs --texto` confere só o leitor, sem áudio.

## De onde vieram as vozes e os modelos

Nada disto está no Git, só os scripts e os números.

- Vozes Piper em português: `cadu` e `faber` (ajuste) e `jeff` (prova), CC0; `edresson` (prova), CC BY 4.0.
- Vozes Piper em inglês: `kristin` (ajuste), domínio público; `libritts_r`, CC BY 4.0, falantes 3 e 92 (ajuste) e 157, 421 e 700 (prova; o Whisper ouviu só 157 e 700).
- Gravações de pessoas: FLEURS, do Google, CC BY 4.0, 150 por idioma.
- Reconhecedores: `vosk-model-small-pt-0.3`, `vosk-model-small-en-us-0.15` e Whisper `small` e `large-v3-turbo`.
