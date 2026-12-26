// Treino: cada sessão dá pontos aos atributos dos focos do jogador; a cada 100 pontos o atributo sobe 1.
// O foco principal fica com 70% dos pontos e o complementar (3 atributos à escolha) com 30%.
// O talento oculto define o teto da nota do jogador. A velocidade é proporcional ao CAMINHO dele (da nota de partida, igual para todos, até o teto):
// todo jogador percorre a mesma fração do caminho por temporada, então teto alto e teto baixo chegam na mesma idade. Sobre isso entram a idade,
// o centro de treinamento, o trabalho em equipe, ter jogado e os treinadores (cada atributo pertence a uma área de treino, e a qualidade da área
// depende de quem trabalha nela). Não há empurrão para quem está atrasado nem freio para quem está adiantado.
// A temporada rende o mesmo em qualquer grupo: a sessão vale rodadasDeReferencia / rodadas do grupo (fatorDaTemporada).
// Módulo puro: usado pela função do servidor (uma sessão por partida de liga) e pelas páginas (focos, sugestão e previsão).
import { ATRIBUTOS, ATR_MIN, ATR_MAX, IDX, POSICOES, PESOS, VIZINHAS, notaDeTeto, TETO_DO_TALENTO, pesosDe } from "./modelo.js";
import { criarRng } from "./rng.js";

export const CONFIG_TREINO = {
  pontosPorNivel: 100,
  rodadasDeReferencia: 22,    // rodadas da Série A: a temporada de treino é medida nelas
  pontosPorSessao: 130,       // antes dos fatores; com tudo em 100% e caminho igual ao divisor, 1,3 ponto de atributo por sessão (era 150 antes do reinício)
  partePrincipal: 0.7,
  ct: [0.9, 0.04],            // sem centro de treinamento, 90%; cada nível soma 4% (110% no nível 5)
  equipe: [0.95, 1.05],       // do menor ao maior Trabalho em equipe
  bonusPorJogar: 0.1, minutosParaBonus: 45,
  teto: TETO_DO_TALENTO,      // teto da nota = 23 + 0,20 × talento (1 a 100): de 23 a 43 (liga madura: titulares em 37–38 / 36–37 / 33–34 em A / B / países)
  // caminho: os pontos da sessão são multiplicados por (teto − partida) / divisor. Sem saber o teto (tela sem olheiro), vale o teto típico.
  caminho: { partida: 15, divisor: 26, minimo: 6, tetoTipico: 36 },
  margemDoLimite: 0.1,        // a marca do limite segue acesa até essa distância abaixo do teto (o rebalanço deixa no máximo 0,06; medido 14/12)
  folga: [1 / 3, 1 / 18],     // teto que cede: fração dos jogadores que passa do teto em 1 ponto ou mais, e em 2
  // treinadores: a qualidade da área (0 a 50) vira um multiplicador dos pontos dos atributos dela
  treinador: [0.9, 0.25],     // área sem treinador, 90%; qualidade 50, 115%
  parteDoGeral: 0.6,          // treinador "geral" soma 60% de cada skill nas quatro áreas com treinador designado, por cima do designado
  coletivas: ["fis", "tat"], divisorDaSoma: 2.5, // físico e tática: soma da skill de TODOS os treinadores, dividida por 2,5 (teto 50)
  // perdaPorExcesso em 0: a punição por elenco inflado (mais de 7 jogadores acima de 21 anos por treinador) foi desligada
  // quando o elenco ganhou o limite de 35 jogadores com mais de 21 anos; para religar, voltar a 0.1
  maximoDeTreinadores: 5, jogadoresPorTreinador: 7, perdaPorExcesso: 0,
  idadeSemContar: 21,         // jogador até esta idade não entra no limite de 35 do elenco
  ctSemDono: { 1: 4, 2: 2 }, // clube sem dirigente treina como se tivesse este centro de treinamento, conforme a divisão: é o que separa as séries com o tempo
  qualidadeSemDono: 20,       // clube sem dono treina como se tivesse qualidade 20 em tudo (100%)
};

// Áreas de treino e os atributos de cada uma. Goleiros, defesa, meio e ataque têm treinador designado; físico e tática são coletivas.
export const AREAS = {
  gol: { nome: "Goleiros", at: ["ref", "um", "enc"] },
  def: { nome: "Defesa", at: ["des", "mar", "cab"] },
  mei: { nome: "Meio", at: ["pas", "cri", "dom", "cru", "plo"] },
  ata: { nome: "Ataque", at: ["fin", "lon", "dri"] },
  fis: { nome: "Físico", at: ["vel", "for", "res"] },
  tat: { nome: "Tática", at: ["com", "pos", "equ", "agr", "inf", "exc", "mov", "dec"] },
};
export const AREA_DO_ATRIBUTO = ATRIBUTOS.map(a => Object.keys(AREAS).find(k => AREAS[k].at.includes(a.k)) || "tat");
const multDaQualidade = q => CONFIG_TREINO.treinador[0] + CONFIG_TREINO.treinador[1] * Math.min(50, Math.max(0, q)) / 50;
// Multiplicador de cada área para um clube. treinadores: [{ area, skills }] (só os contratados); null = sem o sistema de treinadores (tudo 100%).
// jogadores: quantos do elenco têm mais de 21 anos. O excesso só reduz o que os treinadores acrescentam: nenhuma área fica abaixo da base (área sem treinador).
export function qualidadeDoTreino(treinadores, jogadores, semDono = false) {
  const C = CONFIG_TREINO, areas = {};
  if (!treinadores) { for (const k in AREAS) areas[k] = 1; return areas; }
  if (semDono) { for (const k in AREAS) areas[k] = multDaQualidade(C.qualidadeSemDono); return areas; }
  const lista = treinadores.slice(0, C.maximoDeTreinadores), capacidade = lista.length * C.jogadoresPorTreinador;
  const excesso = capacidade && jogadores > capacidade ? 1 - C.perdaPorExcesso * Math.min(1, (jogadores - capacidade) / capacidade) : 1;
  for (const k in AREAS) {
    const q = C.coletivas.includes(k) ? lista.reduce((s, t) => s + (t.skills[k] || 0), 0) / C.divisorDaSoma
      // o melhor treinador designado da área, mais 60% da skill de cada treinador geral (sempre soma); teto 50
      : Math.min(50, lista.reduce((m, t) => Math.max(m, t.area === k ? (t.skills[k] || 0) : 0), 0) + lista.reduce((s, t) => s + (t.area === "geral" ? C.parteDoGeral * (t.skills[k] || 0) : 0), 0));
    areas[k] = C.treinador[0] + (multDaQualidade(q) - C.treinador[0]) * excesso;
  }
  return areas;
}
// nível do centro de treinamento que vale para o treino: o do clube, ou o da divisão quando ele não tem dirigente
export const ctDoClube = c => !c ? 0 : c.dono ? (c.ct_nivel || 0) : (CONFIG_TREINO.ctSemDono[c.divisao] || 0);
export const multDoAtributo = (areas, i) => areas ? (areas[AREA_DO_ATRIBUTO[i]] || 1) : 1;
// ritmo por idade: cheio até os 23, caindo até parar depois dos 30
export const ritmoDaIdade = idade => idade <= 23 ? 1 : idade <= 25 ? 0.85 : idade <= 27 ? 0.7 : idade <= 30 ? 0.5 : 0;

// Focos principais: os atributos de cada função.
export const FOCOS = {
  goleiro: { nome: "Goleiro", at: ["ref", "um", "enc", "com", "pos"] },
  zagueiro: { nome: "Zagueiro", at: ["des", "mar", "cab", "pos", "com"] },
  lateral: { nome: "Lateral e ala", at: ["des", "mar", "pos", "com", "cru"] },
  volante: { nome: "Volante", at: ["pas", "mar", "des", "pos", "cri"] },
  meia: { nome: "Meia", at: ["pas", "cri", "pos", "dom", "lon"] },
  ponta: { nome: "Ponta", at: ["fin", "cru", "dri", "pos", "dom"] },
  atacante: { nome: "Atacante", at: ["fin", "cab", "dri", "pos", "dom"] },
  fisico: { nome: "Físico", at: ["vel", "for", "res"] },
};
const FOCO_DA_LINHA = { gol: "goleiro", defesa: "zagueiro", ala: "lateral", volante: "volante", meio: "meia", meia: "meia", ataque: "atacante" };
export function focoDaPosicao(pos) {
  const p = POSICOES[pos]; if (!p) return "meia";
  if (p.linha === "defesa" && p.lado !== "C") return "lateral";
  if (p.lado !== "C" && (p.linha === "meio" || p.linha === "meia" || p.linha === "ataque")) return "ponta";
  return FOCO_DA_LINHA[p.linha] || "meia";
}
// atributos que o jogador pode treinar: os de goleiro só para goleiro
export const treinavel = (pos, i) => ATRIBUTOS[i].grupo !== "gol" || pos === "GK";
// Foco automático: a função da posição e, como complemento, os 3 atributos que mais pesam na posição e não estão no foco principal.
// Com o at do jogador, lê os pesos do vetor dele: quem tem 25 recebe os atributos novos que mais pesam.
export function focoAutomatico(pos, at = null) {
  const p = focoDaPosicao(pos), doFoco = new Set(FOCOS[p].at), papel = (POSICOES[pos] || {}).papel, pesos = (at ? pesosDe(at, papel) : PESOS[papel]) || {};
  const c = Object.keys(pesos).filter(k => !doFoco.has(k) && treinavel(pos, IDX[k])).sort((a, b) => pesos[b] - pesos[a]).slice(0, 3).map(k => IDX[k]);
  for (const k of ["vel", "for", "res", "equ"]) if (c.length < 3 && !doFoco.has(k) && !c.includes(IDX[k])) c.push(IDX[k]);
  return { p, c };
}
// Foco em uso: o salvo pelo dirigente, se for válido; senão, o automático.
export function focoDoJogador(j) {
  const t = j.treino, auto = focoAutomatico(j.pos, j.at), m = !!(t && t.m); // m: no teto, manter o perfil (não troca atributos)
  // goleiro só treina o foco de goleiro ou o físico; jogador de linha não treina o foco de goleiro
  if (!t || !FOCOS[t.p] || ((t.p === "goleiro") !== (j.pos === "GK") && t.p !== "fisico")) return m ? { ...auto, m } : auto;
  const c = Array.isArray(t.c) ? [...new Set(t.c.map(Number))].filter(i => i >= 0 && i < j.at.length && treinavel(j.pos, i)).slice(0, 3) : [];
  return { p: t.p, c: c.length ? c : auto.c, ...(m ? { m } : {}) };
}

// Posição nova: o dirigente manda o jogador aprender UMA posição além das que ele já tem. Enquanto aprende, o treino de atributos rende 20% menos.
// O custo por degrau (improvisado → competente → natural) depende da distância até uma posição em que ele já é natural: vizinha 900,
// vizinha de vizinha 1800, o resto 2700. Até competente, cada sessão de treino dá pontos e jogar na posição acelera; de competente a natural,
// só jogando: cada jogo de 45 minutos ou mais na posição (liga ou liga de base) dá os pontos de "treinou e jogou", e o treino não rende nada
// nem custa os 20%. A idade freia. Goleiro não aprende posição de linha, nem o contrário.
export const CONFIG_POSICAO = { custoDoTreino: 0.2, porSessao: 100, vizinha: 900, proxima: 1800, distante: 2700, bonusPorJogar: 0.5 };
export const ritmoDaPosicao = idade => idade <= 23 ? 1 : idade <= 27 ? 0.7 : 0.4;
// posição que o jogador está aprendendo agora (nula quando não há, ou quando ele já virou natural nela)
export const posicaoEmEstudo = j => { const p = j.aprende && j.aprende.pos; return p && POSICOES[p] && p !== "GK" && j.pos !== "GK" && (j.fam || {})[p] !== "N" ? p : null; };
export function distanciaDaPosicao(j, pos) {
  const naturais = Object.keys(j.fam || {}).filter(p => j.fam[p] === "N"), perto = (de, p) => (VIZINHAS[de] || []).includes(p);
  return naturais.some(p => perto(p, pos)) ? "vizinha" : naturais.some(p => (VIZINHAS[p] || []).some(v => perto(v, pos))) ? "proxima" : "distante";
}
export const custoDaPosicao = (j, pos) => CONFIG_POSICAO[distanciaDaPosicao(j, pos)];
// treino de atributos paga os 20% só enquanto a sessão ainda ensina a posição (até competente)
export const treinandoPosicao = j => { const p = posicaoEmEstudo(j); return !!p && (j.fam || {})[p] !== "C"; };
export const pontosDePosicao = (j, jogouNa = false) => Math.round(CONFIG_POSICAO.porSessao * ritmoDaPosicao(j.idade) * (jogouNa ? 1 + CONFIG_POSICAO.bonusPorJogar : 1));
// Uma sessão de estudo da posição. Devolve { fam, aprende } ou null (não está aprendendo nada).
// soBonus: só a parte de "jogou na posição", sem a sessão (jogo da liga de base).
// subiu: { para: "C" ou "N", em: data } do último degrau conquistado, para o mural do clube avisar por AVISO_DE_DEGRAU_DIAS.
export function aprenderPosicao(j, { jogouNa = false, soBonus = false, em = new Date().toISOString() } = {}) {
  const pos = posicaoEmEstudo(j); if (!pos) return null;
  const custo = custoDaPosicao(j, pos), fam = { ...j.fam }; let pts = (+j.aprende.pts || 0) + (fam[pos] === "C" ? (jogouNa || soBonus ? pontosDePosicao(j, true) : 0) // de competente a natural, só jogando
    : soBonus ? pontosDePosicao(j, true) - pontosDePosicao(j) : pontosDePosicao(j, jogouNa));
  while (pts >= custo && fam[pos] !== "N") { pts -= custo; fam[pos] = fam[pos] === "C" ? "N" : "C"; }
  if (fam[pos] === "N") pts = 0;
  const subiu = fam[pos] !== (j.fam || {})[pos] ? { para: fam[pos], em } : j.aprende.subiu;
  return { fam, aprende: { pos, pts, ...(subiu ? { subiu } : {}) } };
}
export const AVISO_DE_DEGRAU_DIAS = 3;
// degrau de posição conquistado há pouco: { pos, para } ou null
export const degrauRecente = (j, agora = Date.now()) => { const s = j.aprende && j.aprende.subiu; return s && agora - Date.parse(s.em) < AVISO_DE_DEGRAU_DIAS * 864e5 ? { pos: j.aprende.pos, para: s.para } : null; };
// competente: sessões de treino que faltam para virar competente (0 se já é; sem jogar na posição); jogos: jogos de 45 minutos na posição, depois disso, para virar natural
export function prazoDaPosicao(j, pos, pts = 0) {
  const custo = custoDaPosicao(j, pos), jaC = (j.fam || {})[pos] === "C", porJogo = pontosDePosicao(j, true);
  return { competente: jaC ? 0 : Math.max(1, Math.ceil((custo - pts) / pontosDePosicao(j))), jogos: Math.max(1, Math.ceil((custo - (jaC ? pts : 0)) / porJogo)) };
}

// Teto que cede: um em cada três jogadores passa 1 ponto do teto do talento, e um em cada dezoito passa 2 (CONFIG_TREINO.folga).
// A sorte é do jogador e não muda: sai do número dele misturado com o talento, que só o servidor conhece.
export function folgaDoTeto(id, tal) {
  if (tal == null || id == null) return 0;
  const r = criarRng((+String(id).replace(/\D/g, "") || 0) * 101 + tal).n(), F = CONFIG_TREINO.folga;
  return r < F[1] ? 2 : r < F[0] ? 1 : 0;
}
export const tetoDaNota = tal => CONFIG_TREINO.teto[0] + CONFIG_TREINO.teto[1] * (tal == null ? 50 : tal);
// Chegou ao limite: ainda treinaria pela idade, mas a nota já bateu o teto (com a folga dele). Só o servidor sabe (precisa do talento).
export const chegouAoTeto = (j, tal) => tal != null && ritmoDaIdade(j.idade) > 0 && notaDeTeto(j) >= tetoDaNota(tal) + folgaDoTeto(j.id, tal);

// A marca "no limite" de quem não treinou na rodada (passou dos 30 ou mantém o perfil): a nota está colada no teto. Vale em qualquer idade;
// o físico que cai depois dos 30 pode tirar o jogador do teto, e a marca apaga (Orides, 25/12).
export const noLimite = (j, tal) => tal != null && notaDeTeto(j) >= tetoDaNota(tal) + folgaDoTeto(j.id, tal) - CONFIG_TREINO.margemDoLimite;

// Fração de sessão que vale cada rodada: o grupo com menos rodadas treina mais por rodada e soma o mesmo na temporada (1 sem rodadas)
export const fatorDaTemporada = rodadas => rodadas > 0 ? CONFIG_TREINO.rodadasDeReferencia / rodadas : 1;
// Multiplicador do caminho: proporcional ao tamanho do caminho do jogador. teto: o teto da nota.
export function fatorDoCaminho(j, teto) {
  const C = CONFIG_TREINO;
  return Math.max(C.caminho.minimo, teto - C.caminho.partida) / C.caminho.divisor;
}
// Pontos de uma sessão para o jogador, antes de dividir pelos focos. tal: talento (só o servidor sabe); teto: estimativa do teto, para as telas
// (meio da faixa do olheiro). Sem nenhum dos dois, a conta usa o teto típico e serve só de referência.
export function pontosDaSessao(j, { ct = 0, jogou = false, tal = null, teto = null } = {}) {
  const C = CONFIG_TREINO, equ = (j.at[IDX.equ] - ATR_MIN) / (ATR_MAX - ATR_MIN);
  return C.pontosPorSessao * ritmoDaIdade(j.idade) * (C.ct[0] + C.ct[1] * (ct || 0)) * (C.equipe[0] + (C.equipe[1] - C.equipe[0]) * equ) * (jogou ? 1 + C.bonusPorJogar : 1)
    * (treinandoPosicao(j) ? 1 - CONFIG_POSICAO.custoDoTreino : 1)
    * fatorDoCaminho(j, teto != null ? teto : tal != null ? tetoDaNota(tal) : C.caminho.tetoTipico);
}
// Quanto de cada sessão vai para cada atributo: { índice: fração }. Atributo cheio (50) passa a vez aos outros do foco; com o foco todo cheio,
// os pontos vão para os demais atributos que pesam na posição, na proporção do peso.
export function partilha(j) {
  const f = focoDoJogador(j), C = CONFIG_TREINO, principal = FOCOS[f.p].at.map(k => IDX[k]), comp = f.c.filter(i => !principal.includes(i));
  const bruta = {}, pp = comp.length ? C.partePrincipal : 1;
  principal.forEach(i => { bruta[i] = pp / principal.length; });
  comp.forEach(i => { bruta[i] = (1 - pp) / comp.length; });
  const vivos = Object.entries(bruta).filter(([i]) => j.at[i] < ATR_MAX);
  if (vivos.length === Object.keys(bruta).length) return bruta;
  const partes = {}, soma = vivos.reduce((t, [, v]) => t + v, 0);
  if (soma > 0) { vivos.forEach(([i, v]) => { partes[i] = v / soma; }); return partes; }
  const pesos = pesosDe(j.at, (POSICOES[j.pos] || {}).papel) || {}, resto = Object.keys(pesos).filter(k => j.at[IDX[k]] < ATR_MAX && treinavel(j.pos, IDX[k]));
  const total = resto.reduce((t, k) => t + pesos[k], 0);
  resto.forEach(k => { partes[IDX[k]] = pesos[k] / total; });
  return partes;
}

// Uma sessão de treino. j: { idade, pos, at, treino, pts }. tal: talento oculto (só o servidor sabe).
// areas: multiplicadores de qualidadeDoTreino (sem eles, tudo 100%).
// Devolve { at, pts, subiu: [índices], desceu: [índices], noTeto } quando algo mudou, ou null (velho demais).
// fator: fração de uma sessão (a liga de base dá um bônus de 20% de sessão a quem jogou).
// No teto (com a folga dele) o treino não para: o foco sobe e outro atributo que pesa na posição desce para pagar (rebalanço, dono 08/11).
export function treinar(j, { tal = null, ct = 0, jogou = false, areas = null, fator = 1 } = {}) {
  const total = pontosDaSessao(j, { ct, jogou, tal }) * fator, noTeto = chegouAoTeto(j, tal);
  if (total <= 0 || (tal == null && notaDeTeto(j) >= tetoDaNota(tal)) || (noTeto && focoDoJogador(j).m)) return null; // no teto com "manter o perfil": não treina
  const at = j.at.slice(), pts = at.map((_, i) => (j.pts && j.pts[i]) || 0), subiu = [], C = CONFIG_TREINO;
  for (const [i, parte] of Object.entries(partilha(j))) {
    if (at[i] >= ATR_MAX) continue;
    pts[i] += Math.round(total * parte * multDoAtributo(areas, i));
    while (pts[i] >= C.pontosPorNivel && at[i] < ATR_MAX) { pts[i] -= C.pontosPorNivel; at[i]++; subiu.push(+i); }
    if (at[i] >= ATR_MAX) pts[i] = 0;
  }
  const lim = tetoDaNota(tal) + folgaDoTeto(j.id, tal);
  // no teto: o foco sobe e outro paga (quem já passou um pouco não é puxado para baixo). Chegando agora: a sessão que cruza o limite
  // paga o excesso, senão todo o foco subia junto e o jogador ficava acima do teto para sempre (Orides, 14/12)
  const limite = noTeto ? Math.max(lim, notaDeTeto(j)) : lim;
  let desceu = [];
  if (tal != null && (noTeto ? subiu.length : notaDeTeto({ ...j, at }) > lim)) {
    desceu = rebalancear(j, at, pts, noTeto ? subiu.length : 0, limite);
    // ninguém para pagar (o foco já está no máximo e o treino passou a subir tudo o que pesa): a sessão não rende, ele parou no teto
    if (notaDeTeto({ ...j, at }) > limite + 1e-9) return { at: j.at.slice(), pts: j.at.map((_, i) => (j.pts && j.pts[i]) || 0), subiu: [], desceu: [], noTeto: true };
  }
  // a marca do limite (o "sim" do LIM) fica acesa enquanto a nota estiver colada no teto: o rebalanço pode deixar a nota um pouco abaixo,
  // e a marca piscava de uma rodada para a outra (14/12)
  return { at, pts, subiu, desceu, noTeto: noTeto || (tal != null && notaDeTeto({ ...j, at }) >= lim - CONFIG_TREINO.margemDoLimite) };
}
// Paga o que o foco subiu no teto: cada nível ganho custa um nível de outro atributo que pesa na posição (fora do foco), e desce mais se a
// nota ainda passar do limite. Desce o de maior peso × valor, então a perda se espalha em vez de esvaziar sempre o mesmo.
// Atributo que não pesa na posição não paga (senão o teto viraria troca de nada por algo).
export function rebalancear(j, at, pts, niveis, limite) {
  const foco = new Set(Object.keys(partilha(j)).map(Number)), pesos = pesosDe(at, (POSICOES[j.pos] || {}).papel) || {};
  const pagam = Object.keys(pesos).map(k => [IDX[k], pesos[k]]).filter(([i, w]) => w > 0 && !foco.has(i));
  const desceu = [];
  for (let n = 0, devido = niveis; n < 40 && (devido > 0 || notaDeTeto({ ...j, at }) > limite); n++, devido--) {
    const vivos = pagam.filter(([i]) => at[i] > ATR_MIN);
    if (!vivos.length) break;
    const [i] = vivos.reduce((m, x) => x[1] * at[x[0]] > m[1] * at[m[0]] ? x : m);
    at[i]--; pts[i] = 0; desceu.push(i);
  }
  return desceu;
}
