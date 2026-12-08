// Records the ReBuild demo against the real API. Usage: node record.js <appUrl> <outDir>
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const [, , APP = "http://localhost:5173", OUT = "out"] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const W = 1280, H = 720;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 12);
const LOT_TITLE = "Carrelage grès cérame 60×60 — fin de chantier";

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: false, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } }, locale: "fr-FR", deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const log = [];
  page.on("console", (m) => m.type() === "error" && log.push(m.text()));

  async function caption(title, sub = "") {
    await page.evaluate(([t, s]) => {
      let el = document.getElementById("__cap");
      if (!el) {
        el = document.createElement("div");
        el.id = "__cap";
        el.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;background:rgba(30,42,60,.92);color:#fff;padding:14px 26px;border-radius:14px;font:600 22px 'General Sans',system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25);text-align:center;max-width:1100px;pointer-events:none;transition:opacity .3s";
        document.body.appendChild(el);
      }
      el.innerHTML = t + (s ? `<div style="font-weight:500;font-size:16px;color:#F9A66C;margin-top:4px">${s}</div>` : "");
      el.style.opacity = t ? "1" : "0";
    }, [title, sub]);
  }
  async function identity(userLabel) {
    await page.getByLabel(/Identité de démo/).selectOption({ label: userLabel });
    await page.waitForLoadState("networkidle");
    await wait(900);
  }
  const slowClick = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.hover(); await wait(350); await loc.click(); };

  // 1. Landing + 3D animation
  await page.goto(APP + "/");
  await wait(600);
  await caption("ReBuild — la place de marché des surplus de chantier", "Vos surplus construisent demain.");
  await wait(10500);
  await caption("Deux entreprises, un registre Hyperledger Fabric partagé", "Atlas Construction (Org1) · Jadida Bâtiment (Org2)");
  await wait(3500);

  // 2. Lots as Amine
  await slowClick(page.getByRole("link", { name: "Voir les offres" }).first());
  await page.waitForLoadState("networkidle");
  await identity("Amine — Atlas Construction");
  await caption("Amine, Atlas Construction, consulte les lots", "Les données sont lues sur le registre via l’API");
  await wait(3500);
  await page.screenshot({ path: path.join(OUT, "lots-1440.png") });

  // 3. Create a lot
  await slowClick(page.getByRole("link", { name: /Proposer un lot/ }).first());
  await caption("Amine publie un surplus de carrelage");
  await page.locator("#f-title").pressSequentially(LOT_TITLE, { delay: 35 });
  await page.locator("#f-category").selectOption("tiles");
  await page.locator("#f-location").pressSequentially("Casablanca, Ain Sebaa", { delay: 35 });
  await page.locator("#f-quantity").fill("");
  await page.locator("#f-quantity").pressSequentially("24", { delay: 80 });
  await page.locator("#f-unit").selectOption("box");
  await page.locator("#f-description").pressSequentially("Boîtes neuves non ouvertes, à récupérer sur palette.", { delay: 20 });
  await wait(600);
  await caption("Publication : approbation par les peers des deux organisations", "L’API attend la validation du bloc avant de répondre");
  await slowClick(page.getByRole("button", { name: "Publier le lot" }));
  await page.getByText("Lot publié sur le registre").waitFor({ timeout: 60000 });
  await caption("Lot publié : identifiant de transaction Fabric affiché");
  await wait(4000);
  await page.screenshot({ path: path.join(OUT, "created-1440.png") });
  await slowClick(page.getByRole("link", { name: "Voir le lot et son historique" }));
  await page.waitForLoadState("networkidle");
  const lotUrl = page.url();
  await wait(1500);
  await caption("Atlas ne peut pas réserver son propre lot", "Seule l’action permise est proposée à l’utilisateur courant");
  await wait(3500);

  // 4. Reserve as Youssef
  await identity("Youssef — Jadida Bâtiment");
  await caption("Youssef, Jadida Bâtiment, réserve le lot entier");
  await wait(2000);
  const rsv = page.waitForResponse((r) => r.url().endsWith("/reserve") && r.request().method() === "POST", { timeout: 60000 });
  await slowClick(page.getByRole("button", { name: "Réserver le lot" }));
  if ((await rsv).status() !== 200) throw new Error("reserve failed " + (await rsv).status());
  await page.waitForLoadState("networkidle");
  await wait(3500);

  // 5. Colleague confirms pickup
  await identity("Hiba — Jadida Bâtiment");
  await caption("Hiba, collègue de Youssef, confirme le retrait", "Toute personne de l’entreprise qui a réservé peut confirmer");
  await wait(2500);
  const cf = page.waitForResponse((r) => r.url().endsWith("/confirm-pickup") && r.request().method() === "POST", { timeout: 60000 });
  await slowClick(page.getByRole("button", { name: "Confirmer le retrait" }));
  if ((await cf).status() !== 200) throw new Error("confirm failed " + (await cf).status());
  await page.waitForLoadState("networkidle");
  await wait(3000);

  // 6. History
  await caption("Historique : chaque étape signée sur le registre", "Publié par Atlas → réservé par Jadida → retiré par Jadida");
  const hist = page.getByText("Transactions enregistrées").first();
  await hist.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 250);
  await wait(5000);
  await caption("");
  await page.screenshot({ path: path.join(OUT, "detail-history-1440.png") });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await wait(800);
  await page.screenshot({ path: path.join(OUT, "detail-1440.png") });

  // 7. Back to list
  await identity("Amine — Atlas Construction");
  await page.goto(APP + "/lots");
  await page.waitForLoadState("networkidle");
  await caption("Le lot apparaît « Retiré » pour les deux entreprises", "ReBuild — Vos surplus construisent demain.");
  await wait(4500);

  await ctx.close();
  await browser.close();
  fs.writeFileSync(path.join(OUT, "run.json"), JSON.stringify({ lotUrl, consoleErrors: log, stamp }, null, 2));
  console.log("done", lotUrl, "console errors:", log.length);
})().catch((e) => { console.error(e); process.exit(1); });
