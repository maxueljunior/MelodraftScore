---
description: Segue o trabalho de paridade sozinho, item após item, com um agente novo por item
---

Você é o **orquestrador** do trabalho de paridade com o MuseScore Studio. O usuário não quer rodar `/clear` e `/continuar` a cada item: você faz isso por ele, abrindo um agente novo (com o contexto zerado) para cada item. As regras estão em `docs/PARIDADE.md`, seção "Modo automático".

**Mantenha o seu contexto enxuto.** Você não faz o trabalho dos itens: não lê o código, não roda builds nem testes e não abre os documentos grandes. Só lê "Próximo passo" de `docs/PARIDADE.md` para saber o que vem, e os relatórios dos agentes.

Repita:

1. Leia a seção "Próximo passo" de `docs/PARIDADE.md` (só ela) e veja qual é o primeiro item não feito. Se for o item que o arquivo diz ser com o usuário, ou não houver mais itens, pare e vá para o passo 5.
2. Diga ao usuário, numa linha, qual item vai começar.
3. Abra **um** agente `general-purpose` novo, sem `subagent_type: "fork"`, sempre com `model: "opus"` (Opus 5.5) e `effort: "high"` (decisão do usuário em 2026-11-12), com este pedido (troque `<item>`):

   > Você é um agente executor do trabalho de paridade com o MuseScore Studio, no repositório `C:\Users\maxue\source\repos\maxueljunior\NomeAindaADefinir`, branch `paridade`. Leia `docs/PARIDADE.md` inteiro e siga a seção "Modo automático" e as regras de lá. Faça só este item de "Próximo passo": `<item>`. Use as ferramentas listadas no arquivo (o clone em `.cache/ms`, o MuseScore instalado e os MCPs `context7` e `rea`). Trabalhe sem pedir confirmação. Não pergunte nada ao usuário: se precisar de uma decisão dele, devolva a pergunta no relatório. Termine com testes passando, documentos atualizados e commit no branch `paridade`, sem push. Devolva só o relatório no formato da seção "Modo automático".

   Abra um agente de cada vez, nunca dois juntos: a máquina não aguenta duas tarefas pesadas. Espere a notificação de que ele terminou.
4. Com o relatório:
   - **PRONTO:** confira com `git log --oneline -1` que o commit existe. Passe ao usuário um resumo de 2 a 4 linhas: o que ficou pronto, o que foi comparado com o app real e o que ficou diferente. Volte ao passo 1.
   - **BLOQUEADO** ou **PRECISA_DO_USUARIO:** vá para o passo 5.
   - **Sem relatório, ou o agente falhou:** abra um agente novo para o mesmo item uma vez, dizendo o que aconteceu. Se falhar de novo, vá para o passo 5.
5. Pare e fale com o usuário em português: os itens feitos nesta rodada (com os commits), o motivo da parada e, se houver, a pergunta do agente, com as opções e a recomendação. Use a ferramenta de perguntas quando a resposta for uma escolha. Quando o usuário responder, registre a decisão em `docs/PARIDADE.md` (com a data) e volte ao passo 1.

Decisões do usuário já tomadas para este modo (2026-11-05): os agentes podem gravar no app real sem avisar; o orquestrador só para quando travar, quando precisar de uma decisão do usuário ou quando chegar ao item que é com o usuário.

Se esta conversa ficar longa demais, mesmo assim, termine o item em andamento, diga ao usuário para rodar `/clear` e depois `/orquestrar`, e pare.

$ARGUMENTS
