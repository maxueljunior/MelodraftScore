# Google Drive e OneDrive: os cadastros (L84b)

O que criar nos dois serviços e onde cada valor entra. O código é o do L84c: `leve/src/cloudGoogle.ts` e `cloudMicrosoft.ts`.

**Feito em 2027-01-01** (os passos 1 a 3 abaixo, pelo orquestrador, com o ok do usuário): as duas APIs, o escopo, o cliente "Melodraft app", a chave do Picker, o registro "Melodraft" na Microsoft e os valores no arquivo. Abertos para todos no L84d (`OPEN = true` em `leve/src/cloudConfig.ts`, um commit só disso: para fechar, desfaça-o). **Falta:** o teste de ida e volta (passo 4) e, depois de publicado, o logotipo na Microsoft, a verificação da marca no Google e a conferência no iPhone.

**O que dizemos às pessoas** está em quatro lugares, e cada frase foi conferida no código: a janela "Como funciona" (`leve/src/cloudTexts.ts`), a política de privacidade (`privacy.cloud`) e a de cookies em `landing/src/i18n/*.ts`, e o guia do `.mscz`. Mudou o que o código pede, guarda ou envia: mude os quatro e a data em `landing/src/cookies.ts`. Com `OPEN = false`, os dois só aparecem com `?cloud` no fim do endereço.

A chave do Picker é pública e está liberada na varredura de dados expostos (`tools/exposed/allow.json`), só ela e só nesses lugares: se for trocada, troque lá a impressão do valor.

**Nenhum segredo entra no app.** O Google cria um "client secret" junto com o cliente: não copie, não é usado. Na Microsoft, não crie nenhum. Se um caminho pedir segredo, está errado.

## 1. Onde cada valor entra

Arquivo `leve/src/cloudConfig.ts`, constante `IDS`:

| Campo | O que é | De onde vem |
|---|---|---|
| `google.client` | ID do cliente OAuth, termina em `.apps.googleusercontent.com` | passo 2.4 |
| `google.key` | chave de API do Picker, começa com `AIza` | passo 2.5 |
| `google.project` | **número** do projeto, não o nome: `322531889273` | já existe |
| `microsoft.client` | ID do aplicativo (cliente), no formato `xxxxxxxx-xxxx-…` | passo 3.2 |

O Google só aparece com os três campos dele. Os quatro são públicos: qualquer pessoa os vê na página. O que os protege são as origens e as restrições abaixo.

## 2. Google (projeto `melodraft-519419`, o mesmo da Vitrine)

1. **APIs a ligar** (APIs e serviços > Biblioteca): **Google Drive API** e **Google Picker API**. Nenhuma outra.
2. **Escopo** (Google Auth Platform > Acesso a dados > Adicionar ou remover escopos): só `https://www.googleapis.com/auth/drive.file`. Ele tem de aparecer em "escopos não confidenciais". Não marque `drive`, `drive.readonly` nem `drive.appdata`: são mais largos ou de outro uso, e os dois primeiros exigem auditoria.
3. **Público**: externo e em produção, como já está. Não volte para "teste".
4. **Cliente novo, só para o app** (Clientes > Criar cliente). Recomendado: o da Vitrine é de um servidor, tem segredo e endereço de volta; assim cada um muda ou é apagado sem derrubar o outro. Tem de ser neste mesmo projeto.
   - Tipo: **Aplicativo da Web**. Nome: `Melodraft app` (só nós vemos).
   - **Origens JavaScript autorizadas**, sem barra no fim:
     - `https://app.melodraft.com`
     - `http://localhost`
     - `http://localhost:4174`
   - **URIs de redirecionamento autorizados: nenhum.** Deixe vazio. A janela do Google devolve a autorização direto à página.
   - Copie só o ID do cliente.
5. **Chave do Picker** (APIs e serviços > Credenciais > Criar credenciais > Chave de API). Nome: `Melodraft app Picker`.
   - Restrição de aplicativo: **Sites**, com estes três:
     - `https://app.melodraft.com/*`
     - `https://docs.google.com/*` (a janela de escolher arquivo é uma página do Google)
     - `http://localhost:4174/*`
   - Restrição de API: **Restringir chave**, só **Google Picker API** e **Google Drive API**.
   - Não a vincule a uma conta de serviço.
6. **Marca** (Google Auth Platform > Branding). Nome `Melodraft`; página inicial `https://melodraft.com/`; política de privacidade `https://melodraft.com/privacy/`; termos: opcional, pode ficar vazio; domínio autorizado `melodraft.com`, que precisa estar confirmado no Search Console por um dono do projeto.

**A marca precisa de verificação?** Para funcionar, não. O `drive.file` não é confidencial, então não há auditoria. A verificação da marca é outra coisa, mais leve: é ela que faz a janela mostrar o nome e o logotipo. Recomendado: pedir **depois** de publicar a política de privacidade que fala do Google Drive (pronta no L84d), porque o Google lê essa página. Ela não impede o teste de ida e volta. Mudar o nome ou o logotipo depois pede a verificação de novo, e a tela da marca é a mesma do login da Vitrine.

**Contas de escola:** um aluno com menos de 18 anos só entra se a escola liberar o Melodraft. Não há cadastro nosso que mude isso.

## 3. Microsoft (Microsoft Entra > Registros de aplicativo)

1. **Registro novo**, recomendado. O da Vitrine é de um servidor e tem segredo; este não pode ter. E a permissão de arquivos fica fora do login da Vitrine.
   - **Nome: exatamente `Melodraft`.** O OneDrive dá à pasta o nome do registro no primeiro uso, e o app diz "pasta Melodraft". Pode haver dois registros com o mesmo nome. Para separá-los, escreva em Marca > Notas internas: "app, OneDrive".
   - Tipos de conta: **contas em qualquer diretório organizacional e contas pessoais da Microsoft** (no manifesto, `AzureADandPersonalMicrosoftAccount`). As outras opções não servem.
   - URI de redirecionamento: plataforma **Aplicativo de página única (SPA)**, `https://app.melodraft.com/cloud/`.
2. Copie o **ID do aplicativo (cliente)**. O ID do diretório e o do objeto não são usados.
3. **Autenticação**: na mesma plataforma SPA, acrescente `http://localhost:4174/cloud/`. Os dois endereços são exatos: em minúsculas e com a barra no fim. Se algum estiver na plataforma "Web", apague-o de lá: com "Web" a Microsoft recusa a troca do código no navegador.
4. **Permissões de API** > Microsoft Graph > **Delegadas**: `Files.ReadWrite.AppFolder` e `offline_access`. Remova a `User.Read`, que vem marcada: o app não lê o perfil. Não use `Files.ReadWrite` nem nenhuma permissão "de aplicativo". Não é preciso dar consentimento de administrador.
5. **Têm de ficar desligados ou vazios:**
   - Concessão implícita: **tokens de acesso** e **tokens de ID**, os dois desmarcados;
   - Permitir fluxos de cliente público: **Não**;
   - Certificados e segredos: **nenhum**;
   - Expor uma API e Funções do aplicativo: vazios.
6. **Marca e propriedades**: página inicial `https://melodraft.com/`; política de privacidade `https://melodraft.com/privacy/`; termos: opcional. O logotipo é o mesmo ícone do app.

**Verificação do editor:** não é precisa para contas pessoais. Sem ela, a janela diz "não verificado", e uma conta de trabalho ou escola pode ter de pedir ao administrador. Ela exige cadastro de empresa no programa de parceiros; fica para depois, se alguém pedir.

## 4. O teste de ida e volta, com os valores no lugar

`npm run build:leve` e `npx vite preview -c leve/vite.config.ts`, e abra `http://localhost:4174/`. Use `localhost`, e não `127.0.0.1`. O Google avisa que um cliente novo pode levar de cinco minutos a algumas horas para valer. Um serviço de cada vez:

1. Salvar uma partitura nova. Ver a pasta e o arquivo no Drive ou no OneDrive. Mudar e salvar: continua um arquivo só.
2. Mudar o arquivo em outro aparelho e salvar aqui: a pergunta aparece.
3. Apagar lá e salvar aqui. Abrir pela aba do Início. Recarregar a página e salvar de novo: nenhuma janela abre (L86). Numa aba nova e no dia seguinte, a janela abre no clique e deve fechar sozinha.
4. No Google, "Procurar outra no Google Drive…" com um arquivo que não veio do Melodraft.
5. Desligar, e ver a permissão na página da conta.
6. Com o console aberto: nenhuma linha de "Content Security Policy" além de duas esperadas, "Applying inline style" com `style-src`: uma é a aparência de um botão do Google que não usamos, a outra é a posição do Picker, que está em `leve/src/cloud.css`.

**A conferir só aqui, porque os testes usam serviços de mentira:**

- **OneDrive, os endereços dos arquivos.** A Microsoft não publica a lista dos servidores de envio e de download. `leve/public/_headers` libera os que foram vistos (`*.1drv.com`, `api.onedrive.com`, `my.microsoftpersonalcontent.com`, `*.sharepoint.com`). Com uma conta pessoal, em 2027-01-01, o envio e o download foram por `my.microsoftpersonalcontent.com`. Se o console recusar outro, acrescente-o ali, e em nenhum outro lugar.
- **OneDrive, o nome da pasta.** Há relatos de contas pessoais em que ela sai como "Graph". Se acontecer, mudar o texto do app, não o registro.
- **Os dois no iPhone**, com o app publicado: o Safari é o mais rígido com janelas.

Com tudo no ar e conferido, tire os endereços `localhost` do cliente, da chave e do registro.
