# Vitrine: ligar Google, Hotmail e os outros jeitos de entrar

**Trava, por ordem do usuário (2026-12-31): nada da Vitrine vai ao ar enquanto isto não estiver feito.** Não enviar o branch `claude/jolly-hypatia-uc2q66` ao `main`, não ligar `INDEX=1`, não pôr o link no app nem no site. O ok que ele tinha dado para o `main` ficou suspenso.

**Quem faz:** o Claude, num navegador do computador do usuário em que ele mesmo entrou nas contas: a extensão do Chrome ou o navegador de dentro do app do Claude para computador (não precisa de extensão). No computador em que ele tentou em 2026-12-31, a extensão não funcionou. Uma sessão na nuvem não serve: o usuário não vê o navegador dela. **O usuário não quer fazer nada.** Ler a skill `chrome-browser` ou `built-in-browser` antes do primeiro passo.

## Por que falta

Os botões estão no código (`vitrine/src/account.ts`), mas só aparecem quando o Worker tem os valores de cada empresa. Hoje a tela mostra só a entrada pelo aparelho (digital, rosto ou PIN), e o usuário achou estranha. A tela pronta traz, nesta ordem: Google, Microsoft (Hotmail e Outlook), Discord, código por e-mail e, por último, o aparelho.

## Antes de começar

- **Precisa de:** um desses navegadores ligado à sessão, o usuário já dentro da conta Google dele e o conector da Cloudflare.
- **Senha, código por SMS e cartão:** nunca digitar por ele. Se um site pedir, parar e avisar.
- **Aceitar termos de uso ou criar conta em nome dele:** dizer qual é e pedir o ok na hora.
- **Nada pago.** Se uma opção pedir cartão, deixar essa de fora e contar a ele.
- **Segredos:** nunca no chat, no Git nem em captura de tela. O repositório é público.
- **Já existe algo parecido na conta?** Olhar antes, e não mexer no que não for da Vitrine (o Analytics do Melodraft está na conta Google dele).

## 1. O código: entrar sem chave secreta (feito em 2026-12-31)

Google e Microsoft respondem com um `id_token` assinado, que o navegador traz num formulário (`response_mode=form_post`). **Só precisam do ID, que é público:** não há chave para guardar, vazar ou vencer. `vitrine/src/account.ts` confere a assinatura com as chaves públicas da empresa, e também para quem é o token, de quem veio, a validade e se é deste mesmo login. O Discord continua com ID e chave.

Testado com empresas de mentira que assinam de verdade (`vitrine/tests/server.test.ts`) e no Chromium: entrar, recarregar e cancelar. **Falta com as de verdade** (passo 7). Se alguma recusar esse caminho, o anterior, com `code` e chave, está no Git antes desta mudança.

## 2. Google

1. Abrir https://console.cloud.google.com/auth/clients e criar o projeto `Melodraft`.
2. Tela de consentimento: nome `Melodraft`, público **Externo**, e-mail de contato. Esse e-mail pode aparecer para quem entra: perguntar ao usuário qual usar, se só houver o pessoal.
3. Criar cliente, tipo **Aplicativo da Web**, nome `Vitrine`.
4. URI de redirecionamento: `https://vitrine.melodraft.com/auth/google/callback`
5. **Público-alvo > Publicar aplicativo.** Sem isso, só entram as contas de teste.
6. Copiar o **ID do cliente** (termina em `.apps.googleusercontent.com`): é o `GOOGLE_ID`. A "chave secreta do cliente" não é usada: não copiar.

## 3. Microsoft (Hotmail, Outlook)

1. Abrir https://entra.microsoft.com, em **App registrations > New registration**.
2. Nome `Melodraft`. Contas: **qualquer organização e contas pessoais da Microsoft**.
3. Redirecionamento do tipo **Web**: `https://vitrine.melodraft.com/auth/microsoft/callback`
4. Em **Authentication**, marcar **ID tokens**.
5. Copiar o **Application (client) ID**: é o `MICROSOFT_ID`.

**A confirmar:** pode exigir uma conta Azure, talvez com cartão. Se exigir, parar aqui: quem tem Hotmail entra pelo código por e-mail.

## 4. Discord

1. Abrir https://discord.com/developers/applications e criar `Melodraft`.
2. Em **OAuth2**, redirecionamento: `https://vitrine.melodraft.com/auth/discord/callback`
3. `DISCORD_ID` é o Client ID. `DISCORD_SECRET` é o Client Secret, que vai direto ao Worker (passo 6).

## 5. Código por e-mail (Resend)

Serve para qualquer e-mail. Pela Cloudflare, mandar a qualquer pessoa só no plano pago (conferido em 2026-12-31), por isso o Resend.

1. Criar a conta em https://resend.com, no plano grátis, e acrescentar o domínio `melodraft.com`.
2. Ele pede registros de DNS. **Só acrescentar os novos:** nunca mudar nem apagar os que existem, que são do e-mail do domínio. Se um deles chocar com um existente, parar e avisar.
3. Criar uma chave só de envio: é o `RESEND_KEY`, direto no Worker.

## 6. Pôr no Worker

- **IDs (públicos):** variáveis comuns do Worker `vitrine`, pelo conector da Cloudflare, com `keep_bindings` para não perder as que existem.
- **Chaves (`DISCORD_SECRET`, `RESEND_KEY`):** no painel da Cloudflare, pelo Chrome, em **Workers > vitrine > Settings > Variables and Secrets**, tipo **Secret**.
- O código do passo 1 já está no Worker do endereço escondido.

## 7. Conferir

- [ ] Cada botão entra de verdade, pelo Chrome do usuário, e a segunda vez cai na mesma conta.
- [ ] Cancelar na empresa volta à tela de entrar sem erro estranho.
- [ ] Publicar um perfil, editar, apagar a conta, e nada sobrar no banco.
- [ ] A privacidade da Vitrine e a do site citam cada empresa ligada, nas 7 línguas.
- [ ] `npm run test:vitrine`, `npm test` e `npm run check:exposed`.

## 8. Só então abrir

Mostrar a tela ao usuário e **pedir o ok dele**. Com o ok:

1. Trazer o `main` para o branch, rodar os testes e enviar ao `main` (publica o app 4.11.0 e o site com o link). Se outra versão já tiver usado o 4.11.0, subir o número.
2. Conferir o item "Vitrine" no app e o link no site.
3. Ligar `INDEX=1`, para o Google achar a página.
4. Tirar a trava daqui, de `docs/VITRINE.md` e de `docs/LANDING.md`.

## Estado em 2026-12-31

- O app e o site estão prontos no branch, já juntos com a 4.10.0.
- `https://vitrine.melodraft.com` responde a quem souber o endereço, mas sem link em lugar nenhum e fechada ao Google. O banco tem um perfil de uma pessoa de verdade: não mexer.
- **Google e Microsoft:** cadastrados pelo usuário e com os IDs no Worker (`GOOGLE_ID`, `MICROSOFT_ID`); os dois botões aparecem na tela de entrar. O Google aceita o cadastro (abre "Prosseguir para melodraft.com"). A Microsoft só diz se o cadastro está certo depois do login. **Falta entrar de verdade com os dois** (passo 7).
- **Falta decidir e fazer:** Discord (passo 4) e o código por e-mail (passo 5).
