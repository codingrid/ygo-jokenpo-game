// Yu‑Gi‑Oh | Jo‑ken‑po Edition
// Objetivo pedagógico: demonstrar
// 1) Armazenamento e gerenciamento de estado manual
// 2) Funções limpas (puras) e testáveis
// 3) Organização de código (módulos simples + comentários claros)

;(function(){
  'use strict'

  // Áudio: música de fundo e SFX (tocados após interação do usuário)
  const bgm = document.getElementById('bgm')
  const sfx = { win: new Audio('assets/win.wav'), lose: new Audio('assets/lose.wav') }
  let audioArmed = false
  // Arma o áudio na primeira interação do usuário (requisito dos browsers)
  window.addEventListener('click', () => {
    if (!audioArmed && bgm) {
      audioArmed = true
      try { bgm.volume = 0.35; bgm.play() } catch(e) {}
    }
  }, { once: true })

  function playSfx(winner){
    if (!audioArmed) return
    if (winner === 'player') sfx.win.play()
    else if (winner === 'cpu') sfx.lose.play()
  }



  /** ----------------------------
   * CAMADA: ASSETS & MAPAS
   * -----------------------------*/
  const ASSET_BY_MOVE = {
    rock: 'assets/rock.png',
    paper: 'assets/paper.png',
    scissors: 'assets/scissors.png',
  }
  // Fallbacks caso os assets não existam
  function fallbackIfMissing(path, alt){
    const img = new Image()
    img.src = path
    return new Promise(resolve => {
      img.onload = () => resolve(path)
      img.onerror = () => resolve(`https://dummyimage.com/512x320/0f1222/ffffff&text=${encodeURIComponent(alt)}`)
    })
  }

  /** ----------------------------
   * CAMADA: ESTADO (STATE)
   * -----------------------------*/
  // Estado controlado manualmente: um único objeto fonte da verdade
  const initialState = Object.freeze({
    round: 1,
    score: { player: 0, cpu: 0 },
    last:   { player: null, cpu: null, winner: null },
  })

  /** @type {typeof initialState} */
  let state = clone(initialState)

  // Pequena lib de imutabilidade
  function clone(obj){ return JSON.parse(JSON.stringify(obj)) }

  /** ----------------------------
   * CAMADA: FUNÇÕES PURAS (REGRAS DO JOGO)
   * -----------------------------*/

  /** Determina o vencedor sem efeitos colaterais */
  function determineWinner(playerMove, cpuMove){
    if (playerMove === cpuMove) return 'draw'
    const wins = {
      rock: 'scissors',
      paper: 'rock',
      scissors: 'paper',
    }
    return wins[playerMove] === cpuMove ? 'player' : 'cpu'
  }

  /** Gera jogada do CPU injetando RNG para testabilidade */
  function cpuMove(rng = Math.random){
    const moves = ['rock','paper','scissors']
    const idx = Math.floor(rng() * moves.length)
    return moves[idx]
  }

  /** Próxima rodada (imutável) */
  function nextRound(prev){
    const next = clone(prev)
    next.round += 1
    return next
  }

  /** Atualiza placar (imutável) */
  function applyScore(prev, winner){
    const next = clone(prev)
    if (winner === 'player') next.score.player += 1
    if (winner === 'cpu')    next.score.cpu    += 1
    return next
  }

  /** ----------------------------
   * CAMADA: CONTROLLER (ORQUESTRA O FLUXO)
   * -----------------------------*/
  const els = {
    choices: document.getElementById('choices'),
    imgPlayer: document.getElementById('img-player'),
    imgCpu: document.getElementById('img-cpu'),
    movePlayer: document.getElementById('move-player'),
    moveCpu: document.getElementById('move-cpu'),
    scorePlayer: document.getElementById('score-player'),
    scoreCpu: document.getElementById('score-cpu'),
    roundNumber: document.getElementById('round-number'),
    resultText: document.getElementById('result-text'),
    btnReset: document.getElementById('btn-reset'),
    btnToggleDev: document.getElementById('btn-toggle-dev'),
    devPanel: document.getElementById('dev-panel'),
    devState: document.getElementById('dev-state'),
  }

  // Preload/fallback de imagens de jogadas
  Promise.all([
    fallbackIfMissing(ASSET_BY_MOVE.rock, 'PEDRA'),
    fallbackIfMissing(ASSET_BY_MOVE.paper, 'PAPEL'),
    fallbackIfMissing(ASSET_BY_MOVE.scissors, 'TESOURA'),
    fallbackIfMissing('assets/card-back.png', 'CARTA'),
  ]).then(([rockImg, paperImg, scissorImg, cardBack]) => {
    ASSET_BY_MOVE.rock = rockImg
    ASSET_BY_MOVE.paper = paperImg
    ASSET_BY_MOVE.scissors = scissorImg
    if (els.imgPlayer.getAttribute('src')?.includes('card-back.png')) {
      els.imgPlayer.src = cardBack
      els.imgCpu.src = cardBack
    }
  })

  // Delegação de eventos para as escolhas
  els.choices.addEventListener('click', onChoose)
  els.btnReset.addEventListener('click', reset)
  els.btnToggleDev.addEventListener('click', () => {
    const hidden = els.devPanel.hasAttribute('hidden')
    if (hidden) els.devPanel.removeAttribute('hidden')
    else els.devPanel.setAttribute('hidden', '')
    renderDev()
  })

  /** Handler principal da jogada */
  async function onChoose(ev){
    const btn = ev.target.closest('.choice')
    if (!btn) return
    const player = btn.dataset.move
    const cpu = cpuMove() // puro e injetável

    const winner = determineWinner(player, cpu)
    // construir novo estado a partir do estado atual
    let next = clone(state)
    next.last.player = player
    next.last.cpu = cpu
    next.last.winner = winner

    next = applyScore(next, winner)
    next = nextRound(next)

    // commit (mutação controlada em um único ponto)
    state = next
    playSfx(winner)
    await render()
  }

  /** Reinicia o jogo */
  function reset(){
    state = clone(initialState)
    render()
  }

  /** ----------------------------
   * CAMADA: VIEW (RENDERIZAÇÃO)
   * -----------------------------*/
  async function render(){
    // atualiza placar e rodada
    els.scorePlayer.textContent = state.score.player
    els.scoreCpu.textContent    = state.score.cpu
    els.roundNumber.textContent = state.round

    // atualiza cartas
    const lastP = state.last.player
    const lastC = state.last.cpu
    els.imgPlayer.src = lastP ? ASSET_BY_MOVE[lastP] : 'assets/card-back.png'
    els.imgCpu.src    = lastC ? ASSET_BY_MOVE[lastC] : 'assets/card-back.png'

    // labels
    els.movePlayer.textContent = lastP ? label(lastP) : '—'
    els.moveCpu.textContent    = lastC ? label(lastC) : '—'

    // resultado
    els.resultText.textContent = messageByWinner(state.last.winner)
    renderDev()
  }

  function label(move){
    return { rock:'Pedra', paper:'Papel', scissors:'Tesoura' }[move] || '—'
  }

  function messageByWinner(winner){
    return {
      player: 'Você venceu a rodada! ✨',
      cpu: 'CPU venceu a rodada! 💥',
      draw: 'Empate. Jogue novamente!',
      null: 'Faça sua jogada!'
    }[winner ?? 'null']
  }

  function renderDev(){
    if(els.devPanel.hasAttribute('hidden')) return
    const snapshot = {
      ...state,
      // mostre também um exemplo de saída das funções puras para fins didáticos
      demo: {
        'determineWinner(rock, scissors)': determineWinner('rock', 'scissors'),
        'cpuMove(() => 0.99)': cpuMove(() => 0.99), // sempre último índice
        'nextRound(state.round)': nextRound(state).round,
      }
    }
    els.devState.textContent = JSON.stringify(snapshot, null, 2)
  }

  // primeira pintura
  render()

  // Exponha para testes no console (sem poluir o escopo global)
  window.__YGO_JKP__ = { determineWinner, cpuMove, nextRound, applyScore, get state(){ return clone(state) } }
})()
