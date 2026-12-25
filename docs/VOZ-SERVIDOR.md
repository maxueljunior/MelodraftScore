# O ouvido da voz no servidor

A faixa de voz (item L26 de `docs/LEVE.md`) manda o som da frase para um serviço nosso, que devolve o texto enquanto a pessoa ainda fala. As regras que transformam o texto em notas ficam no navegador (`leve/src/voice/free.ts`).

- **Endereço:** https://voice.melodraft.com (`GET /health` diz se está no ar e se cabe mais alguém).
- **Onde roda:** no servidor maior do usuário (Hostinger KVM 8), no projeto Docker `melodraft-voz`.
- **O código:** `tools/leve/voz/servico/ear.py`; o projeto, `tools/leve/voz/servico/compose.yml`; a medida, `medir.py` na mesma pasta.
- **O reconhecedor:** Parakeet TDT 0.6B v3, da NVIDIA (CC BY 4.0), aberto; em português, a versão ajustada ao português do Brasil. Roda no processador, sem placa de vídeo e sem cota de ninguém.
- **O modelo do pedido:** no fim da frase, um segundo modelo, bem menor, diz o que ela pede, entre 39 tipos ("mais devagar", "apaga", "escreve"), e quanto tem de certeza. É o multilingual-e5-small, de pesquisadores da Microsoft (MIT), com metade das camadas, ensinado para isto (`tools/leve/voz/intencao/`): 19 MB e 2 ms por frase. Se ele faltar, o serviço segue sem ele, e valem só as regras do navegador.
- **Quanto acerta:** `tools/leve/voz/RESULTADO-FALA-LIVRE.md`.

**Aquele servidor tem outros sistemas em uso (nginx, o Converter, `monitoring`): só se mexe no projeto `melodraft-voz`.** Nada de reiniciar a máquina, mudar o firewall, atualizar pacotes ou o Docker, nem `docker system prune`.

## O que ele pode gastar

- Seis dos oito processadores (`cpuset: 2-7`) e 6 GB (decisão do usuário em 2026-12-25; antes, quatro e 4 GB). Dois processadores ficam sempre livres dele.
- Nos seis, ele vem depois de todos os outros serviços (`cpu_shares: 64`; um serviço comum tem 1024). Só o Converter vem depois dele (10): se alguém converte enquanto várias pessoas ditam, a conversão demora mais, sem parar.
- Não abre porta. Quem chama é o programa do Cloudflare Tunnel, de dentro para fora, num túnel só dele.
- `PEOPLE` (12): quantas pessoas falam ao mesmo tempo; passando disso, a faixa oferece o reconhecedor do navegador, com o aviso de que a voz vai então para a empresa que faz o navegador. `PEOPLE_PER_ADDRESS` (8) e `DAY_MINUTES` (240) seguram o abuso de um endereço só.

## Tempo e quantas pessoas

Medido em 2026-12-25, no servidor, chamando dos Estados Unidos (de cada resposta, uns 0,2 s são a viagem até lá e a volta), com pessoas que falam ao mesmo tempo, sem nenhuma recusa. Da palavra dita até o texto dela:

| Pessoas | Metade | 9 em cada 10 |
|---|---|---|
| 1 | 0,61 s | 0,87 s |
| 4 | 0,78 s | 0,94 s |
| 8 | 1,06 s | 1,68 s |
| 12 | 1,58 s | 2,50 s |

O serviço leva 0,19 s por resposta com uma pessoa. O que mais pesou, e como ficou:

- Dois processadores por frase parecia melhor na nuvem, cujo processador tem instruções que o do servidor não tem, e foi pior lá (1,23 s contra 0,89 s). **Só vale medida feita no servidor.**
- Na pausa, a frase inteira era ouvida com calma antes da resposta. Agora a resposta vem da escuta rápida, e a cuidadosa é feita por trás, pronta para o fim da frase.
- Só os últimos 2 s são reouvidos enquanto a pessoa fala. A costura fica no meio do maior silêncio entre duas palavras: colada numa delas, a palavra sumia (o tempo de uma palavra balança até 0,12 s entre duas escutas).

## Privacidade

O som de uma frase fica só na memória, até 12 s depois do último pedaço. Nem ele nem o texto vão para o disco ou para o registro, que só tem contagens. O endereço de quem fala só existe como um código, com uma chave nova a cada início. O serviço só responde aos endereços do Melodraft (`ORIGINS`). A biblioteca que roda os modelos (ONNX Runtime 1.32) mandaria dados de uso à Microsoft por padrão; `ORT_DISABLE_TELEMETRY=1`, no `ear.py` e no `compose.yml`, desliga isso (conferido: sem ela, criava uma identificação e uma fila de envio no disco; com ela, nada).

## Pôr uma versão nova

1. Mudar o `ear.py`, testar (`npx vitest run tests/unit/leveVoice`), commit e push no branch.
2. No `compose.yml`, trocar o commit em `FROM` e o `SHA` (`sha256sum tools/leve/voz/servico/ear.py`): o serviço recusa um arquivo que não seja aquele.
3. Conferir que o Converter não tem conversão andando nem na fila: `curl https://convert.melodraft.com/health`.
4. Mandar o `compose.yml` para o projeto `melodraft-voz`: no painel da Hostinger, em Docker Manager; ou, pelo conector, `vps_docker_create` com o texto do arquivo (até 8192 letras: sem os comentários).
5. Esperar `https://voice.melodraft.com/health` responder (menos de um minuto, ou uns 90 segundos quando há modelo novo para baixar; enquanto isso a faixa diz que o reconhecedor não respondeu) e conferir que os outros projetos não reiniciaram.

Na primeira vez, o `key` escreve no registro uma chave pública; o token do túnel vai em `TOKEN_BOX`, fechado com ela, e fica no volume `secret`. Nas outras, não precisa.

O código e os modelos ficam guardados no volume `data`: reiniciar não depende do GitHub. Uma instalação do zero depende, porque baixa o `ear.py` e o modelo do pedido do repositório, pelo commit.

## Medir

`python tools/leve/voz/servico/medir.py https://voice.melodraft.com pt 1,4,8 30 <pasta com frases em .npy>`, com o Converter parado, subindo aos poucos. De um endereço só, para mais de 8 pessoas é preciso subir `PEOPLE_PER_ADDRESS` durante o teste, e voltar depois. Um programa próprio precisa dizer quem é: o Cloudflare recusa o cliente padrão do Python (`urllib`, erro 1010), e aceita o `curl`, o Node e o `http.client`.

## Desligar e apagar

- **Desligar:** parar o projeto `melodraft-voz` no Docker Manager. O app continua inteiro; a faixa oferece o reconhecedor do navegador.
- **Apagar:** apagar o projeto e os volumes dele (`melodraft-voz_data`, com os 1,3 GB do reconhecedor, e `melodraft-voz_secret`), e, no Cloudflare, o túnel `melodraft-voz` e o endereço `voice.melodraft.com`. Nada mais no servidor depende dele.
