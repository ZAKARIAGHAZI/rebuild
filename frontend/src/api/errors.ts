import type { ErrorCode } from './types'

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly status: number | null
  /** True when a write may have committed even though no success response arrived. */
  readonly uncertain: boolean

  constructor(code: ErrorCode, message: string, status: number | null, uncertain = false) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.uncertain = uncertain
  }
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** French explanation shown above the server's own message. */
export function describeError(code: ErrorCode): { title: string; hint: string } {
  switch (code) {
    case 'VALIDATION_ERROR':
      return { title: 'Données refusées', hint: 'Corrigez les champs indiqués puis réessayez.' }
    case 'INVALID_DEMO_USER':
      return { title: 'Identité de démonstration inconnue', hint: 'Choisissez l’un des quatre utilisateurs dans le sélecteur.' }
    case 'FORBIDDEN':
      return { title: 'Action non autorisée pour votre entreprise', hint: 'La règle est vérifiée par le chaincode à partir de votre certificat Fabric.' }
    case 'NOT_FOUND':
      return { title: 'Lot introuvable', hint: 'Vérifiez l’identifiant ou revenez à la liste des lots.' }
    case 'ALREADY_EXISTS':
      return { title: 'Identifiant déjà utilisé', hint: 'Un lot existe déjà avec cet identifiant sur le registre.' }
    case 'INVALID_STATE':
      return { title: 'Le statut du lot a changé', hint: 'Une autre transaction est passée avant la vôtre. Les données ont été rechargées.' }
    case 'TRANSACTION_CONFLICT':
      return { title: 'Transaction invalidée par Fabric', hint: 'Une transaction concurrente a modifié le lot (conflit MVCC). Les données ont été rechargées ; rien n’a été enregistré pour votre action.' }
    case 'FABRIC_UNAVAILABLE':
      return { title: 'Réseau Fabric indisponible', hint: 'Le backend ne joint pas les peers. Vérifiez que le réseau et le chaincode sont démarrés.' }
    case 'TRANSACTION_OUTCOME_UNKNOWN':
      return { title: 'Résultat de la transaction incertain', hint: 'La transaction a pu être validée. Le lot a été relu : vérifiez son statut et son historique avant de réessayer.' }
    case 'NETWORK_ERROR':
      return { title: 'API injoignable', hint: 'Le backend ReBuild ne répond pas sur l’adresse configurée (VITE_API_BASE_URL).' }
    case 'UNEXPECTED_RESPONSE':
      return { title: 'Réponse inattendue de l’API', hint: 'Le format reçu ne correspond pas au contrat partagé.' }
    default:
      return { title: 'Erreur interne', hint: 'La requête n’a pas pu aboutir. Relisez le lot avant de réessayer.' }
  }
}
