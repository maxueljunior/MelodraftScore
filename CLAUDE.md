# Instruções do projeto

O objetivo é ter todas as funções do MuseScore Studio 4.7.6, exatamente iguais, na web. Não é um subconjunto.

O plano, as regras de trabalho e o próximo passo estão em `docs/PARIDADE.md`. Leia esse arquivo antes de começar qualquer trabalho de funcionalidade, e mantenha-o atualizado.

## Versão leve

Há duas construções do mesmo objetivo. O protótipo (o MuseScore inteiro em WebAssembly, com o Qt) segue em `docs/PARIDADE.md`. A **versão leve** (o motor do MuseScore sem o Qt, com a interface em TypeScript) tem o plano, as regras e a fila em `docs/LEVE.md`, que é curto: para trabalhar nela, leia só esse arquivo, e não leia `docs/PARIDADE.md` nem `docs/EVIDENCE.md` inteiros. Para seguir sozinho, item após item: `/leve`.
