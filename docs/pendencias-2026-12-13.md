# Pendências dos amigos — para resolver em 14/12

Anotado em 13/12 a partir das mensagens do grupo. Nada investigado ainda, salvo onde diz.

## Bugs

1. **[corrigido 14/12] 12 em campo após substituição (ao vivo).** Causa: quem sofre a falta cobra, e o motor não conferia se ele ainda estava em campo; o Bolaño foi trocado entre a falta e a cobrança e iniciou essa jogada já fora (só ela; nunca houve 12 em campo). `src/motor.js` + `ferramentas/teste_cobrador_em_campo.mjs`.
   Relato original: Colorado da Serra, 68' 2T: entra Serjão (18, MEI-E), sai Bolaño (10, MEI). Logo antes (67:45) Bolaño cobra falta e acha Serjão. O dirigente diz que ficou com 12 em campo. Suspeita: Serjão já estava em campo (titular) e entrou de novo; ou a troca não tirou Bolaño. Olhar motor (substituições) e `aovivo.html`.
2. **[em correção 14/12; dono decidiu: cortar no teto + sim fixo] "SIM" no LIM some depois de aparecer.** Causa: o rebalanço no teto deixa a nota logo abaixo do limite e a marca apaga na rodada seguinte (pisca em ~1 de 7 no teto). Jogador marcado como "no limite" e depois o "sim" desaparece da tabela: `jogador.html?id=3593`; Everson (WBL, id 19, nota 30,4, teto 29–32).
3. **[em correção 14/12] Nota acima do teto do olheiro.** Causa: a sessão que cruza o limite rende cheia (todo o foco sobe junto) e ninguém confere depois; quem passa fica acima para sempre. O Orides não tem "sim" porque tem 31 anos (sem treino depois dos 30, de propósito). Orides (DC, id 31): nota 32,0 com faixa 29–32 e sem "sim" no LIM. O texto do olheiro diz que "34–39" significa entre 34,x e 38,x, então com faixa até 32 a nota máxima seria 31,9. Ou o teto real é ≥ 33, ou o jogador deveria ter parado em 31,9, ou o texto do olheiro está errado. Provavelmente ligado ao item 2.
4. **[corrigido 14/12] Rolagem horizontal nas chaves.** Causa: cabeçalho da fase (nome com espaçamento largo + data/prêmio sem quebra) passava 5 px das colunas estreitas; "COPINHA" no meio da chave batia nas caixas com colunas estreitas, agora vai acima da chave. Só `trem.css`. Chave da Copa ("Chave · sorteada no início") e da Copinha mostram barra de rolagem horizontal que não deveria existir. Na Copinha, o título "COPINHA" fica mal posicionado, por cima de um dos retângulos.

## Sugestões

5. **Departamento médico mais atrativo.** Hoje "2 lesionados tratados juntos" quase nunca passa de 2, então subir de nível não vale. Ideia: cada nível da estrutura dá um percentual de prevenção de lesão, somado ao do preparador de prevenção, escalonado como o CT multiplica a habilidade do treinador.
6. **[em parte 15/12: Copinha e Lib. Juvenil mostram dia e hora do próximo jogo] Horário dos jogos da Copinha/Base.** Em Competições → Base → Jogos aparece a data ("x América-RN · 11/12") mas não o horário. Não há "Calendário" da base.
7. **Guia: os 5 atributos básicos de cada posição.** Tabela com eles para todas as posições.
8. **Finanças em 4 categorias.** Separar "Comissão técnica e olheiros" e "Salários e luvas" em: Comissão técnica, Olheiros, Salários, Luvas.
9. **[feito 15/12, só na Allianz Arena: 4,6 x 23 m no nível 2] Nome do estádio legível.** O letreiro "BNETTO ARENA" na entrada do estádio (vista 3D) é pequeno demais; deveria ser grande e legível.
10. **[feito 15/12, 5b3254c] Substituição por diferença de gols.** Na tática, a condição de substituição hoje é só "ganhando/perdendo"; permitir "ganhando/perdendo por X gols".

## Já resolvido em 13/12 (commit afe36c0)

- Mensagem que voltava a "não lida": a tela não esconde mais falha ao gravar (volta a não lida e loga no console).
- Link para a página do jogador a partir da página de outro clube (nome na boleta).

## Para 15/12: pesos da T1 dos zagueiros e do SW

O dono pediu para conferir os papéis dos zagueiros e do SW. Só o Xerife tem pesosT1 medidos no motor (30/11, publicado em bd6a68a);
Técnico, Combativo e Líbero (papéis do DC em `src/papeis.js`) e a posição SW (`PESOS_T1.SW` em `src/modelo.js`, sem papéis) seguem à mão.
As medições de 14/12 foram interrompidas (PC desligado). Rodar de novo (~1 h cada, as quatro em paralelo):

    node ferramentas/sim_atributo_no_papel.mjs DC tecnico "4-2-3-1" 2000
    node ferramentas/sim_atributo_no_papel.mjs DC combativo "4-2-3-1" 2000
    node ferramentas/sim_atributo_no_papel.mjs DC libero "4-2-3-1" 2000
    node ferramentas/sim_atributo_no_papel.mjs SW - "5-3-2" 2000

(para o SW, a ferramenta troca o primeiro zagueiro do time A por um líbero). Depois: propor pesos proporcionais ao saldo de xG de cada
atributo, somando 100 como os do Xerife (conferir antes se essa regra reproduz os pesos do Xerife), e mostrar ao dono lado a lado com os atuais.

## Novos de 15/12 (resumo do amigo)

11. **[feito 15/12, SQL 198 — rodar no SQL Editor] Jogos da base em dias próprios.** Dono: dia seguinte ao jogo do profissional (ou o anterior se o
    seguinte tiver jogo), 8h, só a partir da próxima temporada, vale para Copinha e Lib. Juvenil. Falta depois: o rótulo "nas datas da Copa do Brasil"
    da Copinha fica impreciso na próxima temporada (vira "um dia antes ou depois").
12. **Peneira: duas por temporada ou liberar mais cedo** (hoje libera depois da rodada 9). DECIDIDO em 26/12, ver o fim do arquivo.
13. **"COPINHA" ainda mal posicionado** segundo o amigo (só a rolagem foi resolvida). Conferir na página real logado: na página de teste o nome
    ficou acima da chave, sem encostar em caixa.

## Medições da zaga terminaram (16/12 00:00) — resultado em logs-testes/pesos_zaga/

Saldo de xG por jogo com +18 no atributo, 2000 jogos cada; ruído ~0,02 (Pontaria do goleiro "plo" dá -0,019 num zagueiro).
Proposta (atributos com saldo ≥ 0,03, proporcional, soma 100), esperando o dono:
- Técnico: pos 23, cab 18, pas 15, vel 15, mar 15, dec 14 (sinal fraco: o maior é 0,056; o papel quase não muda o jogo).
- Combativo: dec 14, pos 13, vel 12, mar 11, dom 9, pas 8, agr 6, inf 5, cri 4, exc 4, cab 4, des 4, dri 3, equ 3.
- Líbero: vel 15, dri 11, pos 11, dom 10, mar 10, pas 9, dec 9, cri 8, inf 7, cab 6, for 4.
- SW (posição, PESOS_T1 em modelo.js): pos 15, vel 14, pas 12, mar 11, dec 11, dom 11, inf 10, des 9, res 7.

## Para a virada (dono, 16/12): pesos medidos da zaga + mecânica do bote

Os pesos medidos de Combativo, Líbero e SW foram publicados (44acb58) e voltados no mesmo dia: o dono não quer
mudar regras no meio da temporada (pesos mexem em nota, valor e treino). Entram na virada, junto com:
- **Mecânica do bote (Combativo):** quando marca, Desarme e Agressividade pesam mais (hoje o miolo da defesa é
  mar×1,5 + pos×1,5 + des×1 para qualquer papel, motor.js habilidadeDefesa), com mais risco de falta e de ser driblado.
  Depois medir o Combativo de novo; o Desarme dele saiu 4 porque o motor não diferencia o papel.
- **Técnico:** medição com 6000 jogos (16/12, logs-testes/pesos_zaga/tec6k_*.txt) — sinal fraco com 2000.
- Para reaplicar os medidos: `git show 44acb58 -- src/papeis.js src/modelo.js`.

## Lesões do Candal FC (verificado 20/12)

7 lesões em 12 jogos (7º de 68 em lesões por jogo); a liga tem 0,25 por jogo. O Candal tem preparador de prevenção
habilidade 46 (−38% de chance), e a prevenção funciona: os outros 8 clubes com prevenção tiveram 8 lesões, para ~19,6
esperadas sem ela. Para o Candal o esperado era ~2 a 2,6: ter 7 é azar raro (1% a 2%).
Achado para a VIRADA (motor): a lesão sorteia em cada lance para quem está com a bola, até num recuo de passe
("Guerreiro recua para Rafael. Ele se machuca"). Quem fica mais com a bola se machuca mais: clubes humanos 0,35 por jogo,
bots 0,25. No futebol real a lesão vem de contato (dividida, falta) e cansaço, não de posse. Proposta: sortear no
contato e pesar a energia baixa; medir com sim antes.

### Medição lesão x estilo (20/12, 3000 jogos por estilo, `ferramentas/sim_lesao_e_posse.mjs`)

| estilo de A | posse A | lesões A/jogo | lesões B/jogo | A÷B |
|---|---|---|---|---|
| padrão | 49,8% | 0,320 | 0,292 | 1,10 |
| posse | 51,0% | 0,321 | 0,292 | 1,10 |
| ofensivo | 54,3% | 0,351 | 0,307 | 1,14 |
| pressão | 60,3% | 0,353 | 0,245 | 1,44 |
| direto | 41,9% | 0,245 | 0,349 | 0,70 |
| retranca | 42,0% | 0,224 | 0,310 | 0,72 |

Conclusão: o time que fica mais com a bola se machuca mais (pressão +44%, retranca/direto −30%), porque o sorteio é só para quem tem a bola. Para a virada: sortear no contato (os dois jogadores, mais no carrinho/falta) e pesar a energia baixa.

## Lista do amigo (bnetto) de 25/12

Feito (site + função rodada): "sim" do limite também depois dos 30; teto exato para quem está no limite; Guia com os 5 atributos por posição; finanças em Salários, Luvas, Comissão técnica e Relatórios de olheiro; texto de quem fica fora da base; "Salvar" da base não acendia ao tirar um reserva automático; manutenção da loja (5%, não 20%) na tela de Estruturas.

Regra, a decidir pelo dono (para a virada):
- Prevenção de lesão por nível do departamento médico: APROVADA em 25/12 (3% por nível, soma com o preparador). Código pronto com trava: só vale da temporada 2 em diante; colar a rodada até a virada.
- Peneira: DECIDIDO em 26/12: uma por temporada, liberada desde a rodada 1, da temporada 2 em diante (SQL 199; aviso na Central enquanto não for feita).
- Base em dias próprios: já decidido, começa na temporada 2 (SQL 198).

Loja do bnetto (torcida 23,4 mil, 22 rodadas): cada nível se paga em 0,4 / 1,1 / 2,3 / 3,9 / 7,5 temporadas; a manutenção do nível 4 é ~8,5 mil por rodada, não 34 mil.
- Contratados por partida da base: subiu de 3 para 5 já na temporada 1 (dono, 26/12); vale nos jogos depois de colar a rodada.

## Playoff único da Série B (dono, 28/11 e 26/12): FEITO no código
Com a B em dois grupos, o 1º de cada um sobe direto e os de 2º a 6º jogam um playoff só pela terceira vaga (3 sobem, 3 caem). Preliminar 01/01, quartas 03/01, semifinal 04 e 06/01, final 10 e 11/01.
A função `rodada` já está no ar (v126, 26/12, conferida). Estado geral e próximas conferências: `docs/passagem-2026-12-26.md`.
