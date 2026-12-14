// Caixa de entrada (como a do Dugout) e quadro de Novidades do administrador, na Central do jogo.html (194_caixa_de_entrada.sql).
// As mensagens automáticas (base, transferência, proposta, finanças, treino) chegam com os dados crus; o texto é montado aqui.
// Ler e escrever abrem numa janela (<dialog>); a lista mostra as 8 mais novas e o resto em "Ver todas".
import * as B from "./banco.js";
import { ATRIBUTOS, POSICOES, notaBruta } from "./modelo.js";
import { dinheiro } from "./economia.js";
import { sg } from "./siglas.js";

const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const f1 = v => v.toFixed(1).replace(".", ",");
const nota = (at, pos) => at && POSICOES[pos] ? notaBruta(at, pos) : null; // registro antigo sem atributos ou posição desconhecida: sem nota
const data = d => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const dataHora = d => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const jog = (id, nome) => id ? `<a class="lk" href="jogador.html?id=${String(id).replace(/\D/g, "")}">${esc(nome)}</a>` : esc(nome);
const ICONE = { base: "🌱", transf: "🔁", proposta: "🤝", financas: "💰", treino: "🏋️", dirigente: "✉️" };
const DE = { dirigente: null, base: "Categorias de base", transf: "Departamento de futebol", proposta: "Departamento de futebol", financas: "Departamento financeiro", treino: "Comissão técnica" };
const NA_CENTRAL = 8;
const CHAVE_NOVIDADE = "mo_novidade_vista";

let estiloPosto = false;
function porEstilo() {
  if (estiloPosto) return; estiloPosto = true;
  const s = document.createElement("style");
  s.textContent = `
.cx-tab { width:100%; border-collapse:collapse; font-size:13.5px; }
.cx-tab th { text-align:left; font-weight:600; color:var(--mut); font-size:12px; padding:4px 6px; border-bottom:1px solid var(--line); }
.cx-tab td { text-align:left; padding:5px 6px; border-bottom:1px solid var(--line); cursor:pointer; vertical-align:top; }
.cx-tab tr:hover td { background:var(--hover); }
.cx-tab tr.cx-nova td { font-weight:700; }
.cx-tab .cx-ic { width:22px; text-align:center; }
.cx-tab .cx-dt { text-align:right; white-space:nowrap; color:var(--mut); width:1%; }
.cx-tab .cx-de { color:var(--mut); max-width:160px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cx-topo { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:6px; }
.cx-topo .cx-fim { margin-left:auto; display:flex; gap:6px; }
.cx-aba { background:none; border:1px solid var(--line); color:var(--tx); border-radius:6px; padding:3px 10px; cursor:pointer; font:inherit; font-size:13px; }
.cx-aba[aria-pressed="true"] { border-color:var(--ac); color:var(--ac); }
.cx-bt { background:var(--ac); color:var(--ac-tx, #000); border:0; border-radius:6px; padding:4px 12px; cursor:pointer; font:inherit; font-size:13px; font-weight:600; }
.cx-bt.sec { background:none; color:var(--tx); border:1px solid var(--line); }
.cx-bt:disabled { opacity:.5; cursor:default; }
.cx-janela { border:1px solid var(--line); border-radius:10px; background:var(--card); color:var(--tx); padding:0; width:min(620px, calc(100vw - 32px)); max-height:calc(100vh - 48px); }
.cx-janela::backdrop { background:rgba(0,0,0,.55); }
.cx-janela > div { padding:16px; display:flex; flex-direction:column; gap:10px; }
.cx-janela h3 { margin:0; font-size:18px; }
.cx-meta { color:var(--mut); font-size:12.5px; }
.cx-corpo { white-space:pre-wrap; line-height:1.45; overflow-wrap:anywhere; }
.cx-corpo table { border-collapse:collapse; width:100%; font-size:13.5px; white-space:normal; }
.cx-corpo td { padding:3px 6px; border-bottom:1px solid var(--line); }
.cx-corpo td.n { text-align:right; white-space:nowrap; }
.cx-corpo ul { margin:0; padding-left:18px; white-space:normal; }
.cx-acoes { display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; }
.cx-janela label { display:flex; flex-direction:column; gap:4px; font-size:13px; color:var(--mut); }
.cx-janela input, .cx-janela select, .cx-janela textarea { font:inherit; color:var(--tx); background:var(--campo); border:1px solid var(--line); border-radius:6px; padding:6px 8px; }
.cx-janela textarea { min-height:160px; resize:vertical; }
.cx-erro { color:var(--bad); font-size:13px; }
.cx-novo { font-size:11px; font-weight:700; color:var(--ac-tx, #000); background:var(--ac); border-radius:4px; padding:0 5px; margin-left:6px; }`;
  document.head.append(s);
}

// abre uma janela; devolve o <dialog> (fecha no Esc, no X e clicando fora)
function janela(html) {
  porEstilo();
  const d = document.createElement("dialog"); d.className = "cx-janela"; d.innerHTML = `<div>${html}</div>`;
  d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });
  d.addEventListener("close", () => d.remove());
  document.body.append(d); d.showModal(); return d;
}

// ---- texto das mensagens automáticas ----
const nomeClube = (cPor, id) => id && cPor[id] ? esc(cPor[id].nome) : id ? "outro clube" : "—";
export function corpoDe(m, ctx) {
  const d = m.dados || {}, itens = d.itens || [], { cPor } = ctx;
  if (m.tipo === "dirigente") return esc(m.corpo);
  if (m.tipo === "base") {
    const origem = d.origem === "virada" ? "subiram das categorias de base na virada da temporada" : d.origem === "peneira" ? "foram aprovados na peneira" : "chegaram das categorias de base";
    return `${itens.length === 1 ? "Este jovem" : `Estes ${itens.length} jovens`} ${itens.length === 1 ? origem.replace("subiram", "subiu").replace("foram aprovados", "foi aprovado").replace("chegaram", "chegou") : origem}:\n`
      + `<ul>${itens.map(j => `<li>${jog(j.id, j.nome)} (${esc(sg(j.pos || ""))}, ${j.idade} anos${nota(j.at, j.pos) != null ? `, nota ${f1(nota(j.at, j.pos))}` : ""})</li>`).join("")}</ul>`
      + `\nEles estão em Base › Juvenis. ${acao("base:juvenis", "Abrir os juvenis")}`;
  }
  if (m.tipo === "transf") {
    const valor = d.valor ? ` por ${dinheiro(d.valor)}` : "";
    if (d.lado === "chegou") return `${jog(d.jogador_id, d.jogador)} (${esc(sg(d.pos || ""))}) é o novo reforço do clube, ${d.de ? `vindo do ${nomeClube(cPor, d.de)}${valor}` : `contratado sem clube${valor}`}.\n\n${acao("mercado:neg", "Ver as negociações")}`;
    return d.para ? `${jog(d.jogador_id, d.jogador)} (${esc(sg(d.pos || ""))}) foi vendido ao ${nomeClube(cPor, d.para)}${valor}${d.tipo === "multa" ? ", pela multa rescisória" : ""}.` : `${jog(d.jogador_id, d.jogador)} (${esc(sg(d.pos || ""))}) foi dispensado.`;
  }
  if (m.tipo === "proposta") {
    const quem = nomeClube(cPor, d.comprador), alvo = jog(d.jogador_id, d.jogador || "o jogador"), contrato = `salário de ${dinheiro(d.salario)} por ${d.temporadas} ${d.temporadas === 1 ? "temporada" : "temporadas"}`;
    const ir = `\n\n${acao("mercado:neg", "Abrir as negociações")}`;
    if (d.estado === "pendente") return `O ${quem} ofereceu ${dinheiro(d.valor)} por ${alvo} (${contrato}).${ir}`;
    if (d.estado === "contra") return `O ${nomeClube(cPor, d.vendedor)} respondeu à sua proposta por ${alvo}: pede ${dinheiro(d.contra_valor)} (você ofereceu ${dinheiro(d.valor)}).${ir}`;
    if (d.estado === "cancelada") return `O ${quem} retirou a proposta de ${dinheiro(d.valor)} por ${alvo}.`;
    return `Sua proposta de ${dinheiro(d.valor)} por ${alvo} foi ${esc(d.estado)}${d.motivo ? `: ${esc(d.motivo)}` : "."}`;
  }
  if (m.tipo === "financas") {
    const linha = i => `<tr><td>${esc(i.descricao || i.tipo)}</td><td class="n ${i.valor < 0 ? "bad" : "ok"}">${dinheiro(i.valor)}</td></tr>`;
    const ent = itens.filter(i => i.valor > 0), sai = itens.filter(i => i.valor < 0), soma = xs => xs.reduce((s, i) => s + i.valor, 0), saldo = soma(itens);
    return `<table>${ent.length ? `<tr><td colspan="2"><b>Receitas</b></td></tr>${ent.map(linha).join("")}` : ""}${sai.length ? `<tr><td colspan="2"><b>Despesas</b></td></tr>${sai.map(linha).join("")}` : ""}`
      + `<tr><td><b>Saldo</b></td><td class="n ${saldo < 0 ? "bad" : "ok"}"><b>${dinheiro(saldo)}</b></td></tr></table>\n${acao("clube:financas", "Abrir as finanças")}`;
  }
  if (m.tipo === "treino") {
    // o mesmo jogador pode entrar duas vezes no dia: vale o primeiro "antes" e o último "depois"
    const por = new Map(); for (const i of itens) { const x = por.get(i.id); por.set(i.id, x ? { ...x, depois: i.depois } : i); }
    const linhas = [...por.values()].map(i => {
      const dif = i.depois.map((v, k) => [k, v - (i.antes[k] ?? v)]).filter(([, x]) => x);
      const n0 = nota(i.antes, i.pos), n1 = nota(i.depois, i.pos);
      return { i, dif, dn: n1 == null ? 0 : n1 - n0, n1 };
    }).sort((a, b) => b.dn - a.dn);
    return `<table>${linhas.map(({ i, dif, dn, n1 }) => `<tr><td>${jog(i.id, i.nome)} <span class="mut">${esc(sg(i.pos || ""))}</span><br><small class="mut">${dif.map(([k, x]) => `${x > 0 ? "+" : ""}${x} ${esc((ATRIBUTOS[k] || {}).nome || "?")}`).join(", ")}</small></td>`
      + `<td class="n">${n1 == null ? "" : `nota ${f1(n1)} <b class="${dn > 0 ? "ok" : dn < 0 ? "bad" : "mut"}">${dn > 0 ? "+" : ""}${f1(dn)}</b>`}</td></tr>`).join("")}</table>\n${acao("treino", "Abrir o treino")}`;
  }
  return esc(m.corpo || "");
}
const acao = (ir, txt) => `<a class="lk" style="color:var(--ac);cursor:pointer" data-cx-ir="${ir}">${txt} ›</a>`;
const remetente = (m, ctx) => m.tipo === "dirigente" ? nomeClube(ctx.cPor, m.de_clube) : DE[m.tipo] || "Trem Soccer";

// ---- montagem ----
// ctx: { clube, cPor, abrir(k, sub), aoContar(n) } · el: onde vai o quadro de mensagens · elNov: o das Novidades
export function montarCaixa(el, elNov, ctx) {
  porEstilo();
  // abas (sugestão de um amigo do dono, 30/11): "Do jogo" (base, mercado, relatórios), "Conversas" (de outro dirigente) e "Enviadas"
  let todas = null, aba = "jogo", tudo = false;
  const recebidas = () => (todas || []).filter(m => m.clube_id === ctx.clube.id && !m.apagada);
  const daAba = a => a === "enviadas" ? enviadas() : recebidas().filter(m => (m.tipo === "dirigente") === (a === "conversas"));
  const novas = a => daAba(a).filter(m => !m.lida).length;
  const enviadas = () => (todas || []).filter(m => m.de_clube === ctx.clube.id && m.tipo === "dirigente" && !m.apagada_de);
  const contar = () => ctx.aoContar && ctx.aoContar(recebidas().filter(m => !m.lida).length);
  const ir = alvo => { const [k, sub] = alvo.split(":"); ctx.abrir(k, sub); };

  function desenhar() {
    if (!el) return;
    if (todas == null) { el.innerHTML = `<div class="mut">Caixa de entrada indisponível.</div>`; return; }
    const lista = daAba(aba), env = aba === "enviadas", naoLidas = env ? 0 : novas(aba), vis = tudo ? lista : lista.slice(0, NA_CENTRAL);
    const botao = (a, t) => `<button type="button" class="cx-aba" data-cx-aba="${a}" aria-pressed="${aba === a}">${t}${a !== "enviadas" && novas(a) ? ` (${novas(a)})` : ""}</button>`;
    el.innerHTML = `<div class="cx-topo">${botao("jogo", "Do jogo")}${botao("conversas", "Conversas")}${botao("enviadas", "Enviadas")}`
      + `<span class="cx-fim">${naoLidas ? `<button type="button" class="cx-bt sec" data-cx="todasLidas">Marcar como lidas</button>` : ""}<button type="button" class="cx-bt" data-cx="escrever">Escrever</button></span></div>`
      + (vis.length ? `<table class="cx-tab"><tr><th></th><th>Assunto</th><th>${env ? "Para" : "De"}</th><th>Data</th></tr>`
        + vis.map(m => `<tr data-cx-msg="${m.id}" class="${!env && !m.lida ? "cx-nova" : ""}"><td class="cx-ic">${ICONE[m.tipo] || "✉️"}</td><td>${esc(m.assunto)}</td>`
          + `<td class="cx-de">${env ? nomeClube(ctx.cPor, m.clube_id) : remetente(m, ctx)}</td><td class="cx-dt">${data(m.criada_em)}</td></tr>`).join("") + `</table>`
        : `<div class="mut">${aba === "jogo" ? "Nenhuma mensagem. Jovens da base, transferências, propostas e os relatórios de treino e finanças chegam aqui." : aba === "conversas" ? "Nenhuma mensagem de outro dirigente." : "Você ainda não escreveu para ninguém."}</div>`)
      + (lista.length > NA_CENTRAL ? `<div style="margin-top:6px"><a class="lk" style="cursor:pointer" data-cx="tudo">${tudo ? "Mostrar menos" : `Ver todas (${lista.length})`}</a></div>` : "");
    contar();
  }

  function ler(m) {
    const recebida = m.clube_id === ctx.clube.id;
    const d = janela(`<h3>${ICONE[m.tipo] || "✉️"} ${esc(m.assunto)}</h3>
      <div class="cx-meta">${recebida ? `De: ${remetente(m, ctx)}` : `Para: ${nomeClube(ctx.cPor, m.clube_id)}`} · ${dataHora(m.criada_em)}</div>
      <div class="cx-corpo">${corpoDe(m, ctx)}</div>
      <div class="cx-acoes">${recebida && m.tipo === "dirigente" && m.de_clube ? `<button type="button" class="cx-bt" data-cx-j="responder">Responder</button>` : ""}
        <button type="button" class="cx-bt sec" data-cx-j="apagar">Apagar</button><button type="button" class="cx-bt sec" data-fechar>Fechar</button></div><div class="cx-erro"></div>`);
    d.addEventListener("click", async e => {
      const alvo = e.target.closest("[data-cx-ir]"); if (alvo) { d.close(); ir(alvo.dataset.cxIr); return; }
      const b = e.target.closest("[data-cx-j]"); if (!b) return;
      if (b.dataset.cxJ === "responder") { d.close(); escrever(m.de_clube, /^Re: /i.test(m.assunto) ? m.assunto : "Re: " + m.assunto, `\n\n— Em ${dataHora(m.criada_em)}, ${remetente(m, ctx).replace(/<[^>]+>/g, "")} escreveu:\n${(m.corpo || "").split("\n").map(l => "> " + l).join("\n")}`); }
      if (b.dataset.cxJ === "apagar") {
        b.disabled = true;
        try { await B.apagarMensagens([m.id]); if (recebida) m.apagada = true; else m.apagada_de = true; d.close(); desenhar(); }
        catch (err) { d.querySelector(".cx-erro").textContent = err.message; b.disabled = false; }
      }
    });
    if (recebida && !m.lida) marcarLidas([m]);
  }

  function escrever(para = "", assunto = "", corpo = "") {
    const outros = Object.values(ctx.cPor).filter(c => c.dono && c.id !== ctx.clube.id && c.dono !== ctx.clube.dono).sort((a, b) => a.nome.localeCompare(b.nome));
    if (!outros.length) { janela(`<h3>Escrever</h3><div>Ainda não há outro dirigente na liga.</div><div class="cx-acoes"><button type="button" class="cx-bt sec" data-fechar>Fechar</button></div>`); return; }
    const d = janela(`<h3>✉️ Nova mensagem</h3><form class="cx-form" style="display:flex;flex-direction:column;gap:10px">
      <label>Para<select name="para" required><option value="">escolha o clube</option>${outros.map(c => `<option value="${c.id}"${+para === c.id ? " selected" : ""}>${esc(c.nome)}${c.dirigente ? ` · ${esc(c.dirigente)}` : ""}</option>`).join("")}</select></label>
      <label>Assunto<input name="assunto" maxlength="80" required value="${esc(assunto)}"></label>
      <label>Mensagem<textarea name="corpo" maxlength="2000" required>${esc(corpo)}</textarea></label>
      <div class="cx-erro"></div>
      <div class="cx-acoes"><button type="button" class="cx-bt sec" data-fechar>Cancelar</button><button class="cx-bt">Enviar</button></div></form>`);
    const f = d.querySelector("form"); if (corpo) { f.corpo.focus(); f.corpo.setSelectionRange(0, 0); }
    f.onsubmit = async e => {
      e.preventDefault(); const bt = f.querySelector("button:not([type])"); bt.disabled = true;
      try { await B.enviarMensagem(+f.para.value, f.assunto.value, f.corpo.value); d.close(); aba = "enviadas"; await recarregar(); }
      catch (err) { d.querySelector(".cx-erro").textContent = err.message; bt.disabled = false; }
    };
  }

  // marca na tela na hora; se o banco não gravar (sessão vencida, rede), volta a não lida em vez de "ressuscitar" depois (amigo do dono, 02/12)
  function marcarLidas(ms) {
    ms.forEach(m => { m.lida = true; }); desenhar();
    B.marcarMensagensLidas(ms.map(m => m.id)).catch(err => { console.error("marcar como lida:", err); ms.forEach(m => { m.lida = false; }); desenhar(); });
  }

  async function recarregar() { todas = await B.minhasMensagens(); desenhar(); }

  if (el) el.onclick = async e => {
    const linha = e.target.closest("[data-cx-msg]"); if (linha) { const m = todas.find(x => x.id === +linha.dataset.cxMsg); if (m) ler(m); return; }
    const a = e.target.closest("[data-cx-aba]"); if (a) { aba = a.dataset.cxAba; tudo = false; desenhar(); return; }
    const b = e.target.closest("[data-cx]"); if (!b) return;
    if (b.dataset.cx === "escrever") escrever();
    if (b.dataset.cx === "tudo") { tudo = !tudo; desenhar(); }
    if (b.dataset.cx === "todasLidas") marcarLidas(daAba(aba).filter(m => !m.lida));
  };
  recarregar();
  if (elNov) montarNovidades(elNov);
  return { recarregar, escrever };
}

// ---- Novidades do administrador ----
export async function montarNovidades(el) {
  porEstilo();
  const lista = await B.novidadesDoAdmin();
  if (lista == null) { el.hidden = true; return; }
  let vista = 0; try { vista = +localStorage.getItem(CHAVE_NOVIDADE) || 0; } catch (e) {}
  const desenhar = () => {
    el.innerHTML = lista.length ? `<table class="cx-tab">${lista.slice(0, NA_CENTRAL).map(n => `<tr data-nov="${n.id}"><td class="cx-ic">📣</td><td>${esc(n.titulo)}${n.id > vista ? `<span class="cx-novo">novo</span>` : ""}</td><td class="cx-dt">${data(n.criada_em)}</td></tr>`).join("")}</table>`
      : `<div class="mut">Nenhuma novidade ainda. O administrador conta aqui o que muda a cada atualização.</div>`;
  };
  desenhar();
  el.onclick = e => {
    const t = e.target.closest("[data-nov]"); if (!t) return;
    const n = lista.find(x => x.id === +t.dataset.nov);
    janela(`<h3>📣 ${esc(n.titulo)}</h3><div class="cx-meta">Administração · ${dataHora(n.criada_em)}</div><div class="cx-corpo">${esc(n.corpo)}</div><div class="cx-acoes"><button type="button" class="cx-bt sec" data-fechar>Fechar</button></div>`);
    if (n.id > vista) { vista = Math.max(...lista.map(x => x.id)); try { localStorage.setItem(CHAVE_NOVIDADE, vista); } catch (e) {} desenhar(); }
  };
}
