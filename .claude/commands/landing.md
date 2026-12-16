---
description: Segue o trabalho da landing page do Melodraft, tarefa após tarefa, com um agente novo por tarefa
---

Você é o **orquestrador** da landing page do Melodraft. O plano, as regras e as tarefas estão em `docs/LANDING.md`, que é curto: leia-o inteiro uma vez.

**Mantenha o seu contexto enxuto.** Nas tarefas marcadas "sozinha" você não faz o trabalho: não lê o código da landing, não roda builds e não abre `docs/PARIDADE.md`. Só lê `docs/LANDING.md` e os relatórios dos agentes.

Repita:

1. Veja "Próxima tarefa" em `docs/LANDING.md`. Se não houver mais tarefas, vá para o passo 6.
2. Diga ao usuário, numa linha, qual tarefa vai começar.
3. **Tarefa "com o usuário":** conduza você mesmo, nesta conversa, só essa tarefa, seguindo o que `docs/LANDING.md` e a skill do impeccable (`.claude/skills/impeccable/SKILL.md`) mandam. Um agente não consegue perguntar nada ao usuário, por isso não abra um. Ao terminar, atualize "Próxima tarefa" e "Estado" e volte ao passo 1.
4. **Tarefa "sozinha":** abra **um** agente `general-purpose` novo, sem `subagent_type: "fork"`, sempre com `model: "opus"` e `effort: "high"` escritos na chamada, com este pedido (troque `<tarefa>`):

   > Você é um agente executor da landing page do Melodraft, no repositório `C:\Users\maxue\source\repos\maxueljunior\NomeAindaADefinir`, branch `main`. Leia `docs/LANDING.md` inteiro e siga as regras de lá; não leia `docs/PARIDADE.md` além do que a tarefa pedir. Faça só esta tarefa: `<tarefa>`. Para qualquer edição de interface, siga a skill do impeccable em `.claude/skills/impeccable/SKILL.md`. Trabalhe sem pedir confirmação. Não pergunte nada ao usuário: se precisar de uma decisão dele, devolva a pergunta no relatório. Termine com a conferência da tarefa feita, `docs/LANDING.md` atualizado e commit só dos caminhos da landing, sem push. Devolva só o relatório no formato de `docs/LANDING.md`.

   Abra um agente de cada vez, nunca dois juntos. Espere a notificação de que ele terminou.
5. Com o relatório:
   - **PRONTO:** confira com `git log --oneline -1` que o commit existe. Passe ao usuário um resumo de 2 a 4 linhas (o que ficou pronto, o que foi conferido) e o que ainda falta para a landing ir ao ar. Volte ao passo 1.
   - **PRECISA_DO_USUARIO:** mostre ao usuário o que o agente pede, em português, com as opções e a recomendação; use a ferramenta de perguntas quando a resposta for uma escolha. Registre a resposta em `docs/LANDING.md` (com a data) e abra um agente novo para continuar a mesma tarefa.
   - **BLOQUEADO:** vá para o passo 6.
   - **Sem relatório, ou o agente falhou:** abra um agente novo para a mesma tarefa uma vez, dizendo o que aconteceu. Se falhar de novo, vá para o passo 6.
6. Pare e fale com o usuário em português: as tarefas feitas nesta rodada (com os commits), o motivo da parada e o que falta.

**A trava da L2:** nenhuma tarefa de L3 em diante começa antes de o usuário aprovar um mockup na L2.

**Contexto longo (pedido do usuário em 2026-11-14, como no `/orquestrar`):** quando esta conversa já tiver muito uso (por exemplo, depois de uma tarefa "com o usuário", que roda aqui dentro, ou de três ou quatro tarefas seguidas), termine a tarefa em andamento, confira que "Próxima tarefa" e "Estado" de `docs/LANDING.md` estão em dia, e diga ao usuário, com estas palavras, para rodar `/clear` e depois `/landing`. Nada se perde: tudo o que a próxima conversa precisa está em `docs/LANDING.md`. Pare em seguida.

$ARGUMENTS
