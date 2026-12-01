// Tática de bot: vale para clubes sem dono e para dirigentes há 21 dias sem acessar.
// O bot joga certo, mas sem ler o adversário: escolhe a formação que melhor aproveita o elenco e instruções neutras.
import { IDX, notaNaPosicao, notaComPe } from "./modelo.js";
import { fatorDeMomento } from "./saude.js";
// nota na posição já com o pé, a forma, a moral e a experiência do jogador: é com ela que o bot (e o botão de escalar os melhores) escolhe
const notaDoMomento = (j, pos) => notaComPe(j, pos) * fatorDeMomento(j);
import { FORMACOES, escalar, TAMANHO_DO_BANCO } from "./escalacao.js";
import { avaliarZonas, setorDaPosicao } from "./motor.js";
import { papeisDaPosicao, notaNoPapel, PAPEL_PADRAO } from "./papeis.js";

export const FORMACOES_BOT = ["4-4-2", "4-3-3 com pontas", "4-2-3-1", "3-5-2 com alas", "4-5-1", "4-1-4-1", "4-4-1-1", "4-3-2-1 (árvore de Natal)", "5-4-1", "5-3-2", "4-4-2 losango"]; // todas menos o 4-3-3 do Dugout
// Jeito de jogar do bot conforme o perfil do clube. É o que o dirigente pode ler no adversário para escolher a resposta.
export const ESTILO_DO_PERFIL = {
  equilibrado: { nome: "sem estilo marcado", instrucoes: {} },
  tecnico: { nome: "passe curto e posse de bola", instrucoes: { passe: "curto" } },
  fisico: { nome: "pressão alta", instrucoes: { pressao: 2 } },
  veloz: { nome: "contra-ataque", instrucoes: { contraAtaque: true } },
  tatico: { nome: "linha de impedimento", instrucoes: { impedimento: true } },
};
const FAVORITO = 2; // diferença de nota média a partir da qual o bot se considera favorito ou azarão
const A = IDX;

// Papéis do bot: em cada vaga com papéis, o que o jogador faz melhor, se render ao menos GANHO_DO_PAPEL a mais que o padrão (senão fica no padrão,
// gravado como null). Nunca dois Apoiadores nos laterais com menos de dois volantes: as duas costas ficam abertas; o de menor ganho volta ao padrão.
const GANHO_DO_PAPEL = 2;
export function papeisDoBot(escalacao) {
  const esc = escalacao.map(x => {
    const lista = papeisDaPosicao(x.pos);
    if (!lista.length) return { ...x, papel: null };
    const padrao = notaNoPapel(x.j, x.pos, PAPEL_PADRAO[x.pos]);
    const melhor = lista.reduce((m, p) => { const n = notaNoPapel(x.j, x.pos, p); return n > m.n ? { p, n } : m; }, { p: PAPEL_PADRAO[x.pos], n: padrao });
    return { ...x, papel: melhor.p !== PAPEL_PADRAO[x.pos] && melhor.n >= padrao + GANHO_DO_PAPEL ? melhor.p : null, ganho: melhor.n - padrao };
  });
  const apoiadores = esc.filter(x => x.papel === "apoiador" && POSICOES_LATERAL.includes(x.pos)).sort((a, b) => a.ganho - b.ganho);
  if (apoiadores.length >= 2 && esc.filter(x => x.pos === "DMC").length < 2) apoiadores[0].papel = null;
  return esc.map(({ ganho, ...x }) => x);
}
const POSICOES_LATERAL = ["DR", "DL"];
// Função automática (dono, 27/11): o jogador do dirigente sem papel escolhido joga no que ele faz melhor naquela posição. Parte do papel em
// que jogou a última partida (papelJogado; sem ele, o padrão) e só troca se outro render GANHO_DO_PAPEL a mais: trocar de papel custa
// entrosamento (164), e uma diferença de décimos não deve virar troca. Devolve null quando fica no padrão.
// ponytail: não aplica a trava de dois Apoiadores do bot; se aparecer muito, levar papeisDoBot para cá
export function papelAutomatico(j, pos) {
  const lista = papeisDaPosicao(pos);
  if (!j || !lista.length) return null;
  const base = lista.includes(j.papelJogado) ? j.papelJogado : PAPEL_PADRAO[pos], nBase = notaNoPapel(j, pos, base);
  const melhor = lista.reduce((m, p) => { const n = notaNoPapel(j, pos, p); return n > m.n ? { p, n } : m; }, { p: base, n: nBase });
  const papel = melhor.n >= nBase + GANHO_DO_PAPEL ? melhor.p : base;
  return papel === PAPEL_PADRAO[pos] ? null : papel;
}
// melhor papel do jogador numa posição (para mostrar ao lado da nota): { papel, nota } ou null se a posição não tem papéis
export function melhorPapel(j, pos) {
  const lista = papeisDaPosicao(pos);
  return lista.length ? lista.reduce((m, p) => { const n = notaNoPapel(j, pos, p); return !m || n > m.nota ? { papel: p, nota: n } : m; }, null) : null;
}

const mediaNotas = escalacao => escalacao.reduce((s, x) => s + notaDoMomento(x.j, x.pos), 0) / escalacao.length;
const melhores = (lista, nota, n) => lista.slice().sort((a, b) => nota(b) - nota(a)).slice(0, n).map(x => x.j.id);

// elenco: jogadores disponíveis (sem lesionados e suspensos). forcaAdversario: nota média do onze do adversário, se conhecida.
// chuva: 0, 1 ou 2 (previsão do jogo). Com chuva forte, o bot de passe curto joga com passe misto.
export function taticaBot(elenco, { mandante = false, forcaAdversario = null, perfil = null, chuva = 0 } = {}) {
  let estilo = (ESTILO_DO_PERFIL[perfil] || ESTILO_DO_PERFIL.equilibrado).instrucoes;
  if (chuva >= 2 && estilo.passe === "curto") estilo = {};
  // formação: a que dá a maior nota somada ao melhor onze disponível
  let melhor = null;
  for (const nome of FORMACOES_BOT) {
    const escalacao = escalar(elenco, FORMACOES[nome]);
    if (escalacao.length < 11) continue;
    const forca = mediaNotas(escalacao);
    if (!melhor || forca > melhor.forca) melhor = { formacao: nome, escalacao, forca };
  }
  if (!melhor) { const escalacao = escalar(elenco, FORMACOES["4-4-2"]); melhor = { formacao: "4-4-2", escalacao, forca: escalacao.length ? mediaNotas(escalacao) : 0 }; }
  const { formacao, escalacao, forca } = melhor;

  // banco: um goleiro, os melhores reservas de cada setor (um para cada 4 titulares do setor, arredondando para cima)
  // e os melhores que sobraram, até completar o banco
  const fora = elenco.filter(j => !escalacao.some(x => x.j === j)).sort((a, b) => notaDoMomento(b, b.pos) - notaDoMomento(a, a.pos));
  const linhaFora = fora.filter(j => j.pos !== "GK");
  const porSetor = ["D", "M", "A"].flatMap(s => {
    const titulares = escalacao.filter(x => x.pos !== "GK" && setorDaPosicao(x.pos) === s).length;
    return linhaFora.filter(j => setorDaPosicao(j.pos) === s).slice(0, Math.ceil(titulares / 4));
  });
  const banco = [...fora.filter(j => j.pos === "GK").slice(0, 1), ...porSetor, ...linhaFora.filter(j => !porSetor.includes(j)).slice(0, TAMANHO_DO_BANCO - 1 - porSetor.length)];

  // mentalidade: normal; um nível acima se é favorito, um abaixo se é azarão (o mando já pesa no motor)
  const dif = forcaAdversario == null ? 0 : forca - forcaAdversario;
  const mentalidade = dif <= -FAVORITO ? -1 : dif >= FAVORITO ? 1 : 0;

  // lado: o próprio corredor mais forte, se houver um claramente melhor
  const { atk } = avaliarZonas(escalacao);
  const lado = atk.AE > atk.AD * 1.25 ? "E" : atk.AD > atk.AE * 1.25 ? "D" : "misto";

  const linha = escalacao.filter(x => x.pos !== "GK");
  // até três trocas, aos 60, 70 e 80: saem os de menor Resistência que tenham reserva à altura para a posição.
  // "À altura" compara a qualidade sem forma e moral: o reserva que não joga perde moral e, pela nota do momento, nunca entraria.
  // Primeiro as de reserva com 85% da nota (entram sempre); depois, com 75%, só se o titular estiver cansado
  // (energia < 55 rende ~0,82 no motor e cai até ~0,7).
  const livres = banco.filter(j => j.pos !== "GK"), substituicoes = [];
  const porResistencia = linha.slice().sort((a, b) => a.j.at[A.res] - b.j.at[A.res]);
  for (const [minimo, cond] of [[0.85, "sempre"], [0.75, "cansado"]]) for (const x of porResistencia) {
    if (substituicoes.length === 3 || !livres.length) break;
    if (substituicoes.some(s => s.sai === x.j.id)) continue;
    livres.sort((a, b) => notaComPe(b, x.pos) - notaComPe(a, x.pos));
    if (notaComPe(livres[0], x.pos) < minimo * notaComPe(x.j, x.pos)) continue; // sem reserva à altura para a posição
    substituicoes.push({ min: 60 + 10 * substituicoes.length, sai: x.j.id, entra: livres.shift().id, cond });
  }

  const porInfluencia = melhores(escalacao, x => x.j.at[A.inf], 2);
  const meias = linha.filter(x => ["MC", "AMC", "DMC", "AMR", "AML", "MR", "ML"].includes(x.pos));
  const atacantes = linha.filter(x => ["SC", "FC"].includes(x.pos));
  const instrucoes = {
    mentalidade, agressividade: 0, pressao: 0, passe: "misto", lado, contraAtaque: false, impedimento: false, ...estilo,
    capitao: porInfluencia[0], vice: porInfluencia[1],
    armador: melhores(meias.length ? meias : linha, x => x.j.at[A.cri], 1)[0],
    alvo: melhores(atacantes.length ? atacantes : linha, x => x.j.at[A.cab] + x.j.at[A.for], 1)[0],
    cobradores: {
      escanteio: melhores(linha, x => x.j.at[A.cru], 3),
      falta: melhores(linha, x => x.j.at[A.lon] * 0.6 + x.j.at[A.cri] * 0.4, 3),
      faltaArea: melhores(linha, x => x.j.at[A.cru], 3),
      penalti: melhores(linha, x => x.j.at[A.fin], 5),
    },
    substituicoes,
    ordens: [
      { min: 0, cond: "umAMenos", muda: { mentalidade: Math.max(-2, mentalidade - 1) } }, // com 10, recuar uma casa: mesmos pontos (sim_mental, com posseNumerica 2), menos gols sofridos
      { min: 70, cond: "perdendo", muda: { mentalidade: Math.min(2, mentalidade + 1) } },
      { min: 80, cond: "ganhando", muda: { mentalidade: Math.max(-2, mentalidade - 1), cera: true } }, // a cera só vale enquanto estiver ganhando
    ],
  };
  return { formacao, escalacao: papeisDoBot(escalacao), banco, instrucoes, forca };
}
