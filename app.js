// ─── Constantes ───────────────────────────────────────────────────────────────

const CLE_STORAGE  = 'budget_transactions'
const CLE_MONNAIE  = 'budget_monnaie'

const LABELS_CATEGORIES = {
  alimentation: 'Alimentation',
  logement:     'Logement',
  transport:    'Transport',
  loisirs:      'Loisirs',
  sante:        'Santé',
  autres:       'Autres',
}

const COULEURS_CATEGORIES = {
  alimentation: '#f97316',
  logement:     '#8b5cf6',
  transport:    '#3b82f6',
  loisirs:      '#ec4899',
  sante:        '#10b981',
  autres:       '#94a3b8',
}

const MONNAIES = {
  eur: { symbole: '€',    label: 'EUR', position: 'apres' },
  cad: { symbole: 'CA$',  label: 'CAD', position: 'avant' },
  usd: { symbole: 'US$',  label: 'USD', position: 'avant' },
}

// ─── État global ──────────────────────────────────────────────────────────────

let idEnEdition = null   // id de la transaction en cours de modification, ou null

// ─── Couche données ───────────────────────────────────────────────────────────

function chargerTransactions() {
  try {
    return JSON.parse(localStorage.getItem(CLE_STORAGE)) || []
  } catch {
    return []
  }
}

function sauvegarderTransactions(liste) {
  try {
    localStorage.setItem(CLE_STORAGE, JSON.stringify(liste))
  } catch {}
}

function creerTransaction(montant, type, categorie, date, description) {
  return {
    id: Date.now(),
    montant: parseFloat(montant),
    type,
    categorie,
    date,
    description: description.trim(),
  }
}

// ─── Monnaie ──────────────────────────────────────────────────────────────────

function chargerMonnaie() {
  return localStorage.getItem(CLE_MONNAIE) || 'eur'
}

function sauvegarderMonnaie(code) {
  try {
    localStorage.setItem(CLE_MONNAIE, code)
  } catch {}
}

function monnaieActive() {
  return MONNAIES[chargerMonnaie()] || MONNAIES.eur
}

// ─── Utilitaires ──────────────────────────────────────────────────────────────

function formatMontant(montant, type) {
  const signe = type === 'revenu' ? '+' : '−'
  const valeur = montant.toFixed(2).replace('.', ',')
  const m = monnaieActive()
  const affichage = m.position === 'avant'
    ? `${m.symbole}\u202f${valeur}`
    : `${valeur}\u202f${m.symbole}`
  return `${signe}\u202f${affichage}`
}

function formatMontantNeutre(montant) {
  const valeur = montant.toFixed(2).replace('.', ',')
  const m = monnaieActive()
  return m.position === 'avant'
    ? `${m.symbole}\u202f${valeur}`
    : `${valeur}\u202f${m.symbole}`
}

function formatDate(dateStr) {
  const [annee, mois, jour] = dateStr.split('-')
  return `${jour}/${mois}/${annee}`
}

function afficherElement(el) { el.classList.remove('vide-message--cache') }
function cacherElement(el)   { el.classList.add('vide-message--cache') }

// ─── Résumé ───────────────────────────────────────────────────────────────────

function calculerResume(transactions) {
  let totalRevenus = 0
  let totalDepenses = 0
  for (const t of transactions) {
    if (t.type === 'revenu') totalRevenus += t.montant
    else totalDepenses += t.montant
  }
  return { solde: totalRevenus - totalDepenses, totalRevenus, totalDepenses }
}

function renderResume(resume) {
  document.getElementById('valeur-solde').textContent    = formatMontantNeutre(resume.solde)
  document.getElementById('valeur-revenus').textContent  = formatMontantNeutre(resume.totalRevenus)
  document.getElementById('valeur-depenses').textContent = formatMontantNeutre(resume.totalDepenses)
}

// ─── Graphique camembert ──────────────────────────────────────────────────────

function calculerRepartition(transactions) {
  const repartition = {}
  for (const t of transactions) {
    if (t.type === 'depense') {
      repartition[t.categorie] = (repartition[t.categorie] || 0) + t.montant
    }
  }
  return repartition
}

function renderGraphique(repartition) {
  const canvas   = document.getElementById('graphique')
  const legende  = document.getElementById('graphique-legende')
  const msgVide  = document.getElementById('graphique-vide')
  const ctx      = canvas.getContext('2d')

  const entrees = Object.entries(repartition).filter(([, v]) => v > 0)
  const total   = entrees.reduce((s, [, v]) => s + v, 0)

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  legende.innerHTML = ''

  if (total === 0) {
    cacherElement(canvas)
    cacherElement(legende)
    afficherElement(msgVide)
    return
  }

  afficherElement(canvas)
  afficherElement(legende)
  cacherElement(msgVide)

  const cx = canvas.width / 2
  const cy = canvas.height / 2
  const rayon = Math.min(cx, cy) - 10
  let angleDepart = -Math.PI / 2

  for (const [cat, valeur] of entrees) {
    const angle = (valeur / total) * 2 * Math.PI
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, rayon, angleDepart, angleDepart + angle)
    ctx.closePath()
    ctx.fillStyle = COULEURS_CATEGORIES[cat] || '#94a3b8'
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.stroke()
    angleDepart += angle

    const item = document.createElement('div')
    item.className = 'legende__item'
    const pct = Math.round((valeur / total) * 100)
    item.innerHTML = `
      <span class="legende__puce" style="background:${COULEURS_CATEGORIES[cat]}"></span>
      ${LABELS_CATEGORIES[cat]} (${pct}%)
    `
    legende.appendChild(item)
  }
}

// ─── Liste des transactions ───────────────────────────────────────────────────

function renderItemTransaction(t) {
  const li = document.createElement('li')
  li.className = 'transaction-item'
  if (t.id === idEnEdition) li.classList.add('transaction-item--edition')
  li.dataset.id = t.id

  li.innerHTML = `
    <span class="transaction-item__badge badge--${t.categorie}">
      ${LABELS_CATEGORIES[t.categorie]}
    </span>
    <div class="transaction-item__info">
      <div class="transaction-item__description">${t.description || '(sans description)'}</div>
      <div class="transaction-item__date">${formatDate(t.date)}</div>
    </div>
    <span class="transaction-item__montant montant--${t.type}">
      ${formatMontant(t.montant, t.type)}
    </span>
    <button class="btn-modifier" data-id="${t.id}" title="Modifier" aria-label="Modifier la transaction">✎</button>
    <button class="btn-supprimer" data-id="${t.id}" title="Supprimer" aria-label="Supprimer la transaction">✕</button>
  `
  return li
}

function renderListe(transactions) {
  const ul      = document.getElementById('liste-transactions')
  const msgVide = document.getElementById('liste-vide')
  ul.innerHTML  = ''

  if (transactions.length === 0) {
    afficherElement(msgVide)
    return
  }

  cacherElement(msgVide)
  const triees = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date) || b.id - a.id)
  for (const t of triees) {
    ul.appendChild(renderItemTransaction(t))
  }
}

function supprimerTransaction(id) {
  if (idEnEdition === id) annulerEdition()
  let liste = chargerTransactions()
  liste = liste.filter(t => t.id !== id)
  sauvegarderTransactions(liste)
  renderAll(liste)
}

// ─── Mode édition ─────────────────────────────────────────────────────────────

function entrerEdition(id) {
  const liste = chargerTransactions()
  const t = liste.find(item => item.id === id)
  if (!t) return

  idEnEdition = id

  // Remplir le formulaire
  const form = document.getElementById('form-transaction')
  form.montant.value     = t.montant
  form.type.value        = t.type
  form.categorie.value   = t.categorie
  form.date.value        = t.date
  form.description.value = t.description

  // Changer les textes
  document.getElementById('form-titre').textContent    = 'Modifier la transaction'
  document.getElementById('btn-submit').textContent    = 'Enregistrer les modifications'
  document.getElementById('section-formulaire').classList.add('section-formulaire--edition')
  afficherElement(document.getElementById('btn-annuler'))

  // Faire défiler vers le formulaire
  document.getElementById('section-formulaire').scrollIntoView({ behavior: 'smooth', block: 'start' })

  // Surligner l'item en liste
  renderListe(filtrerTransactions(chargerTransactions(), lireFiltres()))
}

function annulerEdition() {
  idEnEdition = null

  const today = new Date().toISOString().split('T')[0]
  const form  = document.getElementById('form-transaction')
  form.reset()
  form.date.value = today

  document.getElementById('form-titre').textContent = 'Nouvelle transaction'
  document.getElementById('btn-submit').textContent = 'Ajouter la transaction'
  document.getElementById('section-formulaire').classList.remove('section-formulaire--edition')
  cacherElement(document.getElementById('btn-annuler'))
  cacherErreur()
}

// ─── Filtres ──────────────────────────────────────────────────────────────────

function lireFiltres() {
  return {
    type:      document.getElementById('filtre-type').value,
    categorie: document.getElementById('filtre-categorie').value,
    periode:   document.getElementById('filtre-periode').value,
  }
}

function filtrerTransactions(transactions, filtres) {
  const maintenant = new Date()
  return transactions.filter(t => {
    if (filtres.type !== 'tous' && t.type !== filtres.type) return false
    if (filtres.categorie !== 'toutes' && t.categorie !== filtres.categorie) return false

    if (filtres.periode !== 'tout') {
      const dateT     = new Date(t.date)
      const annee     = maintenant.getFullYear()
      const mois      = maintenant.getMonth()

      if (filtres.periode === 'ce-mois') {
        if (dateT.getFullYear() !== annee || dateT.getMonth() !== mois) return false
      } else if (filtres.periode === 'mois-precedent') {
        const moisPrec  = mois === 0 ? 11 : mois - 1
        const anneePrec = mois === 0 ? annee - 1 : annee
        if (dateT.getFullYear() !== anneePrec || dateT.getMonth() !== moisPrec) return false
      } else if (filtres.periode === 'cette-annee') {
        if (dateT.getFullYear() !== annee) return false
      }
    }

    return true
  })
}

function initialiserFiltres() {
  const handler = () => {
    const liste   = chargerTransactions()
    const filtrees = filtrerTransactions(liste, lireFiltres())
    renderListe(filtrees)
  }
  document.getElementById('filtre-type').addEventListener('change', handler)
  document.getElementById('filtre-categorie').addEventListener('change', handler)
  document.getElementById('filtre-periode').addEventListener('change', handler)
}

// ─── Formulaire ───────────────────────────────────────────────────────────────

function validerFormulaire(donnees) {
  if (!donnees.montant || isNaN(donnees.montant) || parseFloat(donnees.montant) <= 0) {
    return 'Le montant doit être un nombre positif.'
  }
  if (!donnees.date) return 'Veuillez saisir une date.'
  return null
}

function afficherErreur(message) {
  const el = document.getElementById('form-erreur')
  el.textContent = message
  afficherElement(el)
}

function cacherErreur() {
  cacherElement(document.getElementById('form-erreur'))
}

function initialiserFormulaire() {
  const today = new Date().toISOString().split('T')[0]
  document.getElementById('champ-date').value = today

  document.getElementById('btn-annuler').addEventListener('click', annulerEdition)

  document.getElementById('form-transaction').addEventListener('submit', e => {
    e.preventDefault()
    const form    = e.target
    const donnees = {
      montant:     form.montant.value,
      type:        form.type.value,
      categorie:   form.categorie.value,
      date:        form.date.value,
      description: form.description.value,
    }

    const erreur = validerFormulaire(donnees)
    if (erreur) { afficherErreur(erreur); return }
    cacherErreur()

    let liste = chargerTransactions()

    if (idEnEdition !== null) {
      // Mise à jour de la transaction existante (conservation de l'id d'origine)
      liste = liste.map(t => t.id === idEnEdition
        ? { ...t, montant: parseFloat(donnees.montant), type: donnees.type,
            categorie: donnees.categorie, date: donnees.date, description: donnees.description.trim() }
        : t
      )
      sauvegarderTransactions(liste)
      annulerEdition()
    } else {
      liste.push(creerTransaction(donnees.montant, donnees.type, donnees.categorie, donnees.date, donnees.description))
      sauvegarderTransactions(liste)
      form.reset()
      document.getElementById('champ-date').value = today
    }

    renderAll(liste)
  })
}

// ─── Monnaie — sélecteur ──────────────────────────────────────────────────────

function initialiserSelectMonnaie() {
  const select = document.getElementById('select-monnaie')
  select.value = chargerMonnaie()

  select.addEventListener('change', () => {
    sauvegarderMonnaie(select.value)
    renderAll(chargerTransactions())
  })
}

// ─── Rendu global ────────────────────────────────────────────────────────────

function renderAll(liste) {
  const filtrees = filtrerTransactions(liste, lireFiltres())
  renderListe(filtrees)
  renderResume(calculerResume(liste))
  renderGraphique(calculerRepartition(liste))
}

// ─── Point d'entrée ───────────────────────────────────────────────────────────

function initialiserApp() {
  initialiserSelectMonnaie()
  initialiserFormulaire()
  initialiserFiltres()

  // Délégation d'événement pour modifier et supprimer
  document.getElementById('liste-transactions').addEventListener('click', e => {
    const btnSupp = e.target.closest('.btn-supprimer')
    const btnMod  = e.target.closest('.btn-modifier')
    if (btnSupp) supprimerTransaction(Number(btnSupp.dataset.id))
    if (btnMod)  entrerEdition(Number(btnMod.dataset.id))
  })

  renderAll(chargerTransactions())
}

document.addEventListener('DOMContentLoaded', initialiserApp)
