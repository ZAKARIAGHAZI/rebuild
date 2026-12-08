import { Link } from 'react-router-dom'
import { IconBack } from '../components/Icons'

export function CreditsPage() {
  return (
    <section className="narrow prose">
      <Link to="/" className="rb-link back-link"><IconBack /> Accueil</Link>
      <h1 className="rb-section-title">Crédits et licences</h1>
      <p>Le détail complet figure dans <code>frontend/ASSETS.md</code> du dépôt.</p>
      <h2>Modèle 3D</h2>
      <p>
        Camion-benne « KrAZ-250 Dump Truck », fichier fourni par l’équipe et adapté avec Blender (habitacle et plaques
        d’immatriculation retirés, textures réduites, compression Draco). Modèle gratuit, sans obligation de crédit.
      </p>
      <h2>Polices</h2>
      <p>Clash Display et General Sans, Indian Type Foundry, distribuées par Fontshare sous licence ITF Free Font License.</p>
      <h2>Sons</h2>
      <p>Moteur, bip de recul, vérin hydraulique et sable sont synthétisés dans le navigateur (Web Audio API) : aucun fichier sonore tiers.</p>
      <h2>Logiciels</h2>
      <p>React, React Router, Vite et three.js (licence MIT) ; décodeur Draco de Google (Apache 2.0), fourni avec three.js.</p>
      <h2>Logo</h2>
      <p>Logo ReBuild fourni par l’équipe du projet.</p>
    </section>
  )
}

export function NotFoundPage() {
  return (
    <section className="narrow">
      <h1 className="rb-section-title">Page introuvable</h1>
      <p className="rb-muted">Cette adresse ne correspond à aucune page de ReBuild.</p>
      <Link to="/lots" className="rb-button rb-button--primary">Voir les lots</Link>
    </section>
  )
}
