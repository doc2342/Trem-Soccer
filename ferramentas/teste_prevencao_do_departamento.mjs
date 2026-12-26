// Departamento médico reduz a chance de lesão: 3% por nível, só a partir da temporada 2, somando com o preparador (dono, 25/12).
// Uso: node ferramentas/teste_prevencao_do_departamento.mjs
import assert from "node:assert";
import { saudeDoClube } from "../src/saude.js";
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`), prep = [{ funcao: "prevencao", skill: 50 }];
perto(saudeDoClube([], { medico_nivel: 5 }, 1).prevencao, 0);        // nesta temporada nada muda
perto(saudeDoClube(prep, { medico_nivel: 5 }, 1).prevencao, 0.4);
perto(saudeDoClube([], { medico_nivel: 1 }, 2).prevencao, 0.03);     // sem preparador também vale
perto(saudeDoClube(prep, { medico_nivel: 5 }, 2).prevencao, 0.55);
perto(saudeDoClube(prep, null, 2).prevencao, 0.4);
console.log("prevenção do departamento: ok");
