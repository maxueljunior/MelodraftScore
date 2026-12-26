# Instruções do projeto

O objetivo é ter todas as funções do MuseScore Studio 4.7.6, exatamente iguais, na web. Não é um subconjunto.

O plano, as regras de trabalho e o próximo passo estão em `docs/PARIDADE.md`. Leia esse arquivo antes de começar qualquer trabalho de funcionalidade, e mantenha-o atualizado.

## Versão leve

Há duas construções do mesmo objetivo. O protótipo (o MuseScore inteiro em WebAssembly, com o Qt) segue em `docs/PARIDADE.md`. A **versão leve** (o motor do MuseScore sem o Qt, com a interface em TypeScript) tem o plano, as regras e a fila em `docs/LEVE.md`, que é curto: para trabalhar nela, leia só esse arquivo, e não leia `docs/PARIDADE.md` nem `docs/EVIDENCE.md` inteiros. Para seguir sozinho, item após item: `/leve`.

## A busca "O que você quer fazer?" (a IA do app)

Regra do usuário (2026-12-26): toda alteração que tenha impacto nessa busca exige conferir tudo, para ver se é preciso acrescentar ou corrigir algo na IA. Vale para função nova, retirada, com outro nome, em outro lugar ou que passou a funcionar de outro jeito, em menus, paletas, painéis, barras, Preferências e Estilo, no computador, no tablet e no celular. A lista do que conferir está em `tools/leve/busca/LEIA.md`, "A cada mudança no app". No fim do trabalho, diga o que foi conferido e o que mudou na busca, mesmo que nada tenha mudado.
