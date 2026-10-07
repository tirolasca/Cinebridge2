import { Projeto } from '../../domain/entities/Projeto';
import { Profissional } from '../../domain/entities/Profissional';
import { Recomendacao, ItemRecomendacao } from '../../domain/entities/Recomendacao';
import { PapelTecnico, TipoProjeto } from '../../domain/entities/types';
import { SeletorDeFabricaProjeto } from '../../domain/factories/SeletorDeFabricaProjeto';
import { FabricaProjeto } from '../../domain/factories/FabricaProjeto';
import { RepositorioProfissionais } from './RepositorioProfissionais';
import { NomeEvento } from '../../domain/events/EventosDominio';
import { OrquestradorEquipe, Equipe } from '../orchestrator/OrquestradorEquipe';
import { OrquestradorPadraoDeFabrica } from '../orchestrator/OrquestradorPadraoDeFabrica';
import { SujeitoDeEventos } from '../../domain/events/Observer';
import { Observador } from '../../domain/factories/TiposDeFabrica';

/** Membro da equipe sugerida para um papel. */
export interface MembroRecomendado {
  readonly papel: string;
  readonly profissionalId: string;
  readonly nome: string;
}

/** Resultado de uma solicitação de recomendação processada pela família do projeto. */
export interface ResultadoRecomendacao {
  readonly tipoProjeto: TipoProjeto;
  readonly itens: MembroRecomendado[];
  /** true quando algum papel requerido ficou sem profissional sugerido. */
  readonly parcial: boolean;
}

/**
 * Serviço de aplicação que recebe uma solicitação de recomendação, identifica
 * o tipo do projeto e seleciona a fábrica adequada (Factory Method via
 * SeletorDeFabricaProjeto), usando-a para orquestrar todo o ecossistema de
 * objetos necessário — validador, recomendador e notificador — sem conter
 * nenhum condicional de tipo de projeto além da própria seleção da fábrica.
 *
 * Integra os três novos padrões desta etapa com os quatro já existentes:
 * - Prototype: aceita projetos já clonados a partir de um protótipo;
 * - Factory Method: SeletorDeFabricaProjeto resolve a fábrica pelo tipo;
 * - Abstract Factory: a fábrica resolvida produz a família coerente de
 *   objetos (validador, recomendador, notificador) para aquele tipo;
 * - Observer: o notificador da família de objetos é inscrito no sujeito de
 *   eventos para a duração da chamada.
 */
export class SistemaRecomendacao {
  constructor(
    private readonly seletorDeFabrica: SeletorDeFabricaProjeto,
    private readonly sujeitoDeEventos: SujeitoDeEventos,
    private readonly repositorioProfissionais: RepositorioProfissionais
  ) {}

  /**
   * Gera a equipe recomendada para o projeto informado, delegando a criação
   * de todo o ecossistema de objetos à fábrica correspondente ao seu tipo.
   * O orquestrador utilizado é sempre o OrquestradorPadraoDeFabrica; outra
   * implementação de OrquestradorEquipe pode ser injetada via o parâmetro
   * opcional `orquestrador` sem alterar este método.
   */
  async recomendar(
    projeto: Projeto,
    profissionaisCandidatos: Profissional[],
    orquestrador?: OrquestradorEquipe
  ): Promise<Equipe> {
    const fabrica = this.seletorDeFabrica.obterFabrica(projeto.tipoProjeto);
    return this.comNotificadorDaFamilia(fabrica, () =>
      this.orquestrar(fabrica, projeto, profissionaisCandidatos, orquestrador)
    );
  }

  /**
   * Fluxo completo de uma solicitação de recomendação: identifica a família
   * do projeto, busca os profissionais candidatos (tolerando falhas do
   * repositório), orquestra a equipe com os componentes da família e publica
   * o evento de recomendação gerada para os observadores (auditoria, e-mail,
   * mensagens internas e o notificador da própria família).
   *
   * Se a consulta ao repositório falhar para algum papel, o fluxo segue com
   * os candidatos dos demais papéis e o resultado é marcado como parcial.
   */
  async gerarRecomendacao(projeto: Projeto): Promise<ResultadoRecomendacao> {
    const fabrica = this.seletorDeFabrica.obterFabrica(projeto.tipoProjeto);

    return this.comNotificadorDaFamilia(fabrica, async () => {
      const candidatos = await this.buscarCandidatosComTolerancia(projeto);
      const equipe = this.orquestrar(fabrica, projeto, candidatos);

      const itens: MembroRecomendado[] = Array.from(equipe.entries()).map(([papel, profissional]) => ({
        papel,
        profissionalId: profissional.id,
        nome: profissional.nome
      }));

      const papeisRequeridos = new Set(projeto.papeisRequeridos.map((p) => p.papel));
      const parcial = itens.length < papeisRequeridos.size;

      await this.sujeitoDeEventos.publicar({
        tipo: NomeEvento.RECOMENDACAO_GERADA,
        recomendacao: new Recomendacao({
          projetoId: projeto.id,
          estrategiaUtilizada: `familia_${projeto.tipoProjeto.toLowerCase()}`,
          itens: itens.map(
            (item): ItemRecomendacao => ({
              papel: item.papel as PapelTecnico,
              profissionalId: item.profissionalId,
              // O recomendador da família devolve apenas a escolha, sem a
              // pontuação: NaN sinaliza "não disponível" (serializa como null).
              pontuacao: Number.NaN,
              justificativa: `Selecionado pelo recomendador da família ${projeto.tipoProjeto}`
            })
          ),
          parcial
        })
      });

      return { tipoProjeto: projeto.tipoProjeto, itens, parcial };
    });
  }

  private orquestrar(
    fabrica: FabricaProjeto,
    projeto: Projeto,
    profissionaisCandidatos: Profissional[],
    orquestrador?: OrquestradorEquipe
  ): Equipe {
    const orquestradorResolvido = orquestrador ?? new OrquestradorPadraoDeFabrica(fabrica);
    return orquestradorResolvido.orquestrar(projeto, profissionaisCandidatos);
  }

  /**
   * Mantém o notificador da família inscrito no sujeito de eventos apenas
   * enquanto a ação executa, para que ele receba os eventos desta solicitação
   * e não permaneça inscrito em chamadas futuras de outros tipos de projeto.
   */
  private async comNotificadorDaFamilia<T>(fabrica: FabricaProjeto, acao: () => Promise<T> | T): Promise<T> {
    const adaptador = this.adaptarObservador(fabrica.criarNotificador());
    this.sujeitoDeEventos.inscrever(adaptador);
    try {
      return await acao();
    } finally {
      this.sujeitoDeEventos.desinscrever(adaptador);
    }
  }

  /**
   * Consulta o repositório papel a papel, isolando falhas: se a consulta de
   * um papel falhar, ele fica sem candidatos em vez de abortar a solicitação.
   */
  private async buscarCandidatosComTolerancia(projeto: Projeto): Promise<Profissional[]> {
    const papeis = Array.from(new Set(projeto.papeisRequeridos.map((p) => p.papel)));
    const buscas = await Promise.allSettled(
      papeis.map((papel) => this.repositorioProfissionais.buscarPorPapel(papel))
    );

    const candidatosPorId = new Map<string, Profissional>();
    buscas.forEach((busca, indice) => {
      if (busca.status === 'fulfilled') {
        busca.value.forEach((profissional) => candidatosPorId.set(profissional.id, profissional));
      } else {
        // eslint-disable-next-line no-console
        console.error(`[SistemaRecomendacao] Falha ao buscar profissionais para o papel ${papeis[indice]}:`, busca.reason);
      }
    });

    return Array.from(candidatosPorId.values());
  }

  /**
   * Adapta o contrato Observador (da família de objetos da fábrica) ao
   * contrato Observer (do sujeito de eventos já existente), permitindo que
   * o notificador específico de cada tipo de projeto participe do mesmo
   * mecanismo de publicação de eventos usado pelo restante do sistema.
   */
  private adaptarObservador(observador: Observador) {
    return {
      nome: observador.constructor.name,
      notificar: (evento: unknown) => observador.atualizar(evento)
    };
  }
}
