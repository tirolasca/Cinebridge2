import { FastifyInstance } from 'fastify';
import { Container } from './container';
import { Projeto } from '../../domain/entities/Projeto';
import { TipoProjeto } from '../../domain/entities/types';
import { DadosCriacaoProjeto } from '../../domain/factories/DadosCriacaoProjeto';
import { schemaProjetoRequisicao } from './schemas';

interface CorpoProjetoRequisicao {
  titulo: string;
  genero: string;
  duracaoEstimadaMinutos: number;
  orcamentoTotal: number;
  dataEntrega: string;
  tipoCaptacao: 'DOCUMENTARIO' | 'FICCAO' | 'ANIMACAO';
  localizacao: { latitude: number; longitude: number; cidade: string };
  papeisRequeridos: Array<{ papel: string; pesoImportancia: number }>;
  produtorId: string;
  tipoProjeto: 'DOCUMENTARIO' | 'ANIMACAO' | 'PUBLICITARIO';
  tema?: string;
  entrevistados?: string[];
  tecnicaAnimacao?: string;
  softwarePrincipal?: string;
  marcaAnunciante?: string;
  dataVeiculacao?: string;
}

/**
 * Registra as rotas REST do microsserviço de recomendação e orquestração
 * de equipes. Endpoint principal: POST /projetos/recomendacao, que aceita
 * um projeto de qualquer tipo suportado e retorna a equipe recomendada pela
 * família de componentes correspondente (validador, recomendador e
 * notificador do tipo do projeto).
 */
export async function registrarRotas(app: FastifyInstance, container: Container): Promise<void> {
  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/estrategias', async () => ({
    disponiveis: container.estrategiaFactory.listarNomesDisponiveis()
  }));

  app.get('/tipos-projeto', async () => ({
    disponiveis: container.seletorDeFabrica.tiposDisponiveis()
  }));

  app.post<{ Body: CorpoProjetoRequisicao }>(
    '/projetos/recomendacao',
    { schema: { body: schemaProjetoRequisicao } },
    async (request, reply) => {
      const corpo = request.body;
      const tipoProjeto = corpo.tipoProjeto as TipoProjeto;

      const dados: DadosCriacaoProjeto = {
        titulo: corpo.titulo,
        genero: corpo.genero,
        duracaoEstimadaMinutos: corpo.duracaoEstimadaMinutos,
        orcamentoTotal: corpo.orcamentoTotal,
        dataEntrega: new Date(corpo.dataEntrega),
        tipoCaptacao: corpo.tipoCaptacao as Projeto['tipoCaptacao'],
        localizacao: corpo.localizacao,
        papeisRequeridos: corpo.papeisRequeridos as Projeto['papeisRequeridos'],
        produtorId: corpo.produtorId,
        // Campos específicos: cada fábrica lê apenas os do seu tipo.
        tema: corpo.tema,
        entrevistados: corpo.entrevistados,
        tecnicaAnimacao: corpo.tecnicaAnimacao,
        softwarePrincipal: corpo.softwarePrincipal,
        marcaAnunciante: corpo.marcaAnunciante,
        dataVeiculacao: corpo.dataVeiculacao ? new Date(corpo.dataVeiculacao) : undefined
      };

      // Factory Method: a fábrica concreta correspondente ao tipo de projeto
      // informado é quem sabe instanciar a subclasse correta de Projeto —
      // esta rota nunca decide diretamente qual classe concreta construir.
      const fabrica = container.seletorDeFabrica.obterFabrica(tipoProjeto);
      const projeto = fabrica.criarProjeto(dados);

      try {
        const recomendacao = await container.sistemaRecomendacao.gerarRecomendacao(projeto);
        return reply.code(201).send(recomendacao);
      } catch (erro) {
        request.log.error(erro);
        return reply.code(422).send({
          erro: 'Não foi possível gerar a recomendação',
          detalhe: erro instanceof Error ? erro.message : 'Erro desconhecido'
        });
      }
    }
  );
}

