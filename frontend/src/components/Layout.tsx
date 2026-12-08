import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { API_BASE_URL, USE_FIXTURES } from '../api'
import { useIdentity } from '../identity/IdentityContext'
import { IdentitySelector } from './IdentitySelector'

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="ReBuild — accueil">
      <img src="/brand/rebuild-emblem-96.png" alt="" width="44" height="44" className="brand__emblem" />
      <span className="brand__word">REBUILD</span>
    </Link>
  )
}

export function FixtureBanner() {
  if (!USE_FIXTURES) return null
  return (
    <div className="fixture-banner" role="note">
      <strong>Mode développement — données fictives.</strong> Aucune requête n’est envoyée au backend ni à Fabric ; les identifiants de transaction sont simulés.
      Désactivez <code>VITE_USE_FIXTURES</code> pour la démonstration.
    </div>
  )
}

/** Layout of the company workspace (lots, creation, details). */
export function AppLayout() {
  const { userId } = useIdentity()
  const { pathname } = useLocation()
  return (
    <div className="rb-app app-shell">
      <a href="#contenu" className="skip-link">Aller au contenu</a>
      <FixtureBanner />
      <header className="app-header">
        <div className="container app-header__inner">
          <Brand />
          <nav className="app-nav" aria-label="Espace entreprise">
            <NavLink to="/lots" end className="app-nav__link">Lots</NavLink>
            <NavLink to="/lots/nouveau" className="app-nav__link">Proposer un lot</NavLink>
          </nav>
          <IdentitySelector />
        </div>
      </header>
      {/* key: an identity switch remounts every identity-dependent view. */}
      <main id="contenu" className="container app-main" key={`${userId}:${pathname}`}>
        <Outlet />
      </main>
      <footer className="app-footer">
        <div className="container">
          <p>
            ReBuild · démonstration académique Hyperledger Fabric · canal <code>reuse-channel</code>, chaincode <code>material-market</code>.
            {USE_FIXTURES ? ' Source : données fictives.' : <> API : <code>{API_BASE_URL}</code></>}
          </p>
        </div>
      </footer>
    </div>
  )
}
