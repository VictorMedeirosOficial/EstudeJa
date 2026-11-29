const API_URL = 'https://script.google.com/macros/s/AKfycbyNZ_fYCbb0JQfO29pyQXJBL44CRHK4lbgL9VvpyVK96LZhWacYN2qrsBAovlH_vD-QcQ/exec';

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

let currentUser = null;
try { currentUser = JSON.parse(localStorage.getItem('estudeja_user') || 'null'); } catch (e) { localStorage.removeItem('estudeja_user'); }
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




function applyAdminPermissions() {
  const isAdmin = Boolean(currentUser && currentUser.perfil === 'admin');
  document.querySelectorAll('.admin-only').forEach(el => {
    el.classList.toggle('hidden', !isAdmin);
  });
}

window.onload = () => {
  if (currentUser) {
    initLoggedArea();
  } else {
    showView('auth');
  }
};

function showView(view) {
  if (view === 'import' && (!currentUser || currentUser.perfil !== 'admin')) {
    view = 'dashboard';
  }
  ['auth', 'dashboard', 'arena', 'profile', 'exams', 'import', 'quiz', 'result'].forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.classList.add('hidden');
  });
  document.getElementById('view-' + view).classList.remove('hidden');
  if (view === 'exams') renderExamsCatalog();
  if (view === 'arena') { initArenaBoardGame(); refreshMultiplayerRooms(); }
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
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (parseErr) {
      return {
        success: false,
        message: 'O servidor não retornou JSON válido. Verifique se a URL do Apps Script está publicada para "Qualquer pessoa".'
      };
    }
  } catch (err) {
    return {
      success: false,
      message: 'Erro de conexão com o Apps Script: ' + err.message
    };
  }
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

function setAuthMessage(text, type) {
  const msg = document.getElementById('auth-msg');
  if (!msg) return;
  if (!text) {
    msg.classList.add('hidden');
    msg.textContent = '';
    return;
  }
  msg.className = 'auth-alert ' + (type || 'info');
  msg.textContent = text;
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-login-submit');
  if (btn) { btn.disabled = true; btn.textContent = 'Entrando...'; }
  setAuthMessage('Verificando credenciais...', 'info');

  const res = await apiCall({
    action: 'login',
    login: document.getElementById('login-id').value.trim(),
    senha: document.getElementById('login-pass').value
  });

  if (btn) { btn.disabled = false; btn.textContent = 'Entrar na Plataforma'; }

  if (res && res.success) {
    setAuthMessage('', '');
    currentUser = res.user;
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    initLoggedArea();
  } else {
    setAuthMessage((res && res.message) ? res.message : 'Usuário/e-mail ou senha incorretos.', 'error');
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-reg-submit');
  if (btn) { btn.disabled = true; btn.textContent = 'Cadastrando...'; }
  setAuthMessage('Criando sua conta...', 'info');

  const res = await apiCall({
    action: 'register',
    nome: document.getElementById('reg-name').value.trim(),
    usuario: document.getElementById('reg-user').value.trim(),
    email: document.getElementById('reg-email').value.trim(),
    senha: document.getElementById('reg-pass').value
  });

  if (btn) { btn.disabled = false; btn.textContent = 'Cadastrar e Entrar'; }

  if (res && res.success) {
    setAuthMessage('', '');
    currentUser = res.user;
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    initLoggedArea();
  } else {
    setAuthMessage((res && res.message) ? res.message : 'Não foi possível criar a conta.', 'error');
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

  const elW = document.getElementById('welcome-user');
  const elL = document.getElementById('hud-level');
  const elT = document.getElementById('hud-title');
  if (elW) elW.textContent = currentUser.nome;
  if (elL) elL.textContent = `Nv. ${nivel}`;
  if (elT) elT.textContent = `${xp} XP`;

  const elKR = document.getElementById('kpi-rank');
  const elKX = document.getElementById('kpi-xp');
  const elKT = document.getElementById('kpi-avg-time');
  if (elKR) elKR.textContent = `Nv. ${nivel} • ${titulo}`;
  if (elKX) elKX.textContent = `${xp} XP`;
  if (elKT) elKT.textContent = `${userStatsTempo.mediaSegPorQuestao || 0}s / questão`;

  const tr = currentUser.trajeto || { metaQuestoes: 300, casasTotais: 20 };
  const totalFeitas = userStatsTempo.totalQuestoes || 0;
  const metaQ = Number(tr.metaQuestoes) || 300;
  const casas = Number(tr.casasTotais) || 20;
  const casaAtual = Math.min(casas, Math.max(1, Math.floor((totalFeitas / metaQ) * casas) + 1));
  document.getElementById('kpi-board-step').textContent = `Casa ${casaAtual} de ${casas} (${totalFeitas}/${metaQ}q)`;
}

function refreshAllDisciplineDropdowns(questionsList) {
  const setDisc = new Set(availableDisciplines || []);
  if (Array.isArray(questionsList)) {
    questionsList.forEach(q => {
      const d = String(q.disciplina || '').trim();
      if (d) setDisc.add(d);
    });
  }
  availableDisciplines = Array.from(setDisc).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const dropdownIds = ['select-discipline', 'arena-board-disc', 'quick-my-topic', 'quick-opp-topic'];
  dropdownIds.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value || 'ALL';
    sel.innerHTML = '<option value="ALL">Todas as matérias (Geral + Específicas)</option>';
    availableDisciplines.forEach(d => {
      sel.innerHTML += `<option value="${d}">${d}</option>`;
    });
    if (Array.from(sel.options).some(opt => opt.value === prev)) {
      sel.value = prev;
    }
  });

  const datalist = document.getElementById('disciplines-datalist');
  if (datalist) {
    datalist.innerHTML = availableDisciplines.map(d => `<option value="${d}"></option>`).join('');
  }
}

async function populateDisciplinesFilter() {
  try {
    const qRes = await apiCall({ action: 'getQuestions', id_prova: 'ALL', disciplina: 'ALL' });
    if (qRes.success && Array.isArray(qRes.questions)) {
      arenaQuestionBank = qRes.questions;
      availableDisciplines = [];
      refreshAllDisciplineDropdowns(qRes.questions);
    }
  } catch (err) {}
}

async function initLoggedArea() {
  document.getElementById('user-controls').classList.remove('hidden');
  applyAdminPermissions();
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
  const hBody = document.getElementById('history-body');
  if (!hBody) return;
  hBody.innerHTML = data.historico.length
    ? data.historico.slice(0, 10).map(h => `
      <tr>
        <td>${h.data}</td>
        <td>${h.titulo_prova}</td>
        <td><strong>${h.percentual}%</strong> (${h.acertos}/${h.acertos + h.erros})</td>
        <td>${h.media_seg_questao || 0}s/q</td>
        <td>${h.revisao_d7}</td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="muted">Nenhum treino realizado ainda.</td></tr>';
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
  const mediaSegQuestao = quizQuestions.length > 0 ? Math.round(secondsElapsed / quizQuestions.length) : 0;
  const idProva = document.getElementById('select-exam').value;
  const tituloProva = document.getElementById('quiz-title').textContent;

  lastResultPayload = detalhes;

  const submitRes = await apiCall({
    action: 'submitExam',
    id_usuario: currentUser.id,
    nome_usuario: currentUser.nome,
    id_prova: idProva,
    titulo_prova: tituloProva,
    acertos,
    erros,
    percentual,
    tempo_total_seg: secondsElapsed,
    media_seg_questao: mediaSegQuestao,
    respostas: detalhes.map(d => ({ id: d.id_questao, m: d.marcada, g: d.gabarito, ok: d.acertou, t: d.tempo_seg }))
  });

  if (submitRes.success && submitRes.rpg) {
    currentUser.xp = submitRes.rpg.xp;
    currentUser.nivel = submitRes.rpg.nivel;
    userStatsTempo.totalQuestoes = (userStatsTempo.totalQuestoes || 0) + quizQuestions.length;
    userStatsTempo.totalSegundos = (userStatsTempo.totalSegundos || 0) + secondsElapsed;
    userStatsTempo.mediaSegPorQuestao = Math.round(userStatsTempo.totalSegundos / userStatsTempo.totalQuestoes);
    evaluateAutoTrophies(percentual);
    localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
    updateHudDisplay();
  }

  const xpGanhoMsg = submitRes.xp_ganho ? ` • <strong>+${submitRes.xp_ganho} XP</strong> conquistados!` : '';

  document.getElementById('result-summary').innerHTML = `
    <h2>Resultado: ${percentual}% de aproveitamento ${xpGanhoMsg}</h2>
    <p><strong>Acertos:</strong> ${acertos} • <strong>Erros:</strong> ${erros} • <strong>Tempo Total:</strong> ${formatDuration(secondsElapsed)} • <strong>Média/Questão:</strong> ${mediaSegQuestao}s</p>
  `;

  document.getElementById('gemini-output').textContent = 'Clique em "Gerar Recapitulação com Gemini" para receber a análise detalhada das questões.';

  document.getElementById('gabarito-list').innerHTML = detalhes.map(d => `
    <div class="review-card ${d.acertou ? 'correct' : 'wrong'}">
      <strong>Questão ${d.numero} (${d.disciplina})</strong> —
      Sua resposta: <b>${d.marcada}</b> | Gabarito: <b>${d.gabarito}</b> • ⏱️ ${d.tempo_seg}s
      <p class="muted">${d.enunciado.substring(0, 200)}...</p>
      ${d.comentario_base ? `<p style="margin:6px 0 0; font-size:0.88rem;"><b>Nota:</b> ${d.comentario_base}</p>` : ''}
    </div>
  `).join('');

  showView('result');
}

async function requestGeminiExplanation() {
  const out = document.getElementById('gemini-output');
  const btn = document.getElementById('btn-gemini');
  btn.disabled = true;
  out.textContent = 'Gerando recapitulação comentada com Gemini...';

  const erradas = lastResultPayload.filter(q => !q.acertou);
  const alvo = (erradas.length > 0 ? erradas : lastResultPayload).slice(0, 15);

  const res = await apiCall({
    action: 'explainWithGemini',
    questoes_revisao: alvo
  });

  btn.disabled = false;
  out.textContent = res.success ? res.explanation : res.message;
}

// ============================================================================
// IMPORTADOR DE PROVAS & GABARITOS
// ============================================================================
function toggleImportMode() {
  const mode = document.getElementById('import-type').value;
  document.getElementById('raw-text-box').classList.toggle('hidden', mode !== 'full_exam_text');
}

function toggleGabaritoField() {
  const hasGab = document.getElementById('has-gabarito').value;
  const showGab = hasGab === 'yes';
  document.getElementById('gabarito-manual-box').classList.toggle('hidden', !showGab);
  document.getElementById('gabarito-file-box').classList.toggle('hidden', !showGab);
}

async function extractTextFromPdf(arrayBuffer) {
  if (!window.pdfjsLib) {
    throw new Error('Biblioteca PDF.js não carregada.');
  }
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    let lastY = null;
    let pageStr = '';
    for (const item of textContent.items) {
      const currentY = item.transform ? item.transform[5] : null;
      if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 5) {
        pageStr += '\n';
      } else if (pageStr.length > 0 && !pageStr.endsWith(' ') && !pageStr.endsWith('\n')) {
        pageStr += ' ';
      }
      pageStr += item.str;
      lastY = currentY;
    }
    fullText += pageStr + '\n\n';
  }
  return fullText;
}

async function readAnyFileContent(file) {
  if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    return await extractTextFromPdf(buffer);
  }
  return await file.text();
}

async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleFileSelected(event) {
  const file = event.target.files[0];
  if (!file) return;
  const statusEl = document.getElementById('file-status');
  const rawBox = document.getElementById('raw-exam-text');
  const importTypeSel = document.getElementById('import-type');
  const msgEl = document.getElementById('import-msg');

  msgEl.textContent = '';
  statusEl.textContent = `Lendo "${file.name}"...`;
  try {
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    lastSelectedPdfFile = isPdf ? file : null;

    const extracted = await readAnyFileContent(file);
    const trimmed = (extracted || '').trim();
    uploadedFileContent = trimmed;
    if (rawBox) rawBox.value = trimmed;

    if (file.name.toLowerCase().endsWith('.json')) {
      importTypeSel.value = 'json_file';
    } else {
      importTypeSel.value = 'full_exam_text';
    }
    toggleImportMode();

    if (isPdf && trimmed.length < 100) {
      statusEl.textContent = `PDF "${file.name}" escaneado/imagem (${trimmed.length} caracteres). Clique em "Extrair PDF com Gemini".`;
    } else {
      statusEl.textContent = `Prova carregada: ${file.name} (${trimmed.length} caracteres).`;
    }
  } catch (err) {
    statusEl.textContent = `Erro ao ler prova: ${err.message}`;
  }
}

async function extractPdfWithGemini() {
  const msgEl = document.getElementById('import-msg');
  const btnOcr = document.getElementById('btn-ocr-gemini');
  const rawBox = document.getElementById('raw-exam-text');
  const statusEl = document.getElementById('file-status');

  if (!lastSelectedPdfFile) {
    msgEl.style.color = '#b91c1c';
    msgEl.textContent = 'Selecione primeiro um arquivo PDF no campo "Anexar Arquivo da Prova".';
    return;
  }

  btnOcr.disabled = true;
  msgEl.style.color = '#0f766e';
  msgEl.textContent = 'Enviando PDF ao Gemini para extrair o texto das questões...';

  try {
    const base64Data = await fileToBase64(lastSelectedPdfFile);
    const res = await apiCall({
      action: 'extractTextFromPdfBase64',
      file_name: lastSelectedPdfFile.name,
      mime_type: 'application/pdf',
      base64_data: base64Data
    });

    btnOcr.disabled = false;
    if (res.success && res.text) {
      uploadedFileContent = res.text.trim();
      if (rawBox) rawBox.value = uploadedFileContent;
      statusEl.textContent = `Texto extraído via Gemini: ${lastSelectedPdfFile.name} (${uploadedFileContent.length} caracteres).`;
      msgEl.style.color = '#15803d';
      msgEl.textContent = 'Texto extraído com sucesso! Confira abaixo e clique em "Processar e Salvar".';
    } else {
      msgEl.style.color = '#b91c1c';
      msgEl.textContent = res.message || 'Não foi possível extrair o texto do PDF.';
    }
  } catch (err) {
    btnOcr.disabled = false;
    msgEl.style.color = '#b91c1c';
    msgEl.textContent = 'Erro ao extrair PDF com Gemini: ' + err.message;
  }
}

async function handleGabaritoFileSelected(event) {
  const file = event.target.files[0];
  if (!file) return;
  const statusEl = document.getElementById('gabarito-file-status');
  const gabBox = document.getElementById('input-gabarito-seq');

  statusEl.textContent = `Lendo gabarito "${file.name}"...`;
  try {
    const extracted = await readAnyFileContent(file);
    const parsedMap = parseManualGabaritoMap(extracted);
    const keys = Object.keys(parsedMap).map(Number).sort((a, b) => a - b);

    if (keys.length > 0) {
      gabBox.value = keys.map(k => `${k}-${parsedMap[k]}`).join(', ');
      statusEl.textContent = `Gabarito carregado: ${keys.length} respostas identificadas.`;
    } else {
      gabBox.value = extracted.trim();
      statusEl.textContent = `Arquivo "${file.name}" carregado.`;
    }
  } catch (err) {
    statusEl.textContent = `Erro ao ler gabarito: ${err.message}`;
  }
}

function parseManualGabaritoMap(seqStr) {
  const map = {};
  if (!seqStr || !seqStr.trim()) return map;

  if (seqStr.trim().startsWith('{') || seqStr.trim().startsWith('[')) {
    try {
      const obj = JSON.parse(seqStr);
      if (Array.isArray(obj)) {
        obj.forEach((item, idx) => {
          if (typeof item === 'string') map[idx + 1] = item.trim().toUpperCase();
          else if (item && item.numero && item.gabarito) map[Number(item.numero)] = String(item.gabarito).trim().toUpperCase();
        });
        return map;
      } else if (typeof obj === 'object') {
        Object.entries(obj).forEach(([k, v]) => {
          const num = Number(String(k).replace(/\D/g, ''));
          if (num && typeof v === 'string') map[num] = v.trim().toUpperCase();
        });
        if (Object.keys(map).length > 0) return map;
      }
    } catch (e) {}
  }

  const pairs = seqStr.match(/(?:Q|QUEST[ÃA]O)?\s*0*(\d+)\s*[-:=.)\s]\s*(ANULADA|[A-Ea-eN])\b/gi);
  if (pairs && pairs.length > 0) {
    pairs.forEach(p => {
      const m = p.match(/(?:Q|QUEST[ÃA]O)?\s*0*(\d+)\s*[-:=.)\s]\s*(ANULADA|[A-Ea-eN])\b/i);
      if (m) {
        const num = Number(m[1]);
        const val = m[2].toUpperCase();
        if (num > 0 && num <= 200) map[num] = val;
      }
    });
    return map;
  }

  const lettersOnly = seqStr.replace(/[^A-Ea-e]/g, '').toUpperCase();
  if (lettersOnly.length >= 5) {
    for (let i = 0; i < lettersOnly.length; i++) {
      map[i + 1] = lettersOnly[i];
    }
  }
  return map;
}

function parseQuestionsFromText(text, examId, gabMap, useAiWhenEmpty, customDiscipline) {
  const defaultGab = useAiWhenEmpty ? 'IA' : '';
  const blocks = text.split(/\n(?=\s*(?:QUEST[ÃA]O\s+)?\d+[.)\-]\s)/i);
  const questions = [];

  blocks.forEach((blk, index) => {
    const clean = blk.trim();
    if (!clean) return;
    const numMatch = clean.match(/^(?:QUEST[ÃA]O\s+)?(\d+)[.)\-]?/i);
    const numero = numMatch ? Number(numMatch[1]) : (index + 1);

    const altA = (clean.match(/\(?A\)?[.)]\s*([\s\S]*?)(?=\n\s*\(?B\)?[.)]|$)/i) || [])[1] || '';
    const altB = (clean.match(/\(?B\)?[.)]\s*([\s\S]*?)(?=\n\s*\(?C\)?[.)]|$)/i) || [])[1] || '';
    const altC = (clean.match(/\(?C\)?[.)]\s*([\s\S]*?)(?=\n\s*\(?D\)?[.)]|$)/i) || [])[1] || '';
    const altD = (clean.match(/\(?D\)?[.)]\s*([\s\S]*?)(?=\n\s*\(?E\)?[.)]|$)/i) || [])[1] || '';
    const altE = (clean.match(/\(?E\)?[.)]\s*([\s\S]*?)$/i) || [])[1] || '';

    const enunciado = clean.split(/\n\s*\(?A\)?[.)]/i)[0].replace(/^(?:QUEST[ÃA]O\s+)?\d+[.)\-]\s*/i, '').trim();

    if (enunciado && (altA || altB)) {
      questions.push({
        id_questao: `${examId}-Q${numero}`,
        id_prova: examId,
        numero,
        disciplina: customDiscipline || 'Conhecimentos Gerais',
        enunciado,
        alt_a: altA.trim(),
        alt_b: altB.trim(),
        alt_c: altC.trim(),
        alt_d: altD.trim(),
        alt_e: altE.trim(),
        gabarito: gabMap[numero] || defaultGab,
        comentario_base: ''
      });
    }
  });

  return questions;
}

async function processAndImport() {
  const msg = document.getElementById('import-msg');
  const btn = document.getElementById('btn-import');
  const importType = document.getElementById('import-type').value;
  const useAiWhenEmpty = document.getElementById('has-gabarito').value === 'no_ai';
  const gabMap = parseManualGabaritoMap(document.getElementById('input-gabarito-seq').value);

  const customTitle = document.getElementById('meta-exam-title').value.trim();
  const customBanca = document.getElementById('meta-exam-banca').value.trim();
  const customDisc = (document.getElementById('meta-exam-discipline') ? document.getElementById('meta-exam-discipline').value : '').trim();
  const rawVal = (document.getElementById('raw-exam-text') ? document.getElementById('raw-exam-text').value : '').trim();
  const content = (rawVal || uploadedFileContent || '').trim();

  if (!content) {
    msg.style.color = '#b91c1c';
    msg.textContent = 'Anexe um arquivo ou cole o conteúdo da prova antes de enviar.';
    return;
  }

  btn.disabled = true;
  msg.style.color = '#0f766e';
  msg.textContent = 'Processando e enviando para o Google Sheets...';

  try {
    let payload = null;

    if (importType === 'json_file' || content.startsWith('{')) {
      const parsed = JSON.parse(content);
      const exam = parsed.exam || {
        id_prova: 'PROVA-' + Date.now(),
        titulo: customTitle || 'Prova Importada',
        banca: customBanca || 'Banca',
        ano: new Date().getFullYear(),
        cargo: 'Concursos',
        area: 'Multidisciplinar',
        total_questoes: (parsed.questions || []).length
      };
      if (customTitle) exam.titulo = customTitle;
      if (customBanca) exam.banca = customBanca;

      const questions = (parsed.questions || []).map((q, i) => ({
        ...q,
        id_prova: exam.id_prova,
        disciplina: q.disciplina || customDisc || 'Conhecimentos Gerais',
        gabarito: gabMap[q.numero] || q.gabarito || (useAiWhenEmpty ? 'IA' : '')
      }));
      payload = { exam, questions };
    } else {
      const examId = 'PROVA-' + Date.now();
      const questions = parseQuestionsFromText(content, examId, gabMap, useAiWhenEmpty, customDisc);
      if (!questions.length) {
        throw new Error('Não foi possível identificar questões numeradas com alternativas A-E no texto.');
      }
      payload = {
        exam: {
          id_prova: examId,
          titulo: customTitle || 'Prova Completa Anexada',
          banca: customBanca || 'Banca / Concurso',
          ano: new Date().getFullYear(),
          cargo: 'Concursos',
          area: 'Multidisciplinar',
          total_questoes: questions.length
        },
        questions
      };
    }

    const res = await apiCall({
      action: 'importQuestionsBatch',
      id_usuario: currentUser ? currentUser.id : '',
      exam: payload.exam,
      questions: payload.questions
    });

    btn.disabled = false;
    if (res.success) {
      unlockTrophyLocal('mecenas_provas');
      if (currentUser) {
        currentUser.xp = (Number(currentUser.xp) || 0) + 150;
        localStorage.setItem('estudeja_user', JSON.stringify(currentUser));
      }
      msg.style.color = '#15803d';
      msg.textContent = `${res.imported} questões salvas na prova "${payload.exam.titulo}"! (+150 XP e Troféu Mecenas desbloqueado)`;
      uploadedFileContent = '';
      lastSelectedPdfFile = null;
      await initLoggedArea();
    } else {
      msg.style.color = '#b91c1c';
      msg.textContent = res.message;
    }
  } catch (err) {
    btn.disabled = false;
    msg.style.color = '#b91c1c';
    msg.textContent = 'Erro ao processar arquivo: ' + err.message;
  }
}


// ============================================================================
// ARENA v12: TABULEIRO 60 CASAS, DADOS, PRENDAS, PROPOSTAS, DUELOS, QUIZ RÁPIDO & CHAT
// ============================================================================
let arenaQuestionBank = [];
let arenaBoardState = {
  players: [],
  turnIndex: 0,
  jumpingPlayerId: null,
  boardTypes: [],
  logs: []
};
let quickDuelState = null;

const PRENDAS_LIST = [
  { titulo: 'Prenda do Plantão', texto: 'Escreva no Chat da Arena 1 dica ou macete rápido de estudo para os colegas (ou perca 15 pts)!', ptsDelta: 15 },
  { titulo: 'Esqueceu o Estetoscópio!', texto: 'Volte 2 casas para buscar seu material de plantão.', moveDelta: -2 },
  { titulo: 'Revisão Relâmpago', texto: 'Você caiu em uma pegadinha de banca! Perca 20 pontos de arena.', ptsDelta: -20 },
  { titulo: 'Café da Madrugada', texto: 'Energia extra! Ganhe +25 pontos e avance 1 casa.', ptsDelta: 25, moveDelta: 1 }
];

const PROPOSTAS_LIST = [
  { titulo: 'Baú da UTI (Atalho)', texto: 'Você encontrou um protocolo ouro! Aceita pular +3 casas agora?', type: 'jump', val: 3 },
  { titulo: 'Aposta Dobrada', texto: 'Proposta: pague 20 pts agora para tentar uma questão bônus que vale +60 pts e +2 casas?', type: 'bet', cost: 20, reward: 60 },
  { titulo: 'Escudo do Aprovado', texto: 'Você ganhou +40 pontos de bônus estratégico!', type: 'bonus', val: 40 }
];

function buildBoard60Types() {
  const types = [];
  for (let i = 1; i <= 60; i++) {
    if (i === 60) types.push('final');
    else if (i % 10 === 0) types.push('duelo');
    else if (i % 7 === 0) types.push('prenda');
    else if (i % 9 === 0) types.push('proposta');
    else if (i % 3 === 0) types.push('desafio');
    else types.push('facil');
  }
  return types;
}

function switchArenaSubtab(tab) {
  ['board', 'quick', 'social'].forEach(t => {
    const p = document.getElementById('arena-panel-' + t);
    const b = document.getElementById('subtab-' + t);
    if (p) p.classList.toggle('hidden', t !== tab);
    if (b) b.classList.toggle('active-nav', t === tab);
  });
  if (tab === 'social') loadArenaSocialOnly();
}

async function ensureArenaQuestionsLoaded() {
  if (arenaQuestionBank.length > 0) {
    refreshAllDisciplineDropdowns(arenaQuestionBank);
    return arenaQuestionBank;
  }
  const res = await apiCall({ action: 'getQuestions', id_prova: 'ALL', disciplina: 'ALL' });
  if (res.success && Array.isArray(res.questions)) {
    arenaQuestionBank = res.questions;
    refreshAllDisciplineDropdowns(arenaQuestionBank);
  }
  return arenaQuestionBank;
}

function syncArenaSelectors() {
  const selBoardDisc = document.getElementById('arena-board-disc');
  const selMy = document.getElementById('quick-my-topic');
  const selOpp = document.getElementById('quick-opp-topic');
  const opts = '<option value="ALL">Todas as matérias</option>' +
    availableDisciplines.map(d => `<option value="${d}">${d}</option>`).join('');
  if (selBoardDisc) selBoardDisc.innerHTML = opts;
  if (selMy) selMy.innerHTML = opts;
  if (selOpp) selOpp.innerHTML = opts;
}

async function initArenaBoardGame() {
  await ensureArenaQuestionsLoaded();
  syncArenaSelectors();
  const count = Number(document.getElementById('arena-player-count')?.value || 2);
  const myAvatar = currentUser.avatar || { classe: 'enfermeiro_tatico', pele: '#f1c27d', cabelo: 'curto', corCabelo: '#1e293b', jaleco: '#0f766e', acessorio: 'estetoscopio' };

  const botAvatars = [
    { classe: 'oficial_militar', pele: '#c68642', cabelo: 'topete', corCabelo: '#0f172a', jaleco: '#1e3a8a', acessorio: 'boina' },
    { classe: 'estrategista_tech', pele: '#fde0c2', cabelo: 'longo', corCabelo: '#7c2d12', jaleco: '#7c3aed', acessorio: 'oculos' }
  ];

  const players = [
    { id: currentUser.id, nome: currentUser.nome + ' (Você)', isBot: false, pos: 1, pts: 100, avatar: myAvatar }
  ];
  if (count >= 2) {
    players.push({ id: 'BOT-1', nome: 'Tenente Rival', isBot: true, pos: 1, pts: 100, avatar: botAvatars[0] });
  }
  if (count >= 3) {
    players.push({ id: 'BOT-2', nome: 'Estrategista Alfa', isBot: true, pos: 1, pts: 100, avatar: botAvatars[1] });
  }

  arenaBoardState = {
    players,
    turnIndex: 0,
    jumpingPlayerId: null,
    boardTypes: buildBoard60Types(),
    logs: ['🎲 Partida iniciada! Chegue primeiro à Casa 60 para vencer.']
  };

  renderArenaBoard60();
  loadArenaChatAndSocial();
}

function addArenaLog(msg) {
  arenaBoardState.logs.unshift(msg);
  arenaBoardState.logs = arenaBoardState.logs.slice(0, 20);
  const el = document.getElementById('arena-game-log');
  if (el) el.innerHTML = arenaBoardState.logs.map(l => `<div>• ${l}</div>`).join('');
}

function renderArenaBoard60() {
  const strip = document.getElementById('arena-turn-strip');
  if (strip) {
    strip.innerHTML = arenaBoardState.players.map((p, idx) => {
      const isTurn = idx === arenaBoardState.turnIndex;
      const animClass = arenaBoardState.jumpingPlayerId === p.id ? 'pawn-jumping' : 'pawn-idle';
      return `
        <div class="turn-player-pill ${isTurn ? 'active-turn' : ''}">
          <div class="${animClass}">${buildAvatar3DSVG(p.avatar, 48)}</div>
          <div>
            <strong>${p.nome}</strong><br/>
            <small class="muted">Casa <b>${p.pos}/60</b> • ⭐ ${p.pts} pts ${isTurn ? '• <b>Sua vez!</b>' : ''}</small>
          </div>
        </div>
      `;
    }).join('');
  }

  if (window.Arena3D && typeof window.Arena3D.renderBoard === 'function') {
    window.Arena3D.renderBoard(arenaBoardState, buildAvatar3DSVG);
  }

  const logEl = document.getElementById('arena-game-log');
  if (logEl) logEl.innerHTML = arenaBoardState.logs.map(l => `<div>• ${l}</div>`).join('');
}

async function animatePlayerJump(player, targetPos) {
  const clamped = Math.max(1, Math.min(60, targetPos));
  arenaBoardState.jumpingPlayerId = player.id;
  const step = clamped >= player.pos ? 1 : -1;
  while (player.pos !== clamped) {
    player.pos += step;
    renderArenaBoard60();
    await new Promise(r => setTimeout(r, 260));
  }
  arenaBoardState.jumpingPlayerId = null;
  renderArenaBoard60();

  if (player.pos >= 60) {
    addArenaLog(`🏆 ${player.nome} alcançou a Casa 60 e VENCEU a partida!`);
    alert(`🏆 ${player.nome} chegou na Casa 60 e venceu o Tabuleiro da Arena!`);
  }
}

function getRandomArenaQuestion(discFilter) {
  const target = normalizeText(discFilter);
  let pool = arenaQuestionBank;
  if (discFilter && discFilter !== 'ALL') {
    const filtered = arenaQuestionBank.filter(q => normalizeText(q.disciplina).includes(target));
    if (filtered.length > 0) pool = filtered;
  }
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function closeArenaModal() {
  document.getElementById('arena-modal').classList.add('hidden');
}

function advanceBoardTurn() {
  arenaBoardState.turnIndex = (arenaBoardState.turnIndex + 1) % arenaBoardState.players.length;
  renderArenaBoard60();
  pushRoomStateToServer();
  const nextP = arenaBoardState.players[arenaBoardState.turnIndex];
  if (nextP && nextP.isBot && nextP.pos < 60) {
    setTimeout(() => runBotBoardTurn(nextP), 900);
  }
}

async function runBotBoardTurn(bot) {
  const dice = Math.floor(Math.random() * 6) + 1;
  const acertou = Math.random() < 0.65;
  if (acertou) {
    bot.pts += 20;
    addArenaLog(`🤖 ${bot.nome} tirou ${dice} no dado, acertou a questão e pulou para a Casa ${Math.min(60, bot.pos + dice)}!`);
    await animatePlayerJump(bot, bot.pos + dice);
  } else {
    addArenaLog(`🤖 ${bot.nome} tirou ${dice}, mas errou a questão e ficou parado na Casa ${bot.pos}.`);
  }
  advanceBoardTurn();
}

async function rollArenaDice() {
  if (!arenaBoardState.players.length) await initArenaBoardGame();
  const player = arenaBoardState.players[arenaBoardState.turnIndex];
  if (!player || player.isBot) return;

  const dice = Math.floor(Math.random() * 6) + 1;
  if (window.Arena3D && typeof window.Arena3D.animateDice === 'function') {
    await window.Arena3D.animateDice(dice);
  }
  const nextTileIndex = Math.min(60, player.pos + dice);
  const tileType = arenaBoardState.boardTypes[nextTileIndex - 1] || 'facil';
  const disc = document.getElementById('arena-board-disc')?.value || 'ALL';

  addArenaLog(`🎲 ${player.nome} rolou o dado e tirou ${dice} (alvo: Casa ${nextTileIndex}).`);

  if (tileType === 'prenda') {
    const prenda = PRENDAS_LIST[Math.floor(Math.random() * PRENDAS_LIST.length)];
    showArenaModal('🎭 Casa Prenda!', `Casa ${nextTileIndex}`, `
      <p><strong>${prenda.titulo}</strong></p>
      <p>${prenda.texto}</p>
    `, `<button class="btn-primary" onclick="resolvePrenda(${dice}, ${prenda.ptsDelta || 0}, ${prenda.moveDelta || 0})">Cumprir Prenda</button>`);
    return;
  }

  if (tileType === 'proposta') {
    const prop = PROPOSTAS_LIST[Math.floor(Math.random() * PROPOSTAS_LIST.length)];
    showArenaModal('🎁 Proposta Especial!', `Casa ${nextTileIndex}`, `
      <p><strong>${prop.titulo}</strong></p>
      <p>${prop.texto}</p>
    `, `
      <button class="btn-outline-dark" onclick="closeArenaModal(); advanceBoardTurn();">Recusar</button>
      <button class="btn-primary" onclick="resolveProposta('${prop.type}', ${prop.val || 0}, ${prop.cost || 0}, ${prop.reward || 0}, ${dice})">Aceitar Proposta</button>
    `);
    return;
  }

  if (tileType === 'duelo' && arenaBoardState.players.length > 1) {
    openChallengeModal(dice);
    return;
  }

  const q = getRandomArenaQuestion(disc);
  if (!q) {
    await animatePlayerJump(player, player.pos + dice);
    advanceBoardTurn();
    return;
  }

  const labelTipo = tileType === 'desafio' ? '🔵 Desafio (Média/Difícil — +35 pts)' : '🟢 Casa Fácil (+20 pts)';
  const ptsGain = tileType === 'desafio' ? 35 : 20;

  let altsHtml = '';
  ['A', 'B', 'C', 'D', 'E'].forEach(l => {
    if (q.alternativas[l]) {
      altsHtml += `<div class="option-item" onclick="answerBoardQuestion('${l}', '${q.gabarito}', ${dice}, ${ptsGain})"><strong>(${l})</strong><span>${q.alternativas[l]}</span></div>`;
    }
  });

  showArenaModal(`🎲 Dado: ${dice} — Responda para avançar!`, labelTipo, `
    <p style="white-space:pre-wrap; line-height:1.5;"><strong>[${q.disciplina}]</strong> ${q.enunciado}</p>
    ${altsHtml}
  `, `<button class="btn-outline-dark" onclick="closeArenaModal(); advanceBoardTurn();">Pular (ficar parado)</button>`);
}

function showArenaModal(title, badge, bodyHtml, footerHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-badge').textContent = badge;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-footer').innerHTML = footerHtml;
  document.getElementById('arena-modal').classList.remove('hidden');
}

async function answerBoardQuestion(chosen, gabarito, dice, ptsGain) {
  closeArenaModal();
  const player = arenaBoardState.players[arenaBoardState.turnIndex];
  if (chosen === gabarito || !gabarito || gabarito === 'ANULADA') {
    player.pts += ptsGain;
    addArenaLog(`✅ ${player.nome} ACERTOU! Ganhou +${ptsGain} pts e pulou ${dice} casas.`);
    await animatePlayerJump(player, player.pos + dice);
  } else {
    addArenaLog(`❌ ${player.nome} errou (Gabarito: ${gabarito}) e ficou parado na Casa ${player.pos}.`);
  }
  advanceBoardTurn();
}

async function resolvePrenda(dice, ptsDelta, moveDelta) {
  closeArenaModal();
  const player = arenaBoardState.players[arenaBoardState.turnIndex];
  player.pts = Math.max(0, player.pts + ptsDelta);
  addArenaLog(`🎭 ${player.nome} cumpriu a prenda (${ptsDelta >= 0 ? '+' : ''}${ptsDelta} pts).`);
  await animatePlayerJump(player, player.pos + dice + moveDelta);
  advanceBoardTurn();
}

async function resolveProposta(type, val, cost, reward, dice) {
  closeArenaModal();
  const player = arenaBoardState.players[arenaBoardState.turnIndex];
  if (type === 'jump') {
    addArenaLog(`🎁 ${player.nome} usou o Atalho da UTI e avançou +${val} casas!`);
    await animatePlayerJump(player, player.pos + dice + val);
  } else if (type === 'bonus') {
    player.pts += val;
    addArenaLog(`🎁 ${player.nome} recebeu +${val} pontos do baú!`);
    await animatePlayerJump(player, player.pos + dice);
  } else if (type === 'bet') {
    if (player.pts >= cost) {
      player.pts -= cost;
      player.pts += reward;
      addArenaLog(`🎁 ${player.nome} venceu a Aposta Dobrada (+${reward - cost} pts líquidos)!`);
      await animatePlayerJump(player, player.pos + dice + 2);
    }
  }
  advanceBoardTurn();
}

function openChallengeModal(diceBonus = 0) {
  if (arenaBoardState.players.length < 2) {
    alert('Selecione 2 ou 3 jogadores no topo do tabuleiro para desafiar um adversário!');
    return;
  }
  const me = arenaBoardState.players[0];
  const opp = arenaBoardState.players[1];
  const disc = document.getElementById('arena-board-disc')?.value || 'ALL';
  const q = getRandomArenaQuestion(disc);

  showArenaModal('⚔️ Desafio no Tabuleiro!', 'Duelo Direto', `
    <p>Você desafiou <strong>${opp.nome}</strong>!</p>
    <p class="muted">Regra: O adversário pode <strong>pagar 30 pontos</strong> para pular, ou <strong>responder a questão escolhida</strong>. Se ele acertar, você volta 1 casa; se ele errar, você avança +1 casa!</p>
    <div style="background:#f8fafc; padding:10px; border-radius:10px; margin-top:8px; font-size:0.86rem;">
      <strong>Questão lançada ao adversário:</strong><br/>${q ? q.enunciado.substring(0, 180) + '...' : 'Questão surpresa da Arena'}
    </div>
  `, `
    <button class="btn-outline-dark" onclick="resolveDuelChoice('pay', ${diceBonus})">Adversário Paga 30 pts para Pular</button>
    <button class="btn-primary" onclick="resolveDuelChoice('answer', ${diceBonus})">Adversário Responde a Questão</button>
  `);
}

async function resolveDuelChoice(choice, diceBonus) {
  closeArenaModal();
  const me = arenaBoardState.players[0];
  const opp = arenaBoardState.players[1];

  if (choice === 'pay') {
    opp.pts = Math.max(0, opp.pts - 30);
    me.pts += 30;
    addArenaLog(`💰 ${opp.nome} pagou 30 pts para pular o desafio de ${me.nome}!`);
    renderArenaBoard60();
  } else {
    const oppAcertou = Math.random() < 0.45;
    if (oppAcertou) {
      addArenaLog(`🛡️ ${opp.nome} ACERTOU seu desafio! Você voltou 1 casa.`);
      await animatePlayerJump(me, me.pos - 1);
    } else {
      me.pts += 25;
      addArenaLog(`⚔️ ${opp.nome} ERROU seu desafio! Você avançou +1 casa e ganhou +25 pts!`);
      await animatePlayerJump(me, me.pos + 1 + (diceBonus ? 1 : 0));
    }
  }
  advanceBoardTurn();
}

// ============================================================================
// CHAT DA ARENA
// ============================================================================
async function loadArenaChatAndSocial() {
  const res = await apiCall({ action: 'getArenaData', id_usuario: currentUser.id });
  if (!res.success) return;

  const chatBox = document.getElementById('arena-chat-box');
  if (chatBox) {
    const chats = (res.feed || []).filter(f => f.tipo === 'CHAT' || f.tipo === 'DESAFIO' || f.tipo === 'CUTUCADA').slice(0, 20).reverse();
    chatBox.innerHTML = chats.length
      ? chats.map(c => {
          const isMe = String(c.de_id) === String(currentUser.id);
          return `<div class="chat-bubble ${isMe ? 'me' : ''}"><strong>${c.de_nome}</strong> <small class="muted">${c.data}</small><br/>${c.mensagem}</div>`;
        }).join('')
      : '<p class="muted">Nenhuma mensagem ainda. Mande um oi para a turma!</p>';
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  // Popular adversários no Quiz Rápido
  const selOpp = document.getElementById('quick-opponent');
  if (selOpp && res.players) {
    selOpp.innerHTML = '<option value="BOT_TENENTE">Tenente Rival (IA)</option>' +
      res.players.filter(p => String(p.id) !== String(currentUser.id))
        .map(p => `<option value="${p.id}">${p.nome} (Nv.${p.nivel})</option>`).join('');
  }
}

async function sendArenaChat(e) {
  e.preventDefault();
  const inp = document.getElementById('arena-chat-input');
  const text = inp.value.trim();
  if (!text) return;
  inp.value = '';

  await apiCall({
    action: 'sendArenaAction',
    de_id: currentUser.id,
    de_nome: currentUser.nome,
    para_id: 'ARENA',
    para_nome: 'Todos',
    tipo: 'CHAT',
    mensagem: text
  });
  loadArenaChatAndSocial();
}

// ============================================================================
// QUIZ RÁPIDO (DUELO POR ASSUNTO — 5 QUESTÕES)
// ============================================================================
async function startQuickDuel() {
  await ensureArenaQuestionsLoaded();
  const myTopic = document.getElementById('quick-my-topic').value;
  const oppTopic = document.getElementById('quick-opp-topic').value;
  const oppName = document.getElementById('quick-opponent').selectedOptions[0].text;

  const qList = [];
  for (let i = 0; i < 5; i++) {
    const t = i % 2 === 0 ? myTopic : oppTopic;
    const q = getRandomArenaQuestion(t);
    if (q) qList.push(q);
  }
  if (!qList.length) {
    alert('Importe questões primeiro para jogar o Quiz Rápido!');
    return;
  }

  quickDuelState = {
    oppName,
    questions: qList,
    idx: 0,
    myScore: 0,
    oppScore: 0
  };
  document.getElementById('quick-duel-stage').classList.remove('hidden');
  renderQuickDuelQuestion();
}

function renderQuickDuelQuestion() {
  const st = quickDuelState;
  document.getElementById('quick-duel-score').innerHTML = `
    <div>👤 <strong>${currentUser.nome}:</strong> ${st.myScore} pts</div>
    <div>Rodada ${st.idx + 1} / ${st.questions.length}</div>
    <div>⚔️ <strong>${st.oppName}:</strong> ${st.oppScore} pts</div>
  `;

  const q = st.questions[st.idx];
  let alts = '';
  ['A', 'B', 'C', 'D', 'E'].forEach(l => {
    if (q.alternativas[l]) {
      alts += `<div class="option-item" onclick="answerQuickDuel('${l}')"><strong>(${l})</strong><span>${q.alternativas[l]}</span></div>`;
    }
  });

  document.getElementById('quick-duel-question').innerHTML = `
    <p style="white-space:pre-wrap; line-height:1.55;"><strong>[${q.disciplina}]</strong> ${q.enunciado}</p>
    ${alts}
  `;
}

function answerQuickDuel(chosen) {
  const st = quickDuelState;
  const q = st.questions[st.idx];
  if (chosen === q.gabarito || !q.gabarito) st.myScore += 20;
  if (Math.random() < 0.6) st.oppScore += 20;

  st.idx++;
  if (st.idx < st.questions.length) {
    renderQuickDuelQuestion();
  } else {
    const won = st.myScore >= st.oppScore;
    document.getElementById('quick-duel-score').innerHTML = `
      <div>👤 <strong>${currentUser.nome}:</strong> ${st.myScore} pts</div>
      <div>${won ? '🏆 VOCÊ VENCEU!' : '⚔️ FIM DO DUELO'}</div>
      <div>⚔️ <strong>${st.oppName}:</strong> ${st.oppScore} pts</div>
    `;
    document.getElementById('quick-duel-question').innerHTML = `
      <div class="card mt-10">
        <h3>${won ? 'Parabéns! Vitória no Quiz Rápido (+100 XP)' : 'Bom treino! Tente uma revanche agora.'}</h3>
        <button class="btn-primary mt-10" onclick="startQuickDuel()">🔄 Jogar Revanche</button>
      </div>
    `;
  }
}

async function loadArenaSocialOnly() {
  const grid = document.getElementById('arena-players-grid');
  const feedEl = document.getElementById('arena-feed-list');
  const res = await apiCall({ action: 'getArenaData', id_usuario: currentUser.id });
  if (!res.success) return;

  grid.innerHTML = res.players.map((p, idx) => {
    const isMe = String(p.id) === String(currentUser.id);
    return `
      <div class="player-card ${isMe ? 'me' : ''}">
        <span class="badge-pill">#${idx + 1} • Nv. ${p.nivel} (${p.xp} XP)</span>
        <div class="pawn-idle">${buildAvatar3DSVG(p.avatar, 92)}</div>
        <strong>${p.nome} ${isMe ? '(Você)' : ''}</strong>
        <small style="color:#0f766e; font-weight:700;">${p.titulo}</small>
        <small class="muted">${p.aproveitamento}% acerto • ${p.mediaSeg}s/q</small>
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
        <strong>${f.tipo}</strong> • <small>${f.data}</small><br/>
        <b>${f.de_nome}</b> → <b>${f.para_nome}</b>: ${f.mensagem}
      </div>
    `).join('')
    : '<p class="muted">Nenhuma interação recente.</p>';
}


let activeRoomId = null;
let roomPollInterval = null;

function stopRoomPolling() {
  if (roomPollInterval) {
    clearInterval(roomPollInterval);
    roomPollInterval = null;
  }
}

function startRoomPolling() {
  stopRoomPolling();
  if (!activeRoomId) return;
  roomPollInterval = setInterval(async () => {
    if (!activeRoomId || document.getElementById('view-arena')?.classList.contains('hidden')) return;
    await pullRemoteRoomState(false);
  }, 4000);
}

async function refreshMultiplayerRooms() {
  const res = await apiCall({ action: 'listArenaRooms' });
  const sel = document.getElementById('open-rooms-select');
  if (!sel || !res.success) return;
  sel.innerHTML = '<option value="">Escolha uma sala aberta...</option>';
  (res.rooms || []).forEach(r => {
    const nomes = (r.jogadores_nomes || []).join(', ');
    sel.innerHTML += `<option value="${r.id_sala}">${r.nome_sala} (${r.jogadores_count}/${r.max_jogadores} • ${nomes || 'Vazia'})</option>`;
  });
}

async function createMultiplayerRoom() {
  const nomeSala = (document.getElementById('new-room-name')?.value || '').trim();
  const maxJog = Number(document.getElementById('arena-player-count')?.value || 3);
  const disc = document.getElementById('arena-board-disc')?.value || 'ALL';
  const myAvatar = currentUser.avatar || { classe: 'enfermeiro_tatico', pele: '#f1c27d', cabelo: 'curto', corCabelo: '#1e293b', jaleco: '#0f766e', acessorio: 'estetoscopio' };

  const res = await apiCall({
    action: 'createArenaRoom',
    nome_sala: nomeSala,
    criador_id: currentUser.id,
    criador_nome: currentUser.nome,
    disciplina: disc,
    max_jogadores: maxJog,
    avatar: myAvatar
  });

  if (res.success) {
    activeRoomId = res.id_sala;
    arenaBoardState.players = res.estado.players || [];
    arenaBoardState.turnIndex = res.estado.turnIndex || 0;
    arenaBoardState.logs = res.estado.logs || [];
    if (!arenaBoardState.boardTypes || !arenaBoardState.boardTypes.length) {
      arenaBoardState.boardTypes = buildBoard60Types();
    }
    document.getElementById('active-room-badge').textContent = `Sala Ativa: ${res.nome_sala}`;
    document.getElementById('room-sync-status').textContent = `Compartilhe o nome "${res.nome_sala}" com os integrantes novos e veteranos para entrarem na sala.`;
    renderArenaBoard60();
    await refreshMultiplayerRooms();
    startRoomPolling();
  } else {
    alert(res.message || 'Erro ao criar sala multiplayer.');
  }
}

async function joinSelectedMultiplayerRoom() {
  const idSala = document.getElementById('open-rooms-select')?.value;
  if (!idSala) {
    alert('Selecione uma sala na lista para entrar.');
    return;
  }
  const myAvatar = currentUser.avatar || { classe: 'enfermeiro_tatico', pele: '#f1c27d', cabelo: 'curto', corCabelo: '#1e293b', jaleco: '#0f766e', acessorio: 'estetoscopio' };

  const res = await apiCall({
    action: 'joinArenaRoom',
    id_sala: idSala,
    id_usuario: currentUser.id,
    nome_usuario: currentUser.nome,
    avatar: myAvatar
  });

  if (res.success) {
    activeRoomId = res.id_sala;
    arenaBoardState.players = res.estado.players || [];
    arenaBoardState.turnIndex = res.estado.turnIndex || 0;
    arenaBoardState.logs = res.estado.logs || [];
    if (!arenaBoardState.boardTypes || !arenaBoardState.boardTypes.length) {
      arenaBoardState.boardTypes = buildBoard60Types();
    }
    document.getElementById('active-room-badge').textContent = `Sala: ${res.nome_sala}`;
    document.getElementById('room-sync-status').textContent = `Conectado em tempo real com ${arenaBoardState.players.length} jogador(es).`;
    renderArenaBoard60();
    startRoomPolling();
  } else {
    alert(res.message || 'Não foi possível entrar na sala.');
  }
}

async function pullRemoteRoomState(showAlertOnError = false) {
  if (!activeRoomId) return;
  const res = await apiCall({ action: 'getArenaRoomState', id_sala: activeRoomId });
  if (res.success && res.estado) {
    const prevTurn = arenaBoardState.turnIndex;
    const prevCount = arenaBoardState.players.length;
    arenaBoardState.players = res.estado.players || arenaBoardState.players;
    arenaBoardState.turnIndex = Number(res.estado.turnIndex) || 0;
    arenaBoardState.logs = res.estado.logs || arenaBoardState.logs;
    renderArenaBoard60();
    if (res.atualizado_em) {
      document.getElementById('room-sync-status').textContent =
        `Sincronizado em tempo real (${res.atualizado_em}) • Jogadores: ${arenaBoardState.players.map(p => p.nome).join(', ')}`;
    }
    if (prevTurn !== arenaBoardState.turnIndex || prevCount !== arenaBoardState.players.length) {
      renderArenaBoard60();
    }
  } else if (showAlertOnError) {
    alert(res.message || 'Erro ao sincronizar sala.');
  }
}

async function pushRoomStateToServer() {
  if (!activeRoomId) return;
  await apiCall({
    action: 'syncArenaRoomState',
    id_sala: activeRoomId,
    estado: {
      players: arenaBoardState.players,
      turnIndex: arenaBoardState.turnIndex,
      logs: arenaBoardState.logs
    }
  });
}
