// Economia: salários, cláusula e contratos. Valores em milhares por temporada.
import { melhorPosicao } from "./modelo.js";

export const MULTIPLO_DA_CLAUSULA = 5;   // cláusula de saída = 5 vezes o salário da temporada
export const MAXIMO_INDIVIDUAL = 0.15;   // um jogador ganha no máximo 15% do teto de folha
export const PESO_DO_FORMADO = 0.85;    // jogador formado no clube conta 85% do salário no teto (87_formado_no_teto.sql); o salário pago é cheio
export const MAXIMO_DE_TEMPORADAS = 3;

// O mínimo que o jogador aceita: cresce 14% a cada ponto de nota, com a nota 41 no mesmo valor da curva antiga de 12% (reinício,
// docs/superpowers/specs/2026-10-24-calibragem-do-reinicio.md); jovem pede 20% menos e veterano 10% menos.
// Nota 25 → 190 mil; 30 → 360 mil; 35 → 700 mil; 38 → 1,03 mi; 41 → 1,535 mi; 43 → 1,99 mi.
export const SALARIO_DA_NOTA_41 = 250 * Math.pow(1.12, 16), CURVA_DO_SALARIO = 1.14;
export function salarioDeMercado(j) {
  const nota = melhorPosicao(j).nota, idade = j.idade <= 21 ? 0.8 : j.idade >= 31 ? 0.9 : 1;
  return Math.max(50, Math.round(SALARIO_DA_NOTA_41 * Math.pow(CURVA_DO_SALARIO, nota - 41) * idade / 5) * 5);
}
export const clausula = salario => salario * MULTIPLO_DA_CLAUSULA;
// Valor de hoje do jogador: o maior entre o salário do contrato, o salário de mercado gravado e o de mercado pela nota atual.
// A multa rescisória e o salário mínimo de quem compra pela multa partem dele (66_multa_e_bots.sql).
export const valorDeHoje = j => Math.max(j.salario || 0, j.salario_mercado || j.mercado || 0, j.at ? salarioDeMercado(j) : 0);
export const multaDe = j => clausula(valorDeHoje(j));
// Contrato mais longo pede mais: 2 temporadas, salário de mercado + 10%; 3 temporadas, + 20% (52_pacote_da_economia.sql).
export const ADICIONAL_POR_TEMPORADA = 0.1;
export const minimoPelaDuracao = (mercado, temporadas) => Math.round((mercado || 0) * (1 + ADICIONAL_POR_TEMPORADA * (Math.max(1, temporadas) - 1)));
// Luvas (68_economia.sql): na renovação, o clube paga de uma vez, fora da folha, para o jogador aceitar um salário menor que o pedido.
// Cada mil a menos por temporada custa 1,5 mil de luvas por temporada de contrato, e o salário fica em no mínimo 70% do pedido.
export const LUVAS = { fator: 1.5, piso: 0.7 };
export const salarioMinimoComLuvas = pede => Math.round(pede * LUVAS.piso);
export const luvasDaRenovacao = (pede, salario, temporadas) => Math.max(0, Math.ceil((pede - salario) * LUVAS.fator * Math.max(1, temporadas)));
// Manutenção por temporada (68_economia.sql): 20% do que foi gasto nas quatro estruturas e 4% do que foi gasto no estádio (era 10% e 2%)
export const MANUTENCAO = { estruturas: 0.2, estadio: 0.04 };
// Estádio: níveis 1 a 5 de 10 a 30 mil lugares; 6, 7 e 8 com 40, 50 e 60 mil (55_estadio_torcida_e_publico.sql)
export const NIVEL_MAXIMO_DO_ESTADIO = 8;
export const lugaresDoEstadio = nivel => { const n = Math.max(1, nivel || 1); return n <= 5 ? 5000 + 5000 * n : [40000, 50000, 60000][Math.min(8, n) - 6]; };
// Refletores (a partir do nível 4) e estacionamento (nível 0 a 3, a cada dois níveis do estádio): fixos, com bônus de público e manutenção (117_refletores_e_estacionamento.sql)
export const EXTRAS_DO_ESTADIO = { nivelDosRefletores: 4, publicoRefletores: 0.03, publicoPorEstacionamento: 0.02, manutRefletores: 60, manutPorEstacionamento: 40 };
export const temRefletores = nivel => (nivel || 1) >= EXTRAS_DO_ESTADIO.nivelDosRefletores;
export const estacionamentoDoEstadio = nivel => Math.floor((Math.min(8, Math.max(1, nivel || 1)) - 1) / 2);
export const bonusDoEstadio = nivel => 1 + (temRefletores(nivel) ? EXTRAS_DO_ESTADIO.publicoRefletores : 0) + EXTRAS_DO_ESTADIO.publicoPorEstacionamento * estacionamentoDoEstadio(nivel);
// Comida e bebida em dia de jogo (118_comida_no_estadio.sql): R$ 4 + 0,50 por nível, vezes 0,8 a 1,2 pelo humor; todo o público, sem taxa do fundo; bares custam 20 mil por nível na manutenção
export const COMIDA = { base: 4, porNivel: 0.5, manutPorNivel: 20 };
const nivelDoEstadio = nivel => Math.min(8, Math.max(1, nivel || 1));
export const comidaPorTorcedor = (nivel, humor = 8) => Math.round((COMIDA.base + COMIDA.porNivel * nivelDoEstadio(nivel)) * (0.8 + 0.4 * Math.min(16, Math.max(0, humor ?? 8)) / 16) * 100) / 100;
// Operação do jogo (122): segurança, staff e limpeza, R$ 0,10 × nível² por torcedor; o mandante paga, na copa meio a meio
export const OPERACAO = { porNivel2: 0.10 };
export const custoDeOperacao = nivel => Math.round(OPERACAO.porNivel2 * nivelDoEstadio(nivel) ** 2 * 100) / 100;
export const manutencaoExtraDoEstadio = nivel => (temRefletores(nivel) ? EXTRAS_DO_ESTADIO.manutRefletores : 0) + EXTRAS_DO_ESTADIO.manutPorEstacionamento * estacionamentoDoEstadio(nivel) + COMIDA.manutPorNivel * nivelDoEstadio(nivel);
// Prestígio (clubes.torcida_fator): multiplica a torcida-base da divisão; a torcida oscila entre 80% e 140% do resultado
export const PRESTIGIO_MAXIMO = 2.15;
// Teto de folha por divisão (em milhares por temporada), para quem não lê a tabela de divisões
export const TETO_DE_FOLHA = { 1: 19000, 2: 15000 };

// Contrato inicial de um jogador gerado: salário de mercado, duração sorteada de 1 a 3 temporadas (contando a atual)
// e proteção contra a cláusula até o fim da primeira temporada.
export function contratoInicial(rng, j, temporada) {
  const mercado = salarioDeMercado(j);
  return { salario: mercado, mercado, contrato_ate: temporada + rng.int(0, 2), protegido_ate: temporada };
}

// Regras do fim de temporada e do clube no vermelho (as mesmas do 18_fim_de_temporada.sql).
export const PREMIO_MINIMO = { 1: 2000, 2: 1200 };         // prêmio do lanterna: é o que dá para antecipar (o mesmo de PREMIOS em virada.js)
// Imposto em faixas (122_imposto_em_faixas_e_operacao.sql): isento até 1/4 do teto; 20% até 1/2; 35% até o teto; 50% acima
// Ingresso do jogo em casa (184_torcida_e_ingresso.sql): o da divisão × raiz de procura ÷ lugares, entre 70% e 160%, × o ajuste do dono (−20% a +20%).
// Acima do automático o público cai na mesma proporção (÷ (1 + ajuste)), abaixo sobe; o mesmo cálculo de procura_do_jogo e fator_do_ingresso.
export const AJUSTES_DO_INGRESSO = [-0.2, -0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.2];
export const fatorDoIngresso = (procura, lugares, ajuste = 0) => Math.min(1.6, Math.max(0.7, Math.sqrt(Math.max(0, procura) / Math.max(1, lugares)))) * (1 + (ajuste || 0));
export const FAIXAS_DO_IMPOSTO = [[0.25, 0.2], [0.5, 0.35], [1, 0.5]];
export const impostoDoLucro = (lucro, teto) => Math.round(FAIXAS_DO_IMPOSTO.reduce((t, [de, taxa], i) => {
  const ate = FAIXAS_DO_IMPOSTO[i + 1] ? FAIXAS_DO_IMPOSTO[i + 1][0] * teto : Infinity;
  return t + taxa * Math.max(0, Math.min(lucro, ate) - de * teto); }, 0));
export const LIMITE_DA_DIVIDA = 0.10; // abaixo de 10% do teto no negativo...
export const RODADAS_DE_PRAZO = 3;    // ...3 rodadas para agir
export const valorNoBanco = salario => 3 * (salario || 0);          // clube no vermelho: o agente paga 3 vezes o salário de mercado
export const VENDAS_PELO_AGENTE = 6;                                // por temporada, fora do vermelho (150)
// O agente paga com o fundo da liga (150). cotacao (0 a 1) diz quanto do preço cheio dá para pagar: de 1 vez o salário de mercado
// (fundo vazio) a 2,5 vezes (fundo com 2 mi por dirigente); para clube no vermelho, de 1 a 3 vezes.
// vendidas: vendas pelo agente já feitas na temporada; o extra cai na 3ª e na 5ª (109_agente_decrescente.sql). O vermelho não muda.
export const AGENTE_POR_VENDA = [1.5, 1.5, 1, 1, 0.5];
export const extraDoAgente = (vendidas = 0, vermelho = false) => vermelho ? 2 : AGENTE_POR_VENDA[Math.min(vendidas, AGENTE_POR_VENDA.length - 1)];
export const valorNoAgente = (mercado, vermelho = false, cotacao = 1, vendidas = 0) => Math.round((mercado || 0) * (1 + extraDoAgente(vendidas, vermelho) * Math.max(0, Math.min(1, cotacao == null ? 1 : cotacao))));
// Venda negociada: o valor fica entre 60% e 150% da multa rescisória (3 a 7,5 vezes o salário), como no 22_travas_da_negociacao.sql.
export const faixaDaNegociacao = salario => ({ minimo: 3 * (salario || 0), maximo: Math.round(7.5 * (salario || 0)) });
// 440 → "440 mil"; 1370 → "1,37 mi"
export const dinheiro = mil => mil == null ? "—" : Math.abs(mil) >= 1000 ? (mil / 1000).toFixed(2).replace(".", ",") + " mi" : mil + " mil"; // espaço que não quebra: "7,97 mi" nunca se parte em duas linhas
