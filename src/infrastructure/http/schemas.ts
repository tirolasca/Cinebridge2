/**
 * Schema JSON Schema usado pelo Fastify para validar o corpo da requisição
 * de criação/recomendação de projeto, aproveitando o suporte nativo do
 * framework a esquemas de validação.
 */
export const schemaProjetoRequisicao = {
  type: 'object',
  required: [
    'titulo',
    'genero',
    'duracaoEstimadaMinutos',
    'orcamentoTotal',
    'dataEntrega',
    'tipoCaptacao',
    'localizacao',
    'papeisRequeridos',
    'produtorId',
    'tipoProjeto'
  ],
  properties: {
    titulo: { type: 'string', minLength: 1 },
    genero: { type: 'string', minLength: 1 },
    duracaoEstimadaMinutos: { type: 'integer', minimum: 1 },
    orcamentoTotal: { type: 'number', exclusiveMinimum: 0 },
    dataEntrega: { type: 'string', format: 'date-time' },
    tipoCaptacao: { type: 'string', enum: ['DOCUMENTARIO', 'FICCAO', 'ANIMACAO'] },
    localizacao: {
      type: 'object',
      required: ['latitude', 'longitude', 'cidade'],
      properties: {
        latitude: { type: 'number' },
        longitude: { type: 'number' },
        cidade: { type: 'string' }
      }
    },
    papeisRequeridos: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['papel', 'pesoImportancia'],
        properties: {
          papel: {
            type: 'string',
            enum: ['DIRETOR', 'DIRETOR_FOTOGRAFIA', 'SONOPLASTA', 'EDITOR', 'ROTEIRISTA', 'ESPECIALISTA_VFX']
          },
          pesoImportancia: { type: 'number', minimum: 0, maximum: 1 }
        }
      }
    },
    produtorId: { type: 'string', minLength: 1 },
    tipoProjeto: { type: 'string', enum: ['DOCUMENTARIO', 'ANIMACAO', 'PUBLICITARIO'] },
    // Campos específicos por tipo de projeto (cada tipo lê apenas os seus)
    tema: { type: 'string' },
    entrevistados: { type: 'array', items: { type: 'string' } },
    tecnicaAnimacao: { type: 'string' },
    softwarePrincipal: { type: 'string' },
    marcaAnunciante: { type: 'string' },
    dataVeiculacao: { type: 'string', format: 'date-time' }
  }
} as const;
