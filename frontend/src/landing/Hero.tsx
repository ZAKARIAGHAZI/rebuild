import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconArrow, IconReplay, IconSoundOff, IconSoundOn } from '../components/Icons'
import type { TruckScene } from './truckScene'
import { TruckSound } from './truckSound'
import { T, type Phase } from './timeline'

const POSTER = '/landing/truck-poster.webp'

type Mode = 'poster' | 'loading' | 'animated' | 'failed'

function prefersReducedMotion() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
/** Phones and data-saver connections get the still image first, with an opt-in play button. */
function lightweightDevice() {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  return (typeof matchMedia !== 'undefined' && matchMedia('(max-width: 719px)').matches) || nav.connection?.saveData === true
}

export function Hero() {
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<TruckScene | null>(null)
  const soundRef = useRef<TruckSound | null>(null)
  const startedAt = useRef(0)
  const [mode, setMode] = useState<Mode>(() => (prefersReducedMotion() || lightweightDevice() ? 'poster' : 'loading'))
  const [phase, setPhase] = useState<Phase>('idle')
  const [soundOn, setSoundOn] = useState(false)
  const reduced = prefersReducedMotion()

  useEffect(() => {
    if (mode !== 'loading' || !stageRef.current) return
    let cancelled = false
    const stage = stageRef.current
    import('./truckScene').then(({ createTruckScene }) => {
      if (cancelled) return
      try {
        sceneRef.current = createTruckScene(stage, {
          onReady: () => {
            if (cancelled) return
            setMode('animated')
            startedAt.current = performance.now()
            sceneRef.current?.play()
            if (soundRef.current?.enabled) soundRef.current.playFrom(0)
          },
          onPhase: (p) => setPhase(p),
          onSlow: () => soundRef.current?.playFrom(T.end), // stops the layers along with the skipped animation
          onError: () => setMode('failed'),
        })
      } catch {
        setMode('failed') // WebGL unavailable
      }
    }, () => setMode('failed'))
    return () => { cancelled = true }
  }, [mode])

  useEffect(() => () => { sceneRef.current?.dispose(); soundRef.current?.dispose() }, [])

  async function toggleSound() {
    if (soundOn) {
      soundRef.current?.disable()
      setSoundOn(false)
      return
    }
    soundRef.current ??= new TruckSound()
    try {
      await soundRef.current.enable()
      setSoundOn(true)
      if (mode === 'animated') soundRef.current.playFrom((performance.now() - startedAt.current) / 1000)
    } catch { setSoundOn(false) }
  }

  function replay() {
    if (mode === 'poster' || mode === 'failed') { setMode('loading'); return }
    startedAt.current = performance.now()
    sceneRef.current?.play()
    if (soundRef.current?.enabled) soundRef.current.playFrom(0)
  }

  const running = mode === 'animated' && phase !== 'done'
  const showPoster = mode === 'poster' || mode === 'failed'

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__stage">
        <p className="hero__word" aria-hidden="true">REBUILD</p>
        <div ref={stageRef} className={`hero__canvas${mode === 'animated' ? ' is-ready' : ''}`} />
        {showPoster ? (
          <img className="hero__poster" src={POSTER} width="1600" height="1028" decoding="async"
            alt="Camion-benne orange ReBuild ayant déversé un tas de sable." />
        ) : null}
        {mode === 'loading' ? <p className="hero__loading" role="status">Chargement de la scène 3D…</p> : null}
        <p className="sr-only" aria-live="polite">{mode === 'animated' ? PHASE_TEXT[phase] : ''}</p>

        <div className="hero__controls">
          {showPoster ? (
            <button type="button" className="icon-button" onClick={replay}>
              <IconReplay /> <span>{reduced ? 'Lire l’animation' : 'Lancer l’animation 3D'}</span>
            </button>
          ) : (
            <button type="button" className="icon-button" onClick={replay} disabled={mode !== 'animated' || running}
              aria-label="Rejouer l’animation">
              <IconReplay />
            </button>
          )}
          <button type="button" className="icon-button" onClick={toggleSound} aria-pressed={soundOn}
            aria-label={soundOn ? 'Couper le son' : 'Activer le son'} title={soundOn ? 'Couper le son' : 'Activer le son'}>
            {soundOn ? <IconSoundOn /> : <IconSoundOff />}
          </button>
        </div>
      </div>

      <div className="hero__copy container">
        <h1 id="hero-title" className="rb-hero-quote">Vos surplus construisent demain.</h1>
        <p className="hero__lead">Des matériaux disponibles. De nouveaux projets. Publiez vos surplus de chantier, réservez ceux des autres entreprises et gardez une trace partagée sur Hyperledger Fabric.</p>
        <div className="hero__cta">
          <Link to="/lots" className="rb-button rb-button--primary rb-button--lg">Voir les offres <IconArrow /></Link>
          <Link to="/lots/nouveau" className="rb-button rb-button--outline rb-button--lg">Proposer un lot</Link>
        </div>
      </div>
    </section>
  )
}

const PHASE_TEXT: Record<Phase, string> = {
  idle: '',
  reverse: 'Animation : le camion recule.',
  stop: 'Le camion s’arrête.',
  lift: 'La benne se lève.',
  pour: 'Le sable est déversé.',
  settle: 'La scène se stabilise.',
  done: 'Animation terminée.',
}

export const SEQUENCE_SECONDS = T.end
