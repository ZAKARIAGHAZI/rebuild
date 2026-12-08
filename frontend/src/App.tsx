import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/Layout'
import { IdentityProvider } from './identity/IdentityContext'
import { CreateLotPage } from './pages/CreateLotPage'
import { CreditsPage, NotFoundPage } from './pages/CreditsPage'
import { LandingPage } from './pages/LandingPage'
import { LotDetailPage } from './pages/LotDetailPage'
import { LotsPage } from './pages/LotsPage'

export default function App() {
  return (
    <IdentityProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route element={<AppLayout />}>
            <Route path="/lots" element={<LotsPage />} />
            <Route path="/lots/nouveau" element={<CreateLotPage />} />
            <Route path="/lots/:id" element={<LotDetailPage />} />
            <Route path="/credits" element={<CreditsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </IdentityProvider>
  )
}
