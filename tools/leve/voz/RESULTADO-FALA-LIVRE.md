# Escrever falando, terceira tentativa: fala livre, ouvida no nosso servidor (L26h)

25/12/2026. Quem testou o link achou a voz lenta e robotizada: era preciso falar como quem dá comandos, e esperar. O usuário pediu que ela pegue qualquer fala e escreva quase na hora, com uma IA aberta no servidor dele. Este arquivo é a prova disso. Tudo no branch da voz.

## Resposta curta

- **A meta era 90% de pedidos certos em frases nunca vistas. Com som, não foi atingida:** 64% a 87% em português e 84% a 85% em inglês, conforme a voz.
- **O entendimento chega lá:** com o texto certo, 92% em português e 90% em inglês. O que derruba o total é a audição ("coxias" por colcheias, "mandamento" por andamento), pior numa das duas vozes em português.
- **Conversa comum não escreve nada:** nenhuma ação errada em 320 frases.
- **O navegador estragava parte do que o servidor acertaria**, com quem não fala num volume parelho: cortava frases no meio e tomava frases da própria pessoa como de outra. Consertado depois da prova; ver abaixo.
- **Falta a voz de pessoas de verdade ditando.** Todas as vozes desta prova são sintéticas.

## Como a prova foi feita

- 160 frases novas (`livres-guarda4.json`), escritas por um modelo de linguagem como pessoas diferentes pediriam. A resposta certa de cada uma foi escrita antes de rodar qualquer coisa; 12 saíram por não terem resposta certa, e sobraram 148 (75 em português, 73 em inglês).
- Faladas por vozes sintéticas, com som limpo e com som de sala. As frases são novas; as duas vozes em português já tinham servido para escolher o reconhecedor, e a do inglês não.
- Mandadas ao servidor real (https://voice.melodraft.com), com o código parado: a primeira passada é a que vale.
- Certo é a frase inteira certa: as notas, as figuras, as oitavas e a ação pedida.

## Pedidos certos

| | Na primeira vez (vale) | Depois dos consertos (já não vale como prova) |
|---|---|---|
| Português, voz "dora", limpo e sala | **65 de 75 (87%)** nos dois | 97% |
| Português, voz "jeff", limpo / sala | **50 e 48 de 75 (67% e 64%)** | 71% a 77% |
| Inglês, voz "hfc_female", limpo / sala | **62 e 61 de 73 (85% e 84%)** | 90% a 92% |
| Português, só o texto | **69 de 75 (92%)** | 74 de 75 |
| Inglês, só o texto | **66 de 73 (90%)** | 72 de 73 |

Depois da prova houve uma rodada só de consertos, e só dos gerais (jeitos de dizer lugar, sinal, ponto e compassos de espera; palavras de música que o reconhecedor troca). Nenhuma frase antiga piorou. A próxima prova pede frases novas.

## O que esta prova não viu, e o navegador fazia errado

A prova manda a gravação inteira ao servidor. No app, antes disso, o navegador decide onde a frase começa, onde acaba e de quem é (`leve/src/voice/phrases.ts`). Essas regras tinham sido ajustadas com vozes sintéticas de volume parelho, e erravam com quem fala como gente. Para pessoas de verdade, o app estava pior do que os números acima.

| Defeito | Antes | Depois |
|---|---|---|
| Frase cortada no meio, em silêncio: 80 gravações de pessoas (FLEURS) que não serviram para ajustar | 29% | 9% |
| Idem, vozes sintéticas que sobem e descem (as do ajuste) | 17% | 2,5% |
| A própria frase tomada como de outra pessoa, por sair mais baixa: não aparecia ao vivo e quase sempre se perdia, sem aviso | cerca de 1 em 10 | 0 a 1% |
| "Toca", com o som ainda desligado: a partitura seguia pelos compassos vazios, com o microfone desligado | sempre que o som não tinha sido usado | para depois da última nota |
| "Repete isso" depois de um pedido (armadura, compassos): refazia sem dizer nada | sempre | diz o que refez |

O custo: com alguém falando ao lado, em alguns casos o fim da frase demora mais a ser percebido. As notas aparecem ao vivo do mesmo jeito.

Depois disso, a prova do caminho inteiro (microfone, corte no navegador, servidor real, partitura): 27 gravações sintéticas naturais (13 em português, 14 em inglês), em sequência, em ordem sorteada e com o volume de cada uma sorteado em até 6 dB para cima ou para baixo. Foram 5 sequências e 65 frases ouvidas, **59 feitas como pedidas**; a primeira resposta aparece com cerca de 1,5 s de fala. As frases já eram conhecidas: isto prova o caminho, não o entendimento. As outras 6:

| Frases | O que aconteceu |
|---|---|
| 2 | "We need an F sharp on that note" escreveu um fá♯ novo em vez de mudar a nota, e perguntou se estava certo |
| 2 | "Dó" com a partitura em ré maior: saiu dó♯, como com o teclado do MuseScore, mas a faixa dizia "dó". Consertado depois: ela diz o sinal que a nota tem na partitura |
| 1 | "Essa mesma parte de novo" repetiu só a última nota, porque as notas tinham sido ditas com pausas entre elas |
| 1 | "Aquele ré era sustenido" sem nenhuma nota escrita: não havia o que corrigir, e a faixa avisou |

Uma vez, numa sessão, a voz parou de responder depois de um pedido de armadura. Não se repetiu em cerca de 1.000 pedidos seguidos, e a causa não foi achada. O que mudou foi não ligar mais o som (10 MB) enquanto o microfone está aberto, que atrasava a frase seguinte.

## O que mudou desde a gramática

| | Antes (`RESULTADO-GRAMATICA.md`) | Agora |
|---|---|---|
| Onde ouve | no navegador, 176 MB baixados | no nosso servidor, nada baixado |
| O que aceita | frases de uma gramática | qualquer frase; o que não entende, ele diz |
| Quando a nota aparece | na pausa | enquanto a pessoa fala |
| Quem decide o que foi pedido | regras | regras para a nota, a figura e o número; um modelo pequeno para o tipo de pedido |

O modelo pequeno (`intencao/`) existe porque há jeitos demais de pedir a mesma coisa: "mais animado", "acelera", "tá arrastado". Ele só diz qual é o pedido, entre 39 tipos, e quanto tem de certeza. A nota sai sempre das regras. Leva 2 ms por frase e pesa 19 MB.

## O que ainda não se pede por voz

- Pôr uma nota entre duas já escritas, ou tirar uma do meio.
- Mudar a figura de uma nota que não é das últimas.
- Transformar em quiáltera várias notas já escritas.
- "Tudo isso uma oitava acima", depois de uma lista: só a última nota sobe.

Nesses casos a faixa diz que não entendeu, ou faz só uma parte; tudo se desfaz com "desfaz" ou Ctrl+Z.

## Refazer

- Só o texto, sem o modelo pequeno: `node tools/leve/voz/livres_medir.mjs pt guarda4` (e `en`). Com as regras sozinhas dá 65 de 75 e 58 de 73.
- As frases cortadas no navegador: `node tools/leve/voz/cortes.mjs <pasta de .npy> <vozes>`.
- O tempo e quantas pessoas cabem: `docs/VOZ-SERVIDOR.md`.
- Para mandar gravações ao endereço real por um programa, use o Node ou o `curl`: o Cloudflare recusa o cliente padrão do Python (erro 1010).
