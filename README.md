# Cinebridge · Recommendation & Crew Orchestration Service

[![CI](https://github.com/tirolasca/Cinebridge/actions/workflows/ci.yml/badge.svg)](https://github.com/tirolasca/Cinebridge/actions/workflows/ci.yml)

Microsserviço responsável por recomendar e orquestrar a formação de equipes
técnicas para projetos audiovisuais na plataforma **Cinebridge**. Dado um
projeto — gênero, orçamento, prazo, papéis técnicos necessários — o serviço
consulta a base de profissionais cadastrados, aplica um algoritmo de
recomendação adequado ao tipo do projeto e devolve a equipe sugerida, com um
profissional para cada papel.

## Destaques

- **Recomendação inteligente e configurável** — três algoritmos prontos
  (similaridade técnica, reputação histórica, otimização de custo), aplicados
  conforme o tipo do projeto.
- **Tipos de projeto especializados** — documentário, animação e publicitário,
  cada um com seus próprios atributos, regras de validação, critério de
  recomendação e canal de notificação; novos tipos entram na plataforma sem
  alterar o núcleo do serviço.
- **Modelos de projeto prontos** — cada tipo tem um projeto-modelo que pode
  ser clonado para acelerar o cadastro de novos projetos.
- **Resiliente por padrão** — indisponibilidade parcial da base de
  profissionais não derruba o serviço: o motor devolve a melhor recomendação
  possível com os dados disponíveis.
- **Auditável de ponta a ponta** — toda recomendação gerada, convite aceito
  ou recusado, e equipe formada é registrada e notificada automaticamente.
- **Sobe em um comando** — ambiente completo (API + banco de dados +
  dados de exemplo) pronto via Docker, sem configuração manual.

## Como subir o ambiente

Pré-requisito: **Docker** e **Docker Compose**.

```bash
docker compose up --build
```

Ao final do comando a API está disponível em `http://localhost:3000`, com
banco de dados provisionado, uma base de profissionais de exemplo e um
projeto-modelo para cada tipo de projeto já carregados — pronta para testar
o endpoint de recomendação imediatamente.

Para derrubar o ambiente mantendo os dados:
```bash
docker compose down
```

Para derrubar e descartar os dados:
```bash
docker compose down -v
```

### Desenvolvimento local (API fora do container)

```bash
docker compose up -d db   # sobe apenas o banco de dados
npm install
npm run seed               # provisiona o schema e a base de exemplo
npm run dev                 # API com hot-reload em http://localhost:3000
```

Variáveis de ambiente e seus defaults estão documentadas em `.env.example`.

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/health` | Healthcheck do serviço |
| `GET` | `/estrategias` | Lista as estratégias de recomendação disponíveis |
| `GET` | `/tipos-projeto` | Lista os tipos de projeto suportados |
| `POST` | `/projetos/recomendacao` | Recebe um projeto e retorna a equipe recomendada |

O campo obrigatório `tipoProjeto` (`DOCUMENTARIO`, `ANIMACAO` ou `PUBLICITARIO`)
define o tipo do projeto submetido e, com ele, as regras de validação, o
critério de recomendação e o notificador aplicados. Cada tipo também aceita
seus próprios campos (ver [Tipos de projeto](#tipos-de-projeto)); campos de
outros tipos são ignorados.

| Resposta | Quando |
|---|---|
| `201` | Equipe recomendada (`parcial: true` se algum papel ficou sem profissional) |
| `400` | Corpo inválido: campo obrigatório ausente ou `tipoProjeto` desconhecido |
| `422` | Projeto não atende às regras do seu tipo, ou tem orçamento zerado, prazo de entrega vencido ou nenhum papel requerido |

### Exemplo

```bash
curl -X POST http://localhost:3000/projetos/recomendacao \
  -H "Content-Type: application/json" \
  -d '{
    "titulo": "Raízes do Sertão",
    "genero": "documentario",
    "duracaoEstimadaMinutos": 60,
    "orcamentoTotal": 50000,
    "dataEntrega": "2027-06-01T00:00:00.000Z",
    "tipoCaptacao": "DOCUMENTARIO",
    "localizacao": { "latitude": -23.55, "longitude": -46.63, "cidade": "São Paulo" },
    "papeisRequeridos": [
      { "papel": "DIRETOR", "pesoImportancia": 0.5 },
      { "papel": "EDITOR", "pesoImportancia": 0.5 }
    ],
    "produtorId": "produtor-123",
    "tipoProjeto": "DOCUMENTARIO",
    "tema": "Cultura popular nordestina",
    "entrevistados": ["Mestre Zé", "Dona Lia"]
  }'
```

```json
{
  "tipoProjeto": "DOCUMENTARIO",
  "itens": [
    { "papel": "DIRETOR", "profissionalId": "...", "nome": "Marina Alves" },
    { "papel": "EDITOR", "profissionalId": "...", "nome": "Camila Ferreira" }
  ],
  "parcial": false
}
```

## Estratégias de recomendação

O serviço decide qual profissional sugerir para cada papel de acordo com o
critério do tipo do projeto. Os três critérios disponíveis (listados em
`GET /estrategias`) são:

| Estratégia | Quando usar | Como decide |
|---|---|---|
| `similaridade_cosseno` | Projetos com requisitos técnicos bem definidos | Compara o vetor de competências do profissional com o perfil técnico ideal do papel |
| `filtragem_colaborativa` | Quando reputação e histórico pesam mais que competências declaradas | Nota média das avaliações recebidas + volume de experiência |
| `orcamento_reduzido` | Produções com restrição forte de orçamento | Prioriza o menor custo entre os profissionais que atendem a um piso de qualidade |

O mesmo conjunto de profissionais candidatos pode gerar recomendações
diferentes conforme o tipo do projeto: um documentário privilegia reputação,
uma animação privilegia competência técnica e um publicitário privilegia
custo. A tabela da seção seguinte mostra qual critério cada tipo utiliza.

## Tipos de projeto

Cada gênero de produção tem uma estrutura própria. O serviço trata cada tipo
como uma **família** de componentes que trabalham em conjunto: o projeto, o
validador, o recomendador e o notificador.

| Tipo | Atributos específicos | Validação | Recomendação |
|---|---|---|---|
| `DOCUMENTARIO` | tema, entrevistados | Exige tema e ao menos um entrevistado; roteirista precisa ter competências registradas | Prioriza reputação e histórico (filtragem colaborativa) |
| `ANIMACAO` | técnica de animação, software principal | Exige técnica e software definidos; especialista em VFX precisa de modelagem 3D ou motion graphics | Prioriza competências técnicas (similaridade de cosseno) |
| `PUBLICITARIO` | marca anunciante, data de veiculação | Exige marca e veiculação posterior à data de entrega | Prioriza custo-benefício (orçamento reduzido) |

Consulte os tipos disponíveis em `GET /tipos-projeto`.

### Modelos de projeto

Todo projeto pode ser **clonado** (`clonar()`), gerando uma cópia profunda
— papéis requeridos, localização e atributos específicos do tipo — que pode
ser ajustada sem afetar o original. Na carga inicial, o ambiente já inclui um
projeto-modelo de cada tipo (`Modelo · Documentário`, `Modelo · Animação` e
`Modelo · Publicitário`), prontos para servir de ponto de partida.

### Adicionando um novo tipo de projeto

Um novo tipo (por exemplo, realidade virtual) exige apenas:

1. a entidade do projeto, com seus atributos específicos;
2. uma fábrica que produza o validador, o recomendador e o notificador do tipo;
3. o registro dessa fábrica no seletor de fábricas.

Nenhuma alteração é necessária no orquestrador de equipes nem no sistema de
recomendação.

## Ciclo de vida da equipe

1. O produtor submete o projeto e recebe uma recomendação de equipe completa.
2. Para cada papel, pode **aceitar**, **recusar** ou **substituir** o
   profissional sugerido — uma recusa dispara automaticamente uma nova
   rodada de recomendação apenas para aquele papel, sem afetar os demais.
3. Mudanças relevantes de orçamento ou cronograma podem disparar uma
   **reavaliação completa** da equipe.
4. Ao final, a composição passa por validação de consistência (papéis
   obrigatórios preenchidos, orçamento respeitado) e, uma vez aprovada, é
   registrada e propagada para os demais microsserviços da plataforma
   (gerenciamento de projetos, financeiro).

Todo esse fluxo gera eventos consumidos de forma independente por
notificação por e-mail, mensageria interna da plataforma e log de auditoria.

## Arquitetura

O serviço segue arquitetura em camadas com inversão de dependência:

```
src/
  domain/          # Regras de negócio: entidades, tipos de projeto e suas
                    # fábricas, algoritmos de recomendação, eventos e
                    # operações sobre a composição de equipe
  application/      # Casos de uso: geração de recomendação, gestão de convites,
                    # orquestração do fluxo de composição
  infrastructure/   # Fastify (HTTP), PostgreSQL/TypeORM (persistência),
                    # composição de dependências
```

- **Motor de recomendação configurável** — algoritmos de recomendação são
  encapsulados como componentes intercambiáveis, selecionados dinamicamente
  por projeto.
- **Fluxo de composição com etapas fixas** — validação de restrições,
  normalização de candidatos, ranqueamento e pós-processamento seguem sempre
  a mesma sequência, garantindo comportamento previsível e auditável
  independentemente das regras de negócio aplicadas em cada etapa.
- **Famílias de componentes por tipo de projeto** — o sistema de
  recomendação identifica o tipo do projeto, seleciona a fábrica
  correspondente e obtém dela todos os componentes necessários (validador,
  recomendador e notificador), de modo que o orquestrador de equipes nunca
  depende de um tipo específico de projeto.
- **Criação de projetos por clonagem** — projetos-modelo são duplicados com
  cópia profunda, sem que quem clona precise conhecer a classe concreta.
- **Notificações desacopladas** — cada canal de notificação (e-mail,
  mensageria interna, auditoria) reage de forma independente aos eventos do
  domínio, sem se conhecerem entre si.
- **Operações transversais sem acoplar o domínio** — validação de
  consistência, cálculo de compatibilidade da equipe e geração de relatórios
  operam sobre a mesma estrutura de dados sem alterar as entidades de
  negócio.

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 24 LTS |
| Linguagem | TypeScript (modo estrito) |
| HTTP | Fastify |
| Persistência | PostgreSQL + TypeORM |
| Testes | Jest |
| Empacotamento | Docker / Docker Compose |

## Qualidade

```bash
npm test                  # suíte completa
npm run test:unit         # testes unitários
npm run test:integration  # testes de integração
npm run test:coverage     # relatório de cobertura
npm run test:smoke        # verifica a API em execução (ex.: após `docker compose up`)
```

Cobertura de testes mantida acima de 80% em statements, branches, functions
e lines. O fluxo completo — API, banco de dados e algoritmos de recomendação
— é validado tanto por testes automatizados quanto contra um banco de dados
real antes de cada entrega.

### Integração contínua

A cada push na `main` e a cada pull request, o workflow
[`ci.yml`](.github/workflows/ci.yml) executa:

- **Qualidade**, em Ubuntu 24.04 e Windows: checagem de tipos, build de
  produção e testes com limite mínimo de cobertura. O relatório de cobertura
  fica disponível como artefato da execução.
- **Docker Compose + smoke test**: sobe o ambiente completo (banco, schema,
  carga inicial e API) com `docker compose up --build` e valida os três tipos
  de projeto e as respostas de erro contra a API em execução.

## Requisitos operacionais

- Responde a solicitações de recomendação em menos de 2 segundos para uma
  base de até 10 mil profissionais ativos.
- Suporta no mínimo 100 requisições simultâneas.
- Tolerante a falhas em dependências externas: indisponibilidade parcial da
  base de profissionais resulta em recomendação parcial, não em erro.
- Todas as ações de produtores e profissionais são registradas para fins de
  auditoria.
- Compatível com Windows 10+, Linux Ubuntu 24.04+ e distribuições derivadas.
