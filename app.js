const API_URL = 'https://script.google.com/macros/s/AKfycbyNZ_fYCbb0JQfO29pyQXJBL44CRHK4lbgL9VvpyVK96LZhWacYN2qrsBAovlH_vD-QcQ/exec';

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

let currentUser = JSON.parse(localStorage.getItem('estudeja_user') || 'null');
let allExams = [];
let availableDisciplines = [];
let answeredMap = {};
let userStatsTempo = { totalSegundos: 0, totalQuestoes: 0, mediaSegPorQuestao: 0 };
let quizQuestions = [];
let userAnswers = {};
let questionTimes = {};
let currentIndex = 0;
let timerInterval = null;
let secondsElapsed = 0;
let questionSecondsElapsed = 0;
let maxQuizSeconds = 0;
let lastResultPayload = null;
let uploadedFileContent = '';
let lastSelectedPdfFile = null;

const TROPHIES_CATALOG = [
  { id: 'primeiro_passo', icon: '🌱', nome: 'Primeiro Passo', desc: 'Criou sua conta e entrou na jornada de estudos.' },
  { id: 'bateria_10', icon: '⚡', nome: 'Aquecimento Tático', desc: 'Resolveu pelo menos 10 questões na plataforma.' },
  { id: 'centuriao_100', icon: '🛡️', nome: 'Centurião do Edital', desc: 'Atingiu 100 questões resolvidas no histórico.' },
  { id: 'mira_sniper', icon: '🎯', nome: 'Mira Sniper (80%+)', desc: 'Alcançou 80% ou mais de acertos em um simulado.' },
  { id: 'velocista', icon: '⏱️', nome: 'Velocista de Prova', desc: 'Média inferior a 60 segundos por questão.' },
  { id: 'mecenas_provas', icon: '📚', nome: 'Mecenas do Conhecimento', desc: 'Enviou uma prova nova para o banco da comunidade.' },
  { id: 'gladiador_arena', icon: '⚔️', nome: 'Gladiador da Arena', desc: 'Cutucou ou desafiou colegas na Arena.' },
  { id: 'marechal_xp', icon: '👑', nome: 'Marechal 1.000 XP', desc: 'Ultrapassou a marca de 1.000 pontos de experiência.' }
];

window.onload = () => {
  if (currentUser) {
    initLoggedArea();
  } else {
    showView('auth');
  }
};

function showView(view) {
  ['auth', 'dashboard', 'arena', 'profile', 'exams', 'import', 'quiz', 'result'].forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.classList.add('hidden');
  });
  document.getElementById('view-' + view).classList.remove('hidden');
  if (view === 'exams') renderExamsCatalog();
  if (view === 'arena') loadArena();
  if (view === 'profile') renderProfilePage();
}

function switchAuthTab(tab) {
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
  document.getElementById('form-login').classList.toggle('hidden', tab !== 'login');
  document.getElementById('form-register').classList.toggle('hidden', tab !== 'register');
  document.getElementById('auth-msg').textContent = '';
}

async function apiCall(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return await res.json();
}

// Renderiza bonequinho 3D estilizado em SVG com camadas de sombra/brilho e customização de cabelo, pele, roupa e acessório
function buildAvatar3DSVG(avatar, size = 120) {
  const av = Object.assign({
    classe: 'enfermeiro_tatico',
    pele: '#f1c27d',
    cabelo: 'curto',
    corCabelo: '#1e293b',
    jaleco: '#0f766e',
    acessorio: 'estetoscopio'
  }, avatar || {});

  let hairSvg = '';
  if (av.cabelo === 'curto') {
    hairSvg = `<path d="M36 44 C36 22, 84 22, 84 44 C80 32, 40 32, 36 44 Z" fill="${av.corCabelo}"/>`;
  } else if (av.cabelo === 'topete') {
    hairSvg = `<path d="M35 45 C32 16, 88 14, 85 45 C78 30, 42 30, 35 45 Z" fill="${av.corCabelo}"/><ellipse cx="62" cy="21" rx="14" ry="7" fill="${av.corCabelo}"/>`;
  } else if (av.cabelo === 'longo') {
    hairSvg = `<path d="M33 44 C33 18, 87 18, 87 44 L90 78 L78 78 L78 46 L42 46 L42 78 L30 78 Z" fill="${av.corCabelo}"/>`;
  } else if (av.cabelo === 'cacheado') {
    hairSvg = `<circle cx="40" cy="32" r="10" fill="${av.corCabelo}"/><circle cx="52" cy="25" r="11" fill="${av.corCabelo}"/><circle cx="68" cy="25" r="11" fill="${av.corCabelo}"/><circle cx="80" cy="32" r="10" fill="${av.corCabelo}"/>`;
  }

  let accSvg = '';
  if (av.acessorio === 'estetoscopio') {
    accSvg = `<path d="M47 72 Q60 92 73 72" fill="none" stroke="#e2e8f0" stroke-width="3.5" stroke-linecap="round"/><circle cx="60" cy="88" r="4.5" fill="#94a3b8" stroke="#334155" stroke-width="1.5"/>`;
  } else if (av.acessorio === 'oculos') {
    accSvg = `<rect x="43" y="44" width="13" height="9" rx="3" fill="rgba(255,255,255,0.25)" stroke="#0f172a" stroke-width="2"/><rect x="64" y="44" width="13" height="9" rx="3" fill="rgba(255,255,255,0.25)" stroke="#0f172a" stroke-width="2"/><line x1="56" y1="48" x2="64" y2="48" stroke="#0f172a" stroke-width="2"/>`;
  } else if (av.acessorio === 'boina') {
    accSvg = `<path d="M34 34 Q60 15 88 30 Q84 39 36 37 Z" fill="#1e3a8a"/><circle cx="72" cy="28" r="3" fill="#f59e0b"/>`;
  } else if (av.acessorio === 'coroa') {
    accSvg = `<polygon points="42,26 48,14 55,23 60,12 65,23 72,14 78,26" fill="#f59e0b" stroke="#b45309" stroke-width="1.5"/>`;
  }

  const badgeIcon = av.classe === 'oficial_militar' ? '★' : (av.classe === 'estrategista_tech' ? '⚡' : '+');

  return `
  <svg width="${size}" height="${size}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="skin3d" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.18"/>
      </radialGradient>
      <linearGradient id="suit3d" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${av.jaleco}"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
    </defs>
    <!-- Sombra no chão -->
    <ellipse cx="60" cy="112" rx="30" ry="6" fill="rgba(15,23,42,0.18)"/>
    <!-- Corpo 3D -->
    <rect x="34" y="68" width="52" height="38" rx="18" fill="url(#suit3d)"/>
    <path d="M52 68 L60 84 L68 68 Z" fill="#ffffff" opacity="0.9"/>
    <circle cx="75" cy="82" r="6" fill="rgba(255,255,255,0.2)"/>
    <text x="75" y="85" text-anchor="middle" fill="#fff" font-size="9" font-weight="bold">${badgeIcon}</text>
    <!-- Cabeça 3D -->
    <circle cx="60" cy="48" r="23" fill="${av.pele}"/>
    <circle cx="60" cy="48" r="23" fill="url(#skin3d)"/>
    <!-- Olhos -->
    <circle cx="51" cy="48" r="3" fill="#0f172a"/>
    <circle cx="69" cy="48" r="3" fill="#0f172a"/>
    <circle cx="52" cy="47" r="1" fill="#ffffff"/>
    <circle cx="70" cy="47" r="1" fill="#ffffff"/>
    <!-- Sorriso -->
    <path d="M54 57 Q60 62 66 57" fill="none" stroke="#7c2d12" stroke-width="2.2" stroke-linecap="round"/>
    ${hairSvg}
    ${accSvg}
  </svg>`;
}

async function handleLogin(e) {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
  msg.style.color = '#475569';
  msg.textContent = 'Autenticando...';
  const res = await apiCall({
    action: 'login',
    login: document.getElementById('login-id').value,
    senha: document.getElementById('login-pass').value
  });
  if (res.success) {
    currentUser = res.user;
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    initLoggedArea();
  } else {
    msg.style.color = '#b91c1c';
    msg.textContent = res.message;
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
  msg.style.color = '#475569';
  msg.textContent = 'Criando conta...';
  const res = await apiCall({
    action: 'register',
    nome: document.getElementById('reg-name').value,
    usuario: document.getElementById('reg-user').value,
    email: document.getElementById('reg-email').value,
    senha: document.getElementById('reg-pass').value
  });
  if (res.success) {
    currentUser = res.user;
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    initLoggedArea();
  } else {
    msg.style.color = '#b91c1c';
    msg.textContent = res.message;
  }
}

function logout() {
  localStorage.removeItem('estudeja_user');
  currentUser = null;
  document.getElementById('user-controls').classList.add('hidden');
  showView('auth');
}

function updateHudDisplay() {
  if (!currentUser) return;
  const xp = Number(currentUser.xp) || 0;
  const nivel = Number(currentUser.nivel) || (Math.floor(xp / 250) + 1);
  const titulo = currentUser.titulo || 'Calouro da Saúde';

  document.getElementById('welcome-user').textContent = currentUser.nome;
  document.getElementById('hud-level').textContent = `Nv. ${nivel}`;
  document.getElementById('hud-title').textContent = `${titulo} • ${xp} XP`;

  document.getElementById('kpi-rank').textContent = `Nv. ${nivel} • ${titulo}`;
  document.getElementById('kpi-xp').textContent = `${xp} XP`;
  document.getElementById('kpi-avg-time').textContent = `${userStatsTempo.mediaSegPorQuestao || 0}s / questão`;

  const tr = currentUser.trajeto || { metaQuestoes: 300, casasTotais: 20 };
  const totalFeitas = userStatsTempo.totalQuestoes || 0;
  const metaQ = Number(tr.metaQuestoes) || 300;
  const casas = Number(tr.casasTotais) || 20;
  const casaAtual = Math.min(casas, Math.max(1, Math.floor((totalFeitas / metaQ) * casas) + 1));
  document.getElementById('kpi-board-step').textContent = `Casa ${casaAtual} de ${casas} (${totalFeitas}/${metaQ}q)`;
}

async function populateDisciplinesFilter() {
  const selDisc = document.getElementById('select-discipline');
  const prevVal = selDisc.value || 'ALL';
  try {
    const qRes = await apiCall({ action: 'getQuestions', id_prova: 'ALL', disciplina: 'ALL' });
    const setDisc = new Set();
    if (qRes.success && Array.isArray(qRes.questions)) {
      qRes.questions.forEach(q => {
        const d = String(q.disciplina || '').trim();
        if (d) setDisc.add(d);
      });
    }
    availableDisciplines = Array.from(setDisc).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    selDisc.innerHTML = '<option value="ALL">Todas as matérias (Geral + Específicas)</option>';
    availableDisciplines.forEach(d => {
      selDisc.innerHTML += `<option value="${d}">${d}</option>`;
    });
    if (Array.from(selDisc.options).some(opt => opt.value === prevVal)) {
      selDisc.value = prevVal;
    }
  } catch (err) {}
}

async function initLoggedArea() {
  document.getElementById('user-controls').classList.remove('hidden');
  updateHudDisplay();
  showView('dashboard');

  const examsRes = await apiCall({ action: 'getExams' });
  if (examsRes.success) {
    allExams = examsRes.exams || [];
    const sel = document.getElementById('select-exam');
    sel.innerHTML = '<option value="ALL">Todas as provas cadastradas</option>';
    allExams.forEach(ex => {
      sel.innerHTML += `<option value="${ex.id_prova}">${ex.banca || ''} ${ex.ano || ''} - ${ex.titulo} (${ex.total_questoes}q)</option>`;
    });
  }

  await populateDisciplinesFilter();

  const dashRes = await apiCall({ action: 'getDashboardData', id_usuario: currentUser.id });
  if (dashRes.success) {
    answeredMap = dashRes.answeredMap || {};
    userStatsTempo = dashRes.statsTempo || { totalSegundos: 0, totalQuestoes: 0, mediaSegPorQuestao: 0 };
    updateHudDisplay();
    renderDashboard(dashRes);
  }
}

function formatDuration(sec) {
  const s = Number(sec) || 0;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function renderDashboard(data) {
  const rBody = document.getElementById('ranking-body');
  rBody.innerHTML = data.ranking.length
    ? data.ranking.map((r, idx) => `
      <tr>
        <td>${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : (idx + 1) + 'º'}</td>
        <td>${r.nome}</td>
        <td>${r.simulados}</td>
        <td>${r.acertos}/${r.total_questoes}</td>
        <td><strong>${r.aproveitamento}%</strong></td>
      </tr>`).join('')
    : '<tr><td colspan="5">Nenhum resultado registrado.</td></tr>';

  const hBody = document.getElementById('history-body');
  hBody.innerHTML = data.historico.length
    ? data.historico.map(h => `
      <tr>
        <td>${h.data}</td>
        <td>${h.titulo_prova}</td>
        <td>${h.acertos}/${h.acertos + h.erros}</td>
        <td><strong>${h.percentual}%</strong></td>
        <td>${formatDuration(h.tempo_total_seg)}</td>
        <td>${h.media_seg_questao || 0}s/q</td>
        <td>${h.revisao_d7}</td>
      </tr>`).join('')
    : '<tr><td colspan="7">Nenhum treino realizado ainda.</td></tr>';
}

function updateModeUI() {
  const mode = document.getElementById('select-mode').value;
  if (mode === 'contra_relogio') {
    const qCount = Number(document.getElementById('select-limit').value) || 10;
    document.getElementById('select-time-limit').value = String(Math.min(180, Math.max(10, qCount * 2)));
  }
}

// ============================================================================
// ARENA MULTIPLAYER (BONECOS 3D, CUTUCAR E DESAFIAR)
// ============================================================================
async function loadArena() {
  const grid = document.getElementById('arena-players-grid');
  const feedEl = document.getElementById('arena-feed-list');
  grid.innerHTML = '<p class="muted">Carregando jogadores na Arena...</p>';

  const res = await apiCall({ action: 'getArenaData', id_usuario: currentUser.id });
  if (!res.success) {
    grid.innerHTML = '<p class="msg">Erro ao carregar Arena.</p>';
    return;
  }

  grid.innerHTML = res.players.map((p, idx) => {
    const isMe = String(p.id) === String(currentUser.id);
    const metaQ = (p.trajeto && p.trajeto.metaQuestoes) ? Number(p.trajeto.metaQuestoes) : 300;
    const casas = (p.trajeto && p.trajeto.casasTotais) ? Number(p.trajeto.casasTotais) : 20;
    const casaAtual = Math.min(casas, Math.max(1, Math.floor((p.totalQuestoes / metaQ) * casas) + 1));

    return `
      <div class="player-card ${isMe ? 'me' : ''}">
        <span class="badge-pill">#${idx + 1} • Nv. ${p.nivel} (${p.xp} XP)</span>
        ${buildAvatar3DSVG(p.avatar, 96)}
        <strong>${p.nome} ${isMe ? '(Você)' : ''}</strong>
        <small style="color:#0f766e; font-weight:700;">${p.titulo}</small>
        <small class="muted">Tabuleiro: Casa ${casaAtual}/${casas} • ${p.aproveitamento}% acerto • ${p.mediaSeg}s/q</small>
        ${!isMe ? `
          <div class="arena-actions">
            <button class="btn-outline-dark btn-sm" onclick="triggerArenaInteraction('${p.id}', '${p.nome}', 'CUTUCADA')">👉 Cutucar</button>
            <button class="btn-primary btn-sm" onclick="triggerArenaInteraction('${p.id}', '${p.nome}', 'DESAFIO')">⚔️ Desafiar</button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  feedEl.innerHTML = res.feed.length
    ? res.feed.map(f => `
      <div class="feed-item ${f.tipo === 'DESAFIO' ? 'desafio' : ''}">
        <strong>${f.tipo === 'DESAFIO' ? '⚔️ DESAFIO' : '👉 CUTUCADA'}</strong> • <small>${f.data}</small><br/>
        <b>${f.de_nome}</b> → <b>${f.para_nome}</b>: ${f.mensagem}
      </div>
    `).join('')
    : '<p class="muted">Nenhuma cutucada ou desafio registrado ainda. Seja o primeiro!</p>';
}

async function triggerArenaInteraction(targetId, targetName, tipo) {
  const msg = tipo === 'DESAFIO'
    ? `Desafiou ${targetName} para bater sua média de acertos e velocidade hoje!`
    : `Cutucou ${targetName}: "Bora resolver pelo menos 10 questões agora no EstudeJá!"`;

  const res = await apiCall({
    action: 'sendArenaAction',
    de_id: currentUser.id,
    de_nome: currentUser.nome,
    para_id: targetId,
    para_nome: targetName,
    tipo,
    mensagem: msg
  });

  if (res.success) {
    currentUser.xp = (Number(currentUser.xp) || 0) + 10;
    unlockTrophyLocal('gladiador_arena');
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    updateHudDisplay();
    alert(`${tipo === 'DESAFIO' ? 'Desafio' : 'Cutucada'} enviado para ${targetName}! (+10 XP)`);
    loadArena();
  }
}

// ============================================================================
// MEU PERFIL, AVATAR 3D, TABULEIRO RPG & TROFÉUS
// ============================================================================
function renderProfilePage() {
  const av = Object.assign({
    classe: 'enfermeiro_tatico',
    pele: '#f1c27d',
    cabelo: 'curto',
    corCabelo: '#1e293b',
    jaleco: '#0f766e',
    acessorio: 'estetoscopio'
  }, currentUser.avatar || {});

  document.getElementById('av-classe').value = av.classe;
  document.getElementById('av-cabelo').value = av.cabelo;
  document.getElementById('av-cor-cabelo').value = av.corCabelo;
  document.getElementById('av-pele').value = av.pele;
  document.getElementById('av-jaleco').value = av.jaleco;
  document.getElementById('av-acessorio').value = av.acessorio;
  document.getElementById('av-titulo').value = currentUser.titulo || 'Calouro da Saúde';

  const tr = Object.assign({
    metaTitulo: 'Rumo à Aprovação Militar & Concursos',
    metaQuestoes: 300,
    casasTotais: 20,
    personagemRPG: 'paladino_saude'
  }, currentUser.trajeto || {});

  document.getElementById('tr-meta-titulo').value = tr.metaTitulo;
  document.getElementById('tr-meta-questoes').value = tr.metaQuestoes;
  document.getElementById('tr-casas').value = String(tr.casasTotais);
  document.getElementById('tr-personagem').value = tr.personagemRPG;

  previewAvatar();
  renderBoardGame();
  renderTrophies();
}

function previewAvatar() {
  const av = {
    classe: document.getElementById('av-classe').value,
    cabelo: document.getElementById('av-cabelo').value,
    corCabelo: document.getElementById('av-cor-cabelo').value,
    pele: document.getElementById('av-pele').value,
    jaleco: document.getElementById('av-jaleco').value,
    acessorio: document.getElementById('av-acessorio').value
  };
  document.getElementById('avatar-3d-preview').innerHTML = buildAvatar3DSVG(av, 145);
}

function renderBoardGame() {
  const metaQ = Math.max(10, Number(document.getElementById('tr-meta-questoes').value) || 300);
  const casas = Number(document.getElementById('tr-casas').value) || 20;
  const charType = document.getElementById('tr-personagem').value;
  const charEmoji = charType === 'cavaleiro_edital' ? '⚔️' : (charType === 'mago_logica' ? '🔮' : '🩺');

  const feitas = userStatsTempo.totalQuestoes || 0;
  const casaAtual = Math.min(casas, Math.max(1, Math.floor((feitas / metaQ) * casas) + 1));

  const board = document.getElementById('board-rpg-visual');
  let html = '';
  for (let i = 1; i <= casas; i++) {
    const isCurrent = i === casaAtual;
    const isPassed = i < casaAtual;
    const isGoal = i === casas;
    let cls = 'board-tile';
    if (isCurrent) cls += ' current';
    else if (isPassed) cls += ' passed';
    else if (isGoal) cls += ' goal';

    let pawn = '';
    if (isCurrent) pawn = `<div class="tile-pawn">${charEmoji}</div>`;
    else if (isGoal) pawn = `<div class="tile-pawn">🏰</div>`;
    else if (isPassed) pawn = `<div class="tile-pawn" style="font-size:1rem;">✅</div>`;

    html += `<div class="${cls}"><span class="tile-num">Casa ${i}</span>${pawn}</div>`;
  }
  board.innerHTML = html;
  document.getElementById('board-status-text').textContent =
    `Progresso: ${feitas} de ${metaQ} questões concluídas • Seu personagem está na Casa ${casaAtual} de ${casas}.`;
}

function unlockTrophyLocal(trophyId) {
  if (!currentUser) return;
  if (!Array.isArray(currentUser.conquistas)) currentUser.conquistas = ['primeiro_passo'];
  if (!currentUser.conquistas.includes(trophyId)) {
    currentUser.conquistas.push(trophyId);
  }
}

function evaluateAutoTrophies(lastPercentual = 0) {
  unlockTrophyLocal('primeiro_passo');
  const totalQ = userStatsTempo.totalQuestoes || 0;
  if (totalQ >= 10) unlockTrophyLocal('bateria_10');
  if (totalQ >= 100) unlockTrophyLocal('centuriao_100');
  if (lastPercentual >= 80) unlockTrophyLocal('mira_sniper');
  if (totalQ >= 10 && userStatsTempo.mediaSegPorQuestao > 0 && userStatsTempo.mediaSegPorQuestao <= 60) {
    unlockTrophyLocal('velocista');
  }
  if ((Number(currentUser.xp) || 0) >= 1000) unlockTrophyLocal('marechal_xp');
}

function renderTrophies() {
  evaluateAutoTrophies();
  const unlocked = Array.isArray(currentUser.conquistas) ? currentUser.conquistas : ['primeiro_passo'];
  document.getElementById('trophies-counter').textContent = `${unlocked.length} / ${TROPHIES_CATALOG.length} Conquistas`;

  document.getElementById('trophies-grid').innerHTML = TROPHIES_CATALOG.map(t => {
    const isUnlocked = unlocked.includes(t.id);
    return `
      <div class="trophy-card ${isUnlocked ? 'unlocked' : ''}">
        <div class="trophy-icon">${t.icon}</div>
        <strong>${t.nome}</strong>
        <p class="muted" style="margin:6px 0;">${t.desc}</p>
        <small style="font-weight:700; color:${isUnlocked ? '#b45309' : '#64748b'};">
          ${isUnlocked ? 'DESBLOQUEADO' : 'BLOQUEADO'}
        </small>
      </div>
    `;
  }).join('');
}

async function saveProfileSettings() {
  const msg = document.getElementById('profile-msg');
  msg.style.color = '#0f766e';
  msg.textContent = 'Salvando configurações RPG...';

  const avatar = {
    classe: document.getElementById('av-classe').value,
    cabelo: document.getElementById('av-cabelo').value,
    corCabelo: document.getElementById('av-cor-cabelo').value,
    pele: document.getElementById('av-pele').value,
    jaleco: document.getElementById('av-jaleco').value,
    acessorio: document.getElementById('av-acessorio').value
  };

  const trajeto = {
    metaTitulo: document.getElementById('tr-meta-titulo').value.trim() || 'Rumo à Aprovação',
    metaQuestoes: Number(document.getElementById('tr-meta-questoes').value) || 300,
    casasTotais: Number(document.getElementById('tr-casas').value) || 20,
    personagemRPG: document.getElementById('tr-personagem').value
  };

  const titulo = document.getElementById('av-titulo').value;

  const res = await apiCall({
    action: 'saveProfileRPG',
    id_usuario: currentUser.id,
    titulo,
    avatar,
    trajeto,
    conquistas: currentUser.conquistas || ['primeiro_passo'],
    xp_bonus: 0
  });

  if (res.success) {
    currentUser.avatar = avatar;
    currentUser.trajeto = trajeto;
    currentUser.titulo = titulo;
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    updateHudDisplay();
    msg.style.color = '#15803d';
    msg.textContent = 'Avatar 3D, Título e Tabuleiro salvos com sucesso!';
  } else {
    msg.style.color = '#b91c1c';
    msg.textContent = res.message || 'Erro ao salvar perfil.';
  }
}

// ============================================================================
// SIMULADO COM CRONÔMETRO TOTAL, TEMPO POR QUESTÃO E MÉDIA
// ============================================================================
function renderExamsCatalog() {
  const container = document.getElementById('exams-catalog-list');
  if (!allExams.length) {
    container.innerHTML = '<p class="muted">Nenhuma prova cadastrada ainda. Clique em "+ Subir Nova Prova" para alimentar o banco.</p>';
    return;
  }
  container.innerHTML = allExams.map(ex => `
    <div class="exam-item-card">
      <div>
        <span class="badge-pill">${ex.banca || 'Prova'} • ${ex.ano || ''}</span>
        <h3 style="margin: 6px 0;">${ex.titulo}</h3>
        <p class="muted">${ex.cargo || 'Concursos'} • ${ex.total_questoes || 0} questões</p>
      </div>
      <button class="btn-primary" onclick="quickStartExam('${ex.id_prova}')">Resolver esta Prova</button>
    </div>
  `).join('');
}

function quickStartExam(idProva) {
  document.getElementById('select-exam').value = idProva;
  document.getElementById('select-mode').value = 'simulado';
  startQuiz();
}

async function startQuiz() {
  const mode = document.getElementById('select-mode').value;
  const idProva = document.getElementById('select-exam').value;
  const disciplina = document.getElementById('select-discipline').value;
  const answerFilter = document.getElementById('select-answer-filter').value;
  const limit = Number(document.getElementById('select-limit').value);
  const timeLimitMin = Number(document.getElementById('select-time-limit').value) || 0;

  const res = await apiCall({ action: 'getQuestions', id_prova: idProva, disciplina: 'ALL' });
  if (!res.success || !res.questions.length) {
    alert('Nenhuma questão encontrada para esse filtro. Importe uma prova primeiro!');
    return;
  }

  const targetDiscNorm = normalizeText(disciplina);
  const filterByDisc = Boolean(disciplina && disciplina !== 'ALL' && targetDiscNorm !== 'all');

  let pool = res.questions.filter(q => {
    if (filterByDisc) {
      const qDiscNorm = normalizeText(q.disciplina);
      if (!qDiscNorm || !qDiscNorm.includes(targetDiscNorm)) return false;
    }

    const status = answeredMap[q.id_questao];
    const foiRespondida = Boolean(status);
    if (answerFilter === 'UNANSWERED') return !foiRespondida;
    if (answerFilter === 'ANSWERED') return foiRespondida;
    if (answerFilter === 'WRONG') return status === 'ERRADA';
    if (answerFilter === 'CORRECT') return status === 'CORRETA';
    return true;
  });

  if (!pool.length) {
    alert('Nenhuma questão encontrada para a disciplina/filtro selecionado.');
    return;
  }

  if (mode === 'questoes' || mode === 'contra_relogio') {
    pool = pool.sort(() => Math.random() - 0.5);
  }

  quizQuestions = pool.slice(0, limit);
  userAnswers = {};
  questionTimes = {};
  currentIndex = 0;
  secondsElapsed = 0;
  questionSecondsElapsed = 0;
  maxQuizSeconds = timeLimitMin * 60;

  const examLabel = idProva === 'ALL' ? 'Banco de Provas' : document.getElementById('select-exam').selectedOptions[0].text;
  const discLabel = filterByDisc ? ` • ${disciplina}` : '';
  document.getElementById('quiz-title').textContent =
    (mode === 'questoes' ? `Bateria de Questões • ${examLabel}` : examLabel) + discLabel;

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    secondsElapsed++;
    questionSecondsElapsed++;
    const curQ = quizQuestions[currentIndex];
    if (curQ) {
      questionTimes[curQ.id_questao] = (questionTimes[curQ.id_questao] || 0) + 1;
    }

    if (maxQuizSeconds > 0) {
      const remaining = Math.max(0, maxQuizSeconds - secondsElapsed);
      document.getElementById('quiz-timer').textContent = formatDuration(remaining);
      if (remaining === 0) {
        alert('Tempo esgotado! O simulado será corrigido automaticamente.');
        finishQuiz();
        return;
      }
    } else {
      document.getElementById('quiz-timer').textContent = formatDuration(secondsElapsed);
    }

    document.getElementById('question-timer').textContent = formatDuration(questionTimes[curQ.id_questao] || 0);
    const avgNow = Math.round(secondsElapsed / (currentIndex + 1));
    document.getElementById('avg-question-timer').textContent = `${avgNow}s`;
  }, 1000);

  showView('quiz');
  renderQuestion();
}

function renderQuestion() {
  const q = quizQuestions[currentIndex];
  const prevStatus = answeredMap[q.id_questao];
  const tagStatus = prevStatus ? ` • Já respondida (${prevStatus.toLowerCase()})` : ' • Inédita';

  document.getElementById('quiz-progress').textContent =
    `Questão ${currentIndex + 1} de ${quizQuestions.length} • [${q.disciplina}]${tagStatus}`;

  document.getElementById('question-timer').textContent = formatDuration(questionTimes[q.id_questao] || 0);

  const container = document.getElementById('quiz-container');
  let altsHtml = '';
  ['A', 'B', 'C', 'D', 'E'].forEach(letter => {
    if (q.alternativas[letter]) {
      const isSelected = userAnswers[q.id_questao] === letter ? 'selected' : '';
      altsHtml += `
        <div class="option-item ${isSelected}" onclick="selectOption('${q.id_questao}', '${letter}')">
          <strong>(${letter})</strong>
          <span>${q.alternativas[letter]}</span>
        </div>`;
    }
  });

  container.innerHTML = `
    <p style="white-space: pre-wrap; line-height: 1.6;"><strong>${q.numero}.</strong> ${q.enunciado}</p>
    ${altsHtml}
  `;
}

function selectOption(idQuestao, letter) {
  userAnswers[idQuestao] = letter;
  renderQuestion();
}

function prevQuestion() {
  if (currentIndex > 0) { currentIndex--; questionSecondsElapsed = 0; renderQuestion(); }
}

function nextQuestion() {
  if (currentIndex < quizQuestions.length - 1) { currentIndex++; questionSecondsElapsed = 0; renderQuestion(); }
}

async function finishQuiz() {
  clearInterval(timerInterval);

  const semGab = quizQuestions.filter(q => !q.gabarito || q.gabarito === 'IA' || q.gabarito === '?');
  if (semGab.length > 0) {
    document.getElementById('result-summary').innerHTML = '<h2>Gemini resolvendo questões sem gabarito...</h2>';
    showView('result');
    const resAi = await apiCall({
      action: 'resolveMissingAnswers',
      questoes_sem_gabarito: semGab.slice(0, 20)
    });
    if (resAi.success && resAi.resolucoes) {
      resAi.resolucoes.forEach(item => {
        const target = quizQuestions.find(q => String(q.id_questao) === String(item.id_questao));
        if (target && item.gabarito) {
          target.gabarito = String(item.gabarito).trim().toUpperCase();
          target.comentario_base = item.justificativa || '';
        }
      });
    }
  }

  let acertos = 0;
  let erros = 0;
  const detalhes = [];

  quizQuestions.forEach(q => {
    const marcada = userAnswers[q.id_questao] || 'EM BRANCO';
    const gabaritoFinal = q.gabarito || 'N/D';
    const anulada = gabaritoFinal === 'ANULADA' || gabaritoFinal === 'N';
    const acertou = anulada || (gabaritoFinal !== 'N/D' && marcada === gabaritoFinal);
    if (acertou) acertos++; else erros++;

    if (marcada !== 'EM BRANCO' && gabaritoFinal !== 'N/D') {
      answeredMap[q.id_questao] = acertou ? 'CORRETA' : 'ERRADA';
    }

    detalhes.push({
      id_questao: q.id_questao,
      numero: q.numero,
      disciplina: q.disciplina,
      enunciado: q.enunciado,
      alternativas: q.alternativas,
      marcada,
      gabarito: gabaritoFinal,
      comentario_base: q.comentario_base || '',
      tempo_seg: questionTimes[q.id_questao] || 0,
      acertou
    });
  });

  const percentual = Math.round((acertos / quizQuestions.length) * 100);
