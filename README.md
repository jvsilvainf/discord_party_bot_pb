<div align="center">

<img src="logo/logo.png" width="140" alt="Logo do DTO PT Bot">

# DTO PT Bot

**Monte PT para as DGs do Digital Tales Origin direto no Discord, com botões e menus.**

Roda de graça no Cloudflare Workers, ligado 24h, sem deixar PC ligado.

<img src="imagens/easy.png" width="90" alt="Easy"> <img src="imagens/normal.png" width="90" alt="Normal"> <img src="imagens/hard.png" width="90" alt="Hard">

<img src="imagens/dg10.png" width="640" alt="Banner da DG Rise of the Undead King">

</div>

---

## Sumário

- [Como funciona](#como-funciona)
- [Recursos](#recursos)
- [Comandos](#comandos)
- [DGs](#dgs)
- [Alertas por cargo](#alertas-por-cargo)
- [Salas de voz](#salas-de-voz)
- [Limpeza automática](#limpeza-automática)
- [Instalação](#instalação)
- [Atualizar o bot](#atualizar-o-bot)
- [Personalizar](#personalizar)
- [Problemas comuns](#problemas-comuns)
- [Licença](#licença)

## Como funciona

1. Um administrador usa **`/instalar`**. O bot cria os canais, os cargos de alerta e publica o painel.
2. O jogador clica em **➕ Criar PT** e escolhe a **DG**, a **dificuldade** e a **classe**.
3. Preenche o Digimon, o nickname e, se quiser, horário e observação.
4. O cartão da PT aparece no canal com o banner da DG, o selo da dificuldade e os botões **Entrar Tank / Suporte / DPS**.

### Composição da PT

| Função | Vagas | Obrigatório | Classes |
|---|---|---|---|
| 🛡️ Tank | 1 | Sim | Tank |
| 💚 Suporte | 1 | Sim | Support |
| ⚔️ DPS | 2 | Não | Caster, DoT, Duelist, Invoker, Fighter |

A PT só pode ser iniciada com **Tank e Suporte**. Dá para ir com 2 ou 3 pessoas se os dois estiverem.

## Recursos

| Recurso | O que faz |
|---|---|
| 🔎 PTs abertas | Lista as PTs com vaga, com link direto para cada uma. |
| 🔔 Alertas | O jogador ganha um cargo por função e dificuldade e é marcado quando precisarem dele. |
| 📣 Chamar quem falta | O líder marca de novo os cargos das vagas abertas (a cada 5 min). |
| 🕒 Fila de espera | Vaga cheia vira fila. Se alguém sai, o próximo entra e é avisado. |
| ⏰ Horário marcado | Lembrete cerca de 10 min antes, no canal e por DM. |
| 🔊 Sala de voz | Uma sala por PT, onde só os membros conectam. |
| 📋 Nicks prontos | Lista de nicks para copiar e convidar no jogo. |
| 👑 Liderança | Se o líder sai, passa para o próximo. O líder pode remover jogadores ou cancelar. |
| 🔁 Mais uma run | Repete a PT com o mesmo grupo, para farm. |
| 👤 Perfil e elogios | DGs concluídas, elogios, nick e Digimons salvos, já preenchidos na próxima PT. |

As marcações ficam escondidas em **spoiler**: notificam do mesmo jeito, sem poluir o canal.

**Horários aceitos:** `agora`, `+30`, `21:30`, `21h`, `amanhã 20:00`, `25/12 20:00` (horário de Brasília).

## Comandos

| Comando | Quem usa | O que faz |
|---|---|---|
| `/instalar` | Gerenciar servidor | Cria canais, cargos e painel. Pode ser rodado de novo sem duplicar. |
| `/painel` | Gerenciar servidor | Publica o painel no canal atual. A opção `canal_das_pts` escolhe onde as PTs aparecem. |
| `/pt` | Qualquer pessoa | Começa a montar uma PT. |
| `/desinstalar` | Gerenciar servidor | Pede confirmação e desfaz o `/instalar`: apaga canais, salas, cargos e PTs. |

O `/desinstalar` só apaga o que o bot criou. Os perfis dos jogadores ficam guardados, e painéis publicados com
`/painel` em outros canais são apagados à mão. Para tirar o bot, depois é só removê-lo da lista de membros.

Cada pessoa pode liderar até **3 PTs abertas**. Administradores e quem pode **Gerenciar mensagens** também
gerenciam as PTs dos outros.

## DGs

Todas em **🟢 Easy**, **🔵 Normal** e **🔴 Hard**.

| # | DG | Boss |
|---|---|---|
| 1 | Infinity Mountain: Darkened Alliance | Leomon e Ogremon |
| 2 | Summit of Darkness | Devimon |
| 3 | Sand of Dark Digivolution | Etemon e SkullGreymon |
| 4 | Nanomon Maze | Nanomon e Etemon |
| 5 | Dark Network Core | Etemon (Bolinha) |
| 6 | Highton View Terrace | Parrotmon |
| 7 | Burning Observatory | DeathMeramon |
| 8 | Big Sight Captivity | Phantomon |
| 9 | Fuji TV Showdown | Myotismon |
| 10 | Rise of the Undead King | VenomMyotismon |

## Alertas por cargo

O `/instalar` cria **9 cargos sem nenhuma permissão**: Tank, Suporte e DPS × Easy, Normal e Hard. No botão
**🔔 Alertas**, cada um escolhe funções e dificuldades e recebe os cargos (nenhuma dificuldade marcada = todas).

Uma PT Hard que precisa de Suporte marca só `@Suporte Hard`.

- O cargo do bot precisa ficar **acima** desses 9 cargos.
- O bot precisa da permissão **Mencionar @everyone, @here e todos os cargos**. Assim os membros comuns não precisam
  poder marcar esses cargos.
- Se um cargo for apagado, rode `/instalar` de novo.

## Salas de voz

Cada PT ganha a sala **🔊 NickDoLíder · DG**, na categoria **⚔️ PTs DTO**.

- Todos veem, mas só os membros da PT conectam. Administradores do servidor sempre conseguem.
- Quem já está em alguma sala de voz é movido ao entrar na PT. Os outros clicam na sala indicada no cartão, porque
  o Discord não deixa nenhum bot puxar quem está fora da voz.
- PT com horário marcado ganha a sala perto da hora.
- A sala some junto com a PT. **Mais uma run** reaproveita a mesma.

## Limpeza automática

| Situação | Cartão, avisos e sala são apagados |
|---|---|
| **Cancelar e apagar** ou **🗑️ Apagar** | Na hora |
| PT concluída | 30 min depois |
| Todos saíram | 5 min depois |
| Parada há 2h depois do horário | É encerrada: a iniciada conta como concluída; a aberta expira e some em 5 min |

A limpeza roda a cada 5 minutos. Se alguém apagar um cartão à mão, o bot remove essa PT ao listar as PTs abertas.

## Instalação

Você vai ter o **seu próprio bot**, na sua conta do Discord e do Cloudflare. Leva cerca de 20 minutos, uma vez só,
e não precisa de cartão de crédito nem de instalar Node.

**Você vai precisar de:**

- Conta no Discord e um servidor onde você tenha **Gerenciar servidor**.
- Conta no [GitHub](https://github.com/signup) e o [GitHub Desktop](https://desktop.github.com).
- Conta no [Cloudflare](https://dash.cloudflare.com/sign-up) (plano Free).

### 1. Copiar o projeto

1. Nesta página do GitHub, clique em **Fork** (canto superior direito) e confirme.
2. No seu fork, clique em **Code → Open with GitHub Desktop** e escolha uma pasta para salvar.

### 2. Criar o bot no Discord

1. Abra o [portal de desenvolvedores](https://discord.com/developers/applications), clique em **New Application** e
   dê um nome. A imagem `logo/logo.png` serve de ícone.
2. Em **General Information**, copie a **Public Key**.
3. Em **Bot**, clique em **Reset Token** e copie o token. Guarde os dois para o passo 5.
4. Recomendado, para que só você possa adicionar o bot a servidores: em **Installation**, deixe **Install Link** como
   **None** e salve; depois, em **Bot**, desligue **Public Bot**.

> ⚠️ **Nunca poste o token** em chat, print ou no repositório. Se vazar, gere outro.

### 3. Preparar o Cloudflare

1. **Workers & Pages → Create** → modelo **Hello World** → nome `dto-pt-bot` → **Deploy**.
2. Anote o endereço do Worker, como `https://dto-pt-bot.SEU-SUBDOMINIO.workers.dev`.
3. **Storage & Databases → D1 → Create database**, nome `dto-pt`, e copie o **Database ID**.

### 4. Colocar os seus dados no código

Abra os dois arquivos em um editor de texto (o Bloco de Notas serve) e troque:

| Arquivo | Procure por | Troque por |
|---|---|---|
| `wrangler.jsonc` | `COLE_AQUI_O_ID_DO_SEU_BANCO` | O Database ID do passo 3 |
| `worker.js` | `https://dto-pt-bot.SEU-SUBDOMINIO.workers.dev` | O endereço do seu Worker, sem barra no final |

Salve e, no GitHub Desktop, faça **Commit to main** e **Push origin**.

### 5. Ligar o Cloudflare ao GitHub

1. No Worker `dto-pt-bot`: **Settings → Builds → Connect** → escolha o seu fork.
   Branch `main`, *Build command* vazio, *Deploy command* `npx wrangler deploy`.
2. A primeira publicação acontece no próximo push. Faça uma mudança pequena em qualquer arquivo (uma linha em branco
   no `README.md`, por exemplo), **Commit** e **Push**, e espere o build terminar na aba **Deployments**.
3. Em **Settings → Variables and Secrets**, adicione os dois como **Secret** e salve:

| Nome | Valor |
|---|---|
| `DISCORD_TOKEN` | O token do passo 2 |
| `DISCORD_PUBLIC_KEY` | A Public Key do passo 2 |

O banco, o agendamento de 5 minutos e as imagens já vêm configurados no `wrangler.jsonc`.

### 6. Ligar tudo

1. Abra `https://dto-pt-bot.SEU-SUBDOMINIO.workers.dev/setup` (com o seu endereço). Essa página cria as tabelas e
   registra os comandos.
2. Cole o primeiro link mostrado em **General Information → Interactions Endpoint URL**, no portal do Discord, e salve.
3. Abra o segundo link para convidar o bot, aceitando todas as permissões.
4. No servidor, arraste o cargo do bot para o alto da lista de cargos e use **`/instalar`**.

<details>
<summary><b>Usar canais próprios, sem o /instalar</b></summary>

1. Crie dois canais, por exemplo `#painel-pt` e `#pts`.
2. Nos dois, negue **Enviar mensagens** e **Criar tópicos** para `@everyone`. Para o cargo do bot, permita
   **Ver canal**, **Enviar mensagens**, **Inserir links** e **Ver histórico**.
3. No `#painel-pt`, use `/painel canal_das_pts:#pts`.

Os cargos de alerta só são criados pelo `/instalar`.

</details>

Se o servidor exige 2FA para moderação, o dono do bot precisa ter 2FA ativado para ele criar canais.

## Atualizar o bot

Edite os arquivos, faça **Commit** e **Push** no GitHub Desktop. O Cloudflare publica sozinho em cerca de 1 minuto.

- Mudou comandos ou tabelas? Abra `/setup` de novo.
- Mudou permissões do bot? Convide-o de novo pelo link do `/setup`.
- Não edite o código pelo painel do Cloudflare: o próximo push apaga a mudança.

## Personalizar

### Estrutura do projeto

```text
worker.js        todo o código do bot
wrangler.jsonc   configuração do Cloudflare (banco, agendamento, imagens)
imagens/         banners das DGs (dg1 a dg10) e selos de dificuldade
logo/            ícone do bot
```

### Ajustes no topo do `worker.js`

| Constante | O que controla | Padrão |
|---|---|---|
| `DGS`, `CLASSES` | Lista de DGs e classes | |
| `FUSO_HORAS` | Fuso horário | `-3` |
| `MAX_PTS_POR_LIDER` | PTs abertas por pessoa | `3` |
| `MINUTOS_LEMBRETE` | Antecedência do lembrete | `10` |
| `HORAS_EXPIRAR` | Quando uma PT parada é encerrada | `2` |
| `APAGAR_APOS_MIN` | Prazo para apagar as mensagens | `30 / 5 / 5` |

### Trocar uma imagem

Substitua o arquivo em `imagens/` mantendo o nome (banners em 960×360, selos em 512×512), aumente o `?v=` na
função `imagem` do `worker.js` e faça Commit e Push. O número novo evita que o Discord mostre a imagem antiga.

Ao adicionar uma DG, crie também o banner `imagens/dgN.png` com o número dela.

## Problemas comuns

| Sintoma | Solução |
|---|---|
| Discord não aceita a Interactions Endpoint URL | Confira `DISCORD_PUBLIC_KEY` e se a publicação terminou. |
| "A interação falhou" | No Worker, abra **Logs** e clique de novo para ver o erro. Rode `/setup` se ainda não rodou. |
| "Não consegui postar em #canal" | Faltam permissões do bot no canal. |
| Alerta aparece, mas ninguém é notificado | Falta a permissão de mencionar cargos. Convide o bot de novo pelo link do `/setup`. |
| Não dá para pegar o cargo de alerta | Arraste o cargo do bot para cima dos 9 cargos. |
| Cartão sem imagens | Confira o endereço em `IMAGENS`. |
| Não chega DM | A pessoa desativou as mensagens diretas do servidor; o aviso no canal continua. |
| Comando não aparece | Rode `/setup` e reabra o Discord. `/painel` e `/instalar` exigem **Gerenciar servidor**. |

## Limites do plano grátis

100 mil requisições por dia no Workers; 5 milhões de linhas lidas e 100 mil escritas por dia no D1. Para a
comunidade de um jogo, sobra bastante.

## Ideias para próximas versões

- Ranking mensal: quem mais ajudou, melhores Tanks e Suportes.
- PT fixa semanal (ex.: todo sábado 21:00, VenomMyotismon Hard).
- Requisito mínimo por dificuldade (nível ou poder do Digimon).
- Marcar falta ("não apareceu") no perfil.
- Link no cartão para o guia do Digimon no site da guilda.
- Raids e Boss no mesmo painel, com tamanhos de grupo diferentes.

## Licença

O código é distribuído sob a [licença MIT](LICENSE): pode usar, modificar e redistribuir, mantendo o aviso de
autoria. A licença não cobre as artes de Digimon em `imagens/`.

---

<div align="center">
<sub>Projeto de fã, sem vínculo com o Digital Tales Origin. Digimon e seus personagens pertencem aos respectivos donos.</sub>
</div>
