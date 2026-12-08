const API = "http://127.0.0.1:3001/api";
const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const rnd = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const call = async (user, method, path, body) => {
  const r = await fetch(API + path, { method, headers: { "X-Demo-User": user, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error(path + " " + r.status + " " + JSON.stringify(j)); return j;
};
const lots = [
  ["atlas-salma", { title: "Poutres en chêne massif 3 m", category: "wood", quantity: 12, unit: "piece", location: "Casablanca, Sidi Maârouf", description: "Reliquat de charpente, sec, sans traitement." }, null],
  ["jadida-youssef", { title: "Rond à béton HA12", category: "metal", quantity: 350, unit: "kg", location: "El Jadida, zone industrielle", description: "Barres de 6 m, légère rouille de surface." }, null],
  ["atlas-amine", { title: "Plaques de plâtre BA13", category: "other", quantity: 40, unit: "piece", location: "Casablanca, Bouskoura", description: "Palette entamée, stockée à l’abri." }, "jadida-hiba"],
  ["jadida-hiba", { title: "Parquet stratifié chêne clair", category: "wood", quantity: 18, unit: "m2", location: "El Jadida, centre", description: "" }, null],
  ["jadida-youssef", { title: "Faïence murale blanche 20×20", category: "tiles", quantity: 9, unit: "box", location: "Azemmour", description: "Boîtes neuves." }, "atlas-salma"],
];
for (const [user, body, reserver] of lots) {
  const id = `LOT-${d}-${rnd()}`;
  await call(user, "POST", "/lots", { id, ...body });
  if (reserver) await call(reserver, "POST", `/lots/${id}/reserve`, {});
  console.log("seeded", id, body.title, reserver ? "(réservé)" : "");
}
