import { RecomendacaoStrategy } from '../TiposDeFabrica';
import { Projeto } from '../../entities/Projeto';
import { Profissional } from '../../entities/Profissional';
import { EstrategiaOrcamentoReduzido } from '../../strategies/EstrategiaOrcamentoReduzido';
import { PapelTecnico } from '../../entities/types';

/**
 * Recomendador concreto da família "publicitário": prioriza custo-benefício
 * e velocidade de entrega, já que produções publicitárias tipicamente
 * operam sob prazos e orçamentos mais apertados que outros gêneros.
 * Reaproveita a EstrategiaOrcamentoReduzido já existente, aplicando-a papel
 * a papel.
 */
export class RecomendadorPublicitario implements RecomendacaoStrategy {
  private readonly estrategiaBase = new EstrategiaOrcamentoReduzido();

  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<string, Profissional> {
    const equipe = new Map<string, Profissional>();

    for (const papelRequerido of projeto.papeisRequeridos) {
      const candidatos = profissionais.filter(
        (p) => p.especialidadePrincipal === (papelRequerido.papel as PapelTecnico)
      );
      const ranqueados = this.estrategiaBase.ranquear(projeto, papelRequerido.papel, candidatos);
      if (ranqueados.length > 0) {
        equipe.set(papelRequerido.papel, ranqueados[0].profissional);
      }
    }

    return equipe;
  }
}
