# Cadastro Zumba Gospel

Este pacote transforma o formulário antigo em um fluxo de cadastro por CPF e confirmação de presença.

## O que faz

- Procura a pessoa pelo CPF.
- Se não existir, abre o cadastro.
- Se existir, abre a confirmação de presença.
- Salva em duas planilhas:
  - `cadastro`
  - `eventos`
- Envia aviso ao Telegram quando houver novo cadastro ou presença confirmada.

## Como usar

1. Crie uma planilha do Google Sheets.
2. Abra **Extensões > Apps Script**.
3. Crie um arquivo `Code.gs` com o conteúdo deste pacote.
4. Crie um arquivo `index.html` com o conteúdo deste pacote.
5. Em **Configurações do projeto > Propriedades do script**, adicione:
   - `SPREADSHEET_ID` = ID da sua planilha
   - `TELEGRAM_BOT_TOKEN` = token do bot
   - `TELEGRAM_CHAT_ID` = chat ID do grupo/canal
6. Execute uma vez a função `getSheet_` ou publique como Web App para autorizar acessos.
7. Implante como **Web App** com acesso para **Qualquer pessoa**.

## Observação importante

O front-end antigo enviava requisições direto do navegador e tinha o token do Telegram exposto no JavaScript. Este modelo coloca o envio para Telegram no servidor do Apps Script, que é a forma correta para manter o bot protegido.
