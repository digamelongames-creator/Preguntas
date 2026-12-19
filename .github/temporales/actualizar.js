// Correos temporales: actualiza dominios-temporales.txt y desactiva las cuentas que usan uno.
// Lo ejecuta .github/workflows/temporales.yml. No imprime correos ni identificadores, solo cuántas cuentas.
"use strict";
const fs = require("fs");
const FUENTES = [
  "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf",
  "https://raw.githubusercontent.com/7c/fakefilter/main/txt/data.txt",
];
const SALIDA = "dominios-temporales.txt";
const limpiar = t => t.split(/\r?\n/).map(l => l.replace(/#.*/, "").trim().toLowerCase()).filter(l => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(l));

(async () => {
  const antes = fs.existsSync(SALIDA) ? new Set(limpiar(fs.readFileSync(SALIDA, "utf8"))) : new Set();
  const set = new Set(limpiar(fs.readFileSync("temporales/extra.txt", "utf8")));
  let fuentesOk = 0;
  for (const u of FUENTES) {
    try { const r = await fetch(u); if (!r.ok) throw new Error("HTTP " + r.status); limpiar(await r.text()).forEach(d => set.add(d)); fuentesOk++; }
    catch (e) { console.log("No se pudo leer " + u + ": " + e.message); }
  }
  // Si falla una fuente, se conservan los dominios que ya había para no desbloquear nada.
  if (fuentesOk < FUENTES.length) antes.forEach(d => set.add(d));
  for (const d of limpiar(fs.readFileSync("temporales/permitidos.txt", "utf8"))) set.delete(d);
  const lista = [...set].sort();
  fs.writeFileSync(SALIDA, "# Dominios de correo temporal. Se genera solo: no editar (añadir en temporales/extra.txt).\n" + lista.join("\n") + "\n");
  const nuevos = lista.filter(d => !antes.has(d));
  console.log(`Dominios: ${lista.length} (${nuevos.length} nuevos esta vez)`);
  if (nuevos.length && nuevos.length <= 200) console.log("Nuevos: " + nuevos.join(", "));

  // Desactivar cuentas de Mazos/Oposinator con correo temporal (el correo se guarda enmascarado, pero con el dominio).
  const SEC = process.env.FIREBASE_SECRET;
  if (!SEC) { console.log("Sin FIREBASE_SECRET: no se revisan las cuentas."); return; }
  const FB = "https://curva-olvido-f89d1-default-rtdb.europe-west1.firebasedatabase.app/mazosOposicion/cuentas";
  const q = "?auth=" + encodeURIComponent(SEC);
  const get = async p => { const r = await fetch(FB + p + ".json" + q); if (!r.ok) throw new Error(p + " HTTP " + r.status); return r.json(); };
  const [perfiles, bloq] = await Promise.all([get("/perfiles"), get("/bloqueados")]);
  const temporal = dom => { const p = dom.split("."); for (let i = 0; i < p.length - 1; i++) if (set.has(p.slice(i).join("."))) return true; return false; };
  let n = 0;
  for (const [uid, p] of Object.entries(perfiles || {})) {
    const c = String((p && p.correo) || "").toLowerCase(), dom = c.split("@")[1] || "";
    if (!dom || !temporal(dom) || (bloq || {})[uid] === true) continue;
    const r = await fetch(FB + "/bloqueados/" + uid + ".json" + q, { method: "PUT", body: "true" });
    if (!r.ok) throw new Error("No se pudo desactivar una cuenta: HTTP " + r.status);
    n++;
  }
  console.log(`Cuentas con correo temporal desactivadas ahora: ${n}`);
})().catch(e => { console.error(e.message); process.exit(1); });
