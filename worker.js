// Bot de PT para o DTO (Digital Tales Origin).
// Roda de graça no Cloudflare Workers + D1. Um arquivo só, sem dependências.
// Como colocar no ar: veja o README.md.
//
// Variáveis no Cloudflare:
//   DISCORD_TOKEN       (Secret)  token do bot
//   DISCORD_PUBLIC_KEY  (Secret)  "Public Key" da aplicação
//   DB                  (Binding) banco D1

// ============================ CONFIGURAÇÃO DO JOGO ============================

const FUSO_HORAS = -3; // Horário de Brasília

// Para adicionar uma DG nova: copie uma linha e use o próximo número.
const DGS = {
  1: ["Infinity Mountain: Darkened Alliance", "Leomon e Ogremon"],
  2: ["Summit of Darkness", "Devimon"],
  3: ["Sand of Dark Digivolution", "Etemon e SkullGreymon"],
  4: ["Nanomon Maze", "Nanomon e Etemon"],
  5: ["Dark Network Core", "Etemon (Bolinha)"],
  6: ["Highton View Terrace", "Parrotmon"],
  7: ["Burning Observatory", "DeathMeramon"],
  8: ["Big Sight Captivity", "Phantomon"],
  9: ["Fuji TV Showdown", "Myotismon"],
  10: ["Rise of the Undead King", "VenomMyotismon"],
};

// TROQUE pelo endereço do SEU Worker (sem barra no final). Ver README.
// Banners (dg1.png...) e selos ficam na pasta "imagens", servida pelo próprio Worker.
// Ao trocar uma imagem, aumente o ?v= para o Discord não usar a antiga.
const IMAGENS = "https://dto-pt-bot.SEU-SUBDOMINIO.workers.dev";
const imagem = (nome) => ({ url: `${IMAGENS}/${nome}.png?v=1` });

const DIFS = {
  e: { nome: "Easy", emoji: "🟢", selo: "easy", cor: 0x57f287, botao: 3 },
  n: { nome: "Normal", emoji: "🔵", selo: "normal", cor: 0x3498db, botao: 1 },
  h: { nome: "Hard", emoji: "🔴", selo: "hard", cor: 0xed4245, botao: 4 },
};

// Vagas da PT: 1 Tank + 1 Suporte (obrigatórios) + até 2 DPS = 4 pessoas.
const VAGAS = {
  tank: { nome: "Tank", emoji: "🛡️", max: 1 },
  sup: { nome: "Suporte", emoji: "💚", max: 1 },
  dps: { nome: "DPS", emoji: "⚔️", max: 2 },
};
const TAMANHO_PT = 4;

const CLASSES = {
  tank: { nome: "Tank", emoji: "🛡️", vaga: "tank" },
  support: { nome: "Support", emoji: "💚", vaga: "sup" },
  caster: { nome: "Caster", emoji: "🔮", vaga: "dps" },
  dot: { nome: "DoT", emoji: "🔥", vaga: "dps" },
  duelist: { nome: "Duelist", emoji: "🗡️", vaga: "dps" },
  invoker: { nome: "Invoker", emoji: "🌀", vaga: "dps" },
  fighter: { nome: "Fighter", emoji: "👊", vaga: "dps" },
};

const MAX_PTS_POR_LIDER = 3;
const MINUTOS_LEMBRETE = 10; // avisa o grupo X minutos antes do horário marcado
const HORAS_EXPIRAR = 2; // PT aberta some X horas depois do horário
const MINUTOS_ESPERA_CHAMADA = 5; // intervalo mínimo do botão "Chamar quem falta"

// Depois de encerrada, as mensagens da PT são apagadas após X minutos.
const APAGAR_APOS_MIN = { done: 30, cancelled: 5, expired: 5 };
const MAX_AVISOS = 12; // avisos guardados por PT para apagar junto com o cartão

// Permissões do Discord (bits)
const P = {
  canais: 1n << 4n, ver: 1n << 10n, enviar: 1n << 11n, links: 1n << 14n, historico: 1n << 16n,
  conectar: 1n << 20n, falar: 1n << 21n, mover: 1n << 24n, cargos: 1n << 28n,
  mencionar: 1n << 17n, topicos: (1n << 35n) | (1n << 36n) | (1n << 38n),
};
const PERMISSOES_CONVITE = String(Object.values(P).reduce((a, b) => a | b, 0n));

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS parties (
     id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
     message_id TEXT, leader_id TEXT NOT NULL, status TEXT NOT NULL, start_at INTEGER NOT NULL,
     reminded INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS parties_status ON parties (status, start_at)`,
  `CREATE TABLE IF NOT EXISTS profiles (
     user_id TEXT PRIMARY KEY, nick TEXT NOT NULL DEFAULT '', digis TEXT NOT NULL DEFAULT '{}',
     done INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS alerts (
     guild_id TEXT NOT NULL, user_id TEXT NOT NULL, dgs TEXT NOT NULL DEFAULT '',
     difs TEXT NOT NULL DEFAULT '', slots TEXT NOT NULL DEFAULT '', PRIMARY KEY (guild_id, user_id))`,
  `CREATE TABLE IF NOT EXISTS settings (guild_id TEXT PRIMARY KEY, pt_channel_id TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS install (guild_id TEXT PRIMARY KEY, category_id TEXT NOT NULL, panel_id TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cargos (guild_id TEXT PRIMARY KEY, ids TEXT NOT NULL)`,
];

const COMANDOS = [
  {
    name: "painel", description: "Publica o painel de PTs neste canal", default_member_permissions: "32", contexts: [0],
    options: [{ type: 7, name: "canal_das_pts", description: "Canal onde as PTs serão publicadas", channel_types: [0], required: false }],
  },
  { name: "pt", description: "Montar uma PT para DG", contexts: [0] },
  { name: "instalar", description: "Cria os canais de PT e publica o painel", default_member_permissions: "32", contexts: [0] },
  { name: "desinstalar", description: "Apaga os canais, cargos e PTs criados pelo bot", default_member_permissions: "32", contexts: [0] },
];

// ================================= UTILIDADES =================================

const agora = () => Math.floor(Date.now() / 1000);
const limpar = (t, max) =>
  String(t ?? "").replace(/\s+/g, " ").trim().slice(0, max).replace(/[\\*_~`|>\[\]<#@]/g, "\\$&");
const semEscape = (t) => String(t ?? "").replace(/\\(.)/g, "$1");
const linkMsg = (p) => `https://discord.com/channels/${p.guild_id}/${p.channel_id}/${p.message_id}`;
const nomeDG = (p) => `${DGS[p.dg]?.[0] ?? "DG"} (${DIFS[p.dif].nome})`;
const naVaga = (p, vaga) => p.members.filter((m) => CLASSES[m.cls].vaga === vaga);
const vagasAbertas = (p) => Object.keys(VAGAS).filter((v) => naVaga(p, v).length < VAGAS[v].max);
const completa = (p) => p.members.length >= TAMANHO_PT;
const temObrigatorios = (p) => naVaga(p, "tank").length > 0 && naVaga(p, "sup").length > 0;
const ehMembro = (p, uid) => p.members.some((m) => m.u === uid);
const ativa = (p) => p.status === "open" || p.status === "started";

const linha = (...c) => ({ type: 1, components: c });
const botao = (custom_id, label, style, emoji, disabled = false) => ({
  type: 2, custom_id, label, style, disabled, ...(emoji ? { emoji: { name: emoji } } : {}),
});
const seletor = (custom_id, placeholder, options, extra = {}) => ({ type: 3, custom_id, placeholder, options, ...extra });
const opcao = (value, label, description, emoji, marcado) => ({
  value: String(value), label,
  ...(description ? { description } : {}),
  ...(emoji ? { emoji: { name: emoji } } : {}),
  ...(marcado ? { default: true } : {}),
});
const campoTexto = (custom_id, label, value, extra = {}) => {
  const { description, ...input } = extra;
  return {
    type: 18, label, ...(description ? { description } : {}),
    component: { type: 4, custom_id, style: 1, ...(value ? { value } : {}), ...input },
  };
};

const resposta = (type, data) => Response.json({ type, ...(data ? { data } : {}) });
const SEM_PING = { parse: [] };

// ----- visual das mensagens -----
const COR_MARCA = 0xf0731a;
const RODAPE = { text: "DTO PT Bot • Digital Tales Origin" };
// A cor da caixa segue o primeiro emoji do texto: verde deu certo, amarelo atenção, vermelho saiu
const TONS = [["✅🎉🏆👍▶📣➕", 0x57f287], ["⚠🕒⏰", 0xfee75c], ["🗑✖👢🚪➖", 0xed4245]];
const corDe = (texto) => {
  const inicial = String.fromCodePoint(texto.replace(/^[#\s]+/, "").codePointAt(0) ?? 32);
  return TONS.find(([lista]) => lista.includes(inicial))?.[1] ?? COR_MARCA;
};
const caixa = (texto) => ({ color: corDe(texto), description: texto, footer: RODAPE });
// Marcações escondidas atrás de uma tarja: notificam do mesmo jeito, sem poluir o canal
const oculto = (usuarios, cargos = []) => {
  const marcas = [...cargos.map((id) => `<@&${id}>`), ...usuarios.map((id) => `<@${id}>`)];
  return marcas.length ? `||${marcas.join(" ")}||` : "";
};
const corpoDaMensagem = (texto, components, embeds) => ({
  ...(texto && !embeds.length ? { content: "", embeds: [caixa(texto)] } : { content: texto, embeds }),
  components,
  allowed_mentions: SEM_PING,
});
// Mensagem que só quem clicou vê.
const privado = (texto, components = [], embeds = []) =>
  resposta(4, { ...corpoDaMensagem(texto, components, embeds), flags: 64 });
// Troca o conteúdo da mensagem privada onde a pessoa clicou.
const atualizar = (texto, components = [], embeds = []) => resposta(7, corpoDaMensagem(texto, components, embeds));
const alerta = (texto, responder = privado) => responder(`⚠️ ${texto}`);

// "agora", "+30", "21:30", "21h", "amanhã 20:00", "25/12 20:00"
export function lerHorario(texto, ref = agora()) {
  const t = String(texto ?? "").toLowerCase().trim();
  if (!t || t === "agora" || t === "já" || t === "ja") return { quando: ref, marcado: false };
  let m = t.match(/^\+\s*(\d{1,4})\s*(m|min|minutos)?$/) || t.match(/^(\d{1,4})\s*(m|min|minutos)$/);
  if (m) return { quando: ref + Number(m[1]) * 60, marcado: true };
  m = t.match(/^(?:(hoje|amanhã|amanha)\s+|(\d{1,2})\/(\d{1,2})\s+)?(?:[àa]s\s+)?(\d{1,2})(?::|h)(\d{2})?$/);
  if (!m) return null;
  const [, dia, dd, mm, hh, min = "00"] = m;
  if (Number(hh) > 23 || Number(min) > 59) return null;
  const local = new Date((ref + FUSO_HORAS * 3600) * 1000);
  let ano = local.getUTCFullYear();
  let mes = local.getUTCMonth();
  let d = local.getUTCDate();
  if (dd) {
    mes = Number(mm) - 1;
    d = Number(dd);
    const teste = new Date(Date.UTC(ano, mes, d));
    if (teste.getUTCMonth() !== mes || teste.getUTCDate() !== d) return null;
  }
  const monta = () => Date.UTC(ano, mes, d, Number(hh), Number(min)) / 1000 - FUSO_HORAS * 3600;
  let quando = monta();
  if (dia === "amanhã" || dia === "amanha") quando += 86400;
  else if (quando < ref - 300) {
    if (dd) { ano += 1; quando = monta(); }
    else if (!dia) quando += 86400;
    else return null;
  }
  return { quando, marcado: true };
}

// ================================ DISCORD API =================================

async function discord(env, metodo, rota, corpo) {
  const pedir = () =>
    fetch(`https://discord.com/api/v10${rota}`, {
      method: metodo,
      headers: { authorization: `Bot ${env.DISCORD_TOKEN}`, "content-type": "application/json" },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  let r = await pedir();
  if (r.status === 429) {
    const espera = Number((await r.json().catch(() => ({}))).retry_after ?? 1);
    if (espera <= 3) {
      await new Promise((ok) => setTimeout(ok, espera * 1000));
      r = await pedir();
    }
  }
  if (!r.ok) {
    console.log("Discord", metodo, rota, r.status, await r.text());
    return null;
  }
  return r.status === 204 ? {} : r.json();
}

// DM falha se a pessoa bloqueou mensagens do servidor; o aviso no canal cobre esse caso.
async function dm(env, userId, texto) {
  const canal = await discord(env, "POST", "/users/@me/channels", { recipient_id: userId });
  if (canal) await discord(env, "POST", `/channels/${canal.id}/messages`, { embeds: [caixa(texto)], allowed_mentions: SEM_PING });
}

const apagarMensagem = (env, canal, id) => discord(env, "DELETE", `/channels/${canal}/messages/${id}`);

async function avisarCanal(env, p, texto, usuarios, cargos = []) {
  const msg = await discord(env, "POST", `/channels/${p.channel_id}/messages`, {
    content: oculto(usuarios.slice(0, 100), cargos),
    embeds: [caixa(texto)],
    allowed_mentions: { parse: [], users: usuarios.slice(0, 100), roles: cargos },
    ...(p.message_id ? { message_reference: { message_id: p.message_id, fail_if_not_exists: false } } : {}),
  });
  if (!msg) return;
  let sobra = [];
  const r = await alterar(env, p.id, (atual) => {
    const lista = [...(atual.msgs ?? []), msg.id];
    sobra = lista.slice(0, -MAX_AVISOS);
    atual.msgs = lista.slice(-MAX_AVISOS);
  });
  if (r.erro) sobra = [msg.id]; // a PT foi apagada enquanto o aviso era enviado
  for (const id of sobra) await apagarMensagem(env, p.channel_id, id);
}

// ----- canal de voz exclusivo da PT -----

const salaDe = (env, guild) => env.DB.prepare("SELECT * FROM install WHERE guild_id = ?").bind(guild).first();

const darAcesso = (env, canal, uid) =>
  discord(env, "PUT", `/channels/${canal}/permissions/${uid}`, { type: 1, allow: String(P.ver | P.conectar), deny: "0" });

// O Discord só deixa mover quem JÁ está em um canal de voz; para os outros, falha em silêncio.
const mover = (env, p, uid, canal = p.voz) =>
  discord(env, "PATCH", `/guilds/${p.guild_id}/members/${uid}`, { channel_id: canal });

async function entrarNaVoz(env, p, uid) {
  if (!p.voz) return;
  await darAcesso(env, p.voz, uid);
  await mover(env, p, uid);
}

async function sairDaVoz(env, p, uid) {
  if (!p.voz) return;
  await discord(env, "DELETE", `/channels/${p.voz}/permissions/${uid}`);
  const estado = await discord(env, "GET", `/guilds/${p.guild_id}/voice-states/${uid}`);
  if (estado?.channel_id === p.voz) await mover(env, p, uid, null);
}

// "🔊 NickDoLíder · DG"
const nomeDaSala = (p) =>
  `🔊 ${semEscape(p.members.find((m) => m.u === p.leader_id)?.nick ?? "PT")} · ${DGS[p.dg][0]}`.slice(0, 100);
// Quando a liderança muda. O Discord limita renomear a 2 vezes a cada 10 min; se recusar, fica o nome antigo.
const renomearSala = (env, p) => p.voz && discord(env, "PATCH", `/channels/${p.voz}`, { name: nomeDaSala(p) });

// Cria a sala (se ainda não existir): todos veem, só quem é da PT conecta.
async function criarVoz(env, id, { puxar = true } = {}) {
  const p = await carregar(env, id);
  if (!p || p.voz || !p.app || !ativa(p)) return;
  const categoria = (await salaDe(env, p.guild_id))?.category_id
    ?? (await discord(env, "GET", `/channels/${p.channel_id}`))?.parent_id;
  const canal = await discord(env, "POST", `/guilds/${p.guild_id}/channels`, {
    name: nomeDaSala(p),
    type: 2,
    ...(categoria ? { parent_id: categoria } : {}),
    permission_overwrites: [
      { id: p.guild_id, type: 0, deny: String(P.conectar), allow: "0" },
      { id: p.app, type: 1, allow: String(P.ver | P.conectar | P.canais | P.mover), deny: "0" },
      ...p.members.map((m) => ({ id: m.u, type: 1, allow: String(P.ver | P.conectar), deny: "0" })),
    ],
  });
  if (!canal) return; // bot sem permissão: a PT funciona mesmo sem sala
  const r = await alterar(env, id, (atual) => {
    if (atual.voz || !ativa(atual)) return { erro: "sobrando" };
    atual.voz = canal.id;
  });
  if (r.erro) return void (await discord(env, "DELETE", `/channels/${canal.id}`));
  // quem entrou na PT enquanto a sala era criada
  for (const m of r.p.members) if (!ehMembro(p, m.u)) await darAcesso(env, canal.id, m.u);
  if (puxar) for (const m of r.p.members) await mover(env, r.p, m.u);
  await atualizarCartao(env, id);
}

// ----- cargos de alerta: um para cada função x dificuldade -----

// { tank_e: "id do cargo", ... }; vazio se o /instalar ainda não criou os cargos
async function cargosDe(env, guild) {
  const ids = await env.DB.prepare("SELECT ids FROM cargos WHERE guild_id = ?").bind(guild).first("ids");
  return ids ? JSON.parse(ids) : {};
}

// Cria só os que faltam, então dá para rodar de novo se alguém apagar um cargo.
async function criarCargos(env, guild) {
  const existentes = await discord(env, "GET", `/guilds/${guild}/roles`);
  if (!existentes) return false;
  const ids = await cargosDe(env, guild);
  let completo = true;
  for (const [vaga, v] of Object.entries(VAGAS)) {
    for (const [dif, d] of Object.entries(DIFS)) {
      const atual = existentes.find((c) => c.id === ids[`${vaga}_${dif}`]);
      if (atual) {
        if (atual.color !== d.cor) await discord(env, "PATCH", `/guilds/${guild}/roles/${atual.id}`, { color: d.cor });
        continue;
      }
      const cargo = await discord(env, "POST", `/guilds/${guild}/roles`, {
        name: `${v.nome} ${d.nome}`, color: d.cor, permissions: "0", mentionable: false,
      });
      if (cargo) ids[`${vaga}_${dif}`] = cargo.id;
      else completo = false;
    }
  }
  await env.DB.prepare(
    "INSERT INTO cargos (guild_id, ids) VALUES (?, ?) ON CONFLICT (guild_id) DO UPDATE SET ids = excluded.ids",
  ).bind(guild, JSON.stringify(ids)).run();
  return completo;
}

// Funções marcadas x dificuldades marcadas (nenhuma dificuldade = todas)
function cargosDoAlerta(alerta, ids) {
  const slots = alerta.slots.split(",").filter(Boolean);
  const difs = alerta.difs.split(",").filter(Boolean);
  return slots.flatMap((v) => (difs.length ? difs : Object.keys(DIFS)).map((d) => ids[`${v}_${d}`])).filter(Boolean);
}

// Dá e tira só os cargos de alerta que mudaram
async function sincronizarCargos(env, i, quer, ids) {
  const tem = i.member.roles ?? [];
  for (const id of Object.values(ids)) {
    if (quer.includes(id) === tem.includes(id)) continue;
    await discord(env, quer.includes(id) ? "PUT" : "DELETE", `/guilds/${i.guild_id}/members/${i.member.user.id}/roles/${id}`);
  }
}

// ----- instalação dos canais e cargos -----

async function instalar(env, i) {
  const guild = i.guild_id;
  const app = i.application_id;
  const responder = (texto) =>
    discord(env, "PATCH", `/webhooks/${app}/${i.token}/messages/@original`, { embeds: [caixa(texto)], allowed_mentions: SEM_PING });
  const convite = `https://discord.com/oauth2/authorize?client_id=${app}&scope=bot+applications.commands&permissions=${PERMISSOES_CONVITE}`;
  const falhou = () => responder(`### ⚠️ Não consegui criar tudo\nConvide o bot de novo, aceitando todas as permissões:\n[➡️ Convidar o bot](${convite})`);
  if (!(await criarCargos(env, guild))) return falhou();
  // sem essa permissão o aviso é publicado, mas ninguém do cargo é notificado
  const aviso = (BigInt(i.app_permissions ?? 0) & (P.mencionar | 8n)) !== 0n ? "" :
    `\n\n⚠️ Para os alertas notificarem, falta a permissão de mencionar cargos: [convide o bot de novo](${convite}).`;
  const atual = await salaDe(env, guild);
  if (atual && (await discord(env, "GET", `/channels/${atual.panel_id}`))) {
    return responder(`### ✅ Tudo conferido!\n🔔 Cargos de alerta em dia.\n🗺️ O painel já fica em <#${atual.panel_id}>; para publicar outro, use **/painel**.${aviso}`);
  }
  const novo = (corpo) => discord(env, "POST", `/guilds/${guild}/channels`, corpo);
  const categoria = await novo({ name: "⚔️ PTs DTO", type: 4 });
  if (!categoria) return falhou();
  const somenteBot = [
    { id: guild, type: 0, deny: String(P.enviar | P.topicos), allow: "0" },
    { id: app, type: 1, allow: String(P.ver | P.enviar | P.links | P.historico), deny: "0" },
  ];
  const texto = (name) => novo({ name, type: 0, parent_id: categoria.id, permission_overwrites: somenteBot });
  const sala = await texto("painel-pt");
  const pts = sala && (await texto("pts"));
  if (!pts) return falhou();
  await env.DB.prepare(
    "INSERT INTO settings (guild_id, pt_channel_id) VALUES (?, ?) ON CONFLICT (guild_id) DO UPDATE SET pt_channel_id = excluded.pt_channel_id",
  ).bind(guild, pts.id).run();
  await env.DB.prepare(
    "INSERT INTO install (guild_id, category_id, panel_id) VALUES (?, ?, ?) ON CONFLICT (guild_id) DO UPDATE SET category_id = excluded.category_id, panel_id = excluded.panel_id",
  ).bind(guild, categoria.id, sala.id).run();
  await discord(env, "POST", `/channels/${sala.id}/messages`, painel(pts.id));
  return responder(`### 🎉 Tudo pronto!\n🗺️ **Painel:** <#${sala.id}>\n⚔️ **PTs:** <#${pts.id}>\n🔔 **Cargos de alerta:** criados\n\nPara desfazer a instalação, use **/desinstalar**.${aviso}`);
}

// Desfaz o /instalar: canais, salas de voz, cargos e os dados do servidor.
// Só apaga canais criados pelo bot. O perfil dos jogadores (nick, DGs, elogios) fica.
async function desinstalar(env, i) {
  const guild = i.guild_id;
  const responder = async (texto) => {
    const editada = await discord(env, "PATCH", `/webhooks/${i.application_id}/${i.token}/messages/@original`, { embeds: [caixa(texto)], allowed_mentions: SEM_PING });
    // se o comando foi usado em um dos canais apagados, a resposta só chega por DM
    if (!editada) await dm(env, i.member.user.id, texto);
  };

  const canais = await discord(env, "GET", `/guilds/${guild}/channels`);
  const cargos = canais && (await discord(env, "GET", `/guilds/${guild}/roles`));
  if (!cargos) return responder("### ⚠️ Não consegui ler o servidor\nNada foi apagado. Tente de novo em um minuto.");

  const sala = await salaDe(env, guild);
  const idCargos = Object.values(await cargosDe(env, guild));
  const canalPts = await canalDasPts(env, guild, null);
  const { results } = await env.DB.prepare("SELECT * FROM parties WHERE guild_id = ?").bind(guild).all();
  const pts = results.map(deLinha);
  if (!sala && !canalPts && !idCargos.length && !pts.length) return responder("### ✅ Não há nada para desinstalar");

  const naCategoria = (c) => Boolean(sala) && c.parent_id === sala.category_id;
  const doBot = canais.filter((c) =>
    pts.some((p) => p.voz === c.id) || c.id === sala?.panel_id ||
    (naCategoria(c) && (c.type === 2 ? c.name.startsWith("🔊 ") : c.id === canalPts || c.name === "pts" || c.name === "painel-pt")));
  const apagados = new Set(doBot.map((c) => c.id));

  // O plano grátis limita as chamadas por comando: o que sobrar fica para a próxima vez.
  let saldo = 40;
  let sobrou = false;
  const apagar = async (rota) => {
    if (saldo <= 0) return void (sobrou = true);
    saldo--;
    if (!(await discord(env, "DELETE", rota))) sobrou = true;
  };

  for (const c of doBot) await apagar(`/channels/${c.id}`);
  for (const p of pts) {
    // mensagens em canal apagado somem junto; só apaga uma a uma nos canais que ficam
    const ids = apagados.has(p.channel_id) ? [] : [p.message_id, ...(p.msgs ?? [])].filter(Boolean);
    if (ids.length > saldo) { sobrou = true; continue; }
    saldo -= ids.length;
    for (const id of ids) await apagarMensagem(env, p.channel_id, id);
    await env.DB.prepare("DELETE FROM parties WHERE id = ?").bind(p.id).run();
  }
  for (const c of cargos) if (idCargos.includes(c.id)) await apagar(`/guilds/${guild}/roles/${c.id}`);

  // a categoria só sai se não sobrar nada seu dentro dela
  const categoria = canais.find((c) => c.id === sala?.category_id);
  const outros = canais.filter((c) => naCategoria(c) && !apagados.has(c.id));
  if (categoria && !outros.length && !sobrou) await apagar(`/channels/${categoria.id}`);

  if (sobrou) {
    return responder("### ⚠️ Desinstalação incompleta\nSobrou alguma coisa. Confira se o bot pode **Gerenciar canais** e **Gerenciar cargos** (com o cargo dele acima dos 9 de alerta) e use **/desinstalar** de novo.");
  }
  for (const tabela of ["alerts", "cargos", "install", "settings"]) {
    await env.DB.prepare(`DELETE FROM ${tabela} WHERE guild_id = ?`).bind(guild).run();
  }
  const mantida = categoria && outros.length ? "\n\n📁 A categoria ficou porque há outros canais dentro dela." : "";
  return responder(`### ✅ Desinstalado\nApaguei os canais, as salas de voz, os cargos de alerta e as PTs deste servidor.${mantida}\n\nPainéis publicados com **/painel** em outros canais precisam ser apagados à mão. Para tirar o bot, remova-o da lista de membros.`);
}

// Apaga o cartão, os avisos, a sala de voz e a PT do banco.
async function apagarParty(env, p) {
  await env.DB.prepare("DELETE FROM parties WHERE id = ?").bind(p.id).run();
  for (const id of [p.message_id, ...(p.msgs ?? [])]) if (id) await apagarMensagem(env, p.channel_id, id);
  if (p.voz) await discord(env, "DELETE", `/channels/${p.voz}`);
}

// Quem apaga o cartão (ou o canal) à mão deixa a PT presa no banco. Aqui o Discord
// responde 404: a PT sai da lista e é removida. Qualquer outra falha mantém a PT.
async function semFantasmas(env, linhas, depois) {
  const pts = linhas.map(deLinha).filter((p) => p.message_id);
  const sumiu = await Promise.all(pts.map(async (p) => {
    const r = await fetch(`https://discord.com/api/v10/channels/${p.channel_id}/messages/${p.message_id}`, {
      headers: { authorization: `Bot ${env.DISCORD_TOKEN}` },
    });
    return r.status === 404;
  }));
  pts.forEach((p, n) => sumiu[n] && depois(apagarParty(env, { ...p, message_id: null })));
  return pts.filter((_, n) => !sumiu[n]);
}

// =================================== BANCO ====================================

const deLinha = (r) => {
  if (!r) return null;
  const { data, ...colunas } = r;
  return { ...JSON.parse(data), ...colunas };
};
const paraData = ({ dg, dif, note, scheduled, members, queue, likes, repeated, last_ping, msgs, delete_at, voz, app }) =>
  JSON.stringify({ dg, dif, note, scheduled, members, queue, likes, repeated, last_ping, msgs, delete_at, voz, app });

// Canal configurado no /painel; sem configuração, a PT fica no próprio canal.
const canalDasPts = async (env, guild, atual) =>
  (await env.DB.prepare("SELECT pt_channel_id FROM settings WHERE guild_id = ?").bind(guild).first("pt_channel_id")) ?? atual;

const carregar = async (env, id) => deLinha(await env.DB.prepare("SELECT * FROM parties WHERE id = ?").bind(id).first());

async function criarParty(env, p) {
  p.version = 0;
  p.reminded = p.scheduled ? 0 : 1; // PT "agora" não precisa de lembrete
  p.id = await env.DB.prepare(
    "INSERT INTO parties (guild_id, channel_id, leader_id, status, start_at, reminded, data) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
  ).bind(p.guild_id, p.channel_id, p.leader_id, p.status, p.start_at, p.reminded, paraData(p)).first("id");
  return p;
}

// Altera a PT sem perder cliques simultâneos: se outra pessoa salvou no meio, tenta de novo.
export async function alterar(env, id, mudar) {
  for (let i = 0; i < 5; i++) {
    const p = await carregar(env, id);
    if (!p) return { erro: "Essa PT não existe mais." };
    const extra = mudar(p) ?? {};
    if (extra.erro) return extra;
    const r = await env.DB.prepare(
      "UPDATE parties SET leader_id = ?, status = ?, start_at = ?, reminded = ?, data = ?, version = version + 1 WHERE id = ? AND version = ?",
    ).bind(p.leader_id, p.status, p.start_at, p.reminded, paraData(p), id, p.version).run();
    if (r.meta.changes === 1) return { p, ...extra };
  }
  return { erro: "Muita gente clicando ao mesmo tempo. Tente de novo." };
}

const perfil = async (env, uid) => {
  const r = await env.DB.prepare("SELECT * FROM profiles WHERE user_id = ?").bind(uid).first();
  return r ? { ...r, digis: JSON.parse(r.digis) } : { nick: "", digis: {}, done: 0, likes: 0 };
};

async function salvarPerfil(env, uid, nick, cls, digi) {
  const atual = await perfil(env, uid);
  atual.digis[cls] = digi;
  await env.DB.prepare(
    "INSERT INTO profiles (user_id, nick, digis) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET nick = excluded.nick, digis = excluded.digis",
  ).bind(uid, nick, JSON.stringify(atual.digis)).run();
}

const somar = (env, uid, coluna) =>
  env.DB.prepare(
    `INSERT INTO profiles (user_id, ${coluna}) VALUES (?, 1) ON CONFLICT (user_id) DO UPDATE SET ${coluna} = ${coluna} + 1`,
  ).bind(uid).run();

// ============================== REGRAS DA PARTY ===============================

function encerrar(p, status) {
  p.status = status;
  p.delete_at = agora() + APAGAR_APOS_MIN[status] * 60;
}

export function entrar(p, membro) {
  if (!ativa(p)) return { erro: "Essa PT já foi encerrada." };
  if (ehMembro(p, membro.u)) return { erro: "Você já está nessa PT. Use **Sair** para trocar de classe." };
  if (p.queue.some((m) => m.u === membro.u)) return { erro: "Você já está na fila dessa PT." };
  const vaga = CLASSES[membro.cls].vaga;
  if (naVaga(p, vaga).length >= VAGAS[vaga].max) {
    if (p.queue.length >= 10) return { erro: "A fila dessa PT está cheia." };
    p.queue.push(membro);
    return { fila: true };
  }
  p.members.push(membro);
  return { fila: false, fechou: completa(p) };
}

export function sair(p, uid) {
  if (!ativa(p)) return { erro: "Essa PT já foi encerrada." };
  const naFila = p.queue.findIndex((m) => m.u === uid);
  if (naFila >= 0) {
    p.queue.splice(naFila, 1);
    return { daFila: true };
  }
  const i = p.members.findIndex((m) => m.u === uid);
  if (i < 0) return { erro: "Você não está nessa PT." };
  const [saiu] = p.members.splice(i, 1);
  const eraLider = p.leader_id === uid;
  let promovido = null;
  const vaga = CLASSES[saiu.cls].vaga;
  const j = p.queue.findIndex((m) => CLASSES[m.cls].vaga === vaga);
  if (j >= 0) {
    [promovido] = p.queue.splice(j, 1);
    p.members.push(promovido);
  }
  if (!p.members.length) encerrar(p, "cancelled");
  else if (p.leader_id === uid) p.leader_id = p.members[0].u;
  return { saiu, promovido, novoLider: eraLider && p.members.length > 0 };
}

// =================================== TELAS ====================================

const linhaMembro = (p, m) =>
  `${m.u === p.leader_id ? "👑" : "👤"} <@${m.u}>\n┗ ${CLASSES[m.cls].emoji} **${m.digi}** · 🎮 ${m.nick}`;
const barra = (p) => "▰".repeat(p.members.length) + "▱".repeat(TAMANHO_PT - p.members.length);

export function cartao(p) {
  const dif = DIFS[p.dif];
  const [nome, boss] = DGS[p.dg];
  const faltam = vagasAbertas(p).filter((v) => v !== "dps").map((v) => VAGAS[v].nome);
  const status = {
    open: completa(p) ? "✅ **PT completa!**"
      : faltam.length ? `⏳ Procurando — falta **${faltam.join(" e ")}** (obrigatório)`
      : "🟦 Pronta para ir — ainda cabe DPS",
    started: "⚔️ **Em andamento**",
    done: "🏆 **Concluída**",
    cancelled: "✖️ Cancelada",
    expired: "💤 Expirada",
  }[p.status];
  const quando = p.scheduled ? `<t:${p.start_at}:f> (<t:${p.start_at}:R>)` : "Agora";

  const campos = Object.entries(VAGAS).map(([id, v]) => {
    const quem = naVaga(p, id).map((m) => linhaMembro(p, m));
    while (quem.length < v.max) quem.push("▫️ *vaga livre*");
    return { name: `${v.emoji} ${v.nome} (${naVaga(p, id).length}/${v.max})`, value: quem.join("\n") };
  });
  if (p.queue.length) {
    campos.push({ name: "🕒 Fila de espera", value: p.queue.map((m) => `<@${m.u}> (${CLASSES[m.cls].nome})`).join("\n") });
  }

  const embed = {
    title: `${dif.emoji} ${nome} — ${dif.nome}`,
    color: ativa(p) ? dif.cor : 0x4f545c,
    description: `👹 **Boss:** ${boss}\n🕒 **Quando:** ${quando}\n👥 **Grupo:** ${barra(p)} ${p.members.length}/${TAMANHO_PT}\n${p.voz ? `🔊 **Voz:** <#${p.voz}>\n` : ""}\n> ${status}${p.note ? `\n> 📝 ${p.note}` : ""}`,
    fields: campos,
    thumbnail: imagem(dif.selo),
    image: imagem(`dg${p.dg}`),
    footer: { text: `PT #${p.id} • ${RODAPE.text}` },
    ...(!ativa(p) && p.delete_at ? { description: `👹 **Boss:** ${boss}\n\n> ${status}\n> 🧹 Esta mensagem some <t:${p.delete_at}:R>` } : {}),
  };

  const nova = botao("new", "Nova PT", 2, "➕");
  let components;
  if (ativa(p)) {
    const entradas = Object.entries(VAGAS).map(([id, v]) => {
      const cheia = naVaga(p, id).length >= v.max;
      return botao(`j:${p.id}:${id}`, cheia ? `Fila ${v.nome}` : `Entrar ${v.nome}`, cheia ? 2 : { tank: 1, sup: 3, dps: 4 }[id], v.emoji);
    });
    components = [linha(...entradas), linha(botao(`lv:${p.id}`, "Sair", 2, "🚪"), botao(`mg:${p.id}`, "Gerenciar", 2, "⚙️"), nova)];
  } else if (p.status === "done") {
    components = [linha(botao(`like:${p.id}`, "Elogiar a PT", 3, "👍"), botao(`again:${p.id}`, "Mais uma run", 1, "🔁", !!p.repeated), botao(`del:${p.id}`, "Apagar", 2, "🗑️"), nova)];
  } else {
    components = [linha(botao(`del:${p.id}`, "Apagar", 2, "🗑️"), nova)];
  }
  return { content: "", embeds: [embed], components, allowed_mentions: SEM_PING };
}

function painel(canalPts) {
  return {
    embeds: [{
      title: "🗺️ Central de PTs — Digital Tales Origin",
      color: COR_MARCA,
      description:
        "**Tamers, montem sua PT em poucos cliques!** 🐉\n" +
        `${Object.keys(DGS).length} DGs • 🟢 Easy  🔵 Normal  🔴 Hard\n\n` +
        "➕ **Criar PT**\n┗ Escolha a DG, a dificuldade e sua classe\n" +
        "🔎 **PTs abertas**\n┗ Veja onde ainda tem vaga\n" +
        "🔔 **Alertas**\n┗ Seja marcado quando precisarem da sua função\n" +
        "👤 **Meu perfil**\n┗ Nick, Digimons, DGs feitas e elogios" +
        (canalPts ? `\n\n📍 As PTs aparecem em <#${canalPts}>` : ""),
      fields: [
        { name: "🛡️ Tank", value: "1 vaga • obrigatório", inline: true },
        { name: "💚 Suporte", value: "1 vaga • obrigatório", inline: true },
        { name: "⚔️ DPS", value: "até 2 vagas", inline: true },
      ],
      footer: RODAPE,
    }],
    components: [linha(
      botao("new", "Criar PT", 3, "➕"),
      botao("list", "PTs abertas", 1, "🔎"),
      botao("al", "Alertas", 2, "🔔"),
      botao("pf", "Meu perfil", 2, "👤"),
    )],
  };
}

const telaDG = () => [
  "### 🗺️ Qual DG vamos fazer?\n▰▱▱ Passo 1 de 3",
  [linha(seletor("dg", "Escolha a DG…", Object.entries(DGS).map(([id, [n, b]]) => opcao(id, n, `Boss: ${b}`.slice(0, 100)))))],
];

const telaDificuldade = (dg) => [
  `### 🎚️ Qual dificuldade?\n▰▰▱ Passo 2 de 3\n\n🗺️ **${DGS[dg][0]}**\n👹 Boss: ${DGS[dg][1]}`,
  [
    linha(...Object.entries(DIFS).map(([id, d]) => botao(`dif:${dg}:${id}`, d.nome, d.botao, d.emoji))),
    linha(botao("back", "Voltar", 2, "↩️")),
  ],
];

const telaClasse = (dg, dif) => {
  const b = (id) => botao(`cls:${dg}:${dif}:${id}`, CLASSES[id].nome, CLASSES[id].vaga === "dps" ? 4 : id === "tank" ? 1 : 3, CLASSES[id].emoji);
  return [
    `### 🧬 Qual é a sua classe?\n▰▰▰ Passo 3 de 3\n\n🗺️ **${DGS[dg][0]}**\n${DIFS[dif].emoji} ${DIFS[dif].nome}`,
    [linha(b("tank"), b("support")), linha(b("caster"), b("dot"), b("duelist"), b("invoker"), b("fighter")), linha(botao(`dg2:${dg}`, "Voltar", 2, "↩️"))],
  ];
};

const camposPersonagem = (pf, cls) => [
  campoTexto("digi", "Seu Digimon", semEscape(pf.digis[cls] ?? ""), { max_length: 40, placeholder: "Ex.: WarGreymon" }),
  campoTexto("nick", "Seu nickname no jogo", semEscape(pf.nick), { max_length: 24 }),
];

function telaAlertas(a, ids) {
  const meus = cargosDoAlerta(a, ids);
  const difs = a.difs.split(",").filter(Boolean);
  const slots = a.slots.split(",").filter(Boolean);
  return [
    "### 🔔 Alertas de PT\nVocê ganha um cargo e é marcado quando uma PT precisar da sua função.\n\n" +
      (slots.length ? `🟢 **Ligados**\n${meus.map((id) => `<@&${id}>`).join(" ")}` : "⚪ **Desligados**\nEscolha ao menos uma função.") +
      "\n\n*Sem dificuldade marcada = todas.*",
    [
      linha(seletor("al:slots", "Minhas funções…", Object.entries(VAGAS).map(([id, v]) => opcao(id, v.nome, null, v.emoji, slots.includes(id))), { min_values: 0, max_values: 3 })),
      linha(seletor("al:difs", "Dificuldades (todas)", Object.entries(DIFS).map(([id, d]) => opcao(id, d.nome, null, d.emoji, difs.includes(id))), { min_values: 0, max_values: 3 })),
      linha(botao("al:off", "Desligar alertas", 4, "🔕")),
    ],
  ];
}

// ================================ NOTIFICAÇÕES ================================

async function atualizarCartao(env, id) {
  const p = await carregar(env, id); // recarrega para nunca pintar um estado velho
  if (p?.message_id) await discord(env, "PATCH", `/channels/${p.channel_id}/messages/${p.message_id}`, cartao(p));
}

async function chamarInteressados(env, p) {
  const abertas = vagasAbertas(p);
  if (!abertas.length) return 0;
  const ids = await cargosDe(env, p.guild_id);
  const alvos = abertas.map((v) => ids[`${v}_${p.dif}`]).filter(Boolean);
  if (!alvos.length) return 0;
  const funcoes = abertas.map((v) => `${VAGAS[v].emoji} ${VAGAS[v].nome}`).join(" · ");
  await avisarCanal(env, p, `### 🔔 Vaga aberta!\n**${nomeDG(p)}** precisa de ${funcoes}\n\n👉 Clique em **Entrar** no cartão da PT.`, [], alvos);
  return alvos.length;
}

const listaNicks = (p) => "```\n" + p.members.map((m) => semEscape(m.nick).replace(/`/g, "'")).join("\n") + "\n```";

async function avisarGrupo(env, p, texto) {
  const ids = p.members.map((m) => m.u);
  await avisarCanal(env, p, `${texto}\n\n📋 **Nicks para convidar**\n${listaNicks(p)}`, ids);
  for (const u of ids) await dm(env, u, `${texto}\n\n[➡️ Abrir a PT](${linkMsg(p)})`);
}

// Publica o cartão no canal. Devolve false se o bot não tiver permissão.
async function publicar(env, p) {
  const msg = await discord(env, "POST", `/channels/${p.channel_id}/messages`, cartao(p));
  if (!msg) {
    await env.DB.prepare("DELETE FROM parties WHERE id = ?").bind(p.id).run();
    return false;
  }
  p.message_id = msg.id;
  await env.DB.prepare("UPDATE parties SET message_id = ? WHERE id = ?").bind(msg.id, p.id).run();
  return true;
}

const semPermissao = (canal) =>
  `### ⚠️ Não consegui postar em <#${canal}>\nDê ao bot: **Ver canal**, **Enviar mensagens** e **Inserir links**.`;

const abertasDoLider = (env, guild, uid) =>
  env.DB.prepare("SELECT COUNT(*) AS n FROM parties WHERE guild_id = ? AND leader_id = ? AND status = 'open'").bind(guild, uid).first("n");

// ================================ INTERAÇÕES ==================================

function valoresModal(componentes, saida = {}) {
  for (const c of componentes ?? []) {
    if (c.custom_id) saida[c.custom_id] = c.values ? c.values[0] : c.value;
    if (c.component) valoresModal([c.component], saida);
    if (c.components) valoresModal(c.components, saida);
  }
  return saida;
}

const podeGerenciar = (i, p) =>
  p.leader_id === i.member.user.id || (BigInt(i.member.permissions ?? 0) & (8n | 8192n)) !== 0n;

export async function tratar(i, env, ctx) {
  if (!i.member) return alerta("Use o bot dentro de um servidor.");
  const uid = i.member.user.id;
  const depois = (promessa) => ctx.waitUntil(promessa.catch((e) => console.log("erro em segundo plano", e)));

  if (i.type === 2) {
    if (i.data.name === "instalar") {
      depois(instalar(env, i));
      return resposta(5, { flags: 64 }); // "pensando..." enquanto cria os canais
    }
    if (i.data.name === "desinstalar") {
      return privado(
        "### ⚠️ Desinstalar o bot deste servidor?\nVou apagar os canais **painel-pt** e **pts** com as mensagens, as salas de voz, os 9 cargos de alerta e todas as PTs. **Não dá para desfazer.**",
        [linha(botao("un:ok", "Sim, desinstalar", 4, "🗑️"), botao("un:no", "Cancelar", 2))],
      );
    }
    if (i.data.name !== "painel") return privado(...telaDG());
    const escolhido = i.data.options?.find((o) => o.name === "canal_das_pts")?.value;
    if (escolhido) {
      await env.DB.prepare(
        "INSERT INTO settings (guild_id, pt_channel_id) VALUES (?, ?) ON CONFLICT (guild_id) DO UPDATE SET pt_channel_id = excluded.pt_channel_id",
      ).bind(i.guild_id, escolhido).run();
    }
    return resposta(4, painel(await canalDasPts(env, i.guild_id, null)));
  }

  const [acao, a, b, c] = i.data.custom_id.split(":");

  // ---------- envio de formulário ----------
  if (i.type === 5) {
    const v = valoresModal(i.data.components);
    const nick = limpar(v.nick, 24);
    const digi = limpar(v.digi, 40);
    if (!nick || !digi) return alerta("Preencha o Digimon e o nickname.");

    if (acao === "mk") {
      const [dg, dif, cls] = [Number(a), b, c];
      await salvarPerfil(env, uid, nick, cls, digi); // salva antes: se o horário estiver errado, o resto já vem preenchido
      const hora = lerHorario(v.quando);
      if (!hora) return privado("⚠️ Não entendi o horário. Use `agora`, `+30`, `21:30`, `amanhã 20:00` ou `25/12 20:00`.");
      if ((await abertasDoLider(env, i.guild_id, uid)) >= MAX_PTS_POR_LIDER) {
        const { results } = await env.DB.prepare(
          "SELECT * FROM parties WHERE guild_id = ? AND leader_id = ? AND status = 'open'",
        ).bind(i.guild_id, uid).all();
        if ((await semFantasmas(env, results, depois)).length >= MAX_PTS_POR_LIDER) {
          return alerta(`Você já tem ${MAX_PTS_POR_LIDER} PTs abertas. Conclua ou cancele uma antes.`);
        }
      }
      const p = await criarParty(env, {
        guild_id: i.guild_id, channel_id: await canalDasPts(env, i.guild_id, i.channel_id), leader_id: uid, status: "open",
        start_at: hora.quando, scheduled: hora.marcado, dg, dif, note: limpar(v.obs, 150),
        members: [{ u: uid, cls, digi, nick }], queue: [], likes: [], app: i.application_id,
      });
      if (!(await publicar(env, p))) return privado(semPermissao(p.channel_id));
      depois((async () => {
        // PT marcada para mais tarde só ganha sala perto do horário
        if (p.start_at - agora() <= MINUTOS_LEMBRETE * 60) await criarVoz(env, p.id);
        await chamarInteressados(env, p);
      })());
      const criada = `### ✅ PT criada!\n**${nomeDG(p)}**\n\n[➡️ Abrir a PT](${linkMsg(p)})`;
      return i.message ? atualizar(criada) : privado(criada);
    }

    if (acao === "jm") {
      const id = Number(a);
      const cls = b === "dps" ? v.cls : b === "sup" ? "support" : "tank";
      if (!CLASSES[cls]) return alerta("Escolha sua classe.");
      await salvarPerfil(env, uid, nick, cls, digi);
      const r = await alterar(env, id, (p) => entrar(p, { u: uid, cls, digi, nick }));
      if (r.erro) return alerta(r.erro);
      const { p } = r;
      depois((async () => {
        await atualizarCartao(env, id);
        if (r.fila) return;
        await entrarNaVoz(env, p, uid);
        if (r.fechou && p.status === "open") await avisarGrupo(env, p, `### ✅ PT completa!\n**${nomeDG(p)}**\nTodo mundo pronto, o líder já pode iniciar.`);
        else if (p.leader_id !== uid) {
          await dm(env, p.leader_id, `### ➕ Reforço chegando!\n<@${uid}> entrou na sua PT de **${nomeDG(p)}**\n${CLASSES[cls].emoji} ${CLASSES[cls].nome} • ${digi}\n\n[➡️ Abrir a PT](${linkMsg(p)})`);
        }
      })());
      if (r.fila) return privado("### 🕒 Você está na fila\nA vaga está ocupada. Assim que abrir, você entra e eu te aviso.");
      const voz = p.voz ? `\n\n🔊 **Sala da PT:** <#${p.voz}>\nSe você já estiver em uma sala de voz, eu te movo; senão, clique nela.` : "";
      return privado(`### ✅ Você está na PT!\n${CLASSES[cls].emoji} **${CLASSES[cls].nome}** • ${digi}\n🗺️ ${nomeDG(p)}${voz}`);
    }
  }

  // ---------- botões e menus ----------
  switch (acao) {
    case "un": {
      if (a !== "ok") return atualizar("### ✅ Cancelado\nNada foi apagado.");
      // Gerenciar servidor ou Administrador
      if ((BigInt(i.member.permissions ?? 0) & (32n | 8n)) === 0n) return alerta("Só quem pode **Gerenciar servidor** desinstala o bot.");
      depois(desinstalar(env, i));
      return atualizar("### 🕒 Desinstalando…");
    }
    case "new":
      // vindo do painel/cartão abre uma tela privada nova
      return privado(...telaDG());
    case "back":
      return atualizar(...telaDG());
    case "dg":
      return atualizar(...telaDificuldade(Number(i.data.values[0])));
    case "dg2":
      return atualizar(...telaDificuldade(Number(a)));
    case "dif":
      return atualizar(...telaClasse(Number(a), b));
    case "cls": {
      const pf = await perfil(env, uid);
      return resposta(9, {
        custom_id: `mk:${a}:${b}:${c}`,
        title: `Criar PT · ${CLASSES[c].nome}`,
        components: [
          ...camposPersonagem(pf, c),
          campoTexto("quando", "Quando?", "agora", { required: false, max_length: 20, description: "agora, +30, 21:30, amanhã 20:00, 25/12 20:00" }),
          campoTexto("obs", "Observação (opcional)", "", { required: false, max_length: 150, placeholder: "Ex.: 3 runs, preciso de call" }),
        ],
      });
    }
    case "j": {
      const p = await carregar(env, Number(a));
      if (!p || !ativa(p)) return alerta("Essa PT já foi encerrada.");
      if (ehMembro(p, uid)) return alerta("Você já está nessa PT. Use **Sair** para trocar de classe.");
      const pf = await perfil(env, uid);
      let escolha = [];
      let cls = b === "sup" ? "support" : "tank";
      if (b === "dps") {
        const dps = Object.entries(CLASSES).filter(([, k]) => k.vaga === "dps");
        cls = dps.find(([id]) => pf.digis[id])?.[0];
        escolha = [{
          type: 18, label: "Sua classe",
          component: seletor("cls", "Escolha…", dps.map(([id, k]) => opcao(id, k.nome, pf.digis[id] ? semEscape(pf.digis[id]) : null, k.emoji, id === cls))),
        }];
      }
      return resposta(9, {
        custom_id: `jm:${a}:${b}`,
        title: `Entrar como ${VAGAS[b].nome}`,
        components: [...escolha, ...camposPersonagem(pf, cls)],
      });
    }
    case "lv": {
      const id = Number(a);
      const r = await alterar(env, id, (p) => sair(p, uid));
      if (r.erro) return alerta(r.erro);
      const { p } = r;
      depois((async () => {
        await atualizarCartao(env, id);
        if (r.daFila) return;
        await sairDaVoz(env, p, uid);
        if (r.novoLider) await renomearSala(env, p);
        if (r.promovido) {
          await entrarNaVoz(env, p, r.promovido.u);
          await avisarCanal(env, p, `### 🎉 Vaga preenchida!\n<@${r.promovido.u}> saiu da fila e entrou na PT de **${nomeDG(p)}**.`, [r.promovido.u]);
          await dm(env, r.promovido.u, `### 🎉 Abriu vaga!\nVocê entrou na PT de **${nomeDG(p)}**.\n\n[➡️ Abrir a PT](${linkMsg(p)})`);
        }
        if (p.status !== "cancelled") await dm(env, p.leader_id, `### ➖ Alguém saiu\n<@${uid}> saiu da sua PT de **${nomeDG(p)}**.\n\n[➡️ Abrir a PT](${linkMsg(p)})`);
      })());
      return privado(r.daFila ? "🚪 Você saiu da fila." : "🚪 Você saiu da PT.");
    }
    case "mg": {
      const p = await carregar(env, Number(a));
      if (!p || !ativa(p)) return alerta("Essa PT já foi encerrada.");
      if (!podeGerenciar(i, p)) return alerta("Só o líder (ou um moderador) pode gerenciar essa PT.");
      const botoes = p.status === "open"
        ? [botao(`go:${p.id}`, "Iniciar", 3, "▶️", !temObrigatorios(p)), botao(`call:${p.id}`, "Chamar quem falta", 1, "📣", completa(p))]
        : [];
      botoes.push(botao(`end:${p.id}`, "Concluir", 3, "🏆", p.status !== "started"), botao(`x:${p.id}`, "Cancelar e apagar", 4, "🗑️"));
      const outros = p.members.filter((m) => m.u !== p.leader_id);
      const linhas = [linha(...botoes)];
      if (outros.length) {
        linhas.push(linha(seletor(`kick:${p.id}`, "Remover jogador…",
          outros.map((m) => opcao(m.u, semEscape(m.nick).slice(0, 100), `${CLASSES[m.cls].nome} · ${semEscape(m.digi)}`.slice(0, 100))))));
      }
      const aviso = p.status === "open" && !temObrigatorios(p) ? "\n*Para iniciar precisa de Tank e Suporte.*" : "";
      return privado(`### ⚙️ Gerenciar PT #${p.id}\n🗺️ **${nomeDG(p)}**\n👥 ${barra(p)} ${p.members.length}/${TAMANHO_PT}${aviso}\n\n📋 **Nicks para convidar**\n${listaNicks(p)}`, linhas);
    }
    case "go":
    case "end":
    case "x":
    case "kick": {
      const id = Number(a);
      let removido = null;
      const r = await alterar(env, id, (p) => {
        if (!ativa(p)) return { erro: "Essa PT já foi encerrada." };
        if (!podeGerenciar(i, p)) return { erro: "Só o líder pode fazer isso." };
        if (acao === "go") {
          if (p.status !== "open") return { erro: "Essa PT já foi iniciada." };
          if (!temObrigatorios(p)) return { erro: "Precisa de Tank e Suporte para iniciar." };
          p.status = "started";
          p.start_at = agora();
          p.scheduled = false;
        } else if (acao === "end") {
          if (p.status !== "started") return { erro: "Inicie a PT antes de concluir." };
          encerrar(p, "done");
        } else if (acao === "x") {
          encerrar(p, "cancelled");
        } else {
          removido = i.data.values[0];
          if (removido === p.leader_id) return { erro: "O líder não pode ser removido." };
          return sair(p, removido);
        }
        return {};
      });
      if (r.erro) return alerta(r.erro, atualizar);
      const { p } = r;
      depois((async () => {
        if (acao === "x") await apagarParty(env, p);
        else await atualizarCartao(env, id);
        if (acao === "go") {
          await criarVoz(env, id);
          await avisarGrupo(env, p, `### ▶️ Bora, Tamers!\n**${nomeDG(p)}** está começando. Boa sorte! 🐉`);
        }
        if (acao === "end") for (const m of p.members) await somar(env, m.u, "done");
        if (acao === "x") for (const m of p.members) if (m.u !== uid) await dm(env, m.u, `### ✖️ PT cancelada\nA PT de **${nomeDG(p)}** foi cancelada.`);
        if (acao === "kick") {
          await sairDaVoz(env, p, removido);
          if (r.promovido) await entrarNaVoz(env, p, r.promovido.u);
          await dm(env, removido, `### 👢 Você saiu do grupo\nO líder removeu você da PT de **${nomeDG(p)}**.`);
          if (r.promovido) await avisarCanal(env, p, `### 🎉 Vaga preenchida!\n<@${r.promovido.u}> entrou na PT pela fila.`, [r.promovido.u]);
        }
      })());
      return atualizar({ go: "### ▶️ PT iniciada\nBoa DG!", end: `### 🏆 PT concluída!\nMandou bem. O cartão some em ${APAGAR_APOS_MIN.done} min.`, x: "### 🗑️ PT cancelada\nAs mensagens foram apagadas.", kick: "👢 Jogador removido." }[acao]);
    }
    case "del": {
      const p = await carregar(env, Number(a));
      if (!p) return alerta("Essa PT já foi apagada.");
      if (ativa(p)) return alerta("A PT ainda está ativa. Use **Gerenciar**.");
      if (!podeGerenciar(i, p)) return alerta("Só o líder (ou um moderador) pode apagar essa PT.");
      depois(apagarParty(env, p));
      return privado("🗑️ Apagando as mensagens dessa PT.");
    }
    case "call": {
      const r = await alterar(env, Number(a), (p) => {
        if (p.status !== "open") return { erro: "Essa PT não está mais aberta." };
        if (!podeGerenciar(i, p)) return { erro: "Só o líder pode fazer isso." };
        const falta = (p.last_ping ?? 0) + MINUTOS_ESPERA_CHAMADA * 60 - agora();
        if (falta > 0) return { erro: `Espere ${Math.ceil(falta / 60)} min para chamar de novo.` };
        p.last_ping = agora();
        return {};
      });
      if (r.erro) return alerta(r.erro, atualizar);
      const n = await chamarInteressados(env, r.p);
      return atualizar(n ? "### 📣 Chamado enviado!\nMarquei os cargos das vagas que faltam." : "⚠️ Os cargos de alerta ainda não existem. Peça a um administrador para usar **/instalar**.");
    }
    case "like": {
      const r = await alterar(env, Number(a), (p) => {
        if (p.status !== "done" || !ehMembro(p, uid)) return { erro: "Só quem participou pode elogiar." };
        if (p.likes.includes(uid)) return { erro: "Você já elogiou essa PT." };
        if (p.members.length < 2) return { erro: "Não há mais ninguém para elogiar." };
        p.likes.push(uid);
        return {};
      });
      if (r.erro) return alerta(r.erro);
      depois((async () => {
        for (const m of r.p.members) if (m.u !== uid) await somar(env, m.u, "likes");
      })());
      return privado("### 👍 Elogio enviado!\nSua PT agradece.");
    }
    case "again": {
      const antiga = await alterar(env, Number(a), (p) => {
        if (p.status !== "done" || !ehMembro(p, uid)) return { erro: "Só quem participou pode repetir a PT." };
        if (p.repeated) return { erro: "A próxima run já foi criada." };
        p.repeated = true;
        return {};
      });
      if (antiga.erro) return alerta(antiga.erro);
      const o = antiga.p;
      const p = await criarParty(env, {
        guild_id: o.guild_id, channel_id: await canalDasPts(env, o.guild_id, o.channel_id), leader_id: uid, status: "open", start_at: agora(),
        scheduled: false, dg: o.dg, dif: o.dif, note: o.note, members: o.members, queue: [], likes: [],
        app: i.application_id, voz: o.voz,
      });
      if (!(await publicar(env, p))) return privado(semPermissao(p.channel_id));
      // a sala passa para a nova run, para a limpeza da antiga não apagá-la
      if (o.voz) await alterar(env, o.id, (velha) => void (velha.voz = undefined));
      depois((async () => {
        await atualizarCartao(env, o.id);
        await criarVoz(env, p.id);
        if (o.voz && o.leader_id !== uid) await renomearSala(env, p);
        const ids = p.members.map((m) => m.u);
        await avisarCanal(env, p, `### 🔁 Mais uma run!\n**${nomeDG(p)}**\nQuem não for, clique em **Sair**.`, ids);
        if (!completa(p)) await chamarInteressados(env, p);
      })());
      return privado(`### ✅ Nova run criada!\n[➡️ Abrir a PT](${linkMsg(p)})`);
    }
    case "list": {
      const { results } = await env.DB.prepare(
        "SELECT * FROM parties WHERE guild_id = ? AND status = 'open' ORDER BY start_at LIMIT 15",
      ).bind(i.guild_id).all();
      const pts = await semFantasmas(env, results, depois);
      if (!pts.length) return privado("### 🔎 Nenhuma PT aberta agora.\nQue tal ser quem puxa a primeira? 😉");
      const texto = pts.map((p) => {
        const vagas = vagasAbertas(p).map((v) => VAGAS[v].emoji).join("") || "completa";
        const quando = p.scheduled ? `<t:${p.start_at}:R>` : "agora";
        return `${DIFS[p.dif].emoji} **${DGS[p.dg][0]}** • ${DIFS[p.dif].nome}\n┗ 👥 ${barra(p)} • vagas: ${vagas} • 🕒 ${quando} • [abrir](${linkMsg(p)})`;
      }).join("\n\n");
      return privado("", [], [{ title: `🔎 PTs abertas (${pts.length})`, description: texto, color: COR_MARCA, footer: RODAPE }]);
    }
    case "al": {
      const ler = () => env.DB.prepare("SELECT * FROM alerts WHERE guild_id = ? AND user_id = ?").bind(i.guild_id, uid).first();
      const ids = await cargosDe(env, i.guild_id);
      if (!Object.keys(ids).length) return alerta("Os cargos de alerta ainda não existem. Peça a um administrador para usar **/instalar**.");
      const coluna = { slots: "slots", difs: "difs", off: "slots" }[a];
      if (coluna) {
        await env.DB.prepare("INSERT OR IGNORE INTO alerts (guild_id, user_id) VALUES (?, ?)").bind(i.guild_id, uid).run();
        const valor = a === "off" ? "" : i.data.values.join(",");
        await env.DB.prepare(`UPDATE alerts SET ${coluna} = ? WHERE guild_id = ? AND user_id = ?`).bind(valor, i.guild_id, uid).run();
      }
      const escolhas = (await ler()) ?? { difs: "", slots: "" };
      depois(sincronizarCargos(env, i, cargosDoAlerta(escolhas, ids), ids));
      return (a ? atualizar : privado)(...telaAlertas(escolhas, ids));
    }
    case "pf": {
      const pf = await perfil(env, uid);
      const digis = Object.entries(pf.digis).map(([k, d]) => `${CLASSES[k].emoji} ${CLASSES[k].nome}: **${d}**`).join("\n");
      return privado("", [], [{
        title: "👤 Meu perfil",
        color: 0x5cb8ff,
        description: `🎮 **Nick:** ${pf.nick || "—"}\n\n🐉 **Meus Digimons**\n${digis || "Aparecem aqui depois da primeira PT."}`,
        fields: [
          { name: "🏆 DGs concluídas", value: `**${pf.done}**`, inline: true },
          { name: "👍 Elogios", value: `**${pf.likes}**`, inline: true },
        ],
        footer: RODAPE,
      }]);
    }
  }
  return alerta("Não reconheci essa ação.");
}

// ============================ LEMBRETES E LIMPEZA =============================

export async function rotina(env) {
  const t = agora();
  // Os limites por rodada respeitam o teto de 50 chamadas externas do plano grátis.
  const lembrar = await env.DB.prepare(
    "SELECT * FROM parties WHERE status = 'open' AND reminded = 0 AND start_at <= ? ORDER BY start_at LIMIT 2",
  ).bind(t + MINUTOS_LEMBRETE * 60).all();
  for (const linhaDb of lembrar.results) {
    const r = await alterar(env, linhaDb.id, (p) => {
      p.reminded = 1;
      return {};
    });
    if (r.erro || !r.p.scheduled || r.p.start_at < t - 600) continue;
    const aviso = temObrigatorios(r.p) ? "" : " ⚠️ Ainda falta Tank/Suporte!";
    await criarVoz(env, r.p.id, { puxar: false });
    await avisarGrupo(env, r.p, `### ⏰ Quase na hora!\n**${nomeDG(r.p)}** começa <t:${r.p.start_at}:R>.${aviso}`);
  }

  const velhas = await env.DB.prepare(
    "SELECT * FROM parties WHERE status IN ('open', 'started') AND start_at < ? ORDER BY start_at LIMIT 4",
  ).bind(t - HORAS_EXPIRAR * 3600).all();
  for (const linhaDb of velhas.results) {
    const r = await alterar(env, linhaDb.id, (p) => encerrar(p, p.status === "started" ? "done" : "expired"));
    if (r.erro) continue;
    if (r.p.status === "done") for (const m of r.p.members) await somar(env, m.u, "done");
    await atualizarCartao(env, r.p.id);
  }

  const encerradas = await env.DB.prepare(
    "SELECT * FROM parties WHERE status IN ('done', 'cancelled', 'expired') ORDER BY start_at LIMIT 50",
  ).all();
  let chamadas = 0;
  for (const p of encerradas.results.map(deLinha)) {
    if ((p.delete_at ?? 0) > t) continue;
    const custo = 1 + (p.msgs?.length ?? 0) + (p.voz ? 1 : 0);
    if (chamadas && chamadas + custo > 12) break; // o resto fica para a próxima rodada
    chamadas += custo;
    await apagarParty(env, p);
  }
}

// =================================== WORKER ===================================

const deHex = (h) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));

export async function assinaturaValida(request, corpo, chavePublica) {
  const assinatura = request.headers.get("x-signature-ed25519");
  const momento = request.headers.get("x-signature-timestamp");
  if (!assinatura || !momento || !chavePublica) return false;
  const chave = await crypto.subtle.importKey("raw", deHex(chavePublica.trim()), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify("Ed25519", chave, deHex(assinatura), new TextEncoder().encode(momento + corpo));
}

// Abrir https://SEU-WORKER.workers.dev/setup uma vez cria as tabelas e registra os comandos.
async function configurar(env, url) {
  const faltando = ["DISCORD_TOKEN", "DISCORD_PUBLIC_KEY", "DB"].filter((k) => !env[k]);
  if (faltando.length) return new Response(`Falta configurar no Cloudflare: ${faltando.join(", ")}`, { status: 500 });
  for (const sql of SCHEMA) await env.DB.prepare(sql).run();
  const app = await discord(env, "GET", "/applications/@me");
  if (!app) return new Response("DISCORD_TOKEN inválido (ou o Discord recusou). Confira o token.", { status: 500 });
  const ok = await discord(env, "PUT", `/applications/${app.id}/commands`, COMANDOS);
  if (!ok) return new Response("Não consegui registrar os comandos. Tente de novo em um minuto.", { status: 500 });
  const chaveCerta = app.verify_key === env.DISCORD_PUBLIC_KEY.trim();
  return new Response(
    [
      "✅ Tabelas criadas e comandos registrados.",
      chaveCerta ? "✅ Public Key confere." : "❌ DISCORD_PUBLIC_KEY está diferente da Public Key da aplicação. Corrija.",
      "",
      "1) Cole em 'Interactions Endpoint URL' no portal do Discord:",
      `   ${url.origin}/`,
      "",
      "2) Convide o bot para o servidor:",
      `   https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot+applications.commands&permissions=${PERMISSOES_CONVITE}`,
    ].join("\n"),
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "GET") {
      if (url.pathname === "/setup") return configurar(env, url);
      return new Response("Bot de PT do DTO no ar.");
    }
    const corpo = await request.text();
    if (!(await assinaturaValida(request, corpo, env.DISCORD_PUBLIC_KEY))) {
      return new Response("assinatura inválida", { status: 401 });
    }
    const interacao = JSON.parse(corpo);
    if (interacao.type === 1) return resposta(1);
    try {
      return await tratar(interacao, env, ctx);
    } catch (e) {
      console.log("erro na interação", e?.stack ?? e);
      return privado("### ⚠️ Algo deu errado\nTente de novo. Se continuar, o administrador já abriu o **/setup**?");
    }
  },

  async scheduled(_evento, env, ctx) {
    ctx.waitUntil(rotina(env));
  },
};
