import { carregarCatalogo, elemento, normalizar } from './modelo.js';
import { formatarConteudo } from './conteudo.js';

const disciplinasNav = document.querySelector('#disciplinas');
const colecao = document.querySelector('#colecao');
const busca = document.querySelector('#busca');
const aviso = document.querySelector('#aviso');
let disciplinas = [];

function rota() {
  const dados = new URLSearchParams(location.hash.slice(1));
  const disciplina = disciplinas.find(item => item.id === dados.get('disciplina')) || disciplinas[0];
  const topico = disciplina?.topicos.find(item => item.id === dados.get('topico'));
  return { disciplina, topico, exercicio: dados.get('exercicio') };
}

function endereco(disciplina, topico, exercicio) {
  const dados = new URLSearchParams({ disciplina: disciplina.id });
  if (topico) dados.set('topico', topico.id);
  if (exercicio) dados.set('exercicio', exercicio.id);
  return '#' + dados;
}

function link(texto, url, classe) {
  const a = elemento('a', texto, classe);
  a.href = url;
  return a;
}

function totalDisciplina(disciplina) {
  return disciplina.topicos.reduce((total, topico) => total + topico.exercicios.length, 0);
}

function contagem(total, singular, plural) {
  return total + ' ' + (total === 1 ? singular : plural);
}

function renderizarNavegacao(atual, emBusca) {
  disciplinasNav.replaceChildren(...disciplinas.map(disciplina => {
    const a = link(undefined, endereco(disciplina), 'course-link');
    if (disciplina === atual && !emBusca) a.setAttribute('aria-current', 'page');
    const total = totalDisciplina(disciplina);
    a.append(elemento('span', disciplina.nome), elemento('span', total));
    a.addEventListener('click', () => {
      busca.value = '';
      if (location.hash === a.hash) renderizar();
    });
    return a;
  }));
}

function cartao(exercicio, disciplina, topico, aberto, emBusca) {
  const no = elemento('details', undefined, 'exercise');
  no.id = 'exercicio-' + exercicio.id;
  no.open = aberto;
  const conteudo = elemento('div', undefined, 'exercise-content');
  conteudo.append(formatarConteudo(exercicio.enunciado, exercicio.enunciadoFormato));
  if (exercicio.resolucao?.trim()) {
    const solucao = elemento('details', undefined, 'solution');
    solucao.append(elemento('summary', 'Sugestão de resolução'), formatarConteudo(exercicio.resolucao, exercicio.resolucaoFormato, { solucao: true }));
    conteudo.append(solucao);
  }
  const caminho = endereco(disciplina, topico, exercicio);
  const atalho = link(emBusca ? disciplina.nome + ' · ' + topico.nome : 'Link direto para este exercício', caminho, 'crumb');
  atalho.addEventListener('click', () => { busca.value = ''; });
  conteudo.append(atalho);
  no.append(elemento('summary', exercicio.titulo), conteudo);
  return no;
}

function estadoVazio(mensagem) {
  const painel = elemento('div', undefined, 'empty');
  painel.append(elemento('p', mensagem, 'dim'));
  return painel;
}

function renderizar(opcoes = {}) {
  const { disciplina, topico, exercicio } = rota();
  const termos = normalizar(busca.value).trim().split(/\s+/).filter(Boolean);
  const emBusca = termos.length > 0;
  renderizarNavegacao(disciplina, emBusca);
  colecao.replaceChildren();

  if (!disciplina) {
    colecao.append(estadoVazio('O catálogo ainda não tem disciplinas.'));
    return;
  }

  const titulo = elemento('h2', emBusca ? 'Resultados da busca' : disciplina.nome);
  titulo.id = 'colecao-titulo';
  colecao.append(titulo);

  if (emBusca) {
    const resultados = [];
    for (const curso of disciplinas) {
      for (const assunto of curso.topicos) {
        for (const item of assunto.exercicios) {
          const indice = normalizar([curso.nome, assunto.nome, item.titulo, item.enunciado].join(' '));
          if (termos.every(termo => indice.includes(termo))) resultados.push(cartao(item, curso, assunto, false, true));
        }
      }
    }
    const total = contagem(resultados.length, 'exercício encontrado', 'exercícios encontrados');
    colecao.append(elemento('p', total, 'dim meta'));
    colecao.append(...(resultados.length ? resultados : [estadoVazio('Tente pesquisar outro termo.')]));
    aviso.textContent = total;
    return;
  }

  aviso.textContent = '';
  const total = topico ? topico.exercicios.length : totalDisciplina(disciplina);
  colecao.append(elemento('p', contagem(disciplina.topicos.length, 'tópico', 'tópicos') + ' · ' + contagem(total, 'exercício', 'exercícios'), 'dim meta'));

  if (!disciplina.topicos.length) {
    colecao.append(estadoVazio('Esta disciplina ainda não tem tópicos cadastrados.'));
    return;
  }

  const chips = elemento('nav', undefined, 'chips');
  chips.setAttribute('aria-label', 'Filtrar por tópico');
  for (const assunto of [undefined, ...disciplina.topicos]) {
    const a = link(assunto?.nome ?? 'Todos os tópicos', endereco(disciplina, assunto), 'chip');
    if (assunto === topico) a.setAttribute('aria-current', 'true');
    chips.append(a);
  }
  colecao.append(chips);
  for (const assunto of topico ? [topico] : disciplina.topicos) {
    const grupo = elemento('section', undefined, 'topic-group');
    grupo.append(elemento('h3', assunto.nome));
    if (!assunto.exercicios.length) grupo.append(estadoVazio('Este tópico ainda não tem exercícios.'));
    grupo.append(...assunto.exercicios.map(item => cartao(item, disciplina, assunto, item.id === exercicio, false)));
    colecao.append(grupo);
  }

  if (opcoes.rolar && exercicio) {
    const alvo = document.getElementById('exercicio-' + exercicio);
    alvo?.scrollIntoView({ block: 'center' });
    alvo?.querySelector('summary').focus({ preventScroll: true });
  }
}

busca.disabled = true;
colecao.append(elemento('p', 'Carregando catálogo…', 'dim'));
try {
  ({ disciplinas } = await carregarCatalogo());
  busca.disabled = false;
  busca.addEventListener('input', () => renderizar());
  window.addEventListener('hashchange', () => renderizar({ rolar: true }));
  renderizar({ rolar: true });
} catch {
  colecao.replaceChildren(estadoVazio('Não foi possível carregar os exercícios. Atualize a página para tentar novamente.'));
}
