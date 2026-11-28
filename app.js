const API_URL = 'https://script.google.com/macros/s/AKfycbyNZ_fYCbb0JQfO29pyQXJBL44CRHK4lbgL9VvpyVK96LZhWacYN2qrsBAovlH_vD-QcQ/exec';

let currentUser = JSON.parse(localStorage.getItem('estudeja_user') || 'null');
let allExams = [];
let answeredMap = {};
let quizQuestions = [];
let userAnswers = {};
let currentIndex = 0;
let timerInterval = null;
let secondsElapsed = 0;
let lastResultPayload = null;
let uploadedFileContent = '';

window.onload = () => {
  if (currentUser) {
    initLoggedArea();
  } else {
    showView('auth');
  }
};

function showView(view) {
  ['auth', 'dashboard', 'exams', 'import', 'quiz', 'result'].forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.classList.add('hidden');
  });
  document.getElementById('view-' + view).classList.remove('hidden');
  if (view === 'exams') renderExamsCatalog();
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

async function initLoggedArea() {
  document.getElementById('user-controls').classList.remove('hidden');
  document.getElementById('welcome-user').textContent = `Olá, ${currentUser.nome}`;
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

  const dashRes = await apiCall({ action: 'getDashboardData', id_usuario: currentUser.id });
  if (dashRes.success) {
    answeredMap = dashRes.answeredMap || {};
    renderDashboard(dashRes);
  }
}

function updateModeUI() {
  const mode = document.getElementById('select-mode').value;
  const limitSel = document.getElementById('select-limit');
  if (mode === 'questoes') {
    limitSel.value = '20';
  }
}

function renderExamsCatalog() {
  const container = document.getElementById('exams-catalog-list');
  if (!allExams.length) {
    container.innerHTML = '<p class="muted">Nenhuma prova cadastrada ainda. Clique em "+ Nova Prova / Anexar Arquivo" para alimentar o banco.</p>';
    return;
  }
  container.innerHTML = allExams.map(ex => `
    <div class="exam-item-card">
      <div>
        <span class="badge-pill">${ex.banca || 'Prova'} • ${ex.ano || ''}</span>
        <h3 style="margin: 6px 0;">${ex.titulo}</h3>
        <p class="muted">${ex.cargo || 'Enfermeiro'} • ${ex.total_questoes || 0} questões</p>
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
    : '<tr><td colspan="6">Nenhum treino realizado ainda.</td></tr>';
}

async function startQuiz() {
  const mode = document.getElementById('select-mode').value;
  const idProva = document.getElementById('select-exam').value;
  const disciplina = document.getElementById('select-discipline').value;
  const answerFilter = document.getElementById('select-answer-filter').value;
  const limit = Number(document.getElementById('select-limit').value);

  const res = await apiCall({ action: 'getQuestions', id_prova: idProva, disciplina });
  if (!res.success || !res.questions.length) {
    alert('Nenhuma questão encontrada para esse filtro. Importe uma prova primeiro!');
    return;
  }

  let pool = res.questions.filter(q => {
    const status = answeredMap[q.id_questao];
    const foiRespondida = Boolean(status);
    if (answerFilter === 'UNANSWERED') return !foiRespondida;
    if (answerFilter === 'ANSWERED') return foiRespondida;
    if (answerFilter === 'WRONG') return status === 'ERRADA';
    if (answerFilter === 'CORRECT') return status === 'CORRETA';
    return true;
  });

  if (!pool.length) {
    alert('Nenhuma questão corresponde ao filtro de resposta selecionado.');
    return;
  }

  if (mode === 'questoes') {
    pool = pool.sort(() => Math.random() - 0.5);
  }

  quizQuestions = pool.slice(0, limit);
  userAnswers = {};
  currentIndex = 0;
  secondsElapsed = 0;

  const examLabel = idProva === 'ALL' ? 'Banco de Provas' : document.getElementById('select-exam').selectedOptions[0].text;
  document.getElementById('quiz-title').textContent =
    mode === 'questoes' ? `Prática por Questões • ${examLabel}` : examLabel;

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
  const prevStatus = answeredMap[q.id_questao];
  const tagStatus = prevStatus ? ` • Já respondida (${prevStatus.toLowerCase()})` : ' • Não respondida';

  document.getElementById('quiz-progress').textContent =
    `Questão ${currentIndex + 1} de ${quizQuestions.length} • [${q.disciplina}]${tagStatus}`;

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
  if (currentIndex > 0) { currentIndex--; renderQuestion(); }
}

function nextQuestion() {
  if (currentIndex < quizQuestions.length - 1) { currentIndex++; renderQuestion(); }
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
    <h2>Resultado: ${percentual}% de aproveitamento</h2>
    <p><strong>Acertos:</strong> ${acertos} • <strong>Erros:</strong> ${erros} • <strong>Tempo:</strong> ${document.getElementById('quiz-timer').textContent}</p>
  `;

  document.getElementById('gemini-output').textContent = 'Clique em "Gerar Recapitulação com Gemini" para receber a análise detalhada das questões.';

  document.getElementById('gabarito-list').innerHTML = detalhes.map(d => `
    <div class="review-card ${d.acertou ? 'correct' : 'wrong'}">
      <strong>Questão ${d.numero} (${d.disciplina})</strong> —
      Sua resposta: <b>${d.marcada}</b> | Gabarito: <b>${d.gabarito}</b>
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

function toggleImportMode() {
  const mode = document.getElementById('import-type').value;
  document.getElementById('raw-text-box').classList.toggle('hidden', mode !== 'full_exam_text');
}

function toggleGabaritoField() {
  const hasGab = document.getElementById('has-gabarito').value;
  document.getElementById('gabarito-manual-box').classList.toggle('hidden', hasGab !== 'yes');
}

async function extractTextFromPdf(arrayBuffer) {
  if (!window.pdfjsLib) {
    throw new Error('Biblioteca PDF.js não carregada. Verifique sua conexão com a internet.');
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

async function handleFileSelected(event) {
  const file = event.target.files[0];
  if (!file) return;
  const statusEl = document.getElementById('file-status');
  const rawBox = document.getElementById('raw-exam-text');
  const importTypeSel = document.getElementById('import-type');

  if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
    statusEl.textContent = `Lendo PDF "${file.name}"... aguarde...`;
    importTypeSel.value = 'full_exam_text';
    toggleImportMode();
    try {
      const buffer = await file.arrayBuffer();
      const extracted = await extractTextFromPdf(buffer);
      uploadedFileContent = extracted;
      if (rawBox) rawBox.value = extracted;
      statusEl.textContent = `PDF processado com sucesso: ${file.name} (${extracted.length} caracteres extraídos).`;
    } catch (err) {
      statusEl.textContent = `Erro ao ler PDF: ${err.message}`;
    }
    return;
  }

  statusEl.textContent = `Arquivo anexado: ${file.name}`;
  const reader = new FileReader();
  reader.onload = (e) => {
    uploadedFileContent = e.target.result;
    if (rawBox) rawBox.value = uploadedFileContent;
  };
  reader.readAsText(file);
}

function parseManualGabaritoMap(seqStr) {
  const map = {};
  if (!seqStr || !seqStr.trim()) return map;
  const pairs = seqStr.match(/(\d+)\s*[-:=]\s*([A-Ea-e])/g);
  if (pairs) {
    pairs.forEach(p => {
      const m = p.match(/(\d+)\s*[-:=]\s*([A-Ea-e])/);
      if (m) map[Number(m[1])] = m[2].toUpperCase();
    });
  }
  return map;
}

function parseQuestionsFromText(text, examId, gabMap, useAiWhenEmpty) {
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
        disciplina: 'Enfermagem',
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
  const content = (document.getElementById('raw-exam-text').value || uploadedFileContent || '').trim();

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
        cargo: 'Enfermeiro',
        area: 'Enfermagem',
        total_questoes: (parsed.questions || []).length
      };
      if (customTitle) exam.titulo = customTitle;
      if (customBanca) exam.banca = customBanca;

      const questions = (parsed.questions || []).map((q, i) => ({
        ...q,
        id_prova: exam.id_prova,
        gabarito: gabMap[q.numero] || q.gabarito || (useAiWhenEmpty ? 'IA' : '')
      }));
      payload = { exam, questions };
    } else {
      const examId = 'PROVA-' + Date.now();
      const questions = parseQuestionsFromText(content, examId, gabMap, useAiWhenEmpty);
      if (!questions.length) {
        throw new Error('Não foi possível identificar questões numeradas com alternativas A-E no texto.');
      }
      payload = {
        exam: {
          id_prova: examId,
          titulo: customTitle || 'Prova Completa Anexada',
          banca: customBanca || 'Banca / Concurso',
          ano: new Date().getFullYear(),
          cargo: 'Enfermeiro',
          area: 'Enfermagem',
          total_questoes: questions.length
        },
        questions
      };
    }

    const res = await apiCall({
      action: 'importQuestionsBatch',
      exam: payload.exam,
      questions: payload.questions
    });

    btn.disabled = false;
    if (res.success) {
      msg.style.color = '#15803d';
      msg.textContent = `${res.imported} questões salvas na prova "${payload.exam.titulo}"!`;
      uploadedFileContent = '';
      const examsRes = await apiCall({ action: 'getExams' });
      if (examsRes.success) allExams = examsRes.exams || [];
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
