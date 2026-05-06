const CONFIG = {
  cadastroSheetName: 'cadastro',
  eventosSheetName: 'eventos',
  timezone: 'America/Bahia',
  telegramBotToken: PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN') || '',
  telegramChatId: PropertiesService.getScriptProperties().getProperty('TELEGRAM_CHAT_ID') || '',
};

function doGet(e) {
  const action = String(e?.parameter?.action || 'page');

  if (action === 'lookup') {
    return jsonResponse(lookupCpf_(e?.parameter?.cpf || ''));
  }

  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Cadastro Zumba Gospel')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  const payload = parsePayload_(e);
  const action = String(payload.action || '').trim();

  try {
    if (action === 'register') {
      return jsonResponse(registerPerson_(payload));
    }

    if (action === 'confirm') {
      return jsonResponse(confirmAttendance_(payload));
    }

    return jsonResponse({ success: false, message: 'Ação inválida.' });
  } catch (error) {
    return jsonResponse({ success: false, message: error.message || String(error) });
  }
}

function parsePayload_(e) {
  if (!e) return {};

  if (e.postData && e.postData.contents) {
    const contentType = String(e.postData.type || '').toLowerCase();
    const raw = e.postData.contents;

    if (contentType.includes('application/json')) {
      try {
        return JSON.parse(raw);
      } catch (error) {
        return {};
      }
    }

    if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      return e.parameter || {};
    }

    try {
      return JSON.parse(raw);
    } catch (error) {
      return e.parameter || {};
    }
  }

  return e.parameter || {};
}

function lookupCpf_(cpf) {
  const normalizedCpf = normalizeCpf_(cpf);
  if (!normalizedCpf) {
    return { success: false, found: false, message: 'Informe um CPF válido.' };
  }

  const sheet = getSheet_(CONFIG.cadastroSheetName, [
    'Criado em', 'CPF', 'Nome', 'Data de nascimento', 'Email', 'WhatsApp', 'Bairro', 'Observações', 'Atualizado em'
  ]);

  const data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    return { success: true, found: false };
  }

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const rowCpf = normalizeCpf_(row[1]);
    if (rowCpf === normalizedCpf) {
      return {
        success: true,
        found: true,
        person: {
          createdAt: row[0],
          cpf: formatCpf_(row[1]),
          nome: row[2] || '',
          nascimento: row[3] || '',
          email: row[4] || '',
          whatsapp: row[5] || '',
          bairro: row[6] || '',
          observacoes: row[7] || '',
          updatedAt: row[8] || '',
        },
      };
    }
  }

  return { success: true, found: false };
}

function registerPerson_(payload) {
  const cpf = normalizeCpf_(payload.cpf);
  const nome = cleanText_(payload.nome);
  const nascimento = cleanText_(payload.nascimento);
  const email = cleanText_(payload.email);
  const whatsapp = cleanText_(payload.whatsapp);
  const bairro = cleanText_(payload.bairro);
  const observacoes = cleanText_(payload.observacoes);

  if (!cpf || cpf.length !== 11) throw new Error('CPF inválido.');
  if (!nome) throw new Error('O nome é obrigatório.');
  if (!nascimento) throw new Error('A data de nascimento é obrigatória.');
  if (!whatsapp) throw new Error('O WhatsApp é obrigatório.');
  if (!bairro) throw new Error('O bairro é obrigatório.');

  const sheet = getSheet_(CONFIG.cadastroSheetName, [
    'Criado em', 'CPF', 'Nome', 'Data de nascimento', 'Email', 'WhatsApp', 'Bairro', 'Observações', 'Atualizado em'
  ]);

  const existing = lookupCpf_(cpf);
  const now = timestamp_();

  if (existing.found) {
    const rowIndex = findRowByCpf_(sheet, cpf);
    if (rowIndex > 1) {
      sheet.getRange(rowIndex, 3, 1, 7).setValues([[nome, nascimento, email, whatsapp, bairro, observacoes, now]]);
      notifyTelegram_(`🆕 Cadastro atualizado\nNome: ${nome}\nBairro: ${bairro}\nCPF: ${formatCpf_(cpf)}`);
      return { success: true, message: 'Cadastro atualizado com sucesso.', updated: true };
    }
  }

  sheet.appendRow([now, formatCpf_(cpf), nome, nascimento, email, whatsapp, bairro, observacoes, now]);
  notifyTelegram_(`🆕 Novo cadastro\nNome: ${nome}\nBairro: ${bairro}\nCPF: ${formatCpf_(cpf)}`);
  return { success: true, message: 'Cadastro salvo com sucesso.', updated: false };
}

function confirmAttendance_(payload) {
  const cpf = normalizeCpf_(payload.cpf);
  const evento = cleanText_(payload.evento);
  const confirmado = String(payload.confirmado || '').toLowerCase() === 'true' || payload.confirmado === true;

  if (!cpf || cpf.length !== 11) throw new Error('CPF inválido.');
  if (!confirmado) throw new Error('Confirmação não marcada.');
  if (!evento) throw new Error('Informe o evento.');

  const cadastroSheet = getSheet_(CONFIG.cadastroSheetName, [
    'Criado em', 'CPF', 'Nome', 'Data de nascimento', 'Email', 'WhatsApp', 'Bairro', 'Observações', 'Atualizado em'
  ]);
  const person = findPersonByCpf_(cadastroSheet, cpf);
  if (!person) throw new Error('CPF não encontrado no cadastro.');

  const eventosSheet = getSheet_(CONFIG.eventosSheetName, [
    'Data/Hora', 'CPF', 'Nome', 'Bairro', 'Evento', 'Confirmado', 'Origem'
  ]);

  const now = timestamp_();
  eventosSheet.appendRow([
    now,
    person.cpf,
    person.nome,
    person.bairro,
    evento,
    'Sim',
    'site',
  ]);

  notifyTelegram_(`✅ Presença confirmada\nNome: ${person.nome}\nBairro: ${person.bairro}\nEvento: ${evento}`);

  return {
    success: true,
    message: 'Presença confirmada com sucesso.',
    event: { nome: person.nome, bairro: person.bairro, evento },
  };
}

function findRowByCpf_(sheet, cpf) {
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (normalizeCpf_(values[i][1]) === cpf) return i + 1;
  }
  return -1;
}

function findPersonByCpf_(sheet, cpf) {
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (normalizeCpf_(values[i][1]) === cpf) {
      return {
        createdAt: values[i][0],
        cpf: formatCpf_(values[i][1]),
        nome: values[i][2] || '',
        nascimento: values[i][3] || '',
        email: values[i][4] || '',
        whatsapp: values[i][5] || '',
        bairro: values[i][6] || '',
        observacoes: values[i][7] || '',
        updatedAt: values[i][8] || '',
      };
    }
  }
  return null;
}

function getSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'));
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0 && Array.isArray(headers) && headers.length) {
    sheet.appendRow(headers);
  }
  return sheet;
}

function notifyTelegram_(message) {
  if (!CONFIG.telegramBotToken || !CONFIG.telegramChatId) return;

  const url = `https://api.telegram.org/bot${CONFIG.telegramBotToken}/sendMessage`;
  const options = {
    method: 'post',
    contentType: 'application/x-www-form-urlencoded',
    payload: {
      chat_id: CONFIG.telegramChatId,
      text: message,
    },
    muteHttpExceptions: true,
  };

  try {
    UrlFetchApp.fetch(url, options);
  } catch (error) {
    console.error('Telegram notify failed:', error);
  }
}

function cleanText_(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeCpf_(value) {
  return String(value || '').replace(/\D/g, '').trim();
}

function formatCpf_(value) {
  const cpf = normalizeCpf_(value);
  if (cpf.length !== 11) return String(value || '').trim();
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

function timestamp_() {
  return Utilities.formatDate(new Date(), CONFIG.timezone, 'dd/MM/yyyy HH:mm:ss');
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
