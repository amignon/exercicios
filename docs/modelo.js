export const formatosConteudo = ['texto', 'markdown', 'html'];

export function validarCatalogo(dados) {
  if (dados?.versao !== 1 || !Array.isArray(dados.disciplinas)) {
    throw new Error('Arquivo de catálogo inválido.');
  }
  const ids = new Set();
  function validarItens(itens, campos, validarConteudo) {
    if (!Array.isArray(itens)) throw new Error('Há uma lista obrigatória ausente.');
    for (const item of itens) {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id)) {
        throw new Error('Há um identificador inválido ou duplicado no catálogo.');
      }
      if (campos.some(campo => typeof item[campo] !== 'string' || !item[campo].trim())) {
        throw new Error('Há campos obrigatórios vazios no catálogo.');
      }
      ids.add(item.id);
      validarConteudo(item);
    }
  }
  validarItens(dados.disciplinas, ['nome'], disciplina => {
    validarItens(disciplina.topicos, ['nome'], topico => {
      validarItens(topico.exercicios, ['titulo', 'enunciado'], exercicio => {
        for (const campo of ['enunciadoFormato', 'resolucaoFormato']) {
          if (exercicio[campo] !== undefined && !formatosConteudo.includes(exercicio[campo])) {
            throw new Error('O formato do enunciado ou da resolução é inválido.');
          }
        }
        if (exercicio.resolucao !== undefined && typeof exercicio.resolucao !== 'string') {
          throw new Error('A sugestão de resolução deve ser um texto.');
        }
      });
    });
  });
  return dados;
}

export async function carregarCatalogo() {
  const resposta = await fetch(new URL('catalogo.json', import.meta.url), { cache: 'no-cache' });
  if (!resposta.ok) throw new Error('Não foi possível carregar o catálogo.');
  return validarCatalogo(await resposta.json());
}

export function elemento(tag, texto, classe) {
  const no = document.createElement(tag);
  if (texto !== undefined) no.textContent = texto;
  if (classe) no.className = classe;
  return no;
}

export function normalizar(texto) {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
