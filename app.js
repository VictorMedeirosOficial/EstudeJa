// URL DO WEB APP DO GOOGLE APPS SCRIPT INTEGRADA:
const API_URL = 'https://script.google.com/macros/s/AKfycbyNZ_fYCbb0JQfO29pyQXJBL44CRHK4lbgL9VvpyVK96LZhWacYN2qrsBAovlH_vD-QcQ/exec';

let currentUser = JSON.parse(localStorage.getItem('estudeja_user') || 'null');
let quizQuestions = [];
let userAnswers = {};
let currentIndex = 0;
let timerInterval = null;
let secondsElapsed = 0;
let lastResultPayload = null;

window.onload = () => {
  if (currentUser) {
    initLoggedArea();
  } else {
    showView('auth');
  }
};

function showView(view) {
  ['auth', 'dashboard', 'quiz', 'result', 'import'].forEach(v => {
    document.getElementById('view-' + v).classList.add('hidden');
  });
  document.getElementById('view-' + view).classList.remove('hidden');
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

async function handleLogin(e) {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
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
    msg.textContent = res.message;
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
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
    msg.textContent = res.message;
  }
}

function logout() {
  localStorage.removeItem('estudeja_user');
  currentUser = null;
  document.getElementById('user-controls').classList.add('hidden');
  showView('auth');
}

async function initLoggedArea() {
  document.getElementById('user-controls').classList.remove('hidden');
  document.getElementById('welcome-user').textContent = `Olá, ${currentUser.nome}`;
  showView('dashboard');

  const examsRes = await apiCall({ action: 'getExams' });
  if (examsRes.success) {
    const sel = document.getElementById('select-exam');
    sel.innerHTML = '<option value="ALL">Todas as provas (Simulado Misto)</option>';
    examsRes.exams.forEach(ex => {
      sel.innerHTML += `<option value="${ex.id_prova}">${ex.banca} ${ex.ano} - ${ex.titulo}</option>`;
    });
  }

  const dashRes = await apiCall({ action: 'getDashboardData', id_usuario: currentUser.id });
  if (dashRes.success) {
    renderDashboard(dashRes);
  }
}

function renderDashboard(data) {
  const rBody = document.getElementById('ranking-body');
  rBody.innerHTML = data.ranking.length
    ? data.ranking.map((r, idx) => `
      <tr>
        <td>${idx + 1}º</td>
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
        <td>${h.acertos}</td>
        <td>${h.erros}</td>
        <td><strong>${h.percentual}%</strong></td>
        <td>${h.revisao_d7}</td>
      </tr>`).join('')
    : '<tr><td colspan="6">Nenhum simulado realizado ainda.</td></tr>';
}

async function startQuiz() {
  const idProva = document.getElementById('select-exam').value;
  const disciplina = document.getElementById('select-discipline').value;
  const limit = Number(document.getElementById('select-limit').value);

  const res = await apiCall({ action: 'getQuestions', id_prova: idProva, disciplina });
  if (!res.success || res.questions.length === 0) {
    alert('Nenhuma questão encontrada para esse filtro. Importe uma prova primeiro!');
    return;
  }

  quizQuestions = res.questions.slice(0, limit);
  userAnswers = {};
  currentIndex = 0;
  secondsElapsed = 0;

  document.getElementById('quiz-title').textContent =
    idProva === 'ALL' ? 'Simulado Misto EstudeJá' : document.getElementById('select-exam').selectedOptions[0].text;

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    secondsElapsed++;
    const m = String(Math.floor(secondsElapsed / 60)).padStart(2, '0');
    const s = String(secondsElapsed % 60).padStart(2, '0');
    document.getElementById('quiz-timer').textContent = `${m}:${s}`;
  }, 1000);

  showView('quiz');
  renderQuestion();
}

function renderQuestion() {
  const q = quizQuestions[currentIndex];
  document.getElementById('quiz-progress').textContent =
    `Questão ${currentIndex + 1} de ${quizQuestions.length} • [${q.disciplina}]`;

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
    <p style="white-space: pre-wrap; line-height: 1.55;"><strong>${q.numero}.</strong> ${q.enunciado}</p>
    ${altsHtml}
  `;
}

function selectOption(idQuestao, letter) {
  userAnswers[idQuestao] = letter;
  renderQuestion();
}

function prevQuestion() {
  if (currentIndex > 0) { currentIndex--; renderQuestion(); }
}

function nextQuestion() {
  if (currentIndex < quizQuestions.length - 1) { currentIndex++; renderQuestion(); }
}

async function finishQuiz() {
  clearInterval(timerInterval);
  let acertos = 0;
  let erros = 0;
  const detalhes = [];

  quizQuestions.forEach(q => {
    const marcada = userAnswers[q.id_questao] || 'EM BRANCO';
    const anulada = q.gabarito === 'ANULADA' || q.gabarito === 'N';
    const acertou = anulada || marcada === q.gabarito;
    if (acertou) acertos++; else erros++;

    detalhes.push({
      id_questao: q.id_questao,
      numero: q.numero,
      disciplina: q.disciplina,
      enunciado: q.enunciado,
      alternativas: q.alternativas,
      marcada,
      gabarito: q.gabarito,
      acertou
    });
  });

  const percentual = Math.round((acertos / quizQuestions.length) * 100);
  const idProva = document.getElementById('select-exam').value;
  const tituloProva = document.getElementById('quiz-title').textContent;

  lastResultPayload = detalhes;

  await apiCall({
    action: 'submitExam',
    id_usuario: currentUser.id,
    nome_usuario: currentUser.nome,
    id_prova: idProva,
    titulo_prova: tituloProva,
    acertos,
    erros,
    percentual,
    respostas: detalhes.map(d => ({ id: d.id_questao, m: d.marcada, g: d.gabarito, ok: d.acertou }))
  });

  document.getElementById('result-summary').innerHTML = `
    <h2>Resultado Final: ${percentual}% de aproveitamento</h2>
    <p><strong>Acertos:</strong> ${acertos} | <strong>Erros:</strong> ${erros} | <strong>Tempo:</strong> ${document.getElementById('quiz-timer').textContent}</p>
  `;

  document.getElementById('gemini-output').textContent = 'Clique no botão acima para gerar a explicação detalhada das questões com o Gemini.';

  document.getElementById('gabarito-list').innerHTML = detalhes.map(d => `
    <div class="review-card ${d.acertou ? 'correct' : 'wrong'}">
      <strong>Questão ${d.numero} (${d.disciplina})</strong> —
      Sua resposta: <b>${d.marcada}</b> | Gabarito oficial: <b>${d.gabarito}</b>
      <p class="muted">${d.enunciado.substring(0, 180)}...</p>
    </div>
  `).join('');

  showView('result');
}

async function requestGeminiExplanation() {
  const out = document.getElementById('gemini-output');
  const btn = document.getElementById('btn-gemini');
  btn.disabled = true;
  out.textContent = 'Analisando questões e gerando explicações técnicas com o Gemini...';

  const erradas = lastResultPayload.filter(q => !q.acertou);
  const alvo = (erradas.length > 0 ? erradas : lastResultPayload).slice(0, 15);

  const res = await apiCall({
    action: 'explainWithGemini',
    questoes_revisao: alvo
  });

  btn.disabled = false;
  out.textContent = res.success ? res.explanation : res.message;
}

async function importBatch() {
  const msg = document.getElementById('import-msg');
  try {
    const raw = JSON.parse(document.getElementById('import-json').value);
    msg.textContent = 'Importando para o Google Sheets...';
    const res = await apiCall({
      action: 'importQuestionsBatch',
      exam: raw.exam,
      questions: raw.questions
    });
    msg.style.color = '#15803d';
    msg.textContent = res.success ? `${res.imported} questões importadas com sucesso!` : res.message;
    initLoggedArea();
  } catch (e) {
    msg.style.color = '#b91c1c';
    msg.textContent = 'JSON inválido: ' + e.message;
  }
}
