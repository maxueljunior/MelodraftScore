# Escrever falando, terceira tentativa: fala livre, ouvida no nosso servidor (L26h)

25/12/2026. Quem testou o link achou a voz lenta e robotizada: era preciso falar como quem dá comandos, e esperar. O usuário pediu que ela pegue qualquer fala e escreva quase na hora, com uma IA aberta no servidor dele. Este arquivo é a prova disso. Tudo no branch da voz.

## Resposta curta

- **A meta era 90% de pedidos certos em frases nunca vistas. Com som, não foi atingida:** 64% a 87% em português e 84% a 85% em inglês, conforme a voz.
- **O entendimento chega lá:** com o texto certo, 92% em português e 90% em inglês. O que derruba o total é a audição ("coxias" por colcheias, "mandamento" por andamento), pior numa das duas vozes em português.
- **Conversa comum não escreve nada:** nenhuma ação errada em 320 frases.
- **Falta a voz de pessoas de verdade.** Todas as vozes desta prova são sintéticas.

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
- O tempo e quantas pessoas cabem: `docs/VOZ-SERVIDOR.md`.
- Para mandar gravações ao endereço real por um programa, use o Node ou o `curl`: o Cloudflare recusa o cliente padrão do Python (erro 1010).
