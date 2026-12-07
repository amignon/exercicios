import { elemento } from './modelo.js';

const linguagens = {
  python: { nome: 'Python', aliases: ['python', 'py'], palavras: 'and as assert async await break case class continue def del elif else except False finally for from global if import in is lambda match None nonlocal not or pass raise return True try while with yield', tipos: 'bool dict float int list set str tuple', funcoes: 'enumerate input len max min print range sum zip' },
  c: { nome: 'C', aliases: ['c'], palavras: 'auto break case const continue default do else enum extern for goto if inline register return sizeof static struct switch typedef union volatile while', tipos: 'bool char double float int long short signed size_t unsigned void', funcoes: 'calloc free malloc printf puts realloc scanf' },
  java: { nome: 'Java', aliases: ['java'], palavras: 'abstract break case catch class continue default do else enum extends final finally for if implements import instanceof interface new package private protected public return static super switch synchronized this throw throws try var while', tipos: 'boolean byte char double float int long short void String', funcoes: 'print println printf' },
  js: { nome: 'JavaScript', aliases: ['js', 'javascript'], palavras: 'async await break case catch class const continue default do else export extends finally for from function if import in instanceof let new of return static switch this throw try typeof var while yield', tipos: 'Array BigInt Boolean Map Number Object Promise Set String', funcoes: 'alert console log parseFloat parseInt' }
};

export function detectarLinguagem(texto) {
  if (/^\s*(?:async\s+)?def\s+\w+\s*\(|^\s*(?:for|while|if)\b[^\n]*:|^\s*(?:print|input)\s*\(/m.test(texto)) return 'python';
  if (/^\s*(?:package\s+[\w.]+;|(?:public\s+)?class\s+\w+\s*\{|public\s+static\s+void\s+main\s*\()/m.test(texto)) return 'java';
  if (/^\s*(?:#include\b|(?:void|int|char|float|double|struct\s+\w+)\s+\w+\s*\([^{;]*\)\s*\{|(?:printf|scanf|puts)\s*\([^\n]*\)\s*;)/m.test(texto)) return 'c';
  if (/^\s*(?:async\s+)?function\s+\w+\s*\(|^\s*(?:const|let|var)\s+\w+\s*=/m.test(texto)) return 'js';
  return '';
}

export function separarResolucao(texto, inferirCodigo = true) {
  const blocos = [];
  const cercas = /^[ \t]*\x60{3}([\w+-]*)[ \t]*\r?\n([\s\S]*?)^[ \t]*\x60{3}[ \t]*(?=\r?$)/gm;
  let cursor = 0;

  function separarTexto(trecho) {
    if (!trecho.trim()) return;
    const linguagem = inferirCodigo && detectarLinguagem(trecho);
    if (linguagem) blocos.push({ tipo: 'codigo', texto: trecho.trimEnd(), linguagem });
    else blocos.push({ tipo: 'texto', texto: trecho.trim() });
  }

  for (const resultado of texto.matchAll(cercas)) {
    separarTexto(texto.slice(cursor, resultado.index));
    const alias = resultado[1].toLowerCase();
    const linguagem = alias
      ? Object.keys(linguagens).find(chave => linguagens[chave].aliases.includes(alias))
      : detectarLinguagem(resultado[2]);
    blocos.push({ tipo: 'codigo', texto: resultado[2].replace(/\r?\n$/, ''), linguagem });
    cursor = resultado.index + resultado[0].length;
  }
  separarTexto(texto.slice(cursor));
  return blocos;
}

export function colorirCodigo(texto, linguagem) {
  const config = linguagens[linguagem];
  if (!config) return [{ texto }];
  const palavras = new Set(config.palavras.split(' '));
  const tipos = new Set(config.tipos.split(' '));
  const funcoes = new Set(config.funcoes.split(' '));
  const literais = new Set(['true', 'false', 'null', 'undefined', 'NULL', 'True', 'False', 'None']);
  const comentarios = linguagem === 'python' ? '#[^\\r\\n]*' : '//[^\\r\\n]*|/\\*[\\s\\S]*?\\*/';
  const strings = linguagem === 'python'
    ? /(?:[fFrRbBuU]{1,2})?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*')/.source
    : /"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60/.source;
  const tokens = new RegExp(
    '(?<comentario>' + comentarios + ')|(?<diretiva>^[ \\t]*#[ \\t]*[a-zA-Z_]\\w*)|(?<string>' + strings +
    ')|(?<numero>\\b(?:0[xX][a-fA-F0-9]+|0[bB][01]+|\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)\\b)|(?<palavra>[\\p{L}_$][\\p{L}\\p{N}_$]*)',
    'gmu'
  );
  let cursor = 0;
  const partes = [];
  for (const match of texto.matchAll(tokens)) {
    if (match.index > cursor) partes.push({ texto: texto.slice(cursor, match.index) });
    const valor = match[0];
    let tipo = Object.keys(match.groups).find(grupo => match.groups[grupo] !== undefined);
    if (tipo === 'palavra') {
      tipo = literais.has(valor) ? 'numero' : palavras.has(valor) ? 'palavra' :
        tipos.has(valor) ? 'tipo' : funcoes.has(valor) ? 'funcao' : undefined;
    }
    partes.push({ texto: valor, tipo });
    cursor = match.index + valor.length;
  }
  if (cursor < texto.length) partes.push({ texto: texto.slice(cursor) });
  return partes;
}

export function formatarResolucao(texto) {
  const corpo = elemento('div', undefined, 'solution-body');
  for (const bloco of separarResolucao(texto)) {
    if (bloco.tipo === 'texto') {
      for (const paragrafo of bloco.texto.split(/\r?\n[ \t]*\r?\n+/)) {
        corpo.append(elemento('p', paragrafo));
      }
      continue;
    }
    corpo.append(formatarCodigo(bloco.texto, bloco.linguagem));
  }
  return corpo;
}

export function formatarCodigo(texto, linguagem) {
  const chave = linguagem
    ? Object.keys(linguagens).find(id => linguagens[id].aliases.includes(linguagem))
    : detectarLinguagem(texto);
  const painel = elemento('div', undefined, 'code-panel');
  const rotulo = linguagens[chave]?.nome ?? 'Código';
  const pre = elemento('pre');
  pre.tabIndex = 0;
  pre.setAttribute('aria-label', rotulo);
  const codigo = elemento('code');
  for (const parte of colorirCodigo(texto, chave)) {
    codigo.append(parte.tipo ? elemento('span', parte.texto, 'syntax-' + parte.tipo) : parte.texto);
  }
  pre.append(codigo);
  painel.append(elemento('div', rotulo, 'code-language'), pre);
  return painel;
}
