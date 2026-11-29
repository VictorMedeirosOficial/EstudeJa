/**
 * ESTUDEJÁ v14 - BACK-END (GOOGLE APPS SCRIPT)
 * Multiplayer em Tempo Real / Turnos (Salas compartilhadas entre integrantes novos e veteranos)
 */

const SHEET_NAMES = {
  USERS: 'Usuarios',
  EXAMS: 'Provas',
  QUESTIONS: 'Questoes',
  RESULTS: 'Resultados',
  ARENA: 'Arena_Social',
  ROOMS: 'Arena_Salas'
};

const ADMIN_USERS = ['victor'];
const ADMIN_EMAILS = ['victoremvasco02@gmail.com'];

function isAdminIdentity(usuario, email) {
  const u = String(usuario || '').trim().toLowerCase();
  const e = String(email || '').trim().toLowerCase();
  return ADMIN_USERS.indexOf(u) !== -1 || ADMIN_EMAILS.indexOf(e) !== -1;
}

function isUserIdAdmin(idUsuario) {
  if (!idUsuario) return false;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  if (!sheet) return false;
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(idUsuario)) {
      return isAdminIdentity(rows[i][2], rows[i][3]);
    }
  }
  return false;
}

function configurarPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const schemas = {
    [SHEET_NAMES.USERS]: ['ID_Usuario', 'Nome', 'Usuario', 'Email', 'Senha_Hash', 'Perfil', 'Data_Cadastro', 'XP', 'Nivel', 'Titulo', 'Avatar_JSON', 'Trajeto_JSON', 'Conquistas_JSON'],
    [SHEET_NAMES.EXAMS]: ['ID_Prova', 'Titulo', 'Banca', 'Ano', 'Cargo', 'Area', 'Total_Questoes', 'Status'],
    [SHEET_NAMES.QUESTIONS]: ['ID_Questao', 'ID_Prova', 'Numero', 'Disciplina', 'Enunciado', 'Alt_A', 'Alt_B', 'Alt_C', 'Alt_D', 'Alt_E', 'Gabarito', 'Comentario_Base'],
    [SHEET_NAMES.RESULTS]: ['ID_Resultado', 'ID_Usuario', 'Nome_Usuario', 'ID_Prova', 'Titulo_Prova', 'Data', 'Acertos', 'Erros', 'Percentual', 'Respostas_JSON', 'Revisao_D7', 'Tempo_Total_Seg', 'Media_Seg_Questao'],
    [SHEET_NAMES.ARENA]: ['ID_Interacao', 'De_ID', 'De_Nome', 'Para_ID', 'Para_Nome', 'Tipo', 'Mensagem', 'Data', 'Status'],
    [SHEET_NAMES.ROOMS]: ['ID_Sala', 'Nome_Sala', 'Criador_ID', 'Criador_Nome', 'Disciplina', 'Max_Jogadores', 'Status', 'Atualizado_Em', 'Estado_JSON']
  };

  for (const [name, headers] of Object.entries(schemas)) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0f766e').setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    } else {
      const currentCols = sheet.getLastColumn();
      if (currentCols < headers.length) {
        const missing = headers.slice(currentCols);
        sheet.getRange(1, currentCols + 1, 1, missing.length)
          .setValues([missing])
          .setFontWeight('bold')
          .setBackground('#0f766e')
          .setFontColor('#ffffff');
      }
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
      case 'extractTextFromPdfBase64':
        result = extractTextFromPdfBase64(payload);
        break;
      case 'getDashboardData':
        result = getDashboardData(payload.id_usuario);
        break;
      case 'importQuestionsBatch':
        result = importQuestionsBatch(payload);
        break;
      case 'saveProfileRPG':
        result = saveProfileRPG(payload);
        break;
      case 'getArenaData':
        result = getArenaData(payload.id_usuario);
        break;
      case 'sendArenaAction':
        result = sendArenaAction(payload);
        break;
      case 'listArenaRooms':
        result = listArenaRooms();
        break;
      case 'createArenaRoom':
        result = createArenaRoom(payload);
        break;
      case 'joinArenaRoom':
        result = joinArenaRoom(payload);
        break;
      case 'getArenaRoomState':
        result = getArenaRoomState(payload.id_sala);
        break;
      case 'syncArenaRoomState':
        result = syncArenaRoomState(payload);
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

function calcRankInfo(xp) {
  const pts = Number(xp) || 0;
  const level = Math.floor(pts / 250) + 1;
  let rankName = 'Calouro da Saúde';
  if (pts >= 5000) rankName = 'General Marechal do Edital';
  else if (pts >= 3000) rankName = 'Comandante Estrategista';
  else if (pts >= 1800) rankName = 'Oficial Especialista';
  else if (pts >= 1000) rankName = 'Guardião dos Plantões';
  else if (pts >= 500) rankName = 'Residente de Elite';
  else if (pts >= 200) rankName = 'Cadete Aplicado';
  return { level, rankName };
}

function defaultAvatar() {
  return {
    classe: 'enfermeiro_tatico',
    pele: '#f1c27d',
    cabelo: 'curto',
    corCabelo: '#1e293b',
    jaleco: '#0f766e',
    acessorio: 'estetoscopio'
  };
}

function defaultTrajeto() {
  return {
    metaTitulo: 'Rumo à Aprovação Militar & Concursos',
    metaQuestoes: 300,
    casasTotais: 20,
    casaAtual: 1,
    personagemRPG: 'paladino_saude'
  };
}

function ensureUserColumns(sheet) {
  if (sheet.getLastColumn() < 13) {
    const headers = ['ID_Usuario', 'Nome', 'Usuario', 'Email', 'Senha_Hash', 'Perfil', 'Data_Cadastro', 'XP', 'Nivel', 'Titulo', 'Avatar_JSON', 'Trajeto_JSON', 'Conquistas_JSON'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
}

function ensureRoomsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.ROOMS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.ROOMS);
    const headers = ['ID_Sala', 'Nome_Sala', 'Criador_ID', 'Criador_Nome', 'Disciplina', 'Max_Jogadores', 'Status', 'Atualizado_Em', 'Estado_JSON'];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0f766e').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function listArenaRooms() {
  const sheet = ensureRoomsSheet();
  const rows = sheet.getDataRange().getValues();
  const rooms = [];
  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][0]) continue;
    let st = {};
    try { st = JSON.parse(rows[i][8] || '{}'); } catch (e) {}
    const jogadores = Array.isArray(st.players) ? st.players : [];
    rooms.push({
      id_sala: rows[i][0],
      nome_sala: rows[i][1],
      criador_id: rows[i][2],
      criador_nome: rows[i][3],
      disciplina: rows[i][4] || 'ALL',
      max_jogadores: Number(rows[i][5]) || 3,
      jogadores_count: jogadores.length,
      jogadores_nomes: jogadores.map(p => p.nome),
      status: rows[i][6] || 'ABERTA',
      atualizado_em: rows[i][7] || ''
    });
  }
  return { success: true, rooms: rooms.reverse().slice(0, 20) };
}

function createArenaRoom(data) {
  const sheet = ensureRoomsSheet();
  const now = new Date();
  const idSala = 'SALA-' + now.getTime();
  const nomeSala = (data.nome_sala || '').trim() || ('Sala de ' + (data.criador_nome || 'Estudante'));
  const maxJog = Math.min(3, Math.max(1, Number(data.max_jogadores) || 3));
  const disc = data.disciplina || 'ALL';
  const agoraStr = Utilities.formatDate(now, 'America/Fortaleza', 'dd/MM/yyyy HH:mm:ss');

  const initialState = data.estado_inicial || {
    players: [{
      id: data.criador_id,
      nome: data.criador_nome || 'Jogador 1',
      isBot: false,
      pos: 1,
      pts: 100,
      avatar: data.avatar || defaultAvatar()
    }],
    turnIndex: 0,
    lastDice: null,
    logs: ['🎲 Sala criada por ' + (data.criador_nome || 'Jogador 1') + '! Aguardando participantes.'],
    chat: []
  };

  sheet.appendRow([
    idSala, nomeSala, data.criador_id, data.criador_nome,
    disc, maxJog, 'ABERTA', agoraStr, JSON.stringify(initialState)
  ]);

  return { success: true, id_sala: idSala, nome_sala: nomeSala, estado: initialState };
}

function joinArenaRoom(data) {
  const sheet = ensureRoomsSheet();
  const rows = sheet.getDataRange().getValues();
  const idSala = String(data.id_sala || '').trim();
  const uid = String(data.id_usuario || '').trim();

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === idSala) {
      const rowNum = i + 1;
      const maxJog = Number(rows[i][5]) || 3;
      let st = { players: [], turnIndex: 0, logs: [], chat: [] };
      try { st = JSON.parse(rows[i][8] || '{}'); } catch (e) {}
      if (!Array.isArray(st.players)) st.players = [];

      const alreadyIn = st.players.some(p => String(p.id) === uid);
      if (!alreadyIn) {
        if (st.players.length >= maxJog) {
          return { success: false, message: 'Esta sala já atingiu o limite de ' + maxJog + ' jogadores.' };
        }
        st.players.push({
          id: uid,
          nome: data.nome_usuario || 'Novo Integrante',
          isBot: false,
          pos: 1,
          pts: 100,
          avatar: data.avatar || defaultAvatar()
        });
        st.logs = st.logs || [];
        st.logs.unshift('👋 ' + (data.nome_usuario || 'Novo Integrante') + ' entrou na sala!');
      }

      const agoraStr = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd/MM/yyyy HH:mm:ss');
      sheet.getRange(rowNum, 8).setValue(agoraStr);
      sheet.getRange(rowNum, 9).setValue(JSON.stringify(st));

      return { success: true, id_sala: idSala, nome_sala: rows[i][1], disciplina: rows[i][4], estado: st };
    }
  }
  return { success: false, message: 'Sala não encontrada.' };
}

function getArenaRoomState(idSala) {
  const sheet = ensureRoomsSheet();
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(idSala).trim()) {
      let st = {};
      try { st = JSON.parse(rows[i][8] || '{}'); } catch (e) {}
      return {
        success: true,
        id_sala: rows[i][0],
        nome_sala: rows[i][1],
        disciplina: rows[i][4],
        atualizado_em: rows[i][7],
        estado: st
      };
    }
  }
  return { success: false, message: 'Sala não encontrada.' };
}

function syncArenaRoomState(data) {
  const sheet = ensureRoomsSheet();
  const rows = sheet.getDataRange().getValues();
  const idSala = String(data.id_sala || '').trim();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === idSala) {
      const rowNum = i + 1;
      const agoraStr = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd/MM/yyyy HH:mm:ss');
      sheet.getRange(rowNum, 8).setValue(agoraStr);
      sheet.getRange(rowNum, 9).setValue(JSON.stringify(data.estado || {}));
      return { success: true, atualizado_em: agoraStr };
    }
  }
  return { success: false, message: 'Sala não encontrada para sincronizar.' };
}

function registerUser(data) {
  const { nome, usuario, email, senha } = data;
  if (!nome || !usuario || !email || !senha) {
    return { success: false, message: 'Preencha todos os campos obrigatórios.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  ensureUserColumns(sheet);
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
  const perfil = isAdminIdentity(userClean, emailClean) ? 'admin' : 'membro';
  const dataCadastro = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd/MM/yyyy HH:mm');
  const avatar = defaultAvatar();
  const trajeto = defaultTrajeto();
  const conquistas = ['primeiro_passo'];

  sheet.appendRow([
    idUsuario, nome.trim(), userClean, emailClean, senhaHash, perfil, dataCadastro,
    50, 1, 'Calouro da Saúde',
    JSON.stringify(avatar), JSON.stringify(trajeto), JSON.stringify(conquistas)
  ]);

  return {
    success: true,
    message: 'Conta criada com sucesso!',
    user: {
      id: idUsuario, nome: nome.trim(), usuario: userClean, email: emailClean, perfil,
      xp: 50, nivel: 1, titulo: 'Calouro da Saúde',
      avatar, trajeto, conquistas
    }
  };
}

function loginUser(data) {
  const { login, senha } = data;
  if (!login || !senha) {
    return { success: false, message: 'Informe usuário/e-mail e senha.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  ensureUserColumns(sheet);
  const rows = sheet.getDataRange().getValues();

  const loginClean = login.trim().toLowerCase();
  const senhaHash = hashPassword(senha);

  for (let i = 1; i < rows.length; i++) {
    const dbUser = String(rows[i][2]).trim().toLowerCase();
    const dbEmail = String(rows[i][3]).trim().toLowerCase();
    const dbHash = String(rows[i][4]).trim();

    if ((dbUser === loginClean || dbEmail === loginClean) && dbHash === senhaHash) {
      const xp = Number(rows[i][7]) || 0;
      const rank = calcRankInfo(xp);
      let avatar = defaultAvatar();
      let trajeto = defaultTrajeto();
      let conquistas = ['primeiro_passo'];
      try { if (rows[i][10]) avatar = JSON.parse(rows[i][10]); } catch (e) {}
      try { if (rows[i][11]) trajeto = JSON.parse(rows[i][11]); } catch (e) {}
      try { if (rows[i][12]) conquistas = JSON.parse(rows[i][12]); } catch (e) {}

      const perfilReal = isAdminIdentity(dbUser, dbEmail) ? 'admin' : 'membro';

      return {
        success: true,
        user: {
          id: rows[i][0],
          nome: rows[i][1],
          usuario: rows[i][2],
          email: rows[i][3],
          perfil: perfilReal,
          xp: xp,
          nivel: Number(rows[i][8]) || rank.level,
          titulo: rows[i][9] || rank.rankName,
          avatar: avatar,
          trajeto: trajeto,
          conquistas: conquistas
        }
      };
    }
  }

  return { success: false, message: 'Usuário/e-mail ou senha incorretos.' };
}

function saveProfileRPG(data) {
  const { id_usuario, titulo, avatar, trajeto, conquistas, xp_bonus } = data;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  ensureUserColumns(sheet);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(id_usuario)) {
      const rowNum = i + 1;
      const currentXp = (Number(rows[i][7]) || 0) + (Number(xp_bonus) || 0);
      const rank = calcRankInfo(currentXp);
      const finalTitle = titulo || rows[i][9] || rank.rankName;

      sheet.getRange(rowNum, 8).setValue(currentXp);
      sheet.getRange(rowNum, 9).setValue(rank.level);
      sheet.getRange(rowNum, 10).setValue(finalTitle);
      if (avatar) sheet.getRange(rowNum, 11).setValue(JSON.stringify(avatar));
      if (trajeto) sheet.getRange(rowNum, 12).setValue(JSON.stringify(trajeto));
      if (conquistas) sheet.getRange(rowNum, 13).setValue(JSON.stringify(conquistas));

      return {
        success: true,
        xp: currentXp,
        nivel: rank.level,
        rankName: rank.rankName,
        titulo: finalTitle
      };
    }
  }
  return { success: false, message: 'Usuário não encontrado.' };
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

function normalizeTextGas(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getQuestions(idProva, disciplina) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.QUESTIONS);
  const rows = sheet.getDataRange().getValues();
  const questions = [];

  const discNorm = normalizeTextGas(disciplina);
  const filterByDisc = Boolean(disciplina && disciplina !== 'ALL' && discNorm !== 'all' && discNorm !== 'todas');

  for (let i = 1; i < rows.length; i++) {
    const matchExam = !idProva || idProva === 'ALL' || String(rows[i][1]).trim() === String(idProva).trim();
    const rowDiscNorm = normalizeTextGas(rows[i][3]);
    const matchDisc = !filterByDisc || rowDiscNorm.indexOf(discNorm) !== -1;

    if (matchExam && matchDisc) {
      questions.push({
        id_questao: rows[i][0],
        id_prova: rows[i][1],
        numero: rows[i][2],
        disciplina: rows[i][3] || 'Conhecimentos Gerais',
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
  if (!isUserIdAdmin(payload.id_usuario)) {
    return { success: false, message: 'Acesso restrito: apenas o administrador pode importar provas.' };
  }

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
        e.cargo || 'Geral / Concursos',
        e.area || 'Multidisciplinar',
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
      q.disciplina || 'Conhecimentos Gerais',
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

  if (payload.id_usuario && importedCount > 0) {
    saveProfileRPG({ id_usuario: payload.id_usuario, xp_bonus: 150 });
  }

  return { success: true, imported: importedCount };
}

function submitExam(data) {
  const { id_usuario, nome_usuario, id_prova, titulo_prova, acertos, erros, percentual, respostas, tempo_total_seg, media_seg_questao } = data;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.RESULTS);

  if (sheet.getLastColumn() < 13) {
    sheet.getRange(1, 1, 1, 13).setValues([[
      'ID_Resultado', 'ID_Usuario', 'Nome_Usuario', 'ID_Prova', 'Titulo_Prova', 'Data', 'Acertos', 'Erros', 'Percentual', 'Respostas_JSON', 'Revisao_D7', 'Tempo_Total_Seg', 'Media_Seg_Questao'
    ]]);
  }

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
    d7Str,
    Number(tempo_total_seg) || 0,
    Number(media_seg_questao) || 0
  ]);

  const totalQ = (Number(acertos) || 0) + (Number(erros) || 0);
  const xpGanho = (Number(acertos) || 0) * 20 + totalQ * 5;
  const rpgUpdate = saveProfileRPG({ id_usuario, xp_bonus: xpGanho });

  return {
    success: true,
    id_resultado: idResultado,
    revisao_d7: d7Str,
    xp_ganho: xpGanho,
    rpg: rpgUpdate
  };
}

function getDashboardData(idUsuario) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const resSheet = ss.getSheetByName(SHEET_NAMES.RESULTS);
  const rows = resSheet.getDataRange().getValues();

  const historico = [];
  const rankingMap = {};
  const answeredMap = {};
  let totalSegundosUsuario = 0;
  let totalQuestoesUsuario = 0;

  for (let i = 1; i < rows.length; i++) {
    const uid = rows[i][1];
    const uname = rows[i][2];
    const acertos = Number(rows[i][6]) || 0;
    const erros = Number(rows[i][7]) || 0;
    const tempoSeg = Number(rows[i][11]) || 0;
    const mediaSeg = Number(rows[i][12]) || 0;

    if (!rankingMap[uid]) {
      rankingMap[uid] = { nome: uname, acertos: 0, total: 0, simulados: 0 };
    }
    rankingMap[uid].acertos += acertos;
    rankingMap[uid].total += (acertos + erros);
    rankingMap[uid].simulados += 1;

    if (uid === idUsuario) {
      totalSegundosUsuario += tempoSeg;
      totalQuestoesUsuario += (acertos + erros);

      historico.push({
        id_resultado: rows[i][0],
        titulo_prova: rows[i][4],
        data: rows[i][5],
        acertos,
        erros,
        percentual: rows[i][8],
        revisao_d7: rows[i][10],
        tempo_total_seg: tempoSeg,
        media_seg_questao: mediaSeg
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

  const mediaGeralSeg = totalQuestoesUsuario > 0 ? Math.round(totalSegundosUsuario / totalQuestoesUsuario) : 0;

  return {
    success: true,
    historico: historico.reverse(),
    ranking,
    answeredMap,
    statsTempo: {
      totalSegundos: totalSegundosUsuario,
      totalQuestoes: totalQuestoesUsuario,
      mediaSegPorQuestao: mediaGeralSeg
    }
  };
}

function getArenaData(idUsuario) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const resSheet = ss.getSheetByName(SHEET_NAMES.RESULTS);
  let arenaSheet = ss.getSheetByName(SHEET_NAMES.ARENA);
  if (!arenaSheet) {
    configurarPlanilha();
    arenaSheet = ss.getSheetByName(SHEET_NAMES.ARENA);
  }

  ensureUserColumns(userSheet);
  const uRows = userSheet.getDataRange().getValues();
  const rRows = resSheet.getDataRange().getValues();
  const aRows = arenaSheet.getDataRange().getValues();

  const perfStats = {};
  for (let i = 1; i < rRows.length; i++) {
    const uid = String(rRows[i][1]);
    if (!perfStats[uid]) perfStats[uid] = { acertos: 0, total: 0, simulados: 0, tempoSeg: 0 };
    perfStats[uid].acertos += Number(rRows[i][6]) || 0;
    perfStats[uid].total += (Number(rRows[i][6]) || 0) + (Number(rRows[i][7]) || 0);
    perfStats[uid].simulados += 1;
    perfStats[uid].tempoSeg += Number(rRows[i][11]) || 0;
  }

  const players = [];
  for (let i = 1; i < uRows.length; i++) {
    const uid = String(uRows[i][0]);
    const xp = Number(uRows[i][7]) || 0;
    const rank = calcRankInfo(xp);
    let avatar = defaultAvatar();
    let trajeto = defaultTrajeto();
    try { if (uRows[i][10]) avatar = JSON.parse(uRows[i][10]); } catch (e) {}
    try { if (uRows[i][11]) trajeto = JSON.parse(uRows[i][11]); } catch (e) {}

    const st = perfStats[uid] || { acertos: 0, total: 0, simulados: 0, tempoSeg: 0 };
    players.push({
      id: uid,
      nome: uRows[i][1],
      usuario: uRows[i][2],
      xp: xp,
      nivel: Number(uRows[i][8]) || rank.level,
      titulo: uRows[i][9] || rank.rankName,
      avatar: avatar,
      trajeto: trajeto,
      acertos: st.acertos,
      totalQuestoes: st.total,
      simulados: st.simulados,
      aproveitamento: st.total > 0 ? Math.round((st.acertos / st.total) * 100) : 0,
      mediaSeg: st.total > 0 ? Math.round(st.tempoSeg / st.total) : 0
    });
  }

  players.sort((a, b) => b.xp - a.xp);

  const feed = [];
  for (let i = aRows.length - 1; i >= 1 && feed.length < 30; i--) {
    feed.push({
      id: aRows[i][0],
      de_id: aRows[i][1],
      de_nome: aRows[i][2],
      para_id: aRows[i][3],
      para_nome: aRows[i][4],
      tipo: aRows[i][5],
      mensagem: aRows[i][6],
      data: aRows[i][7],
      status: aRows[i][8]
    });
  }

  return { success: true, players, feed };
}

function sendArenaAction(data) {
  const { de_id, de_nome, para_id, para_nome, tipo, mensagem } = data;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let arenaSheet = ss.getSheetByName(SHEET_NAMES.ARENA);
  if (!arenaSheet) {
    configurarPlanilha();
    arenaSheet = ss.getSheetByName(SHEET_NAMES.ARENA);
  }

  const idInt = 'ARN-' + new Date().getTime();
  const dataStr = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd/MM/yyyy HH:mm');
  arenaSheet.appendRow([
    idInt, de_id, de_nome, para_id, para_nome,
    tipo || 'CUTUCADA', mensagem || '', dataStr, 'ATIVO'
  ]);

  saveProfileRPG({ id_usuario: de_id, xp_bonus: 10 });
  return { success: true, id: idInt };
}

function callGeminiParts(partsList) {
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
  ].filter(function(m, idx, arr) { return m && arr.indexOf(m) === idx; });

  const payload = {
    contents: [{ parts: partsList }],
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

    if (code !== 404 && bodyText.indexOf('NOT_FOUND') === -1 && bodyText.indexOf('no longer available') === -1) {
      break;
    }
  }

  throw new Error('Falha ao consultar Gemini: ' + lastErrorText);
}

function callGeminiRaw(promptText) {
  return callGeminiParts([{ text: promptText }]);
}

function extractTextFromPdfBase64(data) {
  try {
    if (!data || !data.base64_data) throw new Error('Arquivo PDF não recebido.');
    const extracted = callGeminiParts([
      { inline_data: { mime_type: data.mime_type || 'application/pdf', data: data.base64_data } },
      { text: 'Extraia o texto completo desta prova de concurso mantendo a numeração das questões e as alternativas (A, B, C, D, E) organizadas em linhas claras. Não resuma nem omita questões.' }
    ]);
    return { success: true, text: extracted };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

function resolveMissingAnswers(data) {
  try {
    const { questoes_sem_gabarito } = data;
    const prompt = `Você é um especialista em concursos públicos e militares.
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
    const prompt = `Você é um preceptor especialista em concursos públicos e militares (Enfermagem, Português, Raciocínio Lógico, Informática, Direito e Atualidades).
Analise as questões abaixo que o candidato acabou de resolver no EstudeJá.
Para CADA questão:
1. Indique e explique de forma objetiva por que a alternativa correta está certa.
2. Aponte por que a alternativa marcada pelo candidato está incorreta (se errou) ou destaque a pegadinha principal (se acertou).
3. Dê uma dica rápida de memorização.

Questões:\n\n` + JSON.stringify(questoes_revisao, null, 2);

    const explanation = callGeminiRaw(prompt);
    return { success: true, explanation };
  } catch (err) {
    return { success: false, message: err.message };
  }
}
