# Conectar Inter e Nubank (Open Finance)

A aba **Bancos → Inter e Nubank** do painel mostra saldos, faturas de cartão, investimentos e transações das suas contas, e importa os gastos do mês para **Gastos mensais**.

## Como funciona

O Open Finance Brasil só entrega dados a instituições autorizadas pelo Banco Central, então o painel usa a [Pluggy](https://pluggy.ai), que é autorizada. Você dá o consentimento no app de cada banco pelo **Meu Pluggy**, e um pequeno servidor seu (`openfinance-worker/`, no Cloudflare) guarda as chaves da Pluggy e entrega os dados ao painel.

```
Painel (GitHub Pages)  →  seu servidor no Cloudflare  →  API da Pluggy  →  Inter e Nubank
      senha de acesso       Client ID e Secret ficam aqui
```

As chaves da Pluggy nunca vão para o navegador. O painel guarda só o endereço do servidor e a senha de acesso, e só no navegador em que você configurou.

## 1. Conectar os bancos no Meu Pluggy

1. Crie uma conta em [meu.pluggy.ai](https://meu.pluggy.ai).
2. Toque em conectar, escolha **Nubank**, autorize no app do Nubank e volte.
3. Repita para o **Inter**.

## 2. Criar a aplicação na Pluggy

1. Crie uma conta em [dashboard.pluggy.ai](https://dashboard.pluggy.ai). Isso inicia um período de teste.
2. Em **Applications**, crie uma aplicação de desenvolvimento e anote o **Client ID** e o **Client Secret**.
3. Na lista de conectores da aplicação, adicione o conector **MeuPluggy**.
4. Abra a aplicação, clique em **Ir para Demo**, conecte sua conta do Meu Pluggy e autorize **uma vez por banco** (Nubank e Inter).
5. Para cada conexão, abra o menu de três pontos no canto superior direito e use **Copiar Item ID**. Anote qual ID é de qual banco.

> Faça os passos 3 a 5 enquanto o período de teste estiver ativo. Segundo a Pluggy, as conexões continuam funcionando depois que o teste acaba, mas a lista de conectores deixa de poder ser editada. Os dados são atualizados pelos bancos cerca de uma vez por dia.

## 3. Publicar o servidor no Cloudflare (grátis)

Precisa do [Node.js](https://nodejs.org) instalado e de uma conta gratuita no [Cloudflare](https://dash.cloudflare.com/sign-up).

```bash
git clone https://github.com/mvfa07-crypto/dream-invest.git
cd dream-invest/openfinance-worker
npx wrangler login
npx wrangler secret put PLUGGY_CLIENT_ID       # cole o Client ID
npx wrangler secret put PLUGGY_CLIENT_SECRET   # cole o Client Secret
npx wrangler secret put PLUGGY_ITEM_IDS        # ex.: id-do-nubank:Nubank,id-do-inter:Inter
npx wrangler secret put APP_TOKEN              # invente uma senha longa
npx wrangler deploy
```

O último comando mostra o endereço do servidor, algo como `https://dream-invest-openfinance.seu-usuario.workers.dev`. Abrir esse endereço no navegador deve mostrar `{"ok":true,...}`.

Se você abrir o painel por outro endereço além do GitHub Pages, inclua-o em `ALLOWED_ORIGINS` no `wrangler.toml` e rode `npx wrangler deploy` de novo.

### Alternativa: rodar só no seu computador

Não precisa de conta no Cloudflare nem publicar nada. Crie o arquivo `openfinance-worker/.dev.vars` (ele não vai para o Git) com:

```
PLUGGY_CLIENT_ID=seu-client-id
PLUGGY_CLIENT_SECRET=seu-client-secret
PLUGGY_ITEM_IDS=id-do-nubank:Nubank,id-do-inter:Inter
APP_TOKEN=uma-senha-qualquer
```

Depois, em dois terminais:

```bash
cd dream-invest/openfinance-worker && npx wrangler dev     # servidor em http://localhost:8787
cd dream-invest && python3 -m http.server 8000             # painel em http://localhost:8000
```

Abra `http://localhost:8000`, e na configuração use `http://localhost:8787` como endereço. Só funciona enquanto os dois comandos estiverem rodando.

## 4. Ligar no painel

1. Abra [mvfa07-crypto.github.io/dream-invest](https://mvfa07-crypto.github.io/dream-invest/).
2. Vá em **Bancos → Inter e Nubank** (ou no ícone de banco no topo) e clique em **Configurar conexão**.
3. Cole o endereço do servidor e a senha (`APP_TOKEN`) e clique em **Testar e salvar**.

## O que a aba mostra

- **Saldo em conta**, **faturas de cartão** (com limite disponível e vencimento), **investimentos** nos bancos e o **patrimônio** somado.
- **Transações do mês**, com navegação entre meses e filtro de saídas e entradas.
- **Importar para Gastos**: leva as saídas do mês para Gastos mensais, já com categoria. Pagamento de fatura, transferências entre suas próprias contas e aplicações ficam de fora, para não contar o mesmo dinheiro duas vezes. Uma transação já importada não é importada de novo.
- **Atualizar** pede dados novos aos bancos e recarrega a tela.

## Limites

- Funciona no GitHub Pages ou abrindo o `index.html` localmente. Dentro do claude.ai a página não consegue acessar servidores externos.
- Quem tiver o endereço do servidor ainda precisa da senha para ler qualquer dado. Se a senha vazar, troque com `npx wrangler secret put APP_TOKEN`.
- Para revogar o acesso de vez, remova o consentimento no Meu Pluggy ou no app do banco.
