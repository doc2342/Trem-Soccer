// Desenho do relatório da partida, compartilhado pelas telas.
import { POSICOES } from "./modelo.js";
import { sg, pp, filasDoCampo } from "./siglas.js";
import { htmlGraficos } from "./ui-graficos.js";
import { rotulo, campoDeZonas, destacar, ALTURA_DA_FAIXA } from "./ui-trem.js";
import { svgCamisa } from "./camisa.js";
import { svgEscudo } from "./escudo.js";
import { rostoDoJogador } from "./rosto.js";
import { ehGrade, ZONA_EM, CORREDORES } from "./grade.js";
import { desdobrarFases } from "./rodada.js";
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const f2 = v => v.toFixed(2).replace(".", ","), f1 = v => v.toFixed(1).replace(".", ","), pc = v => Math.round(v * 100) + "%";
const COR = ["casa", "fora"];
const ORDEM_POS = ["GK", "DR", "DC", "SW", "DL", "WBR", "WBL", "DMC", "MR", "MC", "ML", "AMR", "AMC", "AML", "RW", "FC", "SC", "LW"];
const LINHAS_CAMPO = ["ataque", "meia", "meio", "volante", "ala", "defesa", "gol"];
let serieAbas = 0;

const ICONE_RESULTADO = { gol: "⚽", defesa: "🧤", trave: "🥅", fora: "👟", bloqueado: "🛡️" };
const ICONE_EVENTO = { amarelo: "🟨", vermelho: "🟥", lesao: "🚑", substituicao: "🔁", ordem: "📋", prorrogacao: "⏱️", acrescimo: "⏱️", penaltis: "🥅", impedimento: "🚩", contra: "⚡", posse: "·", roda: "↺", falta: "✋", canto: "⛳", ambiente: "🎙️" };
// Nomes vêm do motor marcados com o time ("{0:Fulano}"): aqui cada um ganha a cor do seu clube.
const MARCA = /\{([01?]):([^{}]+)\}/g;
export const textoSemMarcas = t => String(t).replace(MARCA, "$2");
// Nome -> id numérico do jogador, para linkar à página dele (aba nova). A tela alimenta com lembrarJogadores; nome sem id fica texto.
// Com o time (0 ou 1) junto: nome de camisa curto se repete entre os dois times (~1 jogo em 4), e cada um precisa ir para a sua página.
const IDS = {};
export const lembrarJogadores = (...pares) => pares.forEach(([id, nome, time]) => { if (nome && /^j\d+$/.test(String(id))) { IDS[nome] = String(id).slice(1); if (time === 0 || time === 1) IDS[time + ":" + nome] = IDS[nome]; } });
export const linkJogador = (nome, texto = nome, time) => (id => id ? `<a class="lkj" href="jogador.html?id=${id}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Abrir a página do jogador">${esc(texto)}</a>` : esc(texto))(IDS[time + ":" + nome] || IDS[nome]);
const textoColorido = t => esc(t).replace(MARCA, (_, time, nome) => `<span class="nm ${time === "0" ? "casa" : time === "1" ? "fora" : ""}">${linkJogador(nome, nome, +time)}</span>`);
const ROTULO = { gol: "Gol", defesa: "Finalização defendida", trave: "Finalização na trave", fora: "Finalização para fora", bloqueado: "Finalização bloqueada",
  amarelo: "Cartão amarelo", vermelho: "Cartão vermelho", lesao: "Lesão", substituicao: "Substituição", ordem: "Mudança tática", acrescimo: "Acréscimo", impedimento: "Impedimento", contra: "Contra-ataque", posse: "Perda de posse", roda: "Roda a bola", falta: "Falta", canto: "Escanteio", ambiente: "Ambiente" };
// minuto do lance como se escreve: 45+2 nos acréscimos
export const minDoLance = l => l.ac ? `${l.min}+${l.ac}` : `${l.min}`;
// Uma linha da narração. Cada tipo tem ícone e estilo próprios: gol em destaque, cartões e lesões marcados, perdas de posse discretas.
// Time que está atacando no lance, para o cabeçalho. O motor marca a perda de posse e o escanteio cedido com o time que defende
// (quem desarma, intercepta, recupera ou corta), mas a jogada narrada é do outro; falta e lesão já vêm com o time de quem sofreu.
// quem atacava no lance, para o título: o motor grava atq quando o evento é do outro time (06/11); nos jogos de antes, pela última frase (a que diz
// o desfecho; "T0 recupera a bola. … perde a posse" é ataque do T0, não do outro)
const ultimaFrase = t => (t || "").split(/\. (?![^{]*\})/).pop();
export const timeAtacando = l => l.atq === 0 || l.atq === 1 ? l.atq : (l.tipo === "posse" && /desarma|intercepta|recupera a bola|fica com a bola/.test(ultimaFrase(l.texto))) || (l.tipo === "canto" && /cede o escanteio/.test(ultimaFrase(l.texto))) ? 1 - l.time : l.time;
// o título curto do ge por lance ("NA TRAVE!", "Travado!", "DEFESAÇA!"; item 12, 06/11), pelo desfecho; a defesa comum e o chute fraco (xG < 0,12) ficam sem.
// No gol, "GOL DO T! NOME!" entra no lugar do nome do time
export const tituloDoLance = (l, nomes) => {
  const r = l.resultado, fim = ultimaFrase(l.texto);
  if (r === "gol") return nomes && nomes[l.time] ? `GOL DO ${nomes[l.time]}!${l.quem && !/\(contra\)$/.test(l.quem) ? ` ${l.quem}!` : ""}`.toUpperCase() : "GOL!";
  if (r === "trave") return "NA TRAVE!";
  if (r === "bloqueado") return l.xg >= 0.12 ? "Travado!" : "";
  if (r === "defesa") return l.tipo === "penalti" ? "PEGOU!" : /[Mm]ilagre/.test(fim) ? "DEFESAÇA!" : /[Gg]rande defesa|que defesa/.test(fim) ? "Que defesa!" : "";
  if (r === "fora") return l.tipo === "penalti" || l.xg >= 0.3 ? "Perdeu!" : l.xg >= 0.12 ? "Pra fora!" : "";
  return "";
};
// nomes: [mandante, visitante]; com eles, cada lance de um time ganha o nome de quem ataca em cima (cartão: de quem levou)
// ---------- Grade 5×5 (jogos da T1) ----------
// Campo de 25 zonas, ataque para cima (faixa 5 em cima, corredor esquerdo à esquerda), larguras reais dos corredores (14 · 11 · 18 · 11 · 14 m)
const CSS_GRADE = `<style>.g5-campo{display:grid;grid-template-columns:14fr 11fr 18fr 11fr 14fr;gap:2px;width:100%;max-width:220px;aspect-ratio:68/105;background:#2f6b3a;padding:4px;border-radius:6px;box-sizing:border-box}
.g5-campo>div{display:flex;align-items:center;justify-content:center;font:600 11px system-ui;color:#1d1d1b;border-radius:2px;background:rgba(255,214,64,var(--v,0))}
.g5-mapa{display:grid;grid-template-columns:minmax(0,220px) auto;gap:2px 8px;align-items:start}.g5-fx{display:grid;grid-template-rows:repeat(5,1fr);height:100%;padding:4px 0;box-sizing:border-box;font-size:11px}
.g5-fx span,.g5-cr span{display:flex;align-items:center;gap:4px}.g5-cr{display:grid;grid-template-columns:14fr 11fr 18fr 11fr 14fr;font-size:11px;text-align:center;padding:0 4px}.g5-cr span{justify-content:center}
.g5-ok{color:#2e7d32}.g5-mal{color:#b3261e}.g5-calor>input{position:absolute;opacity:0;pointer-events:none}.g5-bar{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-bottom:8px;font-size:13px}
.g5-bar label{cursor:pointer;opacity:.65}.g5-rt:checked~.g5-bar .g5-lt,.g5-ra:checked~.g5-bar .g5-la,.g5-rd:checked~.g5-bar .g5-ld{opacity:1;font-weight:700;text-decoration:underline}
.g5-pl .g5-campo>div{background:rgba(255,214,64,var(--t))}.g5-ra:checked~.g5-pl .g5-campo>div{background:rgba(255,214,64,var(--a))}.g5-rd:checked~.g5-pl .g5-campo>div{background:rgba(255,214,64,var(--d))}
.g5-rt:checked~.g5-pl .g5-mc,.g5-rt:checked~.g5-pl .g5-ms,.g5-ra:checked~.g5-pl .g5-mc,.g5-rd:checked~.g5-pl .g5-ms{box-shadow:inset 0 0 0 2px #fff}
.g5-pl small{display:block;margin-top:6px;opacity:.75}</style>`;
const FAIXAS_DA_GRADE = ["saída", "volantes", "meio", "meia of.", "área"];
const ehDaGrade = zonas => !!zonas && ehGrade(Object.keys(zonas)[0] || "");
const taxaDe = (g, t) => t < 6 ? "<span>—</span>" : `<span class="${g / t >= 0.55 ? "g5-ok" : g / t <= 0.45 ? "g5-mal" : ""}"><b>${pc(g / t)}</b></span>`;
// Opção A da maquete: cor = volume de duelos com a bola por zona (onde o time jogou; raiz quadrada: a saída de bola tem muito mais e apagava o resto); a taxa de vencidos só por faixa (direita) e por corredor (embaixo).
// zonas: r.zonas[i] ({ "1E": { ganhos, total }, … })
function mapaDaGrade(zonas) {
  const max = Math.max(1, ...Object.values(zonas).map(z => z.total)), soma = zs => zs.reduce((s, z) => [s[0] + zonas[z].ganhos, s[1] + zonas[z].total], [0, 0]);
  const celulas = [5, 4, 3, 2, 1].flatMap(f => ZONA_EM[f]).map(z => `<div style="--v:${(0.08 + 0.8 * Math.sqrt(zonas[z].total / max)).toFixed(2)}" title="${zonas[z].ganhos} de ${zonas[z].total} duelos vencidos">${zonas[z].total || ""}</div>`).join("");
  return `<div class="g5-mapa"><div class="g5-campo">${celulas}</div><div class="g5-fx">${[5, 4, 3, 2, 1].map(f => `<span>${FAIXAS_DA_GRADE[f - 1]} ${taxaDe(...soma(ZONA_EM[f]))}</span>`).join("")}</div>
    <div class="g5-cr">${CORREDORES.map((c, k) => taxaDe(...soma([1, 2, 3, 4, 5].map(f => ZONA_EM[f][k])))).join("")}</div></div>`;
}
// Mapa de cada jogador (participação: com a bola onde ele passou, recebeu e conduziu; sem a bola os duelos como marcador), com o contorno
// da mancha do papel por cima e o quanto o lado dele foi atacado. Um mapa só: escolhe o jogador e Tudo · Time atacando · Time defendendo.
let serieCalor = 0;
function calorDosJogadores(r, nomes) {
  const js = (r.jogadores || []).filter(j => j.mapa);
  if (!js.length) return "";
  const id = "g5c" + (++serieCalor), n = o => Object.values(o).reduce((a, b) => a + b, 0);
  const bloco = (j, k) => {
    const { com, sem } = j.mapa, mc = Math.max(1, ...Object.values(com)), md = Math.max(1, ...Object.values(sem)), mt = Math.max(1, ...ZONA_EM.slice(1).flat().map(z => (com[z] || 0) + (sem[z] || 0)));
    const m = j.mancha || { com: {}, sem: {} }, v = x => x.toFixed(2);
    const celulas = [5, 4, 3, 2, 1].flatMap(f => ZONA_EM[f]).map(z => { const a = com[z] || 0, d = sem[z] || 0;
      return `<div class="${(m.com[z] || 0) >= 0.1 ? "g5-mc " : ""}${(m.sem[z] || 0) >= 0.1 ? "g5-ms" : ""}" style="--a:${v(a ? 0.15 + 0.75 * a / mc : 0)};--d:${v(d ? 0.15 + 0.75 * d / md : 0)};--t:${v(a + d ? 0.15 + 0.75 * (a + d) / mt : 0)}" title="com a bola ${a} · sem a bola ${d}"></div>`; }).join("");
    return `<div class="g5-pl" data-calor="${esc(j.id)}"${k ? " hidden" : ""}><div class="g5-campo">${celulas}</div>
      <small>${n(com)} ações com a bola · ${n(sem)} duelos sem a bola${j.mapa.lado != null ? ` · o lado dele foi atacado em ${j.mapa.lado} passos do adversário` : ""}. Contorno: a mancha do papel.</small></div>`;
  };
  const opcoes = [0, 1].map(i => `<optgroup label="${esc(nomes[i])}">${js.filter(j => j.time === i).map(j => `<option value="${esc(j.id)}">${esc(j.nome)} (${esc(sg(j.pos))})</option>`).join("")}</optgroup>`).join("");
  return `<div class="g5-calor"><input type="radio" name="${id}" id="${id}t" class="g5-rt" checked><input type="radio" name="${id}" id="${id}a" class="g5-ra"><input type="radio" name="${id}" id="${id}d" class="g5-rd">
    <div class="g5-bar"><select onchange="this.closest('.g5-calor').querySelectorAll('.g5-pl').forEach(d => { d.hidden = d.dataset.calor !== this.value; })">${opcoes}</select>
    <label for="${id}t" class="g5-lt">Tudo</label><label for="${id}a" class="g5-la">Time atacando</label><label for="${id}d" class="g5-ld">Time defendendo</label></div>${js.map(bloco).join("")}</div>`;
}

// emFases: no ao vivo, o lance em fases fica frase por frase, com o desfecho separado (l.frases: as frases da jogada que ainda está no ar)
export function htmlLance(l, nomes = null, emFases = false) {
  if (l.tipo === "inicio") return ""; // abertura da transmissão: desenhada à parte
  // cobrança da disputa de pênaltis: o desfecho vem em "pen", não em "resultado", para não contar como finalização nem gol do jogo
  const finalizacao = l.resultado !== undefined, cobranca = l.tipo === "cobranca", chave = finalizacao ? l.resultado : cobranca ? l.pen : l.tipo;
  const classe = (finalizacao ? (l.resultado === "gol" ? "gol" : "fin") : l.tipo) + (emFases && l.fases ? " perigo" : "");
  const colorido = t => /\{[01?]:/.test(t) ? textoColorido(t) : `<span class="${COR[l.time]}">${esc(t)}</span>`, dd = emFases && l.fases && desdobrarFases(l.fases);
  const frases = l.frases ? l.frases.map(f => `<div>${colorido(f)}</div>`).join("") : dd ? dd.antes.map(f => `<div>${colorido(f)}</div>`).join("") + `<div class="desfecho">${colorido(dd.desfecho)}</div>` : null;
  return `<div class="lance ${classe}"><span class="min">${l.s === undefined || l.ac ? minDoLance(l) + "'" : String(l.min - 1).padStart(2, "0") + ":" + String(l.s).padStart(2, "0")}</span><span class="ico" title="${cobranca ? "Pênalti da disputa" : ROTULO[chave] || ""}">${(finalizacao || cobranca ? ICONE_RESULTADO : ICONE_EVENTO)[chave] || ""}</span><span class="txt">${nomes && (l.time === 0 || l.time === 1) && l.tipo !== "acrescimo" && l.tipo !== "prorrogacao" && l.tipo !== "ambiente" ? `<b class="atq ${COR[timeAtacando(l)]}">${(t => l.resultado === "gol" ? `<span class="tit">${esc(t)}</span>` : esc(nomes[timeAtacando(l)]) + (t ? ` <span class="tit">${esc(t)}</span>` : ""))(tituloDoLance(l, nomes))}</b>` : ""}${frases || colorido(l.texto)}</span>${l.xg ? `<span class="xg">xG ${f2(l.xg)}</span>` : ""}</div>`;
}
export const LEGENDA_LANCES = `<div class="legenda lances">${[["⚽", "gol"], ["🧤", "defesa"], ["👟", "fora ou bloqueada"], ["🥅", "trave"], ["🟨🟥", "cartões"], ["🔁", "substituição"], ["🚑", "lesão"], ["🚩", "impedimento"], ["⚡", "contra-ataque"], ["📋", "mudança tática"], ["✋", "falta"], ["⛳", "escanteio"], ["·", "perda de posse"], ["↺", "roda a bola"]].map(([i, t]) => `<span>${i} ${t}</span>`).join("")}</div>`;

// Resumo da partida: quem fez os gols (e quem deu o passe), quem levou cartão e quem saiu machucado, um time de cada lado, na ordem do jogo.
// Serve à transmissão (recebe só os lances já liberados) e ao relatório. nomePorId cobre partidas gravadas antes de o lance trazer os nomes.
// eventos do resumo em dados: { tipo: "gol" | "lesao" | "amarelo" | "vermelho" | "segundo", min, quem, extra (assistente ou "pênalti") }
export function eventosDoResumo(narracao, nomePorId = {}) {
  const lados = [[], []];
  for (const l of narracao) {
    if (l.time !== 0 && l.time !== 1) continue;
    const min = minDoLance(l);
    if (l.resultado === "gol") {
      const assist = l.assist !== undefined ? l.assist : (l.criador !== l.finalizador ? nomePorId[l.criador] : null);
      lados[l.time].push({ tipo: "gol", min, quem: l.quem || nomePorId[l.finalizador] || "", extra: l.tipo === "penalti" ? "pênalti" : assist || "" });
    } else if (l.tipo === "lesao") { // o texto traz a jogada antes ("Fulano toca para Beltrano. Beltrano se machuca"): o lesionado é o nome logo antes de "se machuca"
      const m = /\{[01?]:([^{}]+)\}(?:, que)? se machuca/.exec(l.texto || ""); // "Falta de X em Y, que se machuca" também (sem o ", que" o nome sumia, 10/11)
      lados[l.time].push({ tipo: "lesao", min, quem: m ? m[1] : "" });
    } else if (l.tipo === "amarelo" || l.tipo === "vermelho") {
      const m = /\{[01?]:([^{}]+)\}/.exec(l.texto || "");
      lados[l.time].push({ tipo: l.tipo === "amarelo" ? "amarelo" : /^Segundo amarelo/.test(l.texto || "") ? "segundo" : "vermelho", min, quem: m ? m[1] : "" });
    }
  }
  return lados;
}
export function htmlResumo(narracao, nomePorId = {}) {
  const ICONE = { lesao: "🚑", amarelo: "🟨", vermelho: "🟥", segundo: "🟨🟥" };
  const lados = eventosDoResumo(narracao, nomePorId).map((l, i) => l.map(e => e.tipo === "gol"
    ? `⚽ ${e.min}' ${e.quem ? `<b>${linkJogador(e.quem, e.quem, i)}</b>` : "gol"}${e.extra === "pênalti" ? ` <span class="mut">(pênalti)</span>` : e.extra ? ` <span class="mut">(${linkJogador(e.extra, e.extra, i)})</span>` : ""}`
    : `${ICONE[e.tipo]} ${e.min}' ${e.quem ? linkJogador(e.quem, e.quem, i) : ""}${e.tipo === "lesao" ? ` <span class="mut">(lesão)</span>` : ""}`));
  if (!lados[0].length && !lados[1].length) return "";
  return `<div class="resumoJogo"><div class="casa">${lados[0].map(x => `<div>${x}</div>`).join("")}</div><div class="fora">${lados[1].map(x => `<div>${x}</div>`).join("")}</div></div>`;
}

// r: saída de montarRelatorio. nomes: [mandante, visitante]. analistas: de quais times mostrar o comentário.
// abertura: html opcional com cara ou coroa, clima e escalações, mostrado no começo da reprise.
// "Suas ordens": cada substituição e ordem condicional com o minuto em que aconteceu ou o motivo de não ter acontecido
const COND = { sempre: "sempre", ganhando: "se ganhando", empatando: "se empatando", perdendo: "se perdendo", ganhando2: "se ganhando por 2+", ganhando3: "se ganhando por 3+", perdendo2: "se perdendo por 2+", perdendo3: "se perdendo por 3+", umAMenos: "com um a menos", umAMais: "com um a mais", cansado: "se cansado", amarelo: "se tiver amarelo", mal: "se jogando mal", naoBem: "se não estiver bem" };
const MUDA = { mentalidade: ["muito defensiva", "defensiva", "mentalidade normal", "ofensiva", "muito ofensiva"], pressao: ["sem pressão", "pressão média", "pressão alta"] };
const textoMuda = m => Object.entries(m).map(([k, v]) => k === "mentalidade" ? "mentalidade " + MUDA.mentalidade[v + 2].replace("mentalidade ", "") : k === "pressao" ? MUDA.pressao[v] : k === "contraAtaque" ? (v ? "liga" : "desliga") + " o contra-ataque" : k === "cera" ? (v ? "faz cera" : "para a cera") : k === "passe" ? (v === "longo" ? "bola longa" : "passe " + v) : `${k}: ${v}`).join(", ");
function htmlOrdens(o, nome, cor) {
  const item = (txt, x) => `<li>${x.aos != null ? `<span class="ok">✓ ${x.aos}'</span>` : `<span class="mut">✗ não aconteceu (${esc(x.motivo)})</span>`} · ${txt}</li>`;
  const itens = [...o.subs.map(s => item(`aos ${s.min}' ${COND[s.cond] || s.cond}: sai ${esc(s.saiNome)}, entra ${esc(s.entraNome)}`, s)), ...o.ordens.map(x => item(`a partir dos ${x.min}' ${COND[x.cond] || x.cond}: ${esc(textoMuda(x.muda))}`, x))];
  return `<div class="card" data-aba="resumo"><h2 class="${cor}">Suas ordens: ${nome}</h2>${itens.length ? `<ul>${itens.join("")}</ul>` : `<div class="mut">Nenhuma substituição ou ordem planejada.</div>`}</div>`;
}
// jogadores de um time: titulares na ordem das posições e, depois, quem entrou
const ordemDaPos = p => { const k = ORDEM_POS.indexOf(p); return k < 0 ? 99 : k; };
const timeDoRelatorio = (r, i) => { const l = r.jogadores.filter(j => j.time === i); return { tit: l.filter(j => j.entrou === 0).sort((a, b) => ordemDaPos(a.pos) - ordemDaPos(b.pos)), res: l.filter(j => j.entrou > 0).sort((a, b) => a.entrou - b.entrou) }; };
// lances em balão (ideia do ge, dono 06/11), nos dois relatórios: devolve l => HTML do gol, cartão ou substituição, ou "" (aí vale o htmlLance)
export function baloesDosLances(r, { nomes, clubes, uniformes, numeros, rostos }) {
  // lances em balão (ideia do ge, dono 06/11): o gol num card grande na cor do clube, com o rosto sobre o escudo apagado; o cartão com o rosto,
  // o nome e a posição; a substituição em par ENTRA / SAI. Os outros lances seguem no htmlLance (o CSS os põe em balão branco).
  const C = clubes || [{}, {}], U = uniformes || [{}, {}];
  // o fundo do gol leva texto branco: cor clara demais (camisa branca, amarela) cai para a segunda cor do uniforme e, se ela também for clara, para a reserva
  const escura = c => /^#[0-9a-f]{6}$/i.test(c || "") && [1, 3, 5].reduce((s, k, n) => s + [0.299, 0.587, 0.114][n] * parseInt(c.slice(k, k + 2), 16), 0) < 150;
  const tinta = (i, reserva) => [U[i].cor1, U[i].cor2].find(escura) || reserva;
  const doTime = (nome, i) => r.jogadores.find(j => j.time === i && j.nome === nome);
  const rostoDe = (j, i, extra) => j && rostos && rostos[j.id] ? rostoDoJogador(rostos[j.id], U[i], extra) : "";
  const quemE = (nome, i) => { const j = doTime(nome, i), num = j && numeros && numeros[i] && numeros[i](nome);
    return `<div class="t-bal-quem"><b>${num ? `<span>${esc(num)}</span>` : ""}${linkJogador(nome, nome, i)}</b>${j && POSICOES[j.pos] ? `<small>${esc(POSICOES[j.pos].nome)}</small>` : ""}</div>`; };
  const tempo = l => `${minDoLance(l)}'<small>${l.min > 120 ? "" : l.min > 90 ? "Pr" : l.min > 45 ? "2T" : "1T"}</small>`;
  const texto = t => /\{[01?]:/.test(t) ? textoColorido(t) : esc(t);
  return l => {
    const i = l.time, nm = /\{[01?]:([^{}]+)\}/.exec(l.texto || "");
    if (i !== 0 && i !== 1) return "";
    if (l.resultado === "gol") {
      const contra = /\(contra\)$/.test(l.quem || ""), nome = (l.quem || "").replace(/ \(contra\)$/, ""), k = contra ? 1 - i : i, j = doTime(nome, k);
      return `<div class="lance gol t-bal t-bal-gol" style="--c:${tinta(i, i ? "#5b6170" : "#8a1c35")}"><div class="t-bal-fundo">${svgEscudo(C[i].escudo, C[i].sigla, 180)}</div>
        <div class="t-bal-corpo"><span class="t-bal-min">${tempo(l)}</span><b class="t-bal-tit">${esc(tituloDoLance(l, nomes))}</b><p>${texto(l.texto)}</p>${nome ? quemE(nome, k) : ""}</div>${rostoDe(j, k) ? `<div class="t-bal-foto">${rostoDe(j, k)}</div>` : ""}</div>`;
    }
    if ((l.tipo === "amarelo" || l.tipo === "vermelho") && nm) {
      const j = doTime(nm[1], i), am = l.tipo === "amarelo" && !/^Segundo amarelo/.test(l.texto || "");
      return `<div class="lance ${l.tipo} t-bal t-bal-cartao"><span class="t-bal-min">${tempo(l)}</span><div class="t-bal-linha"><div class="t-mom-redondo">${rostoDe(j, i, { lista: true }) || svgEscudo(C[i].escudo, C[i].sigla, 40)}</div>
        <div class="t-bal-esc">${svgEscudo(C[i].escudo, C[i].sigla, 22)}</div>${quemE(nm[1], i)}<i class="t-mom-cartao${am ? "" : " t-mom-verm"}"></i></div><p>${texto(l.texto)}</p></div>`;
    }
    if (l.tipo === "substituicao") {
      const m = /^Sai \{\d:([^{}]+)\}, entra \{\d:([^{}]+)\}/.exec(l.texto || ""), m2 = /^Entra \{\d:([^{}]+)\} no lugar de \{\d:([^{}]+)\}/.exec(l.texto || "");
      const [entra, sai] = m ? [m[2], m[1]] : m2 ? [m2[1], m2[2]] : [];
      if (!entra) return "";
      const linha = (nome, cls, rot) => `<div class="t-bal-linha ${cls}"><b class="t-bal-sub">${rot}</b><div class="t-mom-redondo">${rostoDe(doTime(nome, i), i, { lista: true }) || svgEscudo(C[i].escudo, C[i].sigla, 40)}</div>${quemE(nome, i)}</div>`;
      return `<div class="lance substituicao t-bal t-bal-troca"><span class="t-bal-min">${tempo(l)} · ${esc(nomes[i])}</span>${linha(entra, "t-bal-entra", "Entra")}${linha(sai, "t-bal-sai", "Sai")}</div>`;
    }
    return "";
  };
}

export function htmlRelatorio(r, { nomes = ["Mandante", "Visitante"], analistas = [0, 1], abertura = "", semPlacar = false, ordens = null, lateral = "", jogadoresAoLado = false, aposAnalise = "", clubes = null, uniformes = null, numeros = null, rostos = null, escalacaoNoCampinho = false } = {}) { // clubes: [mandante, visitante] com escudo e sigla, para os gráficos // lateral: blocos extras na coluna das estatísticas; aposAnalise: logo depois das ordens // ordens: [do mandante, do visitante] (nulo = não mostrar), só para o próprio dirigente // semPlacar: a página já mostra o placar grande em cima
  const E = r.esperado, n = nomes.map(esc);
  const resultado = `<div class="card" data-aba="resumo"><div class="placar">${semPlacar ? "" : `<span class="casa">${n[0]} ${r.placar[0]}</span> x <span class="fora">${r.placar[1]} ${n[1]}</span>`}
    <small>xG ${f2(r.xg[0])} x ${f2(r.xg[1])} · pontos esperados ${f2(E.pontos[0])} x ${f2(E.pontos[1])}</small></div>
    ${htmlResumo(r.narracao, Object.fromEntries(r.jogadores.map(j => [j.id, j.nome])))}
    <div class="mut" style="margin-top:8px;font-size:12px">Com as chances que cada time criou, o resultado seria:</div>
    <div class="barra"><div style="width:${E.vitoria * 100}%;background:var(--casa)">${pc(E.vitoria)}</div><div style="width:${E.empate * 100}%;background:#8b9bb0">empate ${pc(E.empate)}</div><div style="width:${E.derrota * 100}%;background:var(--fora)">${pc(E.derrota)}</div></div>
    ${r.melhor ? `<div style="margin-top:8px">Melhor em campo: <b class="${COR[r.melhor.time]}">${linkJogador(r.melhor.nome, r.melhor.nome, r.melhor.time)}</b> <span class="nota">${f1(r.melhor.nota)}</span></div>` : ""}</div>`;
  const analise = `<div class="duas" data-aba="resumo">${analistas.map(i => `<div class="card"><h2 class="${COR[i]}">Analista: ${n[i]}</h2><ul>${r.analise[i].map(f => `<li>${esc(f)}</li>`).join("")}</ul></div>`).join("")}</div>`
    + (ordens ? analistas.filter(i => ordens[i]).map(i => htmlOrdens(ordens[i], n[i], COR[i])).join("") : "");
  const balao = clubes ? baloesDosLances(r, { nomes, clubes, uniformes, numeros, rostos }) : () => "";
  const lances = LEGENDA_LANCES + abertura + r.narracao.map(l => balao(l) || htmlLance(l, nomes)).join("");
  const linha = (t, f) => `<tr><td class="casa">${f(r.estat[0])}</td><td class="mut">${t}</td><td class="fora">${f(r.estat[1])}</td></tr>`;
  const estat = `<table><tr><th class="casa" style="font-size:13px">${n[0]}</th><th></th><th class="fora" style="font-size:13px">${n[1]}</th></tr>${linha("Posse", e => e.posse + "%")}${linha("Finalizações", e => e.finalizacoes)}${linha("No gol", e => e.noGol)}${linha("xG", e => f2(e.xg))}
    ${linha("Chegadas pela esquerda · centro · direita", e => `${e.corredor.E} · ${e.corredor.C} · ${e.corredor.D}`)}${linha("Escanteios", e => e.escanteios)}${linha("Faltas cometidas", e => e.faltas)}
    ${linha("Cartões amarelos · vermelhos", e => `${e.amarelos} · ${e.vermelhos}`)}${linha("Impedimentos", e => e.impedimentos)}${linha("Contra-ataques", e => e.contraAtaques)}</table>`;
  const cor = z => z.total < 4 ? "transparent" : `rgba(63,178,127,${0.08 + 0.5 * z.ganhos / z.total})`;
  const grade = ehDaGrade(r.zonas && r.zonas[0]);
  const calor = grade ? calorDosJogadores(r, n) : "";
  const zonas = grade ? CSS_GRADE + [0, 1].map(i => `<div><div class="${COR[i]}" style="margin-bottom:4px">${n[i]}</div>${mapaDaGrade(r.zonas[i])}</div>`).join("") : [0, 1].map(i => `<div><div class="${COR[i]}" style="margin-bottom:4px">${n[i]}</div><div class="campo">${["A", "M", "D"].map(l => ["E", "C", "D"].map(s => { const z = r.zonas[i][l + s]; return `<div style="background:${cor(z)}">${z.total ? pc(z.ganhos / z.total) : "—"}<br><span class="mut">${z.ganhos}/${z.total}</span></div>`; }).join("")).join("")}</div></div>`).join("");
  // jogadores: cada time separado, titulares na ordem das posições e, depois, quem entrou
  const marcas = j => `${"⚽".repeat(Math.min(j.gols || 0, 4))}${"🟨".repeat(Math.min(j.amarelos || 0, 1))}${j.vermelho ? "🟥" : ""}${j.lesionado ? "🚑" : ""}${j.saiu !== null && !j.vermelho && !j.lesionado ? `<i class="rel-sai">▼</i>` : ""}`;
  const corNota = v => v >= 7 ? "ok" : v < 5.5 ? "bad" : "";
  const doTime = i => timeDoRelatorio(r, i);
  const ficha = (j, col, final = false) => `<div class="vaga${!final && j.saiu !== null && !j.vermelho ? " rel-saiu" : ""}" style="cursor:default${col ? `;grid-column:${col} / span 2` : ""}">${pp(j.pos)}<div class="nome" title="${esc(j.nome)}"><span class="nc">${linkJogador(j.nome, j.nome, j.time)}</span><span class="ns">${linkJogador(j.nome, j.nome.split(" ").slice(-1)[0], j.time)}</span></div><div class="det"><b class="${corNota(j.nota)}" style="font-size:14px">${f1(j.nota)}</b> ${final && j.entrou > 0 ? `<i class="rel-entra">▲</i>` : ""}${marcas(j)}</div></div>`;
  const campinho = (i, final = false) => {
    const { tit, res } = doTime(i), noCampo = final ? [...tit, ...res].filter(j => j.saiu === null) : tit;
    if (final) return `<div><div class="${COR[i]}" style="margin-bottom:4px;font-weight:600">${n[i]}</div><div class="gramado">${filasDoCampo(noCampo, j => j.pos).map(fila => `<div class="fila ${fila.grade ? "grade" : ""}">${fila.itens.map(({ x, col }) => ficha(x, col, true)).join("")}</div>`).join("")}</div>
      ${noCampo.length < 11 ? `<div class="mut" style="margin-top:6px;font-size:12px">Terminou com ${noCampo.length}.</div>` : "<div></div>"}</div>`;
    return `<div><div class="${COR[i]}" style="margin-bottom:4px;font-weight:600">${n[i]}</div><div class="gramado">${filasDoCampo(noCampo, j => j.pos).map(fila => `<div class="fila ${fila.grade ? "grade" : ""}">${fila.itens.map(({ x, col }) => ficha(x, col)).join("")}</div>`).join("")}</div>
      ${res.length ? `<div class="mut" style="margin-top:6px;font-size:12px">Entraram: ${res.map(j => `<i class="rel-entra">▲</i> ${linkJogador(j.nome, j.nome, j.time)} (${sg(j.pos)}, aos ${j.entrou}') <b class="${corNota(j.nota)}">${f1(j.nota)}</b> ${marcas(j)}`).join(" · ")}</div>` : ""}</div>`;
  };
  const cab = `<tr><th>Pos</th><th class="esq">Jogador</th><th>Nota</th><th>Min</th><th>Gols</th><th>Assist.</th><th>Finalizações</th><th>xG</th><th>Duelos ganhos · perdidos</th><th>Defesas</th><th>Faltas</th><th>Cartões</th><th>Energia no fim</th></tr>`;
  const linhaJ = j => `<tr><td>${pp(j.pos)}</td><td class="esq ${COR[j.time]}">${linkJogador(j.nome, j.nome, j.time)}</td><td class="nota">${f1(j.nota)}</td><td>${j.minutos}</td><td>${j.gols || ""}</td><td>${j.assistencias || ""}</td><td>${j.finalizacoes || ""}</td><td>${j.xg ? f2(j.xg) : ""}</td><td>${j.pos === "GK" ? "" : j.duelosGanhos + " · " + j.duelosPerdidos}</td><td>${j.pos === "GK" ? j.defesas : ""}</td><td>${j.faltas || ""}</td><td>${"🟨".repeat(Math.min(j.amarelos, 1))}${j.vermelho ? "🟥" : ""}${j.lesionado ? " lesão" : ""}</td><td>${j.energia}</td></tr>`;
  const titulo = t => `<tr><td colspan="13" class="esq mut" style="font-weight:600;padding-top:10px">${t}</td></tr>`;
  const estatisticas = `<table>${[0, 1].map(i => { const { tit, res } = doTime(i); return titulo(`<span class="${COR[i]}">${n[i]}</span> · titulares`) + cab + tit.map(linhaJ).join("") + (res.length ? titulo(`<span class="${COR[i]}">${n[i]}</span> · entraram no jogo`) + res.map(linhaJ).join("") : ""); }).join("")}</table>`;
  const id = "rj" + (++serieAbas);
  const jogadoresHtml = `<div class="rabas"><input type="radio" name="${id}" id="${id}a" class="rt1" checked><input type="radio" name="${id}" id="${id}b" class="rt2">
    <div class="rbar"><label for="${id}a" class="l1">Campinho</label><label for="${id}b" class="l2">Estatísticas</label><span class="mut" style="font-size:12px;margin-left:auto">⚽ gol · 🟨🟥 cartão · 🚑 lesão · <i class="rel-sai">▼</i> substituído</span></div>
    <div class="rp1"><div class="duas">${campinho(0)}${campinho(1)}</div></div><div class="rp2"><div class="rolagem">${estatisticas}</div></div></div>`;
  const jogadores = `<div class="card" data-aba="jog"><h2>Jogadores</h2>${escalacaoNoCampinho ? `<div class="rolagem">${estatisticas}</div>` : jogadoresHtml}</div>`; // com o campinho na Escalação, aqui só a tabela
  // depois do apito, a aba Escalação vira o campinho com quem fez gol, levou cartão, saiu (apagado, ▼) e entrou (▲), como no ge
  const ide = "re" + (++serieAbas);
  if (escalacaoNoCampinho) lateral = `<div class="card" data-aba="esc"><h2>Escalação</h2><div class="rabas"><input type="radio" name="${ide}" id="${ide}a" class="rt1" checked><input type="radio" name="${ide}" id="${ide}b" class="rt2">
    <div class="rbar"><label for="${ide}a" class="l1">Inicial</label><label for="${ide}b" class="l2">Final</label><span class="mut" style="font-size:12px;margin-left:auto">⚽ gol · 🟨🟥 cartão · 🚑 lesão · <i class="rel-sai">▼</i> saiu · <i class="rel-entra">▲</i> entrou</span></div>
    <div class="rp1"><div class="duas rel-campos">${campinho(0)}${campinho(1)}</div></div><div class="rp2"><div class="duas rel-campos">${campinho(0, true)}${campinho(1, true)}</div></div></div></div>` + lateral;
  return `${resultado}${clubes ? htmlGraficos(r.narracao, clubes) : ""}${analise}${aposAnalise}
    <div class="duas"><div class="card rel-baloes" data-aba="lances"><h2>Reprise</h2>${lances}</div>
    <div><div class="card" data-aba="estat"><h2>Estatísticas</h2>${estat}</div>${lateral}
    <div class="card" data-aba="estat"><h2>Mapa de zonas <span class="mut" style="font-weight:400">(${grade ? "cor: duelos com a bola em cada zona; % vencidos por faixa e por corredor" : "duelos com a bola vencidos"}; cada time ataca para cima)</span></h2><div class="duas">${zonas}</div></div>
    ${calor ? `<div class="card" data-aba="estat"><h2>Mapa do jogador <span class="mut" style="font-weight:400">(onde ele participou; ataque para cima)</span></h2>${calor}</div>` : ""}${jogadoresAoLado ? jogadores : ""}</div></div>
    ${jogadoresAoLado ? "" : jogadores}`;
}

// ---------- visual novo (trem.css): o relatório em capítulos — o placar (faixa escura), o jogo contado, o vestiário e o que vem de fora ----------
// Mesmos dados de htmlRelatorio. ids: [mandante, visitante] para os links do clube; uniformes: as camisas do jogo (uniformesDoJogo);
// numeros: [nome → número da camisa] de cada time; titulo: o rótulo da faixa (competição · rodada); aviso: HTML logo abaixo dele;
// fim: o que vai embaixo do placar; números da faixa (público, renda…) em `extras`; penaltis, diretoria e rodada: HTML pronto da tela; meu: o lado do dirigente que olha
// no campinho, cada linha na altura que a Tática usa (ALTURA_DA_FAIXA: o meio no círculo central, volantes e alas logo abaixo)
const FAIXA_DA_LINHA = { ataque: 0, meia: 1, meio: 2, volante: 3, ala: 3, defesa: 4, gol: 5 };
const ladoNoCampo = p => ({ E: 0, C: 1, D: 2 })[(POSICOES[p] || {}).lado] ?? 1;
const faixaNoCampo = p => FAIXA_DA_LINHA[(POSICOES[p] || {}).linha] ?? 2;
const NUMEROS_DO_JOGO = [["Posse", e => e.posse + "%", e => e.posse], ["Finalizações", e => e.finalizacoes], ["No gol", e => e.noGol], ["xG", e => f2(e.xg), e => e.xg],
  ["Pela esquerda", e => e.corredor.E], ["Pelo centro", e => e.corredor.C], ["Pela direita", e => e.corredor.D],
  ["Escanteios", e => e.escanteios], ["Faltas", e => e.faltas], ["Amarelos", e => e.amarelos], ["Vermelhos", e => e.vermelhos], ["Impedimentos", e => e.impedimentos], ["Contra-ataques", e => e.contraAtaques]];
// faixa de momentos (arte do ge que o dono pediu, 03/11): do fim para o começo, o placar final, os gols (quem marcou sobre o escudo do clube),
// o placar do intervalo e os cartões vermelhos e amarelos (o rosto pequeno). Sem os rostos (rostos = null), o gol sai só com o escudo.
// a bola e o apito desenhados (o emoji muda de cara em cada aparelho): gomo preto no meio, cinco gomos cortados na borda
let serieBola = 0;
const pto = (r, a, cx = 12, cy = 12) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
const pent = (r, a0, cx, cy) => "M" + [0, 1, 2, 3, 4].map(k => pto(r, a0 + k * 2 * Math.PI / 5, cx, cy).map(v => v.toFixed(2)).join(" ")).join(" L") + "Z";
export function svgBola(t = 20) {
  const id = "bola" + (++serieBola), up = -Math.PI / 2, meio = pent(4.1, up, 12, 12), ang = [0, 1, 2, 3, 4].map(k => up + k * 2 * Math.PI / 5);
  const borda = ang.map(a => { const [x, y] = pto(10.3, a); return pent(3.5, a + Math.PI, x, y); }).join(" "); // o gomo da borda aponta para o do meio
  const raios = ang.map(a => { const [x1, y1] = pto(4.1, a), [x2, y2] = pto(6.8, a); return `M${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)}`; }).join(" ");
  return `<svg viewBox="0 0 24 24" width="${t}" height="${t}" aria-label="gol"><defs><clipPath id="${id}"><circle cx="12" cy="12" r="10.4"/></clipPath></defs><circle cx="12" cy="12" r="10.4" fill="#fff"/>`
    + `<g clip-path="url(#${id})" fill="#1d140f"><path d="${meio} ${borda}"/></g><path d="${raios}" stroke="#1d140f" stroke-width="1"/><circle cx="12" cy="12" r="10.4" fill="none" stroke="#1d140f" stroke-width="1.6"/></svg>`;
}
const svgApito = (t = 20) => `<svg viewBox="0 0 28 20" width="${t * 1.4}" height="${t}" aria-label="apito"><path d="M3 9.5 H14 V5 H25 V9 H19" fill="#d8dbe2" stroke="#1d140f" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="12" r="6.5" fill="#d8dbe2" stroke="#1d140f" stroke-width="1.6"/><circle cx="10" cy="12" r="2.2" fill="#1d140f"/><path d="M3.5 9.5 L1.5 6.5" stroke="#1d140f" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const minNum = m => { const [min, ac] = String(m).split("+"); return +min + (+ac || 0) / 100; }; // "45+2" fica entre o 45 e o 46
function htmlMomentos(r, ev, C, U, rostos) {
  const porNome = (nome, i) => r.jogadores.find(j => j.time === i && j.nome === nome);
  const rosto = (nome, i, extra) => { const j = porNome(nome, i), d = j && rostos && rostos[j.id]; return d ? rostoDoJogador(d, U[i], extra) : ""; };
  const escura = c => /^#[0-9a-f]{6}$/i.test(c || "") && [1, 3, 5].reduce((s, k, n) => s + [0.299, 0.587, 0.114][n] * parseInt(c.slice(k, k + 2), 16), 0) < 150;
  const tinta = i => [U[i].cor1, U[i].cor2].find(escura) || (i ? "#5b6170" : "#8a1c35"); // a faixa de cima do gol: cor clara some no fundo branco
  // nome curto (o último nome) e a posição embaixo do rosto
  const quem = (nome, i) => { const j = porNome(nome, i), curto = String(nome || "").split(" ").slice(-1)[0];
    return `<span class="t-mom-nome">${esc(curto)}${j && j.pos ? ` <small>${esc(sg(j.pos))}</small>` : ""}</span>`; };
  const placar = (t, a, b) => `<div class="t-mom"><b>${t}</b><div class="t-mom-esc">${svgEscudo(C[0].escudo, C[0].sigla, 28)}${svgEscudo(C[1].escudo, C[1].sigla, 28)}</div><div class="t-mom-pl">${a} - ${b}</div><span class="t-mom-ico">${svgApito()}</span></div>`;
  const itens = [];
  ev.forEach((l, i) => l.forEach(e => {
    if (e.tipo === "gol") itens.push([minNum(e.min), `<div class="t-mom t-mom-gol" style="--c:${tinta(i)}" title="${esc(e.quem)}${e.extra === "pênalti" ? " (pênalti)" : ""}"><div class="t-mom-fundo">${svgEscudo(C[i].escudo, C[i].sigla, 112)}</div><div class="t-mom-foto">${rosto(e.quem, i)}</div><b class="t-mom-min">${e.min}'</b>${quem(e.quem, i)}<span class="t-mom-ico">${svgBola()}</span></div>`]);
    else if (e.tipo === "amarelo" || e.tipo === "segundo" || e.tipo === "vermelho" || e.tipo === "lesao") itens.push([minNum(e.min), `<div class="t-mom" title="${esc(e.quem)}${e.tipo === "lesao" ? " (lesão)" : ""}"><b class="t-mom-cinza">${e.min}'</b><div class="t-mom-redondo">${rosto(e.quem, i, { lista: true }) || svgEscudo(C[i].escudo, C[i].sigla, 40)}</div>${quem(e.quem, i)}${e.tipo === "lesao" ? `<i class="t-mom-les">+</i>` : `<i class="t-mom-cartao${e.tipo === "amarelo" ? "" : " t-mom-verm"}"></i>`}</div>`]);
  }));
  if (!itens.length) return "";
  const golsAte = lim => ev.map(l => l.filter(e => e.tipo === "gol" && minNum(e.min) < lim).length);
  const [a, b] = golsAte(46);
  itens.push([45.99, placar("Intervalo", a, b)]);
  itens.sort((x, y) => y[0] - x[0]);
  return `<section class="t-secao t-mom-faixa">${placar("Final", r.placar[0], r.placar[1])}${itens.map(x => x[1]).join("")}</section>`;
}
// a faixa sozinha, para o relatório do visual de antes (clubes: [mandante, visitante] com escudo e sigla; uniformes: os do jogo)
export const momentosDaPartida = (r, clubes, uniformes, rostos) => htmlMomentos(r, eventosDoResumo(r.narracao, Object.fromEntries(r.jogadores.map(j => [j.id, j.nome]))), clubes || [{}, {}], uniformes || [{}, {}], rostos);
export function htmlRelatorioNovo(r, { nomes = ["Mandante", "Visitante"], clubes = null, ids = null, uniformes = null, numeros = null, titulo = "", aviso = "", fim = "Fim de jogo", extras = "",
  analistas = [0, 1], abertura = "", ordens = null, penaltis = "", diretoria = "", rodada = "", meu = null, rostos = null } = {}) { // rostos: { "j<id>": jogador com pais e idade } para a faixa de momentos
  const E = r.esperado, n = nomes.map(esc), C = clubes || [{}, {}], U = uniformes || [{}, {}];
  const lk = (i, html) => ids ? `<a href="jogo.html#clube=${ids[i]}" target="_blank" rel="noopener" title="Abrir a página do clube">${html}</a>` : html;
  const tinta = (i, reserva) => /^#[0-9a-f]{6}$/i.test(U[i].cor1 || "") ? U[i].cor1 : reserva;
  // capítulo 1: o placar. Embaixo de cada time, os gols, as expulsões e as lesões (os amarelos ficam no campinho)
  const ev = eventosDoResumo(r.narracao, Object.fromEntries(r.jogadores.map(j => [j.id, j.nome])));
  // como na TV: os do mandante alinhados à direita (o minuto encostado no meio), os do visitante à esquerda
  const item = (e, i) => { const quem = `${e.quem ? linkJogador(e.quem, e.quem, i) : e.tipo === "gol" ? "gol" : ""}${e.tipo === "gol" && e.extra ? ` <small>${e.extra === "pênalti" ? "pênalti" : linkJogador(e.extra, e.extra, i)}</small>` : e.tipo === "lesao" ? " <small>lesão</small>" : ""}`;
    return `<li data-tipo="${e.tipo}">${i ? `<span>${e.min}'</span> ${quem}` : `${quem} <span>${e.min}'</span>`}</li>`; };
  const time = i => `<div class="t-rel-time${i ? " t-rel-fora" : ""}">${C[i].escudo || C[i].sigla ? lk(i, svgEscudo(C[i].escudo, C[i].sigla, 64)) : ""}<h1 class="t-rel-nome">${lk(i, n[i])}</h1></div>`;
  const evs = [0, 1].map(i => ev[i].filter(e => e.tipo !== "amarelo").map(e => item(e, i)).join(""));
  const esp = [[nomes[0], E.vitoria], ["Empate", E.empate], [nomes[1], E.derrota]];
  const m = r.melhor;
  const faixa = `<section class="t-faixa t-sangra t-rel-faixa"><div class="t-faixa-texto">${rotulo(titulo)}${aviso}
    <div class="t-rel-placar">${time(0)}<div class="t-rel-gols"><b>${r.placar[0]}<i>×</i>${r.placar[1]}</b><small>${esc(fim)}</small></div>${time(1)}</div>
    ${evs[0] || evs[1] ? `<div class="t-rel-evs"><ul class="t-rel-ev">${evs[0]}</ul><ul class="t-rel-ev t-rel-ev-fora">${evs[1]}</ul></div>` : ""}</div>
    <div class="t-faixa-lado">${rotulo("Pelas chances criadas")}
      <div class="t-rel-esp">${esp.map(([nome, v], k) => `<div><b>${Math.round(v * 100)}<small>%</small></b><span>${k === 1 ? "empate" : esc(nome)}</span></div>`).join("")}</div>
      <div class="t-rel-barra"><i style="flex:${E.vitoria};background:${tinta(0, "var(--casa)")}"></i><i style="flex:${E.empate}"></i><i style="flex:${E.derrota};background:${tinta(1, "var(--fora)")}"></i></div>
      <p class="t-rel-xg">xG <b>${f2(r.xg[0])} × ${f2(r.xg[1])}</b> · pontos esperados <b>${f2(E.pontos[0])} × ${f2(E.pontos[1])}</b></p>
      ${m ? `<div class="t-rel-melhor"><div><div class="t-numero-rotulo">Melhor em campo</div><b>${linkJogador(m.nome, m.nome, m.time)}</b><span>${esc(nomes[m.time])}</span></div><em>${f1(m.nota)}</em></div>` : ""}
      ${extras ? `<div class="t-faixa-numeros">${extras}</div>` : ""}</div></section>`;
  const cardDoLance = baloesDosLances(r, { nomes, clubes: C, uniformes: U, numeros, rostos });
  // capítulo 2: o jogo contado — gráficos, a reprise e os números lado a lado
  const regua = `<div class="t-regua-cab"><span>${n[0]}</span><span>${n[1]}</span></div><div class="t-regua t-rel-regua">${NUMEROS_DO_JOGO.map(([nome, f, v = f]) => {
    const a = +v(r.estat[0]) || 0, b = +v(r.estat[1]) || 0, pct = a + b ? Math.round(100 * a / (a + b)) : 50, lado = (x, maior) => maior ? `<b>${x}</b>` : `<span>${x}</span>`;
    return `<div class="t-regua-linha" style="--nos:${pct}%">${lado(f(r.estat[0]), a > b)}<span class="t-regua-nome">${nome}</span>${lado(f(r.estat[1]), b > a)}</div>`; }).join("")}</div>`;
  const lances = `<section class="t-secao t-rel-reprise" data-aba="lances">${rotulo("Lance a lance")}${abertura}${r.narracao.map(l => cardDoLance(l) || htmlLance(l, nomes)).join("")}</section>`;
  const jogo = `<section class="t-secao t-rel-jogo" data-aba="graf">${clubes ? htmlGraficos(r.narracao, clubes) : ""}<div class="t-rel-numeros">${rotulo("Números")}${regua}</div></section>`;
  // capítulo 3: o vestiário — o analista de cada lado (o do dirigente primeiro) com o campo dos duelos e as ordens; depois como cada um saiu
  const ordem = meu === 1 ? [1, 0] : [0, 1];
  const itensDasOrdens = o => [...o.subs.map(s => [`aos ${s.min}' ${COND[s.cond] || s.cond}: sai ${esc(s.saiNome)}, entra ${esc(s.entraNome)}`, s]), ...o.ordens.map(x => [`a partir dos ${x.min}' ${COND[x.cond] || x.cond}: ${esc(textoMuda(x.muda))}`, x])];
  const ordensNovas = o => { const l = itensDasOrdens(o); return `<div class="t-rel-ordens"><div class="t-numero-rotulo">Suas ordens</div>${l.length ? l.map(([t, x]) => `<div class="t-rel-ordem${x.aos != null ? "" : " t-rel-nao"}"><b>${x.aos != null ? x.aos + "'" : "não"}</b><span>${t}${x.aos != null ? "" : ` <small>${esc(x.motivo)}</small>`}</span></div>`).join("") : `<p>Nenhuma substituição ou ordem planejada.</p>`}</div>`; };
  // relatórios gravados antes da correção em src/relatorio.js dizem "pela nossa centro da defesa"
  const analista = i => { const [lead, ...resto] = (r.analise[i] || []).map(f => f.replace("pela nossa centro da defesa", "pelo centro da nossa defesa"));
    return `<article class="t-rel-analista"><div class="t-rel-an-cab">${C[i].escudo || C[i].sigla ? svgEscudo(C[i].escudo, C[i].sigla, 22) : ""}<b>${n[i]}</b><span>o analista</span></div>
      <div class="t-rel-an-corpo">${ehDaGrade(r.zonas && r.zonas[i]) ? `<div class="t-rel-an-campo">${mapaDaGrade(r.zonas[i])}<small>duelos com a bola por zona · % vencidos por faixa e corredor · ataque em cima</small></div>`
        : r.estat[i] && r.estat[i].zonas ? `<div class="t-rel-an-campo">${campoDeZonas(r.estat[i].zonas, r.estat[1 - i].zonas)}<small>duelos vencidos por zona · ataque em cima</small></div>` : ""}
      <div>${lead ? `<p class="t-rel-lead">${destacar(lead)}</p>` : ""}<ul class="t-rel-frases">${resto.map(f => `<li>${destacar(f)}</li>`).join("")}</ul>${ordens && ordens[i] ? ordensNovas(ordens[i]) : ""}${(diretoria && diretoria[i]) || ""}</div></div></article>`; };
  // como cada um saiu: o campinho com a camisa do jogo e a nota; quem entrou embaixo
  const cor = v => v >= 7 ? "ok" : v < 5.5 ? "bad" : "";
  const sinais = j => `${j.gols ? `<i class="t-rel-s-gol">${j.gols > 1 ? j.gols : ""}</i>` : ""}${j.vermelho ? `<i class="t-rel-s-verm"></i>` : j.amarelos ? `<i class="t-rel-s-am"></i>` : ""}${j.lesionado ? `<i class="t-rel-s-les">+</i>` : ""}${j.saiu != null && !j.vermelho ? `<i class="t-rel-s-sai" title="Saiu aos ${j.saiu}'">▼</i>` : ""}`;
  const naCamisa = (j, i) => `<div class="t-st-s${j.saiu != null && !j.vermelho ? " t-rel-saiu" : ""}"><span class="t-st-cam">${svgCamisa(j.pos === "GK" ? {} : U[i], 42, false, { numero: (numeros && numeros[i] && numeros[i](j.nome)) || "" })}<em class="${cor(j.nota)}">${f1(j.nota)}</em>${sinais(j)}</span><b>${linkJogador(j.nome, j.nome.split(" ").slice(-1)[0], j.time)}</b><small>${esc(sg(j.pos))}${j.saiu != null && !j.vermelho ? ` · saiu ${j.saiu}'` : ""}</small></div>`;
  const campinho = i => { const { tit, res } = timeDoRelatorio(r, i);
    return `<div><div class="t-cal-dia">${n[i]}</div><div class="t-st-campo t-rel-campo"><i class="t-st-area"></i><i class="t-st-area t-st-baixo"></i><i class="t-st-meio"></i>${ALTURA_DA_FAIXA.map((alt, k) => (ps => !ps.length ? "" : `<div class="t-st-linha" style="top:calc(${alt}% - ${alt / 2}px)">${ps.sort((a, b) => ladoNoCampo(a.pos) - ladoNoCampo(b.pos)).map(j => naCamisa(j, i)).join("")}</div>`)(tit.filter(j => faixaNoCampo(j.pos) === k))).join("")}</div>
      ${res.length ? `<div class="t-rel-entraram"><span class="t-numero-rotulo">Entraram</span>${res.map(j => `<span><i class="t-rel-s-entra">▲</i> ${linkJogador(j.nome, j.nome, j.time)} <small>${esc(sg(j.pos))} · ${j.entrou}'</small> <b class="${cor(j.nota)}">${f1(j.nota)}</b>${j.gols ? ` <i class="t-rel-e-gol">${svgBola(13)}${j.gols > 1 ? j.gols : ""}</i>` : ""}${j.vermelho ? ` <i class="t-mom-cartao t-mom-verm t-rel-e-cartao"></i>` : j.amarelos ? ` <i class="t-mom-cartao t-rel-e-cartao"></i>` : ""}</span>`).join("")}</div>` : ""}</div>`; };
  const cab = `<tr><th>Pos</th><th class="t-esq">Jogador</th><th>Nota</th><th>Min</th><th>Gols</th><th>Assist.</th><th>Final.</th><th>xG</th><th>Duelos</th><th>Defesas</th><th>Faltas</th><th>Cartões</th><th>Energia</th></tr>`;
  const linhaJ = j => `<tr><td>${esc(sg(j.pos))}</td><td class="t-esq">${linkJogador(j.nome, j.nome, j.time)}</td><td><b class="${cor(j.nota)}">${f1(j.nota)}</b></td><td>${j.minutos}</td><td>${j.gols || ""}</td><td>${j.assistencias || ""}</td><td>${j.finalizacoes || ""}</td><td>${j.xg ? f2(j.xg) : ""}</td><td>${j.pos === "GK" ? "" : j.duelosGanhos + "–" + j.duelosPerdidos}</td><td>${j.pos === "GK" ? j.defesas : ""}</td><td>${j.faltas || ""}</td><td>${[j.amarelos ? "amarelo" : "", j.vermelho ? "vermelho" : "", j.lesionado ? "lesão" : ""].filter(Boolean).join(", ")}</td><td>${j.energia}%</td></tr>`;
  const tabela = `<details class="t-rel-mais"><summary>Todos os números dos jogadores</summary><div class="t-rel-rola"><table class="t-tabela t-rel-tab">${ordem.map(i => { const { tit, res } = timeDoRelatorio(r, i);
    return `<tr class="t-rel-tab-time"><td colspan="13" class="t-esq">${n[i]}</td></tr>${cab}${[...tit, ...res].map(linhaJ).join("")}`; }).join("")}</table></div></details>`;
  const vestiario = `<section class="t-secao t-rel-vest" data-aba="resumo">${ehDaGrade(r.zonas && r.zonas[0]) ? CSS_GRADE : ""}${penaltis}${rotulo("Vestiário")}<div class="t-rel-analistas">${ordem.filter(i => analistas.includes(i)).map(analista).join("")}</div></section>`;
  const saiu = `<section class="t-secao t-rel-saiu" data-aba="jog">${rotulo("Como cada um saiu")}<div class="t-st-campos">${ordem.map(campinho).join("")}</div>${tabela}${(c => c ? `<div class="t-rel-calor">${rotulo("Mapa do jogador")}${c}</div>` : "")(calorDosJogadores(r, n))}</section>`;
  // abas (data-ir; a tela troca a classe .fora-aba): o placar fica sempre em cima, um capítulo por vez embaixo
  const abas = [["resumo", "Resumo"], ["lances", "Lances"], ["graf", "Números"], ["jog", "Jogadores"], rodada && ["rodada", "Rodada"]].filter(Boolean);
  return faixa + htmlMomentos(r, ev, C, U, rostos) + `<nav class="subabas t-rel-abas">${abas.map(([k, t]) => `<button type="button" class="sub" data-ir="${k}">${t}</button>`).join("")}</nav>` + vestiario + lances + jogo + saiu + rodada;
}
