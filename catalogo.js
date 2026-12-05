// ============================================================
// catalogo.js — Como os serviços são APRESENTADOS no site
// (categorias, variações e leitura de preço). Usado pelas seções
// "Serviços" (servicos.js) e "Agendar" (agenda.js).
// Os dados reais continuam em SERVICOS (app.js) — é o nome de lá
// que vai para o banco. Serviço novo que não esteja aqui aparece
// sozinho em "Outros".
// ============================================================
(function () {
  'use strict';

  const CATEGORIAS = [
    { id: 'corte', nome: 'Corte',
      frase: 'Cortes pensados para o formato do rosto e para a sua rotina.',
      itens: [
        { nome: 'Corte' },
        { nome: 'Corte Bordado' },
      ] },
    { id: 'cor', nome: 'Cor e Mechas',
      frase: 'Da cobertura dos fios brancos às luzes que iluminam o rosto.',
      itens: [
        { id: 'mechas', titulo: 'Mechas, Reflexo e Luzes', variantes: [
          { rotulo: 'Cabeça inteira', nome: 'Mechas/Reflexo/Luzes' },
          { rotulo: 'Meia cabeça',    nome: 'Mechas/Reflexo/Luzes Meia Cabeça' },
        ] },
        { nome: 'Coloração' },
        { nome: 'Teste de Mechas' },
      ] },
    { id: 'tratamentos', nome: 'Tratamentos e Escova',
      frase: 'Brilho, maciez e aquele acabamento impecável.',
      itens: [
        { nome: 'Hidratação' },
        { nome: 'Escova Temporária' },
      ] },
  ];

  const servico = nome => SERVICOS.find(s => s.nome === nome);
  const opcoes  = it => it.variantes || [it];
  const chave   = it => it.id || it.nome;

  // Categorias só com serviços que existem em SERVICOS (+ "Outros")
  function montar() {
    const cats = CATEGORIAS.map(c => ({
      ...c,
      itens: c.itens
        .map(it => it.variantes ? { ...it, variantes: it.variantes.filter(v => servico(v.nome)) } : { ...it })
        .filter(it => it.variantes ? it.variantes.length : servico(it.nome)),
    }));
    const usados = new Set();
    cats.forEach(c => c.itens.forEach(it => opcoes(it).forEach(v => usados.add(v.nome))));
    const resto = SERVICOS.filter(s => !usados.has(s.nome)).map(s => ({ nome: s.nome }));
    if (resto.length) cats.push({ id: 'outros', nome: 'Outros', frase: '', itens: resto });
    return cats.filter(c => c.itens.length);
  }

  // "A partir de R$600" → { valor: 600, aPartir: true }; "Gratuito" → { valor: 0 }
  function preco(nome) {
    const t = servico(nome)?.preco || '';
    if (/gr[aá]tis|gratuito/i.test(t)) return { valor: 0, aPartir: false };
    const m = t.replace(/\./g, '').match(/(\d+(?:,\d+)?)/);
    return { valor: m ? parseFloat(m[1].replace(',', '.')) : 0, aPartir: /partir/i.test(t) };
  }
  const reais = v => 'R$' + v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const textoPreco = p => p.valor ? (p.aPartir ? 'a partir de ' : '') + reais(p.valor) : 'Grátis';

  // 90 → '1 hora e 30 min' (mais fácil de ler que '1h30min')
  function duracaoFalada(min) {
    const h = Math.floor(min / 60), m = min % 60;
    const ph = h ? h + (h > 1 ? ' horas' : ' hora') : '';
    const pm = m ? m + ' min' : '';
    return ph && pm ? ph + ' e ' + pm : ph || pm;
  }

  window.Catalogo = { montar, servico, opcoes, chave, preco, reais, textoPreco, duracaoFalada };
})();
