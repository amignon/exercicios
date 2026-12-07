import { elemento } from './modelo.js';
import { detectarLinguagem, formatarCodigo, formatarResolucao, separarResolucao } from './resolucao.js';

const tags = new Set('a b blockquote br caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img kbd li mark ol p pre s samp small span strong sub summary sup table tbody td th thead tr u ul var'.split(' '));
const descartadas = new Set('audio button embed form iframe input link math meta object script select style svg template textarea video'.split(' '));

function urlSegura(valor, imagem = false, base = document.baseURI) {
  if (!valor?.trim()) return '';
  try {
    const url = new URL(valor, base);
    return (imagem ? ['http:', 'https:'] : ['http:', 'https:', 'mailto:']).includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function adicionarImagem(destino, origem, alt, opcoes) {
  const rascunho = opcoes.imagens?.[origem];
  const url = /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(rascunho ?? '')
    ? rascunho : urlSegura(origem, true, opcoes.baseImagens);
  if (!url) {
    destino.append(alt);
    return;
  }
  const img = elemento('img');
  img.src = url;
  img.alt = alt;
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  destino.append(img);
}

const coresFormatadas = /^(?:#[\da-f]{3}(?:[\da-f]{1}|[\da-f]{3}|[\da-f]{5})?|[a-z]+|rgba?\([\d.%, /]+\))$/i;

export function copiarEstiloFormatado(origem, destino) {
  const estilo = origem.style;
  if (!estilo) return;
  for (const propriedade of ['color', 'backgroundColor']) {
    const valor = estilo[propriedade];
    if (valor && coresFormatadas.test(valor)) destino.style[propriedade] = valor;
  }
  const alinhamento = estilo.textAlign || origem.getAttribute('align');
  if (['left', 'right', 'center', 'justify', 'start', 'end'].includes(alinhamento)) destino.style.textAlign = alinhamento;
  if (['bold', '600', '700', '800', '900'].includes(estilo.fontWeight)) destino.style.fontWeight = estilo.fontWeight;
  if (['italic', 'oblique'].includes(estilo.fontStyle)) destino.style.fontStyle = estilo.fontStyle;
  const decoracao = estilo.textDecorationLine || estilo.textDecoration;
  if (/^(?:underline|line-through)(?: (?:underline|line-through))?$/.test(decoracao ?? '')) {
    destino.style.textDecorationLine = decoracao;
  }
}

function html(destino, texto, opcoes) {
  const modelo = elemento('template');
  modelo.innerHTML = texto;
  if (opcoes.solucao && !modelo.content.querySelector(':not(p, div, span, br, code)')) {
    const codigo = textoComQuebras(modelo.content).replaceAll('\u00a0', ' ').trimEnd();
    const inicio = codigo.trimStart().split(/\r?\n/, 1)[0];
    const linguagem = detectarLinguagem(inicio);
    if (linguagem) {
      destino.append(formatarCodigo(codigo, linguagem));
      return;
    }
  }
  function copiar(no, pai, nivel = 0) {
    if (nivel > 50) return;
    if (no.nodeType === 3) {
      pai.append(no.textContent);
      return;
    }
    if (no.nodeType !== 1 || no.namespaceURI !== 'http://www.w3.org/1999/xhtml' || descartadas.has(no.localName)) return;
    if (no.localName === 'img') {
      adicionarImagem(pai, no.getAttribute('src'), no.getAttribute('alt') ?? '', opcoes);
      return;
    }
    if (no.localName === 'pre') {
      const codigo = no.firstElementChild;
      const atributo = codigo?.getAttribute('class');
      const linguagem = atributo?.match(/(?:^|\s)language-([\w+-]+)(?:\s|$)/)?.[1];
      pai.append(formatarCodigo(textoComQuebras(no), linguagem));
      return;
    }
    const seguro = tags.has(no.localName) ? elemento(no.localName) : pai;
    if (seguro !== pai) {
      copiarEstiloFormatado(no, seguro);
      if (no.localName === 'a') {
        const href = urlSegura(no.getAttribute('href'));
        if (href) seguro.href = href;
      }
      for (const attr of ['start', 'colspan', 'rowspan']) {
        const valor = no.getAttribute(attr);
        if (valor && /^[1-9]\d{0,2}$/.test(valor)) seguro.setAttribute(attr, valor);
      }
      pai.append(seguro);
    }
    for (const filho of no.childNodes) copiar(filho, seguro, nivel + 1);
  }
  for (const no of modelo.content.childNodes) copiar(no, destino);
}

function textoComQuebras(pai) {
  let texto = '';
  for (const no of pai.childNodes) {
    if (no.nodeType === 3) texto += no.textContent;
    else if (no.nodeType === 1) {
      if (no.localName === 'br') {
        texto += '\n';
        continue;
      }
      const bloco = no.localName === 'p' || no.localName === 'div';
      if (bloco && texto && !texto.endsWith('\n')) texto += '\n';
      const conteudo = textoComQuebras(no);
      texto += conteudo;
      if (bloco && (!conteudo || !conteudo.endsWith('\n'))) texto += '\n';
    }
  }
  return texto;
}

function inline(destino, texto, opcoes) {
  const padrao = /\\([\\\x60*_[\]!~|])|\x60([^\x60\n]+)\x60|(!?)\[([^\]\n]*)\]\((<[^>\n]+>|[^\s()]+)\)|(\*\*|__|~~|\*|_)(?=\S)(.+?)(?<=\S)\6/gu;
  let inicio = 0;
  for (const token of texto.matchAll(padrao)) {
    destino.append(texto.slice(inicio, token.index));
    const [, escape, codigo, imagem, rotulo, endereco, marca, conteudo] = token;
    const fim = token.index + token[0].length;
    if (escape) destino.append(escape);
    else if (codigo) destino.append(elemento('code', codigo));
    else if (endereco) {
      const url = endereco.replace(/^<|>$/g, '');
      if (imagem) adicionarImagem(destino, url, rotulo, opcoes);
      else {
        const href = urlSegura(url);
        const a = elemento('a');
        inline(a, rotulo, opcoes);
        if (href) a.href = href;
        destino.append(a);
      }
    } else if (marca.startsWith('_') && /[\p{L}\p{N}]/u.test((texto[token.index - 1] ?? '') + (texto[fim] ?? ''))) {
      destino.append(token[0]);
    } else {
      const tipo = marca === '~~' ? 'del' : marca.length === 2 ? 'strong' : 'em';
      const no = elemento(tipo);
      inline(no, conteudo, opcoes);
      destino.append(no);
    }
    inicio = fim;
  }
  destino.append(texto.slice(inicio));
}

function celulas(linha) {
  return linha.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(celula => celula.trim());
}

function blocosMarkdown(destino, texto, opcoes, nivel = 0) {
  const linhas = texto.split(/\r?\n/);
  const titulo = /^ {0,3}(#{1,6})[ \t]+(.+)$/;
  const lista = /^ {0,3}(?:([-+*])|(\d{1,9})[.)])[ \t]+(.+)$/;
  const citacao = /^ {0,3}>[ \t]?/;
  const regra = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
  const tabela = (i) => linhas[i]?.includes('|') && linhas[i + 1]?.includes('|')
    && celulas(linhas[i + 1]).every(celula => /^:?-{3,}:?$/.test(celula));
  let i = 0;
  while (i < linhas.length) {
    const linha = linhas[i];
    const cabecalho = linha.match(titulo);
    const item = linha.match(lista);
    if (!linha.trim()) i++;
    else if (cabecalho) {
      const h = elemento('h' + Math.max(3, cabecalho[1].length));
      inline(h, cabecalho[2], opcoes);
      destino.append(h);
      i++;
    } else if (regra.test(linha)) {
      destino.append(elemento('hr'));
      i++;
    } else if (citacao.test(linha) && nivel < 50) {
      const quote = elemento('blockquote');
      const partes = [];
      while (citacao.test(linhas[i] ?? '')) partes.push(linhas[i++].replace(citacao, ''));
      blocosMarkdown(quote, partes.join('\n'), opcoes, nivel + 1);
      destino.append(quote);
    } else if (item) {
      const ordenada = Boolean(item[2]);
      const no = elemento(ordenada ? 'ol' : 'ul');
      if (ordenada && item[2] !== '1') no.start = Number(item[2]);
      let atual = item;
      while (atual && Boolean(atual[2]) === ordenada) {
        const li = elemento('li');
        inline(li, atual[3], opcoes);
        no.append(li);
        atual = linhas[++i]?.match(lista);
      }
      destino.append(no);
    } else if (tabela(i)) {
      const tabelaNo = elemento('table');
      const cabeca = elemento('thead');
      const corpo = elemento('tbody');
      const colunas = celulas(linha).length;
      function linhaTabela(grupo, valores, tag) {
        const tr = elemento('tr');
        for (let coluna = 0; coluna < colunas; coluna++) {
          const celula = elemento(tag);
          inline(celula, valores[coluna] ?? '', opcoes);
          tr.append(celula);
        }
        grupo.append(tr);
      }
      linhaTabela(cabeca, celulas(linha), 'th');
      i += 2;
      while (linhas[i]?.includes('|')) linhaTabela(corpo, celulas(linhas[i++]), 'td');
      tabelaNo.append(cabeca, corpo);
      destino.append(tabelaNo);
    } else {
      const paragrafo = elemento('p');
      inline(paragrafo, linhas[i++], opcoes);
      while (linhas[i]?.trim() && !titulo.test(linhas[i]) && !lista.test(linhas[i])
        && !citacao.test(linhas[i]) && !regra.test(linhas[i]) && !tabela(i)) {
        paragrafo.append('\n');
        inline(paragrafo, linhas[i++], opcoes);
      }
      destino.append(paragrafo);
    }
  }
}

export function formatarConteudo(texto, formato = 'texto', opcoes = {}) {
  const destino = elemento('div', undefined, 'rich-content');
  if (formato === 'texto') {
    const marcador = /^\s*:::(markdown|html)[ \t]*\r?\n/.exec(texto);
    if (marcador) {
      formato = marcador[1];
      texto = texto.slice(marcador[0].length);
    } else if (/^\s*<(?:p|div|h[1-6]|ul|ol|figure|img|pre|table|blockquote|strong|em)(?=[\s/>])/i.test(texto)) {
      formato = 'html';
    } else if (/^ {0,3}(?:#{1,6}[ \t]|\x60{3})|!?\[[^\]\n]+\]\([^\n)]+\)|\*\*[^*\n]+\*\*/m.test(texto)) {
      formato = 'markdown';
    }
  }
  if (formato === 'html') html(destino, texto, opcoes);
  else if (formato === 'markdown') {
    for (const bloco of separarResolucao(texto, false)) {
      if (bloco.tipo === 'codigo') destino.append(formatarCodigo(bloco.texto, bloco.linguagem));
      else blocosMarkdown(destino, bloco.texto, opcoes);
    }
  } else if (opcoes.solucao) destino.append(formatarResolucao(texto));
  else destino.append(elemento('p', texto, 'statement'));
  return destino;
}
