import { RecomendacaoStrategy } from '../TiposDeFabrica';
import { Projeto } from '../../entities/Projeto';
import { Profissional } from '../../entities/Profissional';
import { EstrategiaFiltragemColaborativa } from '../../strategies/EstrategiaFiltragemColaborativa';
import { PapelTecnico } from '../../entities/types';

/**
 * Recomendador concreto da família "documentário": prioriza reputação e
 * histórico de projetos anteriores sobre competências puramente técnicas,
 * já que documentários dependem fortemente de credibilidade e relação de
 * confiança do profissional com o tema abordado. Reaproveita a
 * EstrategiaFiltragemColaborativa já existente, aplicando-a papel a papel.
 */
export class RecomendadorDocumentario implements RecomendacaoStrategy {
  private readonly estrategiaBase = new EstrategiaFiltragemColaborativa();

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
