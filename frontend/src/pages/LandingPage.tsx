import { Link } from 'react-router-dom'
import { IconLedger, IconShield, IconTruck } from '../components/Icons'
import { Brand, FixtureBanner } from '../components/Layout'
import { Hero } from '../landing/Hero'

export function LandingPage() {
  return (
    <div className="rb-app landing">
      <a href="#contenu" className="skip-link">Aller au contenu</a>
      <FixtureBanner />
      <header className="landing-header">
        <div className="container landing-header__inner">
          <Brand />
          <nav aria-label="Navigation principale" className="landing-nav">
            <a href="#comment" className="landing-nav__link">Comment ça marche</a>
            <a href="#a-propos" className="landing-nav__link">À propos</a>
            <Link to="/lots" className="rb-button rb-button--primary landing-nav__cta">Espace entreprise</Link>
          </nav>
        </div>
      </header>

      <main id="contenu">
        <Hero />

        <section id="comment" className="section container" aria-labelledby="how-title">
          <p className="eyebrow">Comment ça marche</p>
          <h2 id="how-title" className="rb-section-title">Trois étapes, un registre partagé</h2>
          <ol className="steps">
            <li className="rb-card step">
              <span className="step__num">1</span>
              <h3>Publier un lot</h3>
              <p>Une entreprise déclare un surplus : catégorie, quantité, ville. Le lot est créé <strong>Disponible</strong>, au nom de l’entreprise du certificat.</p>
            </li>
            <li className="rb-card step">
              <span className="step__num">2</span>
              <h3>Réserver le lot entier</h3>
              <p>L’autre entreprise réserve le lot. Le chaincode refuse la réservation de ses propres lots ou d’un lot déjà <strong>Réservé</strong>.</p>
            </li>
            <li className="rb-card step">
              <span className="step__num">3</span>
              <h3>Confirmer le retrait</h3>
              <p>Après l’enlèvement, un membre de l’entreprise qui a réservé déclare le lot <strong>Retiré</strong>. L’historique complet reste consultable.</p>
            </li>
          </ol>
        </section>

        <section id="a-propos" className="section section--tint" aria-labelledby="about-title">
          <div className="container about">
            <div>
              <p className="eyebrow">À propos</p>
              <h2 id="about-title" className="rb-section-title">Une trace commune, gouvernée par les deux entreprises</h2>
              <p>
                ReBuild est une plateforme de réservation et de traçabilité des surplus de matériaux de chantier entre
                <strong> Atlas Construction</strong> et <strong>Jadida Bâtiment</strong>. Chaque écriture est validée par les
                peers des deux organisations sur le canal <code>reuse-channel</code>.
              </p>
              <ul className="features">
                <li><IconLedger /> <span><strong>Un même registre.</strong> Les deux entreprises lisent le même statut et le même historique.</span></li>
                <li><IconShield /> <span><strong>Des règles dans le chaincode.</strong> Qui peut réserver ou confirmer est vérifié à partir du certificat Fabric.</span></li>
                <li><IconTruck /> <span><strong>Des déclarations authentifiées.</strong> Fabric enregistre ce que déclarent les participants ; le retrait physique est confirmé par une personne.</span></li>
              </ul>
              <Link to="/lots" className="rb-button rb-button--secondary">Ouvrir l’espace entreprise</Link>
            </div>
            <img src="/brand/rebuild-logo-512.jpg" width="512" height="512" loading="lazy" className="about__logo" alt="Logo ReBuild : deux bâtiments, bleu et orange, dans une flèche circulaire." />
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="container">
          <p>ReBuild — projet académique Hyperledger Fabric. <Link to="/credits" className="rb-link">Crédits et licences</Link></p>
        </div>
      </footer>
    </div>
  )
}
