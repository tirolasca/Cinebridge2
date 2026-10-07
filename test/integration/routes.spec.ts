import Fastify, { FastifyInstance } from 'fastify';
import { registrarRotas } from '../../src/infrastructure/http/routes';
import { EstrategiaRecomendacaoFactory } from '../../src/domain/strategies/EstrategiaRecomendacaoFactory';
import { OrquestradorPadrao } from '../../src/application/orchestrator/OrquestradorPadrao';
import { OrquestradorReavaliacao } from '../../src/application/orchestrator/OrquestradorReavaliacao';
import { SujeitoDeEventos } from '../../src/domain/events/Observer';
import { MotorDeRecomendacao } from '../../src/application/services/MotorDeRecomendacao';
import { ServicoDeConvites } from '../../src/application/services/ServicoDeConvites';
import { SistemaRecomendacao } from '../../src/application/services/SistemaRecomendacao';
import { RepositorioProfissionais } from '../../src/application/services/RepositorioProfissionais';
import { SeletorDeFabricaProjeto } from '../../src/domain/factories/SeletorDeFabricaProjeto';
import { Profissional } from '../../src/domain/entities/Profissional';
import { PapelTecnico } from '../../src/domain/entities/types';
import { criarProfissional, criarCompetencia } from '../fixtures/builders';
import { Container } from '../../src/infrastructure/http/container';

class RepositorioEmMemoria implements RepositorioProfissionais {
  constructor(private readonly dados: Map<PapelTecnico, Profissional[]>) {}
  async buscarPorPapel(papel: PapelTecnico): Promise<Profissional[]> {
    return this.dados.get(papel) ?? [];
  }
}

function montarContainerDeTeste(): Container {
  const sujeitoDeEventos = new SujeitoDeEventos();
  const dados = new Map<PapelTecnico, Profissional[]>([
    [
      PapelTecnico.DIRETOR,
      [
        criarProfissional({
          nome: 'Diretor Teste',
          especialidadePrincipal: PapelTecnico.DIRETOR,
          competencias: [criarCompetencia('direcao_atores', 0.9)]
        })
      ]
    ],
    [
      PapelTecnico.EDITOR,
      [
        criarProfissional({
          nome: 'Editor Teste',
          especialidadePrincipal: PapelTecnico.EDITOR,
          competencias: [criarCompetencia('edicao_avancada', 0.9)]
        })
      ]
    ],
    [
      PapelTecnico.ESPECIALISTA_VFX,
      [
        criarProfissional({
          nome: 'VFX Teste',
          especialidadePrincipal: PapelTecnico.ESPECIALISTA_VFX,
          competencias: [criarCompetencia('modelagem_3d', 0.9)]
        })
      ]
    ]
  ]);
  const repositorioProfissionais = new RepositorioEmMemoria(dados);
  const estrategiaFactory = new EstrategiaRecomendacaoFactory();
  const orquestradorPadrao = new OrquestradorPadrao();
  const orquestradorReavaliacao = new OrquestradorReavaliacao();

  const motorDeRecomendacao = new MotorDeRecomendacao(
    estrategiaFactory,
    orquestradorPadrao,
    repositorioProfissionais,
    sujeitoDeEventos
  );
  const motorDeReavaliacao = new MotorDeRecomendacao(
    estrategiaFactory,
    orquestradorReavaliacao,
    repositorioProfissionais,
    sujeitoDeEventos
  );
  const servicoDeConvites = new ServicoDeConvites(sujeitoDeEventos);
  const seletorDeFabrica = new SeletorDeFabricaProjeto();
  const sistemaRecomendacao = new SistemaRecomendacao(seletorDeFabrica, sujeitoDeEventos, repositorioProfissionais);

  return {
    sujeitoDeEventos,
    repositorioProfissionais,
    estrategiaFactory,
    motorDeRecomendacao,
    motorDeReavaliacao,
    servicoDeConvites,
    seletorDeFabrica,
    sistemaRecomendacao
  };
}

describe('Rotas HTTP — POST /projetos/recomendacao', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    // O notificador de cada família escreve no console; silencia nos testes.
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    app = Fastify();
    await registrarRotas(app, montarContainerDeTeste());
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('GET /health responde status ok', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/health' });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual({ status: 'ok' });
  });

  it('GET /estrategias lista as estratégias disponíveis', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/estrategias' });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().disponiveis.sort()).toEqual(
      ['filtragem_colaborativa', 'orcamento_reduzido', 'similaridade_cosseno'].sort()
    );
  });

  it('GET /tipos-projeto lista os tipos de projeto suportados', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/tipos-projeto' });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().disponiveis.sort()).toEqual(['ANIMACAO', 'DOCUMENTARIO', 'PUBLICITARIO']);
  });

  const base = {
    titulo: 'Projeto de teste',
    genero: 'drama',
    duracaoEstimadaMinutos: 15,
    orcamentoTotal: 20000,
    dataEntrega: '2027-01-01T00:00:00.000Z',
    tipoCaptacao: 'FICCAO',
    localizacao: { latitude: -23.5, longitude: -46.6, cidade: 'São Paulo' },
    produtorId: 'produtor-1'
  };
  const papeisDiretorEditor = [
    { papel: 'DIRETOR', pesoImportancia: 0.5 },
    { papel: 'EDITOR', pesoImportancia: 0.5 }
  ];
  const documentario = {
    ...base,
    tipoProjeto: 'DOCUMENTARIO',
    papeisRequeridos: papeisDiretorEditor,
    tema: 'Cultura popular',
    entrevistados: ['Mestre Zé']
  };
  const post = (payload: unknown) => app.inject({ method: 'POST', url: '/projetos/recomendacao', payload: payload as object });

  it('POST /projetos/recomendacao (DOCUMENTARIO) retorna a equipe recomendada pela família', async () => {
    const resposta = await post(documentario);

    expect(resposta.statusCode).toBe(201);
    const corpo = resposta.json();
    expect(corpo.tipoProjeto).toBe('DOCUMENTARIO');
    expect(corpo.parcial).toBe(false);
    expect(corpo.itens.map((i: { nome: string }) => i.nome).sort()).toEqual(['Diretor Teste', 'Editor Teste']);
  });

  it('POST /projetos/recomendacao (ANIMACAO) usa os campos específicos de animação', async () => {
    const resposta = await post({
      ...base,
      tipoProjeto: 'ANIMACAO',
      tipoCaptacao: 'ANIMACAO',
      papeisRequeridos: [{ papel: 'ESPECIALISTA_VFX', pesoImportancia: 1 }],
      tecnicaAnimacao: '3D',
      softwarePrincipal: 'Blender'
    });

    expect(resposta.statusCode).toBe(201);
    expect(resposta.json().itens[0].nome).toBe('VFX Teste');
  });

  it('POST /projetos/recomendacao (PUBLICITARIO) usa os campos específicos publicitários', async () => {
    const resposta = await post({
      ...base,
      tipoProjeto: 'PUBLICITARIO',
      papeisRequeridos: papeisDiretorEditor,
      marcaAnunciante: 'Marca X',
      dataVeiculacao: '2027-02-01T00:00:00.000Z'
    });

    expect(resposta.statusCode).toBe(201);
    expect(resposta.json().tipoProjeto).toBe('PUBLICITARIO');
    expect(resposta.json().itens).toHaveLength(2);
  });

  it('POST /projetos/recomendacao retorna 422 quando o projeto não atende às regras do seu tipo', async () => {
    const semTema = await post({ ...documentario, tema: undefined });
    expect(semTema.statusCode).toBe(422);
    expect(semTema.json().detalhe).toMatch(/DOCUMENTARIO/);

    const veiculacaoAntesDaEntrega = await post({
      ...base,
      tipoProjeto: 'PUBLICITARIO',
      papeisRequeridos: papeisDiretorEditor,
      marcaAnunciante: 'Marca X',
      dataVeiculacao: '2026-12-01T00:00:00.000Z'
    });
    expect(veiculacaoAntesDaEntrega.statusCode).toBe(422);
  });

  it('POST /projetos/recomendacao ignora campos específicos de outros tipos', async () => {
    // Campos de animação enviados num documentário válido não interferem.
    const resposta = await post({ ...documentario, tecnicaAnimacao: '3D', marcaAnunciante: 'Marca X' });
    expect(resposta.statusCode).toBe(201);
  });

  it('POST /projetos/recomendacao retorna 422 quando o prazo de entrega já passou', async () => {
    const resposta = await post({ ...documentario, dataEntrega: '2020-01-01T00:00:00.000Z' });

    expect(resposta.statusCode).toBe(422);
    expect(resposta.json().detalhe).toMatch(/Data de entrega/);
  });

  it('POST /projetos/recomendacao retorna 400 sem o tipoProjeto ou com um tipo inexistente', async () => {
    const { tipoProjeto: _omitido, ...semTipo } = documentario;
    expect((await post(semTipo)).statusCode).toBe(400);
    expect((await post({ ...documentario, tipoProjeto: 'REALIDADE_VIRTUAL' })).statusCode).toBe(400);
  });

  it('POST /projetos/recomendacao retorna 400 para payload inválido (schema Fastify)', async () => {
    const resposta = await post({ titulo: 'Sem os demais campos obrigatórios' });

    expect(resposta.statusCode).toBe(400);
  });
});
