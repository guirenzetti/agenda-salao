'use strict';

const MESES_PT   = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_SEMANA = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

function isoLocal(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

function revelarPassoData() {
  const passo = document.getElementById('passo-data');
  if (!passo || !passo.classList.contains('oculto-passo')) return;
  passo.classList.remove('oculto-passo');
  requestAnimationFrame(() => requestAnimationFrame(() => passo.classList.add('entrando')));
}

document.addEventListener('DOMContentLoaded', () => {

  // ════════════════════════════════════════════════
  // CUSTOM SELECT — Serviço
  // ════════════════════════════════════════════════
  const nativeSelect = document.getElementById('servico');
  if (nativeSelect) {
    let menuAtual = null;

    document.addEventListener('click', () => {
      if (menuAtual) {
        menuAtual.classList.add('hidden');
        document.querySelector('.custom-select-btn.aberto')?.classList.remove('aberto');
        menuAtual = null;
      }
    });

    function buildCustomSelect() {
      document.getElementById('custom-select-servico')?.remove();
      const opcoes = Array.from(nativeSelect.options).filter(o => !o.disabled && o.value !== '');
      const wrapper = document.createElement('div');
      wrapper.className = 'custom-select-wrapper';
      wrapper.id = 'custom-select-servico';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'custom-select-btn';

      const label = document.createElement('span');
      label.className = 'custom-select-label' + (nativeSelect.value ? '' : ' placeholder');
      label.textContent = nativeSelect.value
        ? (nativeSelect.options[nativeSelect.selectedIndex]?.text || 'Selecione um serviço')
        : (opcoes.length ? 'Selecione um serviço' : 'Carregando serviços...');

      const arrow = document.createElement('span');
      arrow.className = 'custom-select-arrow';
      arrow.textContent = '▼';

      btn.appendChild(label);
      btn.appendChild(arrow);

      const menu = document.createElement('ul');
      menu.className = 'custom-select-menu hidden';

      opcoes.forEach(opt => {
        const li = document.createElement('li');
        li.className = 'custom-select-option' + (opt.value === nativeSelect.value ? ' selecionado' : '');
        li.textContent = opt.text;
        li.dataset.value = opt.value;
        li.addEventListener('click', e => {
          e.stopPropagation();
          nativeSelect.value = opt.value;
          nativeSelect.dispatchEvent(new Event('change'));
          label.textContent = opt.text;
          label.classList.remove('placeholder');
          menu.querySelectorAll('.custom-select-option').forEach(el => el.classList.remove('selecionado'));
          li.classList.add('selecionado');
          menu.classList.add('hidden');
          btn.classList.remove('aberto');
          menuAtual = null;
          revelarPassoData();
        });
        menu.appendChild(li);
      });

      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (!opcoes.length) return;
        const fechado = menu.classList.contains('hidden');
        menu.classList.toggle('hidden', !fechado);
        btn.classList.toggle('aberto', fechado);
        menuAtual = fechado ? menu : null;
      });

      wrapper.appendChild(btn);
      wrapper.appendChild(menu);
      nativeSelect.parentNode.insertBefore(wrapper, nativeSelect);
      nativeSelect.style.display = 'none';
    }

    buildCustomSelect();
    new MutationObserver(buildCustomSelect).observe(nativeSelect, { childList: true });

    const descSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    Object.defineProperty(nativeSelect, 'value', {
      get: () => descSel.get.call(nativeSelect),
      set(v) {
        descSel.set.call(nativeSelect, v);
        if (!v) {
          const lbl = document.querySelector('#custom-select-servico .custom-select-label');
          if (lbl) { lbl.textContent = 'Selecione um serviço'; lbl.classList.add('placeholder'); }
          document.querySelectorAll('#custom-select-servico .custom-select-option')
            .forEach(el => el.classList.remove('selecionado'));
          // Esconde passo 2 ao resetar
          const passo = document.getElementById('passo-data');
          if (passo) { passo.classList.add('oculto-passo'); passo.classList.remove('entrando'); }
        }
      }
    });
  }

  // ════════════════════════════════════════════════
  // CUSTOM CALENDAR — Data
  // Monta apenas quando o formulário se torna visível
  // ════════════════════════════════════════════════
  const secaoForm = document.getElementById('secao-form');
  const nativeData = document.getElementById('data');
  if (!secaoForm || !nativeData) return;

  let calendarioMontado = false;

  function montarCalendario() {
    if (calendarioMontado) return;
    calendarioMontado = true;

    const hoje = new Date(); hoje.setHours(0,0,0,0);
    let mesExibido = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    let dataSelecionada = null;

    const calWrapper = document.createElement('div');
    calWrapper.className = 'custom-calendar-wrapper';

    const trigger = document.createElement('div');
    trigger.className = 'custom-date-trigger';
    trigger.setAttribute('tabindex', '0');
    trigger.innerHTML = `
      <span class="custom-date-icon">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="3" y1="10" x2="21" y2="10"/>
        </svg>
      </span>
      <span class="custom-date-texto placeholder">Selecione uma data</span>
      <span class="custom-date-arrow">▼</span>
    `;

    const popup = document.createElement('div');
    popup.className = 'custom-calendar-popup hidden';

    calWrapper.appendChild(trigger);
    calWrapper.appendChild(popup);
    nativeData.parentNode.insertBefore(calWrapper, nativeData);
    nativeData.style.display = 'none';

    function renderCalendar() {
      const ano = mesExibido.getFullYear();
      const mes = mesExibido.getMonth();
      const primeiroDia = new Date(ano, mes, 1).getDay();
      const diasNoMes   = new Date(ano, mes + 1, 0).getDate();
      const podeVoltar  = new Date(ano, mes, 1) > new Date(hoje.getFullYear(), hoje.getMonth(), 1);

      let html = `
        <div class="cal-header">
          <button class="cal-nav cal-prev" type="button" ${!podeVoltar ? 'disabled' : ''}>‹</button>
          <span class="cal-mes-ano">${MESES_PT[mes]} <strong>${ano}</strong></span>
          <button class="cal-nav cal-next" type="button">›</button>
        </div>
        <div class="cal-semana">${DIAS_SEMANA.map(d => `<span>${d}</span>`).join('')}</div>
        <div class="cal-dias">
      `;

      for (let i = 0; i < primeiroDia; i++) html += `<span class="cal-dia vazio"></span>`;

      for (let d = 1; d <= diasNoMes; d++) {
        const thisDate = new Date(ano, mes, d); thisDate.setHours(0,0,0,0);
        const iso = isoLocal(thisDate);
        let cls = 'cal-dia';
        if (thisDate < hoje)                      cls += ' passado';
        if (thisDate.getTime() === hoje.getTime()) cls += ' hoje';
        if (dataSelecionada === iso)               cls += ' selecionado';
        html += `<span class="${cls}" data-iso="${iso}">${d}</span>`;
      }

      html += `</div>`;
      popup.innerHTML = html;

      popup.querySelector('.cal-prev')?.addEventListener('click', e => {
        e.stopPropagation();
        mesExibido = new Date(ano, mes - 1, 1);
        renderCalendar();
      });
      popup.querySelector('.cal-next')?.addEventListener('click', e => {
        e.stopPropagation();
        mesExibido = new Date(ano, mes + 1, 1);
        renderCalendar();
      });
      popup.querySelectorAll('.cal-dia:not(.passado):not(.vazio)').forEach(el => {
        el.addEventListener('click', e => {
          e.stopPropagation();
          dataSelecionada = el.dataset.iso;
          const [y, m, d] = dataSelecionada.split('-');
          trigger.querySelector('.custom-date-texto').textContent = `${d}/${m}/${y}`;
          trigger.querySelector('.custom-date-texto').classList.remove('placeholder');
          nativeData.value = dataSelecionada;
          nativeData.dispatchEvent(new Event('change'));
          popup.classList.add('hidden');
          trigger.classList.remove('aberto');
          renderCalendar();
        });
      });
    }

    trigger.addEventListener('click', e => {
      e.stopPropagation();
      const abrindo = popup.classList.contains('hidden');
      popup.classList.toggle('hidden', !abrindo);
      trigger.classList.toggle('aberto', abrindo);
      if (abrindo) renderCalendar();
    });

    document.addEventListener('click', () => {
      popup.classList.add('hidden');
      trigger.classList.remove('aberto');
    });

    // Sincroniza reset do app.js (data.value = '')
    const descData = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(nativeData, 'value', {
      get: () => descData.get.call(nativeData),
      set(v) {
        descData.set.call(nativeData, v);
        if (!v) {
          dataSelecionada = null;
          const texto = trigger.querySelector('.custom-date-texto');
          if (texto) { texto.textContent = 'Selecione uma data'; texto.classList.add('placeholder'); }
        }
      }
    });
  }

  // Observa quando #secao-form fica visível (app.js remove a classe 'hidden')
  new MutationObserver(() => {
    if (!secaoForm.classList.contains('hidden')) montarCalendario();
  }).observe(secaoForm, { attributes: true, attributeFilter: ['class'] });

  // Caso já esteja visível ao carregar (ex: refresh com sessão ativa)
  if (!secaoForm.classList.contains('hidden')) montarCalendario();

});
