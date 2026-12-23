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
- **Ver quanta gente usa:** `node tools/leve/conversao/servico/totais.mjs` (os últimos 14 dias; um número muda quantos): por dia, em UTC, os aparelhos, as conversões (prontas, com falha, canceladas), os recusados e a espera na fila. Conta também quem recusa os cookies. Não conta o que o Chrome e o Edge do computador convertem sozinhos (isso só no Analytics). "Até N" aparelhos quer dizer que o serviço religou no dia, e quem voltou depois conta de novo. Só abre com o token dos "Ruim".
- **Desligar:** `vps_docker_stop` no `melodraft-converter`; ligar de novo, `vps_docker_start`. O app diz que o serviço não responde e, no Chrome e no Edge do computador, converte fotos sozinho.
- **Voltar ao serviço antigo:** em `leve/src/addresses.ts` e `tools/leve/serve.mjs`, `CONVERTER_ADDRESS` volta a `https://converter.melodraft.com`, e publica-se o app (a CSP já aceita os dois). O antigo só tem o código do serviço de antes do L23w até alguém rodar o `deploy.mjs`.
- **Refazer o túnel** (só se o projeto `melodraft-tunel` for apagado): o token está em `~/.config/notavia/tunel-conversor.env` do computador do usuário e no painel do Cloudflare (Networking, Tunnels, `melodraft-converter`). Suba `compose-tunel.yml`, pegue a "public key" no log do serviço `key`, rode `node tools/leve/conversao/servico/tunel-token.mjs <chave>` e suba de novo com `TOKEN_BOX=<o que saiu>` em `environment`. Só o servidor abre essa caixa. O túnel tem de existir antes do serviço: é ele que cria a rede.
