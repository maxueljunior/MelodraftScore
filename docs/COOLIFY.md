# Publicar a versão WebAssembly no Coolify

Item 3f de `docs/PARIDADE.md`. O que está pronto e como foi conferido está em `docs/EVIDENCE.md`, seção 8, "Publishing on Coolify".

O build (o `.wasm` tem 82 MB) não fica no Git, então o Coolify não consegue montar o site a partir do repositório. A imagem é montada neste computador, enviada para um registro de imagens, e o Coolify a baixa de lá (recurso **Docker Image**). O contêiner serve por http na porta 8080; o HTTPS fica com o Coolify.

## Neste computador

1. Confira se o build está atualizado (`.cache/phase0/out/web`). Se não estiver: `bash tools/engine-probe/rebuild.sh <nome>`.
2. Entre no registro, uma vez. Por exemplo, no GitHub: `docker login ghcr.io` (usuário do GitHub e um token com `write:packages`).
3. Monte e envie a imagem, para servidores Intel/AMD e ARM:

   ```sh
   PUSH=1 bash tools/engine-probe/make-site-image.sh ghcr.io/<usuario>/<nome>:4.7.6-1
   ```

   Ela tem cerca de 500 MB compactada. No GitHub, o pacote nasce privado: deixe-o público, ou faça `docker login ghcr.io` também no servidor do Coolify.

## No Coolify

4. **+ New** → **Docker Image**. Em **Image Name**, `ghcr.io/<usuario>/<nome>`; em **Tag**, `4.7.6-1`. **Save**.
5. Em **General**:

   | Campo | Valor |
   | --- | --- |
   | Ports Exposes | `8080` |
   | Port Mappings | vazio |
   | Domains | `https://<seu domínio>` (com o DNS apontando para o servidor) |

6. Em **Advanced**, desmarque **Enable gzip compression**. O site já manda os arquivos compactados; com a opção ligada ele funciona, mas os downloads do código-fonte vêm sem o tamanho total.
7. **Health check:** ligado, host `127.0.0.1` (não `localhost`: no contêiner, `localhost` vira `::1`, e o servidor só escuta em IPv4; com `localhost` o teste falha e o Coolify desfaz o deploy), caminho `/`, porta `8080`.
8. **Deploy.** No log deve aparecer `WebAssembly version: http://0.0.0.0:8080`.

## Conferir

- [ ] `https://<seu domínio>` abre o app (na primeira visita, cerca de 22 MB de download).
- [ ] F12 → Network: `MuseScoreStudio.wasm` com `content-encoding: br`.
- [ ] O link "Source code and licenses" da barra abre a página do código, e os downloads funcionam (o código completo tem 124 MB, os fontes do Qt cerca de 102 MB).

**Para atualizar:** monte outra imagem com outra tag (passo 3), troque a tag em **General**, depois **Redeploy**. Ou, de uma vez, `node tools/engine-probe/deploy-coolify.mjs`: ele faz os três passos pela API do Coolify e confere o site. Lê a configuração de `~/.config/notavia/coolify.env` (fora do repositório: `COOLIFY_URL`, `COOLIFY_TOKEN` com write e deploy, `COOLIFY_APP_UUID`, `IMAGE`, `SITE_URL`). Desde 2026-11-07 os agentes rodam esse script ao terminar cada item que muda o site (`docs/PARIDADE.md`, "Modo automático", passo 4b).

**Depois:** diga ao agente o endereço do repositório público, que vai para a página do código-fonte (item 3f).
