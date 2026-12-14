/* =====================================================================
   ENCARGOS (recados para los vecinos y para Don Ramón)
   ===================================================================== */
import { RAMON_REP } from "../config.js";
import { THANKS, RECIPIENTS } from "../data/characters.js";
import { npcById, addFloat } from "./world.js";
import { checkGoal } from "./player.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { pick, randInt } from "./random.js";
import { gangJobDone } from "./gangs.js";

// id del NPC al que hay que ir ahora (o null)
export const jobTargetId = p => p.job ? p.job.steps[p.job.step].npc : null;

function pickRecipient(world, p) {
  const pool = RECIPIENTS.filter(id => id !== p.lastTarget);
  p.lastTarget = pick(world, pool);
  return p.lastTarget;
}

function startJob(world, p, def) {
  p.job = { ...def, step: 0, time: 0 };
  addFloat(world, p, -24, "Encargo aceptado", "#ffd34d");
}

export function talkLola(world, p) {
  const lola = npcById(world, "lola");
  if (p.job) {
    if (p.job.giver === "lola") say(p, lola, `¿Todavía aquí? ${npcById(world, p.job.steps[0].npc).name} está esperando el periódico.`);
    else say(p, lola, p.job.giver === "ramon" ? "Vas cargado, nene. Termina lo de Don Ramón y luego hablamos." : "Vas cargado, nene. Termina lo que llevas entre manos y luego hablamos.");
    return;
  }
  const t = npcById(world, pickRecipient(world, p));
  const reward = randInt(world, 4, 6) * 5; // 20–30 €
  openDialog(p, speakerOf(lola),
    `Llévale el periódico y su décimo de lotería a ${t.name}, en ${t.place}. Te doy ${reward} € (y 5 más si tardas menos de 40 s).`,
    [opt("Aceptar", "acceptJob"), opt("Ahora no")],
    { giver: "lola", reward, targetId: t.id });
}

export function talkRamon(world, p) {
  const ramon = npcById(world, "ramon");
  if (p.job) {
    if (p.job.giver === "ramon") say(p, ramon, "No te entretengas. Lo que te pedí no se entrega solo.");
    else say(p, ramon, p.job.giver === "lola" ? "Primero cumple con Lola. Aquí se valora a quien termina lo que empieza." : "Primero termina lo que llevas. Aquí se valora a quien acaba lo que empieza.");
    return;
  }
  if (p.rep < RAMON_REP) {
    say(p, ramon, `Mis recados son para gente de confianza, chaval. Gánate a los vecinos primero (reputación ${p.rep}/${RAMON_REP}). Lola siempre necesita una mano.`);
    return;
  }
  const t = npcById(world, pickRecipient(world, p));
  const reward = randInt(world, 9, 11) * 5; // 45–55 €
  openDialog(p, speakerOf(ramon),
    `Recoge un paquete de Nacho en el taller y llévaselo a ${t.name}, en ${t.place}. Sin preguntas. ${reward} € (propina si tardas menos de 70 s).`,
    [opt("Aceptar", "acceptJob"), opt("Ahora no")],
    { giver: "ramon", reward, targetId: t.id });
}

// Opciones de diálogo de este módulo (ver actions.js)
export const JOB_OPTIONS = {
  acceptJob(world, p, { giver, reward, targetId }) {
    if (p.job) return;
    const t = npcById(world, targetId);
    if (giver === "lola") {
      startJob(world, p, { giver, reward, rep: 3, limit: 40,
        steps: [{ npc: t.id, text: `Lleva el periódico a ${t.name} (${t.place})`, say: THANKS[t.id] }] });
      say(p, npcById(world, "lola"), "Venga, que luego dicen que no llega.");
    } else if (giver === "ramon") {
      startJob(world, p, { giver, reward, rep: 5, limit: 70, steps: [
        { npc: "nacho", text: "Recoge el paquete de Nacho (Taller Moto)", say: "Aquí tienes. Ni se te ocurra abrirlo." },
        { npc: t.id, text: `Entrega el paquete a ${t.name} (${t.place})`, say: "Ah, lo de Ramón. Dile que todo en orden." },
      ] });
      say(p, npcById(world, "ramon"), "Bien. Y tú no has visto nada.");
    }
  },
};

// Se llama al hablar con el NPC del paso actual
export function advanceJob(world, p, n) {
  const job = p.job;
  const step = job.steps[job.step];
  job.step++;
  if (job.step < job.steps.length) {
    addFloat(world, n, -26, "Paquete recogido", "#ffd34d");
    say(p, n, step.say);
    return;
  }
  const tip = job.time <= job.limit ? 5 : 0;
  const total = job.reward + tip;
  p.money += total; p.rep += job.rep; p.jobsDone++;
  if (job.gang) gangJobDone(world, p, job);   // encargo de banda (sim/gangs.js)
  addFloat(world, n, -26, `+${total} €`, "#ffd34d");
  addFloat(world, n, -44, `+${job.rep} reputación`, "#c3a9ff");
  say(p, n, step.say + (tip ? " Y toma 5 € más, qué rápido." : ""));
  p.job = null;
  checkGoal(p);
}
