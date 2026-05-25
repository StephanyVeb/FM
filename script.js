/* ═══════════════════════════════════════════════════════════
   FEITICEIROS & MALDIÇÕES — Ficha de Personagem
   script.js — Lógica completa, cálculos automáticos e salvamento
   Baseado no Livro de Regras v2.5
   ═══════════════════════════════════════════════════════════ */

'use strict';

/* ─── ESTADO GLOBAL DA FICHA ─────────────────────────────
   Toda a informação da ficha fica aqui, sincronizada com
   o LocalStorage automaticamente.
─────────────────────────────────────────────────────────── */
const FICHA = {
  /* Informações gerais */
  nome: '', idade: '', altura: '', peso: '',
  nivel: 1, grau: 'IV',
  aparencia: '', personalidade: '', ideais: '',
  ligacoes: '', complicacoes: '', dominio: '',

  /* Atributos base (valor 1–30) */
  'attr-forca': 10, 'attr-destreza': 10, 'attr-constituicao': 10,
  'attr-inteligencia': 10, 'attr-sabedoria': 10, 'attr-presenca': 10,

  /* Bônus extras para valores derivados */
  'bonus-percepcao': 0, 'bonus-deslocamento': 0,

  /* Origem e clã */
  origem: '', cla: '',

  /* Especialização */
  especializacao: '',
  'mod-atributo-pe': 0, /* Modificador de atributo para PE (ESP Técnica/Ctrl/Sup) */

  /* Recursos atuais */
  'pv-current': 0, 'pe-current': 0, 'alma-current': 0,

  /* Técnica inata */
  'tecnica-nome': '', 'tecnica-desc': '',

  /* Listas dinâmicas */
  feiticos: [],  /* Array de objetos */
  itens: [],     /* Array de objetos */

  /* Condições ativas */
  condicoes: [],

  /* Anotações */
  'anotacoes-campanha': '', 'anotacoes-missoes': '', 'anotacoes-combate': '',

  /* Retrato */
  portrait: null,
};

/* ─── TABELA DE MODIFICADORES ────────────────────────────
   Conforme o livro: valor 1=-5, 2-3=-4, ... 30=+10
─────────────────────────────────────────────────────────── */
function calcMod(valor) {
  if (valor <= 1)  return -5;
  if (valor <= 3)  return -4;
  if (valor <= 5)  return -3;
  if (valor <= 7)  return -2;
  if (valor <= 9)  return -1;
  if (valor <= 11) return  0;
  if (valor <= 13) return  1;
  if (valor <= 15) return  2;
  if (valor <= 17) return  3;
  if (valor <= 19) return  4;
  if (valor <= 21) return  5;
  if (valor <= 23) return  6;
  if (valor <= 25) return  7;
  if (valor <= 27) return  8;
  if (valor <= 29) return  9;
  return 10; /* 30 */
}

/* Formata modificador com sinal (+0, +2, -1) */
function fmtMod(mod) {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

/* ─── TABELA DE BÔNUS DE TREINAMENTO ─────────────────────
   Nível 1-4: +2 | 5-8: +3 | 9-12: +4 | 13-16: +5 | 17-20: +6
─────────────────────────────────────────────────────────── */
function calcTreinamento(nivel) {
  if (nivel <= 4)  return 2;
  if (nivel <= 8)  return 3;
  if (nivel <= 12) return 4;
  if (nivel <= 16) return 5;
  return 6;
}

/* ─── CÁLCULO DE PV MÁXIMO ───────────────────────────────
   Baseado na especialização + modificador de CON
   Nível 1 usa valor fixo. Assumimos valor médio para níveis 2+.
   (d10 médio=6, d8 médio=5, d12 médio=7)
─────────────────────────────────────────────────────────── */
function calcPVMax(spec, nivel, modCon) {
  const basePV = { 
    'Lutador': 12,
    'Especialista em Combate': 12,
    'Especialista em Técnica': 10,
    'Controlador': 10,
    'Suporte': 10,
    'Restringido': 16,
  };
  const perNivel = {
    'Lutador': 6,
    'Especialista em Combate': 6,
    'Especialista em Técnica': 5,
    'Controlador': 5,
    'Suporte': 5,
    'Restringido': 7,
  };
  if (!spec || !basePV[spec]) return 0;

  const base = basePV[spec] + modCon;                /* Nível 1 */
  const extra = (nivel - 1) * (perNivel[spec] + modCon); /* Níveis 2+ */
  return Math.max(1, base + Math.max(0, extra));
}

/* ─── CÁLCULO DE PE MÁXIMO ───────────────────────────────
   Lutador/Esp.Combate: 4/nível
   Esp.Técnica: 6 + modAtributo (1x) + 6 por nível adicional
   Controlador/Suporte: 5 + modAtributo (1x) + 5 por nível adicional
   Restringido: sem PE
─────────────────────────────────────────────────────────── */
function calcPEMax(spec, nivel, modAtributo) {
  const peBase = {
    'Lutador': 4, 'Especialista em Combate': 4,
    'Especialista em Técnica': 6, 'Controlador': 5, 'Suporte': 5,
    'Restringido': 0,
  };
  const peNivel = {
    'Lutador': 4, 'Especialista em Combate': 4,
    'Especialista em Técnica': 6, 'Controlador': 5, 'Suporte': 5,
    'Restringido': 0,
  };
  if (!spec || !peBase.hasOwnProperty(spec)) return 0;
  if (spec === 'Restringido') return 0;

  /* Esp.Técnica, Controlador e Suporte somam o mod de atributo 1x no total */
  const somaMod = ['Especialista em Técnica','Controlador','Suporte'].includes(spec)
    ? Number(modAtributo) : 0;

  return peBase[spec] + (nivel - 1) * peNivel[spec] + somaMod;
}

/* ─── DADO DE VIDA POR ESPECIALIZAÇÃO ───────────────────── */
function getDadoVida(spec) {
  const dados = {
    'Lutador': 'd10', 'Especialista em Combate': 'd10',
    'Especialista em Técnica': 'd8', 'Controlador': 'd8',
    'Suporte': 'd8', 'Restringido': 'd12',
  };
  return dados[spec] || '—';
}

/* ═══════════════════════════════════════════════════════════
   SISTEMA DE ABAS
   Troca a aba ativa sem recarregar a página
═══════════════════════════════════════════════════════════ */
function initTabs() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;

      /* Remove 'active' de todos os botões e painéis */
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));

      /* Ativa o botão e painel correto */
      btn.classList.add('active');
      const panel = document.getElementById(`tab-${tab}`);
      if (panel) panel.classList.add('active');

      /* Atualiza o painel de status toda vez que for aberto */
      if (tab === 'status') updateStatusPanel();
    });
  });
}

/* ═══════════════════════════════════════════════════════════
   UPLOAD DE FOTO DO PERSONAGEM
═══════════════════════════════════════════════════════════ */
function initPortrait() {
  const input = document.getElementById('portrait-upload');
  const preview = document.getElementById('portrait-preview');
  const placeholder = document.getElementById('portrait-placeholder');

  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      FICHA.portrait = dataUrl;

      /* Mostra preview e oculta placeholder */
      preview.src = dataUrl;
      preview.style.display = 'block';
      placeholder.style.display = 'none';

      saveToStorage();
    };
    reader.readAsDataURL(file);
  });

  /* Carrega retrato do storage, se existir */
  if (FICHA.portrait) {
    preview.src = FICHA.portrait;
    preview.style.display = 'block';
    placeholder.style.display = 'none';
  }
}

/* ═══════════════════════════════════════════════════════════
   ATUALIZAÇÃO DE MODIFICADORES E VALORES DERIVADOS
   Recalcula tudo automaticamente quando qualquer atributo ou
   nível mudar. Chamada após qualquer alteração relevante.
═══════════════════════════════════════════════════════════ */
function recalcular() {
  const nivel = Math.max(1, Math.min(20, parseInt(FICHA.nivel) || 1));

  /* Modificadores dos 6 atributos */
  const modFor  = calcMod(FICHA['attr-forca']);
  const modDes  = calcMod(FICHA['attr-destreza']);
  const modCon  = calcMod(FICHA['attr-constituicao']);
  const modInt  = calcMod(FICHA['attr-inteligencia']);
  const modSab  = calcMod(FICHA['attr-sabedoria']);
  const modPre  = calcMod(FICHA['attr-presenca']);

  /* Atualiza display dos modificadores em cada card */
  atualizarModDisplay('forca',        modFor);
  atualizarModDisplay('destreza',     modDes);
  atualizarModDisplay('constituicao', modCon);
  atualizarModDisplay('inteligencia', modInt);
  atualizarModDisplay('sabedoria',    modSab);
  atualizarModDisplay('presenca',     modPre);

  /* Bônus de treinamento */
  const bt = calcTreinamento(nivel);

  /* DEFESA = 10 + ModDes + Nível/2 */
  const defesa = 10 + modDes + Math.floor(nivel / 2);

  /* ATENÇÃO = 10 + bônus de percepção */
  const bonusPerc = parseInt(FICHA['bonus-percepcao']) || 0;
  const atencao = 10 + bonusPerc;

  /* INICIATIVA = ModDes */
  const iniciativa = modDes;

  /* DESLOCAMENTO = 9m padrão + bônus extra */
  const bonusDesl = parseInt(FICHA['bonus-deslocamento']) || 0;
  const deslocamento = 9 + bonusDesl;

  /* PV e PE máximos */
  const spec = FICHA.especializacao;
  const modAtribPE = parseInt(FICHA['mod-atributo-pe']) || 0;
  const pvMax  = calcPVMax(spec, nivel, modCon);
  const peMax  = calcPEMax(spec, nivel, modAtribPE);
  const almaMax = pvMax; /* Integridade da Alma = máx de PV */

  /* Atualiza displays de valores derivados (aba Atributos) */
  setText('val-defesa',       defesa);
  setText('val-atencao',      atencao);
  setText('val-iniciativa',   fmtMod(iniciativa));
  setText('val-alma',         almaMax);
  setText('val-deslocamento', `${deslocamento}m`);
  setText('val-treinamento',  `+${bt}`);

  /* Atualiza displays na aba Combate */
  setText('cs-defesa',       defesa);
  setText('cs-iniciativa',   fmtMod(iniciativa));
  setText('cs-atencao',      atencao);
  setText('cs-deslocamento', `${deslocamento}m`);
  setText('cs-treinamento',  `+${bt}`);
  setText('cs-dv',           getDadoVida(spec));

  /* Atualiza máximos das barras de recurso */
  atualizarRecurso('pv',   pvMax);
  atualizarRecurso('pe',   peMax);
  atualizarRecurso('alma', almaMax);

  /* Nota dos máximos */
  setText('pv-max-note',  spec ? `${spec}` : 'Selecione uma especialização');
  setText('pe-max-note',  spec ? `${spec}` : 'Selecione uma especialização');

  /* Sidebar: nome e nível */
  const nomeSidebar = FICHA.nome || '— sem nome —';
  setText('sidebar-name',  nomeSidebar);
  setText('sidebar-level', `Nível ${nivel} · Grau ${FICHA.grau || 'IV'}`);

  /* Mostra/oculta o campo de mod atributo para PE */
  const mostraModPE = ['Especialista em Técnica','Controlador','Suporte'].includes(spec);
  const rowModPE = document.getElementById('mod-pe-row');
  if (rowModPE) rowModPE.style.display = mostraModPE ? 'flex' : 'none';
}

/* Atualiza o display de modificador de um atributo */
function atualizarModDisplay(attr, mod) {
  const el = document.getElementById(`mod-${attr}`);
  if (!el) return;
  el.textContent = fmtMod(mod);
  el.classList.toggle('negative', mod < 0);
}

/* Atualiza barra de recurso: máximo, fill e cor */
function atualizarRecurso(tipo, maximo) {
  const elMax     = document.getElementById(`${tipo}-max`);
  const elCurrent = document.getElementById(`${tipo}-current`);
  const elFill    = document.getElementById(`${tipo}-fill`);
  const elMaxNote = document.getElementById(`${tipo}-max`);

  if (elMax) elMax.textContent = maximo;

  /* Clamp do atual */
  let atual = parseInt(FICHA[`${tipo}-current`]) || 0;
  if (atual > maximo) { atual = maximo; FICHA[`${tipo}-current`] = atual; }
  if (elCurrent) elCurrent.textContent = atual;

  /* Barra de preenchimento */
  const pct = maximo > 0 ? Math.max(0, Math.min(100, (atual / maximo) * 100)) : 0;
  if (elFill) {
    elFill.style.width = `${pct}%`;
    elFill.classList.toggle('low', pct <= 25);
  }
}

/* ═══════════════════════════════════════════════════════════
   SISTEMA DE SALVAMENTO E CARREGAMENTO (LocalStorage)
═══════════════════════════════════════════════════════════ */
const STORAGE_KEY = 'feiticeiros_maldicoes_ficha';
let autoSaveTimer = null;

/* Salva o estado atual no LocalStorage */
function saveToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(FICHA));
    const ind = document.getElementById('save-indicator');
    if (ind) {
      ind.classList.add('visible');
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => ind.classList.remove('visible'), 2000);
    }
  } catch(e) {
    console.warn('Não foi possível salvar:', e);
  }
}

/* Carrega a ficha do LocalStorage ao inicializar */
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    Object.assign(FICHA, saved);
  } catch(e) {
    console.warn('Não foi possível carregar ficha:', e);
  }
}

/* Agenda auto-save com debounce de 500ms */
function scheduleAutoSave() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(saveToStorage, 500);
}

/* ─── Aplica os valores do FICHA nos campos do formulário ── */
function populateFields() {
  /* Campos simples (data-save) */
  document.querySelectorAll('[data-save]').forEach(el => {
    const key = el.dataset.save;
    if (FICHA[key] !== undefined) {
      if (el.tagName === 'SELECT') {
        el.value = FICHA[key];
      } else if (el.type === 'number') {
        el.value = FICHA[key];
      } else {
        el.value = FICHA[key];
      }
    }
  });
}

/* ─── Escuta alterações em campos (data-save) ──────────── */
function bindFieldListeners() {
  document.querySelectorAll('[data-save]').forEach(el => {
    const key = el.dataset.save;
    const handler = () => {
      let val = el.type === 'number' ? (parseInt(el.value) || 0) : el.value;
      /* Clamp para atributos */
      if (key.startsWith('attr-')) {
        val = Math.max(1, Math.min(30, parseInt(el.value) || 1));
        el.value = val;
      }
      FICHA[key] = val;
      recalcular();
      scheduleAutoSave();

      /* Atualiza sidebar nome ao digitar o nome */
      if (key === 'nome') setText('sidebar-name', val || '— sem nome —');
    };
    el.addEventListener('input',  handler);
    el.addEventListener('change', handler);
  });
}

/* ═══════════════════════════════════════════════════════════
   CONTROLES DE ATRIBUTO (+/−)
═══════════════════════════════════════════════════════════ */
function initAttrButtons() {
  document.querySelectorAll('.attr-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const attr = btn.dataset.attr;
      const key  = `attr-${attr}`;
      const input = document.getElementById(`attr-${attr}`);
      let val = parseInt(FICHA[key]) || 10;

      if (btn.classList.contains('attr-plus'))  val = Math.min(30, val + 1);
      if (btn.classList.contains('attr-minus')) val = Math.max(1,  val - 1);

      FICHA[key] = val;
      if (input) input.value = val;
      recalcular();
      scheduleAutoSave();
    });
  });
}

/* ═══════════════════════════════════════════════════════════
   CONTROLES DE RECURSO (PV/PE/Alma +/−)
═══════════════════════════════════════════════════════════ */
function initResourceButtons() {
  document.querySelectorAll('.res-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tipo = btn.dataset.res;
      const key  = `${tipo}-current`;
      let atual  = parseInt(FICHA[key]) || 0;

      /* Calcula máximo dinamicamente */
      const nivel  = parseInt(FICHA.nivel) || 1;
      const modCon = calcMod(parseInt(FICHA['attr-constituicao']) || 10);
      const modPE  = parseInt(FICHA['mod-atributo-pe']) || 0;
      const spec   = FICHA.especializacao;
      let maximo = 0;
      if (tipo === 'pv')   maximo = calcPVMax(spec, nivel, modCon);
      if (tipo === 'pe')   maximo = calcPEMax(spec, nivel, modPE);
      if (tipo === 'alma') maximo = calcPVMax(spec, nivel, modCon);

      if (btn.classList.contains('res-minus')) atual = Math.max(0, atual - 1);
      if (btn.classList.contains('res-plus'))  atual = Math.min(maximo, atual + 1);

      FICHA[key] = atual;
      atualizarRecurso(tipo, maximo);
      scheduleAutoSave();
    });
  });
}

/* ═══════════════════════════════════════════════════════════
   SELEÇÃO DE ORIGEM
   Cards clicáveis com feedback visual. Ao selecionar,
   exibe detalhes e, se Herdado, mostra seleção de clã.
═══════════════════════════════════════════════════════════ */
function initOrigemCards() {
  document.querySelectorAll('.origin-card').forEach(card => {
    card.addEventListener('click', () => {
      /* Remove seleção anterior */
      document.querySelectorAll('.origin-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');

      const origem = card.dataset.origin;
      FICHA.origem = origem;

      /* Mostra/oculta seção de clã */
      const clanSection = document.getElementById('clan-section');
      if (origem === 'Herdado') {
        clanSection.classList.remove('hidden');
      } else {
        clanSection.classList.add('hidden');
        FICHA.cla = '';
        document.querySelectorAll('.clan-card').forEach(c => c.classList.remove('selected'));
      }

      /* Atualiza display de origem selecionada */
      const displayEl = document.getElementById('origin-selected-display');
      const infoEl    = document.getElementById('origin-selected-info');
      const clanEl    = document.getElementById('selected-clan-info');
      const clanContainer = document.getElementById('selected-clan-info').parentElement;

      displayEl.classList.remove('hidden');
      infoEl.textContent = DESCRICOES_ORIGEM[origem] || origem;
      clanContainer.classList.add('hidden');

      /* Aplica bônus automáticos de deslocamento para Restringido */
      if (origem === 'Restringido') {
        FICHA['bonus-deslocamento'] = 3;
        const bdEl = document.getElementById('bonus-deslocamento');
        if (bdEl) bdEl.value = 3;
      } else {
        /* Reseta bônus se trocar de origem */
        if (parseInt(FICHA['bonus-deslocamento']) === 3) {
          FICHA['bonus-deslocamento'] = 0;
          const bdEl = document.getElementById('bonus-deslocamento');
          if (bdEl) bdEl.value = 0;
        }
      }

      recalcular();
      scheduleAutoSave();
    });
  });

  /* Restaura seleção visual ao carregar */
  if (FICHA.origem) {
    const card = document.querySelector(`.origin-card[data-origin="${FICHA.origem}"]`);
    if (card) card.click();
  }
}

/* Descrições resumidas das origens */
const DESCRICOES_ORIGEM = {
  'Inato': '+2 em um atributo, +1 em outro. Talento Natural (talento livre no nível 1) + Marca Registrada (feitiço extra com custo −1 PE).',
  'Herdado': 'Bônus em atributos baseados no clã. Treinamentos de Clã + habilidade de Herança de Clã exclusiva.',
  'Derivado': '+2/+1 atributos. Energia Antinatural (aptidão de Aura + recuperação de PE 1×/dia) + Desenvolvimento Inesperado (+1 atributo a cada 4 níveis).',
  'Restringido': '+1 FOR/DES/CON, +2 extra físicos. Deslocamento +3m. Físico Abençoado. Limite FOR/DES/CON = 30. Exige especialização Restringido.',
  'Feto Amaldiçoado Híbrido': '+2/+1 atributos. Físico Amaldiçoado (Característica de Anatomia). Vigor Maldito (cura como ação bônus). Herança Maldita (cura reversa ÷2).',
};

/* ─── Seleção de Clã ──────────────────────────────────── */
function initClanCards() {
  document.querySelectorAll('.clan-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.clan-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');

      const cla = card.dataset.clan;
      FICHA.cla = cla;

      /* Atualiza o painel de origem selecionada */
      const clanContainer = document.getElementById('selected-clan-info').parentElement;
      const clanInfo      = document.getElementById('clan-selected-info');
      clanContainer.classList.remove('hidden');
      clanInfo.textContent = DESCRICOES_CLA[cla] || cla;

      scheduleAutoSave();
    });
  });

  if (FICHA.cla) {
    const card = document.querySelector(`.clan-card[data-clan="${FICHA.cla}"]`);
    if (card) card.click();
  }
}

const DESCRICOES_CLA = {
  'Gojo':    '+2 INT ou SAB, +1 no outro. Potencial Lendário: +1 PE por nível par, feitiços extras nos níveis 1, 5, 10, 15 e 20.',
  'Inumaki': '+2 INT ou PRE, +1 no outro. Olhos de Cobra e Presas: comanda aliado como ação bônus (usos = bônus de treinamento, recarrega após descanso longo).',
  'Kamo':    '+2 CON ou SAB, +1 no outro. Valor do Sangue: +1 PV máx adicional por nível. A partir do nível 10, soma MOD CON ao total de vida.',
  'Zenin':   '+2 em qualquer atributo, +1 em outro. Foco no Poder: Feitiço Focado no nível 1 (+1 dado de dano/cura, dobro de alcance ou +bônus de treino na CD). Novos Feitiços Focados nos níveis 5, 10, 15 e 20.',
};

/* ═══════════════════════════════════════════════════════════
   SELEÇÃO DE ESPECIALIZAÇÃO
   Cards clicáveis com informações e cálculos automáticos.
═══════════════════════════════════════════════════════════ */
function initSpecCards() {
  document.querySelectorAll('.spec-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.spec-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');

      const spec = card.dataset.spec;
      FICHA.especializacao = spec;

      /* Mostra box de informação */
      const box    = document.getElementById('spec-info-box');
      const icon   = document.getElementById('spec-info-icon');
      const name   = document.getElementById('spec-info-name');
      const stats  = document.getElementById('spec-info-stats');
      const detail = document.getElementById('spec-info-details');

      box.classList.remove('hidden');
      icon.textContent  = card.querySelector('.spec-glyph').textContent;
      name.textContent  = spec;
      stats.textContent = card.querySelector('.spec-pv-pe').textContent;
      detail.textContent = DESCRICOES_SPEC[spec] || '';

      recalcular();

      /* Sincroniza PV/PE com novos máximos */
      const nivel  = parseInt(FICHA.nivel) || 1;
      const modCon = calcMod(parseInt(FICHA['attr-constituicao']) || 10);
      const modPE  = parseInt(FICHA['mod-atributo-pe']) || 0;
      const pvMax  = calcPVMax(spec, nivel, modCon);
      const peMax  = calcPEMax(spec, nivel, modPE);
      if (!FICHA['pv-current']) FICHA['pv-current'] = pvMax;
      if (!FICHA['pe-current']) FICHA['pe-current'] = peMax;
      if (!FICHA['alma-current']) FICHA['alma-current'] = pvMax;

      scheduleAutoSave();
    });
  });

  if (FICHA.especializacao) {
    const card = document.querySelector(`.spec-card[data-spec="${FICHA.especializacao}"]`);
    if (card) card.click();
  }
}

const DESCRICOES_SPEC = {
  'Lutador': 'Combate físico com armas ou corpo. Habilidade base: Corpo Treinado (ataque desarmado d8+, bônus de Empolgação). Reflexo Evasivo no nível 2 (RD metade do nível). Dado de vida: d10.',
  'Especialista em Combate': 'Combate estratégico e versátil. Repertório do Especialista (estilos de combate), Arte do Combate com Pontos de Preparo. Atributo chave: FOR, DES ou SAB. Dado de vida: d10.',
  'Especialista em Técnica': 'Domínio da energia amaldiçoada. Foca no desenvolvimento de feitiços. Soma Modificador de Atributo Chave ao PE inicial. Atributo chave: INT ou SAB. Dado de vida: d8.',
  'Controlador': 'Invoca e controla Shikigamis ou Marionetes. Domina o campo através das invocações. Atributo chave: PRE ou SAB. Dado de vida: d8.',
  'Suporte': 'Auxilia aliados, cura e protege. Grande potencial de cura e fortalecimento. Atributo chave: PRE ou SAB. Dado de vida: d8.',
  'Restringido': 'Físico anormal sem energia amaldiçoada. Usa Estamina ao invés de PE. Exclusivo para Origem Restringido. Dado de vida: d12. Não pode fazer Multiclasse.',
};

/* ═══════════════════════════════════════════════════════════
   TÉCNICAS E FEITIÇOS
   Sistema dinâmico para adicionar, listar e remover feitiços.
═══════════════════════════════════════════════════════════ */
function initFeiticos() {
  const btnAdd     = document.getElementById('btn-add-feitico');
  const btnConfirm = document.getElementById('btn-confirm-feitico');
  const btnCancel  = document.getElementById('btn-cancel-feitico');
  const form       = document.getElementById('feitico-form');

  btnAdd.addEventListener('click', () => form.classList.toggle('hidden'));
  btnCancel.addEventListener('click', () => form.classList.add('hidden'));

  btnConfirm.addEventListener('click', () => {
    const nome = document.getElementById('f-nome').value.trim();
    if (!nome) { showToast('Informe o nome do feitiço!'); return; }

    const feitico = {
      id:     Date.now(),
      nome,
      custo:  document.getElementById('f-custo').value || '0',
      alcance:document.getElementById('f-alcance').value.trim(),
      dano:   document.getElementById('f-dano').value.trim(),
      tipo:   document.getElementById('f-tipo').value,
      desc:   document.getElementById('f-desc').value.trim(),
      obs:    document.getElementById('f-obs').value.trim(),
    };

    FICHA.feiticos.push(feitico);
    renderFeiticos();
    clearForm('f-nome','f-custo','f-alcance','f-dano','f-desc','f-obs');
    form.classList.add('hidden');
    scheduleAutoSave();
    showToast(`Feitiço "${nome}" adicionado!`);
  });

  renderFeiticos();
}

/* Renderiza a lista de feitiços */
function renderFeiticos() {
  const list = document.getElementById('feiticos-list');
  list.innerHTML = '';

  if (FICHA.feiticos.length === 0) {
    list.innerHTML = '<div style="color:var(--text-muted);font-style:italic;font-size:0.85rem;padding:1rem;">Nenhum feitiço adicionado ainda.</div>';
    return;
  }

  FICHA.feiticos.forEach((f, idx) => {
    const el = document.createElement('div');
    el.className = 'item-entry';
    el.innerHTML = `
      <div class="item-entry-main">
        <div class="item-entry-name">${escHtml(f.nome)}</div>
        <div class="item-entry-meta">
          ${f.custo} PE · Alcance: ${escHtml(f.alcance) || '—'} · Dano/Cura: ${escHtml(f.dano) || '—'}
        </div>
        ${f.desc ? `<div class="item-entry-desc">${escHtml(f.desc)}</div>` : ''}
        ${f.obs  ? `<div class="item-entry-desc" style="color:var(--text-muted);font-style:italic;">${escHtml(f.obs)}</div>` : ''}
      </div>
      <span class="item-entry-type">${escHtml(f.tipo)}</span>
      <button class="item-remove-btn" data-idx="${idx}" title="Remover feitiço">✕</button>
    `;
    list.appendChild(el);
  });

  /* Botões de remoção */
  list.querySelectorAll('.item-remove-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx);
      const nome = FICHA.feiticos[idx]?.nome || 'feitiço';
      FICHA.feiticos.splice(idx, 1);
      renderFeiticos();
      scheduleAutoSave();
      showToast(`"${nome}" removido.`);
    });
  });
}

/* ═══════════════════════════════════════════════════════════
   INVENTÁRIO
   Sistema dinâmico para adicionar, listar e remover itens.
═══════════════════════════════════════════════════════════ */
function initInventario() {
  const btnAdd     = document.getElementById('btn-add-item');
  const btnConfirm = document.getElementById('btn-confirm-item');
  const btnCancel  = document.getElementById('btn-cancel-item');
  const form       = document.getElementById('item-form');

  btnAdd.addEventListener('click', () => form.classList.toggle('hidden'));
  btnCancel.addEventListener('click', () => form.classList.add('hidden'));

  btnConfirm.addEventListener('click', () => {
    const nome = document.getElementById('i-nome').value.trim();
    if (!nome) { showToast('Informe o nome do item!'); return; }

    const item = {
      id:        Date.now(),
      nome,
      categoria: document.getElementById('i-categoria').value,
      qtd:       parseInt(document.getElementById('i-qtd').value) || 1,
      peso:      parseFloat(document.getElementById('i-peso').value) || 0,
      desc:      document.getElementById('i-desc').value.trim(),
    };

    FICHA.itens.push(item);
    renderItens();
    clearForm('i-nome','i-desc');
    form.classList.add('hidden');
    scheduleAutoSave();
    showToast(`Item "${nome}" adicionado!`);
  });

  renderItens();
}

/* Renderiza a lista de itens e o peso total */
function renderItens() {
  const list = document.getElementById('itens-list');
  list.innerHTML = '';

  let pesoTotal = 0;

  if (FICHA.itens.length === 0) {
    list.innerHTML = '<div style="color:var(--text-muted);font-style:italic;font-size:0.85rem;padding:1rem;">Nenhum item no inventário.</div>';
  } else {
    FICHA.itens.forEach((item, idx) => {
      pesoTotal += (item.peso || 0) * (item.qtd || 1);

      const el = document.createElement('div');
      el.className = 'item-entry';
      el.innerHTML = `
        <div class="item-entry-main">
          <div class="item-entry-name">${escHtml(item.nome)}</div>
          <div class="item-entry-meta">
            Qtd: ${item.qtd} · Peso: ${item.peso} kg
          </div>
          ${item.desc ? `<div class="item-entry-desc">${escHtml(item.desc)}</div>` : ''}
        </div>
        <span class="item-entry-type">${escHtml(item.categoria)}</span>
        <button class="item-remove-btn" data-idx="${idx}" title="Remover item">✕</button>
      `;
      list.appendChild(el);
    });

    /* Botões de remoção */
    list.querySelectorAll('.item-remove-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.idx);
        const nome = FICHA.itens[idx]?.nome || 'item';
        FICHA.itens.splice(idx, 1);
        renderItens();
        scheduleAutoSave();
        showToast(`"${nome}" removido.`);
      });
    });
  }

  /* Peso total */
  const wtEl = document.getElementById('total-weight');
  if (wtEl) wtEl.textContent = `${pesoTotal.toFixed(1)} kg`;
}

/* ═══════════════════════════════════════════════════════════
   CONDIÇÕES DE STATUS (aba Combate)
   Toggle nas condições do jogo para rastreamento rápido.
═══════════════════════════════════════════════════════════ */
const CONDICOES_JOGO = [
  'Abalado', 'Amedrontado', 'Cego', 'Confuso', 'Desorientado',
  'Enjoado', 'Exposto', 'Caído', 'Agarrado', 'Incapacitado',
  'Inconsciente', 'Invisível', 'Paralisado', 'Surpreso',
  'Envenenado', 'Exausto', 'Morrendo', 'Concentração',
];

function initCondicoes() {
  const grid = document.getElementById('conditions-grid');
  if (!grid) return;

  CONDICOES_JOGO.forEach(cond => {
    const chip = document.createElement('div');
    chip.className = 'condition-chip';
    chip.textContent = cond;
    chip.dataset.cond = cond;

    /* Restaura estado ativo se salvo */
    if (FICHA.condicoes && FICHA.condicoes.includes(cond)) {
      chip.classList.add('active');
    }

    chip.addEventListener('click', () => {
      chip.classList.toggle('active');
      if (!FICHA.condicoes) FICHA.condicoes = [];
      if (chip.classList.contains('active')) {
        if (!FICHA.condicoes.includes(cond)) FICHA.condicoes.push(cond);
      } else {
        FICHA.condicoes = FICHA.condicoes.filter(c => c !== cond);
      }
      scheduleAutoSave();
    });

    grid.appendChild(chip);
  });
}

/* ═══════════════════════════════════════════════════════════
   PAINEL DE STATUS — Visão geral do personagem
═══════════════════════════════════════════════════════════ */
function updateStatusPanel() {
  const nivel  = parseInt(FICHA.nivel) || 1;
  const modCon = calcMod(parseInt(FICHA['attr-constituicao']) || 10);
  const modDes = calcMod(parseInt(FICHA['attr-destreza']) || 10);
  const modPE  = parseInt(FICHA['mod-atributo-pe']) || 0;
  const spec   = FICHA.especializacao;
  const bt     = calcTreinamento(nivel);
  const pvMax  = calcPVMax(spec, nivel, modCon);
  const peMax  = calcPEMax(spec, nivel, modPE);
  const defesa = 10 + modDes + Math.floor(nivel / 2);
  const bonusDesl = parseInt(FICHA['bonus-deslocamento']) || 0;

  setText('st-nome',        FICHA.nome || '—');
  setText('st-nivel',       nivel);
  setText('st-grau',        FICHA.grau || 'IV');
  setText('st-origem',      FICHA.origem || '—');
  setText('st-spec',        spec || '—');

  const attrFmt = (key) => {
    const v = parseInt(FICHA[key]) || 10;
    return `${v} (${fmtMod(calcMod(v))})`;
  };
  setText('st-forca',        attrFmt('attr-forca'));
  setText('st-destreza',     attrFmt('attr-destreza'));
  setText('st-constituicao', attrFmt('attr-constituicao'));
  setText('st-inteligencia', attrFmt('attr-inteligencia'));
  setText('st-sabedoria',    attrFmt('attr-sabedoria'));
  setText('st-presenca',     attrFmt('attr-presenca'));

  setText('st-pv',      pvMax);
  setText('st-pe',      spec === 'Restringido' ? '— (Estamina)' : peMax);
  setText('st-def',     defesa);
  setText('st-init',    fmtMod(modDes));
  setText('st-desl',    `${9 + bonusDesl}m`);
  setText('st-alma',    pvMax);
  setText('st-tecnica', FICHA['tecnica-nome'] || '—');
  setText('st-feiticos',FICHA.feiticos.length);
  setText('st-itens',   FICHA.itens.length);
  setText('st-treino',  `+${bt}`);
}

/* ═══════════════════════════════════════════════════════════
   BOTÕES DE AÇÃO DO SIDEBAR
═══════════════════════════════════════════════════════════ */
function initSidebarActions() {
  /* Salvar manualmente */
  document.getElementById('btn-save').addEventListener('click', () => {
    saveToStorage();
    showToast('Ficha salva com sucesso!');
  });

  /* Exportar como JSON */
  document.getElementById('btn-export').addEventListener('click', () => {
    const json = JSON.stringify(FICHA, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `ficha_${(FICHA.nome || 'personagem').replace(/\s+/g,'_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Ficha exportada!');
  });

  /* Resetar ficha */
  document.getElementById('btn-reset').addEventListener('click', () => {
    if (!confirm('Tem certeza que deseja resetar toda a ficha? Esta ação não pode ser desfeita.')) return;
    localStorage.removeItem(STORAGE_KEY);
    showToast('Ficha resetada. Recarregando...');
    setTimeout(() => location.reload(), 1200);
  });
}

/* ═══════════════════════════════════════════════════════════
   TOAST DE NOTIFICAÇÃO
   Exibe mensagem temporária no canto inferior.
═══════════════════════════════════════════════════════════ */
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

/* ═══════════════════════════════════════════════════════════
   UTILITÁRIOS
═══════════════════════════════════════════════════════════ */

/* Define o textContent de um elemento pelo id */
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

/* Limpa um conjunto de campos pelo id */
function clearForm(...ids) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = el.type === 'number' ? '0' : '';
  });
}

/* Escapa HTML para evitar XSS em conteúdo dinâmico */
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ═══════════════════════════════════════════════════════════
   INICIALIZAÇÃO PRINCIPAL
   Ponto de entrada — executa após o DOM carregar.
═══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {

  /* 1. Carrega dados salvos */
  loadFromStorage();

  /* 2. Inicializa sistema de abas */
  initTabs();

  /* 3. Preenche todos os campos com os dados carregados */
  populateFields();

  /* 4. Associa listeners para salvar ao alterar campos */
  bindFieldListeners();

  /* 5. Botões +/− dos atributos */
  initAttrButtons();

  /* 6. Botões +/− dos recursos (PV/PE/Alma) */
  initResourceButtons();

  /* 7. Cards de origem */
  initOrigemCards();

  /* 8. Cards de clã */
  initClanCards();

  /* 9. Cards de especialização */
  initSpecCards();

  /* 10. Sistema de feitiços */
  initFeiticos();

  /* 11. Sistema de inventário */
  initInventario();

  /* 12. Condições de status */
  initCondicoes();

  /* 13. Botões de ação do sidebar */
  initSidebarActions();

  /* 14. Upload de retrato */
  initPortrait();

  /* 15. Faz o cálculo inicial de todos os valores */
  recalcular();

  /* 16. Mensagem de boas-vindas */
  setTimeout(() => showToast('Bem-vindo a Feiticeiros & Maldições!'), 600);
});
