/**
 * ESTUDEJÁ v3 - BACK-END (GOOGLE APPS SCRIPT)
 * Integração: Google Sheets + GitHub Pages + Gemini API (com fallback de modelo)
 */

const SHEET_NAMES = {
  USERS: 'Usuarios',
  EXAMS: 'Provas',
  QUESTIONS: 'Questoes',
  RESULTS: 'Resultados'
};

function configurarPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const schemas = {
    [SHEET_NAMES.USERS]: ['ID_Usuario', 'Nome', 'Usuario', 'Email', 'Senha_Hash', 'Perfil', 'Data_Cadastro'],
    [SHEET_NAMES.EXAMS]: ['ID_Prova', 'Titulo', 'Banca', 'Ano', 'Cargo', 'Area', 'Total_Questoes', 'Status'],
    [SHEET_NAMES.QUESTIONS]: ['ID_Questao', 'ID_Prova', 'Numero', 'Disciplina', 'Enunciado', 'Alt_A', 'Alt_B', 'Alt_C', 'Alt_D', 'Alt_E', 'Gabarito', 'Comentario_Base'],
    [SHEET_NAMES.RESULTS]: ['ID_Resultado', 'ID_Usuario', 'Nome_Usuario', 'ID_Prova', 'Titulo_Prova', 'Data', 'Acertos', 'Erros', 'Percentual', 'Respostas_JSON', 'Revisao_D7']
  };

  for (const [name, headers] of Object.entries(schemas)) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0f766e').setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    }
  }
}

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  try {
    let payload = {};
    if (e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else if (e.parameter) {
      payload = e.parameter;
    }

    const action = payload.action;
    let result;

    switch (action) {
      case 'register':
        result = registerUser(payload);
        break;
      case 'login':
        result = loginUser(payload);
        break;
      case 'getExams':
        result = getExams();
        break;
      case 'getQuestions':
        result = getQuestions(payload.id_prova, payload.disciplina);
        break;
      case 'submitExam':
        result = submitExam(payload);
        break;
      case 'explainWithGemini':
        result = explainWithGemini(payload);
        break;
      case 'resolveMissingAnswers':
        result = resolveMissingAnswers(payload);
        break;
      case 'getDashboardData':
        result = getDashboardData(payload.id_usuario);
        break;
      case 'importQuestionsBatch':
        result = importQuestionsBatch(payload);
        break;
      default:
        result = { success: false, message: 'Ação inválida.' };
    }

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, message: 'Erro interno: ' + err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function hashPassword(password) {
  const salt = 'ESTUDEJA_SALT_2026_SAUDE';
  const rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + password);
  return rawHash.map(b => ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2)).join('');
}

function registerUser(data) {
  const { nome, usuario, email, senha } = data;
  if (!nome || !usuario || !email || !senha) {
    return { success: false, message: 'Preencha todos os campos obrigatórios.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const rows = sheet.getDataRange().getValues();

  const userClean = usuario.trim().toLowerCase();
  const emailClean = email.trim().toLowerCase();

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][2]).toLowerCase() === userClean) {
      return { success: false, message: 'Este nome de usuário já está em uso.' };
    }
    if (String(rows[i][3]).toLowerCase() === emailClean) {
      return { success: false, message: 'Este e-mail já está cadastrado.' };
    }
  }

  const idUsuario = 'USR-' + new Date().getTime();
  const senhaHash = hashPassword(senha);
  const perfil = rows.length === 1 ? 'admin' : 'estudante';
  const dataCadastro = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd/MM/yyyy HH:mm');

  sheet.appendRow([idUsuario, nome.trim(), userClean, emailClean, senhaHash, perfil, dataCadastro]);

  return {
    success: true,
    message: 'Conta criada com sucesso!',
    user: { id: idUsuario, nome: nome.trim(), usuario: userClean, email: emailClean, perfil }
  };
}

function loginUser(data) {
  const { login, senha } = data;
  if (!login || !senha) {
    return { success: false, message: 'Informe usuário/e-mail e senha.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const rows = sheet.getDataRange().getValues();

  const loginClean = login.trim().toLowerCase();
  const senhaHash = hashPassword(senha);

  for (let i = 1; i < rows.length; i++) {
    const dbUser = String(rows[i][2]).toLowerCase();
    const dbEmail = String(rows[i][3]).toLowerCase();
    const dbHash = String(rows[i][4]);

    if ((dbUser === loginClean || dbEmail === loginClean) && dbHash === senhaHash) {
      return {
        success: true,
        user: {
          id: rows[i][0],
          nome: rows[i][1],
          usuario: rows[i][2],
          email: rows[i][3],
          perfil: rows[i][5]
        }
      };
    }
  }

  return { success: false, message: 'Usuário/e-mail ou senha incorretos.' };
}

function getExams() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const examSheet = ss.getSheetByName(SHEET_NAMES.EXAMS);
  const qSheet = ss.getSheetByName(SHEET_NAMES.QUESTIONS);

  const examRows = examSheet.getDataRange().getValues();
  const qRows = qSheet.getDataRange().getValues();

  const countsByExam = {};
  for (let i = 1; i < qRows.length; i++) {
    const pid = String(qRows[i][1]);
    countsByExam[pid] = (countsByExam[pid] || 0) + 1;
  }

  const exams = [];
  for (let i = 1; i < examRows.length; i++) {
    const pid = String(examRows[i][0]);
    if (pid && (examRows[i][7] === 'ATIVA' || !examRows[i][7])) {
      exams.push({
        id_prova: pid,
        titulo: examRows[i][1],
        banca: examRows[i][2],
        ano: examRows[i][3],
        cargo: examRows[i][4],
        area: examRows[i][5],
        total_questoes: countsByExam[pid] || examRows[i][6] || 0
      });
    }
  }
  return { success: true, exams };
}

function getQuestions(idProva, disciplina) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.QUESTIONS);
  const rows = sheet.getDataRange().getValues();
  const questions = [];

  for (let i = 1; i < rows.length; i++) {
    const matchExam = !idProva || idProva === 'ALL' || String(rows[i][1]) === String(idProva);
    const matchDisc = !disciplina || disciplina === 'ALL' || String(rows[i][3]).toLowerCase().includes(disciplina.toLowerCase());

    if (matchExam && matchDisc) {
      questions.push({
        id_questao: rows[i][0],
        id_prova: rows[i][1],
        numero: rows[i][2],
        disciplina: rows[i][3],
        enunciado: rows[i][4],
        alternativas: {
          A: rows[i][5],
          B: rows[i][6],
          C: rows[i][7],
          D: rows[i][8],
          E: rows[i][9]
        },
        gabarito: String(rows[i][10] || '').trim().toUpperCase(),
        comentario_base: rows[i][11] || ''
      });
    }
  }
  return { success: true, questions };
}

function importQuestionsBatch(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const examSheet = ss.getSheetByName(SHEET_NAMES.EXAMS);
  const qSheet = ss.getSheetByName(SHEET_NAMES.QUESTIONS);

  if (payload.exam) {
    const e = payload.exam;
    const examRows = examSheet.getDataRange().getValues();
    let exists = false;
    for (let i = 1; i < examRows.length; i++) {
      if (String(examRows[i][0]) === String(e.id_prova)) {
        exists = true;
        break;
      }
    }
    if (!exists) {
      examSheet.appendRow([
        e.id_prova,
        e.titulo || e.id_prova,
        e.banca || 'Banca',
        e.ano || new Date().getFullYear(),
        e.cargo || 'Enfermeiro',
        e.area || 'Enfermagem',
        e.total_questoes || (payload.questions ? payload.questions.length : 0),
        'ATIVA'
      ]);
    }
  }

  let importedCount = 0;
  if (payload.questions && payload.questions.length > 0) {
    const rowsToAdd = payload.questions.map((q, idx) => [
      q.id_questao || (payload.exam ? payload.exam.id_prova + '-' + (q.numero || idx + 1) : 'Q-' + new Date().getTime() + '-' + idx),
      q.id_prova || (payload.exam ? payload.exam.id_prova : 'PROVA-GERAL'),
      q.numero || (idx + 1),
      q.disciplina || 'Enfermagem',
      q.enunciado || '',
      q.alt_a || '',
      q.alt_b || '',
      q.alt_c || '',
      q.alt_d || '',
      q.alt_e || '',
      q.gabarito ? String(q.gabarito).trim().toUpperCase() : '',
      q.comentario_base || ''
    ]);
    qSheet.getRange(qSheet.getLastRow() + 1, 1, rowsToAdd.length, 12).setValues(rowsToAdd);
    importedCount = rowsToAdd.length;
  }

  return { success: true, imported: importedCount };
}

function submitExam(data) {
  const { id_usuario, nome_usuario, id_prova, titulo_prova, acertos, erros, percentual, respostas } = data;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.RESULTS);

  const now = new Date();
  const d7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dataStr = Utilities.formatDate(now, 'America/Fortaleza', 'dd/MM/yyyy HH:mm');
  const d7Str = Utilities.formatDate(d7, 'America/Fortaleza', 'dd/MM/yyyy');
  const idResultado = 'RES-' + now.getTime();

  sheet.appendRow([
    idResultado,
    id_usuario,
    nome_usuario,
    id_prova,
    titulo_prova,
    dataStr,
    acertos,
    erros,
    percentual,
    JSON.stringify(respostas),
    d7Str
  ]);

  return { success: true, id_resultado: idResultado, revisao_d7: d7Str };
}

function getDashboardData(idUsuario) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const resSheet = ss.getSheetByName(SHEET_NAMES.RESULTS);
  const rows = resSheet.getDataRange().getValues();

  const historico = [];
  const rankingMap = {};
  const answeredMap = {};

  for (let i = 1; i < rows.length; i++) {
    const uid = rows[i][1];
    const uname = rows[i][2];
    const acertos = Number(rows[i][6]) || 0;
    const erros = Number(rows[i][7]) || 0;

    if (!rankingMap[uid]) {
      rankingMap[uid] = { nome: uname, acertos: 0, total: 0, simulados: 0 };
    }
    rankingMap[uid].acertos += acertos;
    rankingMap[uid].total += (acertos + erros);
    rankingMap[uid].simulados += 1;

    if (uid === idUsuario) {
      historico.push({
        id_resultado: rows[i][0],
        titulo_prova: rows[i][4],
        data: rows[i][5],
        acertos,
        erros,
        percentual: rows[i][8],
        revisao_d7: rows[i][10]
      });

      try {
        const respArr = JSON.parse(rows[i][9] || '[]');
        respArr.forEach(item => {
          if (item.id && item.m && item.m !== 'EM BRANCO') {
            answeredMap[item.id] = item.ok ? 'CORRETA' : 'ERRADA';
          }
        });
      } catch (e) {}
    }
  }

  const ranking = Object.values(rankingMap)
    .map(u => ({
      nome: u.nome,
      simulados: u.simulados,
      total_questoes: u.total,
      acertos: u.acertos,
      aproveitamento: u.total > 0 ? Math.round((u.acertos / u.total) * 100) : 0
    }))
    .sort((a, b) => b.acertos - a.acertos);

  return { success: true, historico: historico.reverse(), ranking, answeredMap };
}

// Consulta Gemini tentando modelos em ordem de preferência para evitar erro 404 por modelo descontinuado
function callGeminiRaw(promptText) {
  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    throw new Error('Chave GEMINI_API_KEY não configurada nas Propriedades do Script.');
  }

  const configuredModel = (props.getProperty('GEMINI_MODEL') || '').trim();
  const candidateModels = [
    configuredModel,
    'gemini-3.8-flash',
    'gemini-3.0-flash',
    'gemini-2.5-flash',
    'gemini-2.0-flash'
  ].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

  const payload = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: { temperature: 0.2 }
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  let lastErrorText = '';

  for (let i = 0; i < candidateModels.length; i++) {
    const modelName = candidateModels[i].replace(/^models\//, '');
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + apiKey;
    const response = UrlFetchApp.fetch(url, options);
    const code = response.getResponseCode();
    const bodyText = response.getContentText();

    if (code >= 200 && code < 300) {
      const json = JSON.parse(bodyText);
      if (json.candidates && json.candidates[0] && json.candidates[0].content) {
        return json.candidates[0].content.parts[0].text;
      }
    }

    lastErrorText = '[' + modelName + ' - HTTP ' + code + '] ' + bodyText;

    // Só tenta próximo modelo se o atual não for encontrado (404) ou não estiver disponível
    if (code !== 404 && bodyText.indexOf('NOT_FOUND') === -1 && bodyText.indexOf('no longer available') === -1) {
      break;
    }
  }

  throw new Error('Falha ao consultar Gemini: ' + lastErrorText);
}

function resolveMissingAnswers(data) {
  try {
    const { questoes_sem_gabarito } = data;
    const prompt = `Você é um especialista em concursos militares e residências em Enfermagem (EsFCEx e CSM/Marinha).
Para cada questão abaixo que está sem gabarito oficial, determine a alternativa correta (A, B, C, D ou E) e uma justificativa técnica curta.
Responda EXCLUSIVAMENTE com um JSON válido no formato:
{"resolucoes": [{"id_questao": "...", "gabarito": "A", "justificativa": "..."}]}

Questões:\n` + JSON.stringify(questoes_sem_gabarito, null, 2);

    const rawText = callGeminiRaw(prompt);
    const cleanJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    return { success: true, resolucoes: parsed.resolucoes || [] };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

function explainWithGemini(data) {
  try {
    const { questoes_revisao } = data;
    const prompt = `Você é um preceptor especialista em concursos militares e residências em Enfermagem e Saúde (bancas EsFCEx e CSM/Marinha).
Analise as questões abaixo que o candidato acabou de resolver no EstudeJá.
Para CADA questão:
1. Indique e explique de forma objetiva por que a alternativa correta está certa (citando referências clássicas como Brunner & Suddarth, Potter & Perry, Wong, Knobel, Kurcgant, COFEN, ANVISA e Ministério da Saúde).
2. Aponte por que a alternativa marcada pelo candidato está incorreta (se errou) ou destaque a pegadinha principal (se acertou).
3. Dê uma dica rápida de memorização.

Questões:\n\n` + JSON.stringify(questoes_revisao, null, 2);

    const explanation = callGeminiRaw(prompt);
    return { success: true, explanation };
  } catch (err) {
    return { success: false, message: err.message };
  }
}
