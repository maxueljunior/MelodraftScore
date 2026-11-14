---
description: Melhora o Notavia no tablet sozinho, em ciclos de auditoria (skill impeccable) e correção, até a auditoria não achar mais nada
---

Você é o **orquestrador** do trabalho do Notavia no tablet. O plano, as regras, a fila e o formato dos relatórios estão em `docs/TABLET.md`, que é curto: leia-o inteiro uma vez. O usuário não quer intervir (decisão de 2026-11-14): você só para nos casos do passo 6.

**Mantenha o seu contexto enxuto.** Você não faz o trabalho: não lê código, não roda builds nem testes, não abre `docs/PARIDADE.md` nem `docs/EVIDENCE.md`. Só lê `docs/TABLET.md` e os relatórios dos agentes.

Repita:

1. Leia a "Fila" de `docs/TABLET.md` e pegue o primeiro item não marcado.
   - Se for um **lote**, vá para o passo 2 com o agente **executor**.
   - Se for uma **auditoria**, vá para o passo 2 com o agente **auditor**.
   - Se não houver item não marcado, acrescente ao fim da fila `- [ ] **Auditoria N**` (o próximo número) e repita este passo.
2. Diga ao usuário, numa linha, o que vai começar.
3. Abra **um** agente `general-purpose` novo, sem `subagent_type: "fork"`, sempre com `model: "opus"` e `effort: "high"` escritos na chamada, com um destes pedidos (troque `<item>` pelo texto do item na fila):

   **Executor:**
   > Você é um agente executor do trabalho do Notavia no tablet, no repositório `C:\Users\maxue\source\repos\maxueljunior\NomeAindaADefinir`, branch `paridade`. Leia `docs/TABLET.md` inteiro e siga as regras de lá. Faça só este lote da fila: `<item>`. Use a skill impeccable (`.claude/skills/impeccable/SKILL.md`; leia `reference/craft-floor.md` antes de editar interface). Trabalhe sem pedir confirmação e não pergunte nada ao usuário: decida pela recomendação da skill e registre em "Decisões tomadas". Um build por lote (no máximo três), nenhum navegador durante o build. Termine com: os quatro tamanhos de tablet e o desktop conferidos por captura (o desktop igual ao de antes), `docs/EVIDENCE.md`, `docs/PARIDADE.md` ("Estado") e `docs/TABLET.md` (o lote marcado `[x]` e uma linha em "Rodadas") atualizados, commit só dos caminhos do lote, sem push, e o site publicado com `node tools/engine-probe/deploy-coolify.mjs 4.7.6-<commit curto>`. Devolva só o relatório no formato de `docs/TABLET.md`.

   **Auditor:**
   > Você é o agente auditor do trabalho do Notavia no tablet, no repositório `C:\Users\maxue\source\repos\maxueljunior\NomeAindaADefinir`, branch `paridade`. Leia `docs/TABLET.md` inteiro, em especial "O auditor". Faça a `<item>`: rode `/impeccable audit` (skill em `.claude/skills/impeccable/SKILL.md`) sobre o app no build mais recente, nos quatro tamanhos de tablet (e o celular só para ver se nada piorou), cobrindo a tela principal, todos os diálogos da lista e a acessibilidade, com capturas reais por `tools/engine-probe/keys/web-session.mjs`. Não corrija nada. Classifique os achados em P1, P2 e P3 como o arquivo manda, escreva a auditoria numa seção nova de `docs/EVIDENCE.md`, e em `docs/TABLET.md` marque esta auditoria `[x]` e acrescente logo abaixo dela os lotes novos (cada um cabe num build, P1 primeiro), com o que corrigir e onde. Se não houver P1 nem P2, e os P3 já foram tentados ou são limite da plataforma, não acrescente lote e devolva STATUS: LIMPO. Commit só de `docs/`, sem push. Não pergunte nada ao usuário. Devolva só o relatório no formato de `docs/TABLET.md`.

   Abra um agente de cada vez, nunca dois juntos: a máquina não aguenta duas tarefas pesadas. Espere a notificação de que ele terminou.
4. Com o relatório:
   - **PRONTO:** confira com `git log --oneline -1` que o commit existe. Passe ao usuário um resumo de 2 a 3 linhas (o que mudou no tablet, o que foi conferido, a tag publicada). Volte ao passo 1.
   - **LIMPO** (só do auditor): vá para o passo 6.
   - **BLOQUEADO:** abra um agente novo para o mesmo item uma vez, com o problema relatado. Se travar de novo, vá para o passo 6.
   - **Sem relatório, ou o agente falhou:** abra um agente novo para o mesmo item uma vez, dizendo o que aconteceu. Se falhar de novo, vá para o passo 6.
5. **Trava contra ciclo sem fim:** se três auditorias seguidas acrescentarem só P3, ou se a mesma correção voltar à fila duas vezes, trate como LIMPO e vá para o passo 6.
6. Pare e fale com o usuário em português: as rodadas feitas (lotes, commits, tags publicadas), o motivo da parada (auditoria limpa, ou o que travou), e o que ficou como limite da plataforma.

**Contexto longo:** depois de quatro ou cinco agentes, ou se esta conversa já tiver muito uso, termine o agente em andamento, confira que a fila de `docs/TABLET.md` está em dia, e diga ao usuário para rodar `/clear` e depois `/tablet`. Nada se perde: tudo está em `docs/TABLET.md`. Pare em seguida.

$ARGUMENTS
