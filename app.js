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
let lastSelectedPdfFile = null;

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
  const body = await res.text();
  let data;
  try {
    data = JSON.parse(body);
  } catch (err) {
    throw new Error(`Resposta inválida do servidor (HTTP ${res.status}). Verifique a implantação do Apps Script.`);
  }
  if (!res.ok && data && !data.message) {
    data.message = `Falha HTTP ${res.status} ao consultar o Apps Script.`;
  }
  return data;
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
  const showGab = hasGab === 'yes';
  document.getElementById('gabarito-manual-box').classList.toggle('hidden', !showGab);
  document.getElementById('gabarito-file-box').classList.toggle('hidden', !showGab);
}

async function extractTextFromPdf(arrayBuffer) {
  if (!window.pdfjsLib) {
    throw new Error('Biblioteca PDF.js não carregada. Verifique sua conexão com a internet.');
  }
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  let fullText = '';
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = (textContent.items || []).filter(item => item && typeof item.str === 'string');
    // Ordena por linha (de cima para baixo) e posição horizontal.
    items.sort((a, b) => {
      const ay = a.transform ? a.transform[5] : 0;
      const by = b.transform ? b.transform[5] : 0;
      if (Math.abs(ay - by) > 3) return by - ay;
      const ax = a.transform ? a.transform[4] : 0;
      const bx = b.transform ? b.transform[4] : 0;
      return ax - bx;
    });
    let pageStr = '';
    let lastY = null;
    for (const item of items) {
      const currentY = item.transform ? item.transform[5] : null;
      if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 3) {
        pageStr += '\n';
      } else if (pageStr.length > 0 && !pageStr.endsWith(' ') && !pageStr.endsWith('\n')) {
        pageStr += ' ';
      }
      pageStr += item.str;
      lastY = currentY;
    }
    if (pageStr.trim()) fullText += `\n[PÁGINA ${pageNum}]\n` + pageStr + '\n';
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
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const statusEl = document.getElementById('file-status');
  const rawBox = document.getElementById('raw-exam-text');
  const importTypeSel = document.getElementById('import-type');
  const msgEl = document.getElementById('import-msg');

  msgEl.textContent = '';
  uploadedFileContent = '';
  lastSelectedPdfFile = null;
  if (rawBox) rawBox.value = '';
  statusEl.textContent = `Lendo "${file.name}"...`;

  try {
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    if (isPdf && file.size === 0) throw new Error('O arquivo PDF está vazio.');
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

    if (isPdf && trimmed.replace(/\[PÁGINA \d+\]/g, '').trim().length < 100) {
      if (rawBox) rawBox.value = '';
      uploadedFileContent = '';
      statusEl.textContent = `PDF carregado (${Math.round(file.size / 1024)} KB), mas não há texto selecionável suficiente. Use "Extrair PDF com Gemini" para OCR.`;
      if (rawBox) rawBox.placeholder = 'PDF escaneado ou sem camada de texto. Clique em "Extrair PDF com Gemini" para reconhecer o conteúdo.';
    } else {
      statusEl.textContent = `Prova carregada: ${file.name} (${trimmed.length} caracteres extraídos).`;
      if (rawBox) rawBox.placeholder = 'Confira e edite o texto extraído antes de processar.';
    }
  } catch (err) {
    lastSelectedPdfFile = null;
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

  const pdfFile = lastSelectedPdfFile;
  btnOcr.disabled = true;
  msgEl.style.color = '#0f766e';
  msgEl.textContent = 'Enviando PDF ao Gemini para leitura/OCR. Aguarde...';
  statusEl.textContent = `Processando ${pdfFile.name} (${Math.round(pdfFile.size / 1024)} KB) com Gemini...`;

  try {
    const base64Data = await fileToBase64(pdfFile);
    const res = await apiCall({
      action: 'extractTextFromPdfBase64',
      file_name: pdfFile.name,
      mime_type: 'application/pdf',
      base64_data: base64Data
    });

    const extractedText = res && typeof res.text === 'string' ? res.text.trim() : '';
    if (res && res.success && extractedText.length >= 20) {
      uploadedFileContent = extractedText;
      if (rawBox) {
        rawBox.value = extractedText;
        rawBox.dispatchEvent(new Event('input', { bubbles: true }));
      }
      statusEl.textContent = `Texto extraído via Gemini: ${pdfFile.name} (${extractedText.length} caracteres).`;
      msgEl.style.color = '#15803d';
      msgEl.textContent = 'Extração concluída! A pré-visualização foi preenchida. Revise o texto e clique em "Processar e Salvar no Google Sheets".';
      if (rawBox) rawBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      const reason = (res && res.message) || 'O Gemini não retornou texto. Tente dividir o PDF ou melhorar a qualidade da digitalização.';
      statusEl.textContent = `Não foi possível extrair o texto de "${pdfFile.name}".`;
      msgEl.style.color = '#b91c1c';
      msgEl.textContent = reason;
    }
  } catch (err) {
    statusEl.textContent = `Falha na extração de "${pdfFile.name}".`;
    msgEl.style.color = '#b91c1c';
    msgEl.textContent = 'Erro ao extrair PDF com Gemini: ' + err.message;
  } finally {
    btnOcr.disabled = false;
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
      statusEl.textContent = `Gabarito carregado: ${keys.length} respostas identificadas em "${file.name}".`;
    } else {
      gabBox.value = extracted.trim();
      statusEl.textContent = `Arquivo "${file.name}" carregado. Confira o formato abaixo.`;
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
      lastSelectedPdfFile = null;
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
