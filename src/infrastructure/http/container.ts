import { DataSource } from 'typeorm';
import { EstrategiaRecomendacaoFactory } from '../../domain/strategies/EstrategiaRecomendacaoFactory';
import { OrquestradorPadrao } from '../../application/orchestrator/OrquestradorPadrao';
import { OrquestradorReavaliacao } from '../../application/orchestrator/OrquestradorReavaliacao';
import { SujeitoDeEventos } from '../../domain/events/Observer';
import { ObservadorEmail } from '../../domain/events/observadores/ObservadorEmail';
import { ObservadorMensagemInterna } from '../../domain/events/observadores/ObservadorMensagemInterna';
import { ObservadorAuditoria } from '../../domain/events/observadores/ObservadorAuditoria';
import { MotorDeRecomendacao } from '../../application/services/MotorDeRecomendacao';
import { ServicoDeConvites } from '../../application/services/ServicoDeConvites';
import { SistemaRecomendacao } from '../../application/services/SistemaRecomendacao';
import { RepositorioProfissionais } from '../../application/services/RepositorioProfissionais';
import { RepositorioProfissionaisTypeOrm } from '../persistence/RepositorioProfissionaisTypeOrm';
import { SeletorDeFabricaProjeto } from '../../domain/factories/SeletorDeFabricaProjeto';

export interface Container {
  readonly sujeitoDeEventos: SujeitoDeEventos;
  readonly repositorioProfissionais: RepositorioProfissionais;
  readonly estrategiaFactory: EstrategiaRecomendacaoFactory;
  readonly motorDeRecomendacao: MotorDeRecomendacao;
  readonly motorDeReavaliacao: MotorDeRecomendacao;
  readonly servicoDeConvites: ServicoDeConvites;
  readonly seletorDeFabrica: SeletorDeFabricaProjeto;
  readonly sistemaRecomendacao: SistemaRecomendacao;
}

/**
 * Composição de dependências explícita (sem framework de DI), montando o
 * grafo de objetos da aplicação a partir da fonte de dados fornecida.
 * Mantém o ponto de injeção de dependências centralizado e testável.
 * Retorna o tipo Container (baseado na interface RepositorioProfissionais),
 * permitindo que testes substituam a implementação concreta por um dublê.
 */
export function montarContainer(dataSource: DataSource): Container {
  const sujeitoDeEventos = new SujeitoDeEventos();
  sujeitoDeEventos.inscrever(
    new ObservadorEmail(async (destinatario, assunto, corpo) => {
      // eslint-disable-next-line no-console
      console.log(`[email] Para: ${destinatario} | Assunto: ${assunto} | ${corpo}`);
    })
  );
  sujeitoDeEventos.inscrever(new ObservadorMensagemInterna());
  sujeitoDeEventos.inscrever(new ObservadorAuditoria());

  const repositorioProfissionais = new RepositorioProfissionaisTypeOrm(dataSource);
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
