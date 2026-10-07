import { RecomendacaoStrategy } from '../TiposDeFabrica';
import { Projeto } from '../../entities/Projeto';
import { Profissional } from '../../entities/Profissional';
import { EstrategiaSimilaridadeCosseno } from '../../strategies/EstrategiaSimilaridadeCosseno';
import { PapelTecnico } from '../../entities/types';

/**
 * Recomendador concreto da família "animação": prioriza similaridade
 * técnica (competências declaradas), já que a qualidade de uma produção de
 * animação depende diretamente de habilidades específicas de software e
 * técnica, mais do que de reputação histórica. Reaproveita a
 * EstrategiaSimilaridadeCosseno já existente, aplicando-a papel a papel.
 */
export class RecomendadorAnimacao implements RecomendacaoStrategy {
  private readonly estrategiaBase = new EstrategiaSimilaridadeCosseno();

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
