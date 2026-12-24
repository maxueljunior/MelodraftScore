# O serviço do Converter: como cuidar dele

Desde 2026-12-22 (L28) o serviço roda no servidor grande do usuário (8 processadores, 32 GB), em https://convert.melodraft.com. O de antes, https://converter.melodraft.com, segue ligado, de reserva. **Aquele servidor tem outros sistemas em uso: só se mexe nos dois projetos abaixo.** Nada de reiniciar a máquina, mudar o firewall, atualizar pacotes ou o Docker, nem `docker system prune`; e nada no projeto `monitoring`.

Tudo é feito pelo MCP `hostinger` (o Claude faz; o número da máquina vem de `vps_virtual-machines_list`):

| Projeto | O que é | Arquivo (em `tools/leve/conversao/servico/`) |
|---|---|---|
| `melodraft-converter` | o serviço | `compose.yml` |
| `melodraft-tunel` | o Cloudflare Tunnel, a única entrada; nenhuma porta aberta na máquina | `compose-tunel.yml` |

Mudar ou reiniciar o serviço perde as conversões em andamento e as da fila: confira antes que https://convert.melodraft.com/health diz `"running":0,"queued":0`.

- **Atualizar o serviço:**
  1. `npm run check:exposed` e depois `node tools/leve/conversao/servico/image.mjs`: manda só os arquivos do serviço para o branch `wip/converter-image`, onde o GitHub monta a imagem (de 4 a 8 minutos), e diz o nome dela no fim. Não toca no `main`.
  2. `vps_docker_update` no projeto `melodraft-converter`.
  3. `node tools/leve/conversao/carga-measure.mjs https://convert.melodraft.com --at-once 1 --seconds 30`: converte fotos de verdade. As fotos são feitas antes por `carga_fotos.py`.
- **Mudar quantas fotos ao mesmo tempo** (hoje 6; o áudio tem a vez dele, ao lado): `vps_docker_create` com `project_name` `melodraft-converter`, o texto de `compose.yml` em `content` e `SCORES_AT_ONCE=3` em `environment`. O mesmo nome troca o projeto; os comentários "Ruim" e os totais por dia ficam. Para deixar mais processador livre depois da divulgação, 2 ou 3 bastam. Não passe de 8, pela memória.
- **Mudar um limite por pessoa:** os nomes estão em `config.mjs` (`DAILY_JOBS_PER_DEVICE`, `DAILY_JOBS`...): acrescente em `environment:` do `compose.yml` e repita o passo acima.
- **Voltar a uma imagem anterior:** o mesmo `vps_docker_create`, com `IMAGE_TAG=<nome>` em `environment` (junto com o `SCORES_AT_ONCE`, se não for 6).
- **Ver o que acontece:** https://convert.melodraft.com/health (a fila) e `/limits`; `vps_docker_logs` do projeto (uma linha por conversão, com tempo e memória); `vps_virtual-machines_metrics` (a máquina toda); `node tools/leve/conversao/servico/respostas.mjs` (os "Ruim", dos dois endereços).
- **Os arquivos de quem marcou "Ruim" e deixou enviar (L30):** `respostas.mjs` mostra o código e os arquivos embaixo do texto.
  - Baixar: `respostas.mjs --baixar` (ou `--baixar <código>`). Vão para `.cache/conversao/ruins/`, fora do Git. São de desconhecidos: abra com cuidado e não os passe a ninguém.
  - **Quando alguém pede para apagar** e diz o código: `respostas.mjs --apagar <código>`. Apaga os arquivos e o texto no servidor e a cópia deste computador.
  - O serviço apaga sozinho em 90 dias. As cópias deste computador só somem quando `respostas.mjs` roda: rode-o ao menos uma vez por semana enquanto houver alguma.
- **Os tetos desses arquivos** (em `config.mjs`; para mudar, acrescente em `environment:` do `compose.yml`): `FEEDBACK_FILES_MAX_BYTES` (10 GiB ao todo; **0 desliga a opção**, e o app deixa de mostrá-la), `FEEDBACK_FILES_DAY_MAX_BYTES` (1 GiB por dia), `FEEDBACK_FILES_BODY_MAX_BYTES` (88 MiB por envio; o Cloudflare corta em 100 MB), `FEEDBACK_FILES_KEEP_DAYS` (90; se mudar, a política de privacidade muda antes) e `FEEDBACK_FILES_MIN_FREE_DISK_BYTES` (sempre 2 GiB acima do mínimo das conversões, para nunca tomar o lugar delas). Cada conexão manda até 5 por dia, junto com os textos.
- **Ver quanta gente usa:** `node tools/leve/conversao/servico/totais.mjs` (os últimos 14 dias; um número muda quantos): por dia, em UTC, os aparelhos, as conversões (prontas, com falha, canceladas), os recusados e a espera na fila. Conta também quem recusa os cookies. Não conta o que o Chrome e o Edge do computador convertem sozinhos (isso só no Analytics). "Até N" aparelhos quer dizer que o serviço religou no dia, e quem voltou depois conta de novo. Só abre com o token dos "Ruim".
- **Publicar o L30 (ainda não publicado; avisar o usuário antes).** O volume é o mesmo (`feedback`, com uma pasta `arquivos` nova que o serviço cria), nenhuma variável é obrigatória e o `compose.yml` não muda. A ordem:
  **Atenção: a opção só aparece quando o app novo e o serviço novo estão no ar.** Um push no `main` por outro motivo já leva o app; sozinho, ele não mostra nada. Se isso já aconteceu, ou se o serviço for atualizado por outro motivo, a política (passo 3) vem antes do serviço, ou o serviço sobe com `FEEDBACK_FILES_MAX_BYTES: 0` no `compose.yml` até ela estar no ar.
  1. Ver se o servidor faz cópias automáticas (backups ou snapshots da Hostinger) e por quanto tempo as guarda: uma cópia pode manter um arquivo depois dos 90 dias. Se guardar, a política diz isso, ou o prazo do serviço diminui.
  2. **O serviço**, pelos passos de "Atualizar o serviço". O app de hoje não muda em nada com ele. Conferir em `/limits`: `"files":{"keep_days":90,...}` dentro de `feedback`.
  3. **A política de privacidade** (L66 de `docs/LANDING.md`), nos sete idiomas.
  4. **O app**, junto com a política ou depois dela, nunca antes. Um push no `main` publica os dois juntos.
  5. Provar no site: uma foto, "Ruim", a opção marcada, um texto que diga que é teste; `respostas.mjs`, `--baixar`, e `--apagar` com o código.
  Se algo der errado, `FEEDBACK_FILES_MAX_BYTES=0` esconde a opção sem publicar o app de novo. O serviço antigo (`converter.melodraft.com`) não precisa da mudança: sem ela, o app não oferece a opção.
- **O andamento impresso (L33, ainda não publicado; vai junto com o L30b).** Quem lê é o `homr_patch.py`: o serviço precisa da imagem nova (os passos de "Atualizar o serviço"), sem variável nem programa a mais. **O serviço vem antes do app**: com o app novo e o serviço antigo, toda foto e todo PDF perguntam o andamento, porque nenhum vem com ele. O conversor do navegador vai com o app (`homr.zip`). Depois, no site: uma foto com andamento impresso não pergunta nada; uma sem ele mostra "Não achamos o andamento desta partitura".
- **A sombra e a foto torta (L36, ainda não publicado; vai junto com o L30b).** É só o `homr_patch.py`: o serviço precisa da imagem nova, sem variável nem programa a mais, e o conversor do navegador vai com o app (`homr.zip`). A ordem não importa. Depois, no site: uma foto com a sombra da mão e uma foto torta, de uns 15 graus, saem inteiras.
- **Desligar:** `vps_docker_stop` no `melodraft-converter`; ligar de novo, `vps_docker_start`. O app diz que o serviço não responde e, no Chrome e no Edge do computador, converte fotos sozinho.
- **Voltar ao serviço antigo:** em `leve/src/addresses.ts` e `tools/leve/serve.mjs`, `CONVERTER_ADDRESS` volta a `https://converter.melodraft.com`, e publica-se o app (a CSP já aceita os dois). O antigo tem o código do serviço de antes do L23w, e o programa que o atualizava saiu no L36 (cada arquivo ia escrito dentro do Dockerfile, e chegava ao limite de uma linha de comando do Linux): para pô-lo em dia, no Coolify, troque o Dockerfile dele pela linha `FROM ghcr.io/maxueljunior/melodraft-converter:<nome>`, a mesma imagem do serviço de hoje.
- **Refazer o túnel** (só se o projeto `melodraft-tunel` for apagado): o token está em `~/.config/notavia/tunel-conversor.env` do computador do usuário e no painel do Cloudflare (Networking, Tunnels, `melodraft-converter`). Suba `compose-tunel.yml`, pegue a "public key" no log do serviço `key`, rode `node tools/leve/conversao/servico/tunel-token.mjs <chave>` e suba de novo com `TOKEN_BOX=<o que saiu>` em `environment`. Só o servidor abre essa caixa. O túnel tem de existir antes do serviço: é ele que cria a rede.
