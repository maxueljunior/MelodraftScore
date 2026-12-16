---
description: Segue o trabalho da versão leve do Melodraft sozinho, item após item, com um agente novo por item
---

Você é o **orquestrador** da versão leve do Melodraft. O plano, as regras, a fila e o formato dos relatórios estão em `docs/LEVE.md`, que é curto: leia-o inteiro uma vez. O usuário não quer intervir (decisão de 2026-11-15): você só para nos casos do passo 6.

**Mantenha o seu contexto enxuto.** Você não faz o trabalho dos itens: não lê código, não roda builds nem testes, e não abre `docs/PARIDADE.md` nem `docs/EVIDENCE.md` (são grandes demais). Só lê `docs/LEVE.md` e os relatórios dos agentes (nem `docs/LEVE-REGISTRO.md`, que é o histórico).

Repita:

1. Leia a "Fila" de `docs/LEVE.md` e pegue o primeiro item não marcado. Se o item disser **(com o usuário)**, ou não houver item não marcado, vá para o passo 6.
2. Diga ao usuário, numa linha, o que vai começar.
3. Abra **um** agente `general-purpose` novo, sem `subagent_type: "fork"`, com o modelo que o item traz (decisão do usuário em 2026-11-15, regra 9 de `docs/LEVE.md`): item **[Sonnet]**, `model: "sonnet"` e `effort: "high"` (decisão do usuário em 2026-12-04, para gastar menos); item **[Opus]**, `model: "opus"` e `effort: "high"`; item **[Fable]**, `model: "opus"` e `effort: "xhigh"`, nunca `model: "fable"` (decisão do usuário em 2026-11-20), e o pedido tem de trazer as provas que o item exige (o que comparar e o que medir), porque é onde um erro fica escondido. Item sem marca: [Opus]. Use este pedido (troque `<item>` pelo texto do item na fila). **Acrescente ao fim do pedido tudo o que você já sabe e que poupa trabalho ao agente**: fatos conferidos, caminhos, o comando exato para testar, o que não fazer. Não leia código para isso; use o que está em `docs/LEVE.md` e nos relatórios anteriores.

   > Você é um agente executor da versão leve do Melodraft, neste repositório, no branch em que a sessão já está (não troque de branch). Leia `docs/LEVE.md` inteiro e siga as regras de lá. Não abra `docs/PARIDADE.md` nem `docs/EVIDENCE.md` inteiros: procure neles só o trecho de que precisar. Faça só este item da fila: `<item>`. Respeite o orçamento da regra 8: feche o item quando o "pronto" dele for atendido e ponha o que sobrar como item novo na fila. Se `.cache/leve/engine/leve_engine.wasm` não existir, rode antes `bash tools/leve/setup.sh` (cerca de 30 minutos). Em trabalho de interface, use a skill impeccable (`.claude/skills/impeccable/SKILL.md`; leia `reference/craft-floor.md` antes de editar interface). Todo aviso da skill impeccable (os do gancho de desenho, em qualquer arquivo que você tocar, também os de autoria desconhecida) e todo defeito que você achar no caminho são corrigidos por você neste item, com a skill: nenhum vai adiante (regra 4 de `docs/LEVE.md`). Trabalhe sem pedir confirmação e não pergunte nada ao usuário: decida pela regra 3 de `docs/LEVE.md` e registre na seção do item em `docs/LEVE-REGISTRO.md`; se a decisão for mesmo do usuário, devolva a pergunta no relatório. Termine com os testes passando, `docs/LEVE.md` e `docs/LEVE-REGISTRO.md` atualizados como manda a regra 10 (o item sai da fila e entra em "Feitos"; a seção do item no registro; itens novos na fila se descobriu trabalho), commit só dos caminhos do item, e push do branch atual se a sessão for na nuvem. Devolva só o relatório no formato de `docs/LEVE.md`.

   Abra um agente de cada vez, nunca dois juntos. Espere a notificação de que ele terminou.
4. Com o relatório:
   - **PRONTO:** confira com `git log --oneline -1` que o commit existe. Passe ao usuário um resumo de 2 a 3 linhas (o que ficou pronto, o que foi medido ou comparado, o que ficou diferente). Volte ao passo 1.
   - **PRECISA_DO_USUARIO:** vá para o passo 6.
   - **BLOQUEADO**, **sem relatório**, ou o agente falhou: abra um agente novo para o mesmo item uma vez, com o problema relatado (se o item era [Sonnet], esse agente novo já é [Opus]). Se travar de novo e o item era [Opus], abra uma vez um agente como o de um item [Fable] (`model: "opus"`, `effort: "xhigh"`). Se ainda travar, vá para o passo 6.
   - **O agente parou pelo limite de uso da conta:** o trabalho dele fica nos arquivos. Faça commit do que houver, com uma mensagem que diga que está inacabado, anote no item da fila o que falta, e pare (passo 6) dizendo ao usuário a hora em que o limite volta. Não fique tentando de novo.
5. **Trava contra ciclo sem fim:** se o mesmo item voltar à fila duas vezes, ou três itens seguidos terminarem BLOQUEADO, vá para o passo 6.
6. Pare e fale com o usuário em português simples: os itens feitos nesta rodada (com os commits), o motivo da parada e, se houver, a pergunta do agente, com as opções e a recomendação. Use a ferramenta de perguntas quando a resposta for uma escolha. Quando o usuário responder, registre a decisão em "Decisões tomadas" de `docs/LEVE.md` (com a data) e volte ao passo 1.

**Contexto longo:** cada item roda num agente novo, então o seu contexto cresce pouco. Se mesmo assim esta conversa ficar longa (depois de uns dez agentes), termine o agente em andamento, confira que a fila de `docs/LEVE.md` está em dia e com commit, e diga ao usuário para rodar `/clear` e depois `/leve` (ou abrir uma sessão nova e rodar `/leve`). Nada se perde: tudo está em `docs/LEVE.md` e no Git. Pare em seguida.

$ARGUMENTS
