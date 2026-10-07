import { Entity, PrimaryGeneratedColumn, Column, TableInheritance } from 'typeorm';
import { TipoCaptacao, PapelRequerido, Localizacao, TipoProjeto } from './types';

/**
 * Projeto audiovisual submetido por um produtor para composição de equipe.
 * Nó raiz da estrutura visitada pelos Visitors de validação/relatório.
 *
 * Classe base do padrão Prototype: cada subclasse concreta (ProjetoDocumentario,
 * ProjetoAnimacao, ProjetoPublicitario) implementa `clonar()` retornando uma
 * cópia profunda de si mesma — incluindo papéis requeridos, localização e
 * quaisquer restrições específicas do gênero — sem que o código cliente
 * precise conhecer a classe concreta para duplicá-la. A persistência usa
 * herança de tabela única do TypeORM (discriminador `tipoProjeto`).
 */
/**
 * Tipo utilitário: extrai apenas os campos de dados de uma subclasse de
 * Projeto (excluindo métodos e o discriminador `tipoProjeto`), para uso nos
 * construtores e nas fábricas — evita que `clonar`/`tipoProjeto`, que têm
 * tipo de retorno/literal específico por subclasse, vazem para dentro do
 * `Partial<...>` aceito ao instanciar.
 */
export type DadosProjeto<T extends Projeto> = Partial<
  Omit<T, 'tipoProjeto' | 'clonar' | 'orcamentoMaximoParaPapel'>
>;

@Entity('projetos')
@TableInheritance({ column: { type: 'varchar', name: 'tipoProjeto' } })
export abstract class Projeto {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 200 })
  titulo!: string;

  @Column({ type: 'varchar', length: 100 })
  genero!: string;

  @Column({ type: 'int' })
  duracaoEstimadaMinutos!: number;

  @Column({ type: 'float' })
  orcamentoTotal!: number;

  @Column({ type: 'timestamp' })
  dataEntrega!: Date;

  @Column({ type: 'enum', enum: TipoCaptacao })
  tipoCaptacao!: TipoCaptacao;

  @Column({ type: 'simple-json' })
  localizacao!: Localizacao;

  @Column({ type: 'simple-json' })
  papeisRequeridos!: PapelRequerido[];

  @Column({ type: 'varchar', length: 100 })
  produtorId!: string;

  @Column({ type: 'varchar', length: 50, default: 'similaridade_cosseno' })
  estrategiaRecomendacao!: string;

  /** Discriminador do tipo concreto, usado pelas fábricas (Abstract Factory) para selecionar a família de objetos correta. */
  abstract readonly tipoProjeto: TipoProjeto;

  constructor(parcial?: DadosProjeto<Projeto>) {
    if (parcial) Object.assign(this, parcial);
    if (!this.papeisRequeridos) this.papeisRequeridos = [];
  }

  /**
   * Prototype: retorna uma cópia profunda desta instância, incluindo papéis
   * requeridos, localização e atributos específicos da subclasse. Útil para
   * oferecer modelos pré-configurados de projeto e reduzir a repetição de
   * lógica de criação/validação ao cadastrar um novo projeto semelhante a
   * um já existente.
   */
  abstract clonar(): Projeto;

  /** Orçamento máximo sugerido para um papel específico, proporcional ao seu peso. */
  orcamentoMaximoParaPapel(papel: string): number {
    const requerido = this.papeisRequeridos.find((p) => p.papel === papel);
    if (!requerido) return 0;
    const somaPesos = this.papeisRequeridos.reduce((acc, p) => acc + p.pesoImportancia, 0);
    if (somaPesos === 0) return 0;
    return (requerido.pesoImportancia / somaPesos) * this.orcamentoTotal;
  }

  /**
   * Copia os campos comuns da classe base para uma nova instância, usado
   * pelas subclasses dentro de `clonar()` para evitar duplicação de lógica
   * de cópia profunda dos atributos herdados.
   */
  protected clonarCamposBase(): DadosProjeto<Projeto> {
    return {
      titulo: this.titulo,
      genero: this.genero,
      duracaoEstimadaMinutos: this.duracaoEstimadaMinutos,
      orcamentoTotal: this.orcamentoTotal,
      dataEntrega: new Date(this.dataEntrega),
      tipoCaptacao: this.tipoCaptacao,
      localizacao: { ...this.localizacao },
      papeisRequeridos: this.papeisRequeridos.map((p) => ({ ...p })),
      produtorId: this.produtorId,
      estrategiaRecomendacao: this.estrategiaRecomendacao
    };
  }
}
