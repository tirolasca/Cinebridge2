#!/usr/bin/env bash
#
# Smoke test de ponta a ponta da API em execução.
#
# Verifica, contra um serviço já no ar (com banco e carga inicial prontos),
# que os três tipos de projeto geram recomendação e que as validações
# respondem com os códigos esperados.
#
# Uso:   BASE_URL=http://localhost:3000 bash scripts/smoke-test.sh
# Requer: bash, curl e GNU date (Linux).

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
ESPERA_MAXIMA_SEGUNDOS="${ESPERA_MAXIMA_SEGUNDOS:-90}"

# Datas relativas, para que o teste não envelheça.
ENTREGA="$(date -u -d '+1 year' +%Y-%m-%dT00:00:00.000Z)"
VEICULACAO="$(date -u -d '+13 months' +%Y-%m-%dT00:00:00.000Z)"

falhas=0

aguardar_servico() {
  echo "Aguardando ${BASE_URL}/health (até ${ESPERA_MAXIMA_SEGUNDOS}s)..."
  for ((i = 0; i < ESPERA_MAXIMA_SEGUNDOS; i++)); do
    if curl -fsS "${BASE_URL}/health" >/dev/null 2>&1; then
      echo "Serviço disponível."
      return 0
    fi
    sleep 1
  done
  echo "FALHA: o serviço não ficou disponível a tempo." >&2
  exit 1
}

# verificar <descrição> <código esperado> <método> <rota> [corpo JSON]
verificar() {
  local descricao="$1" esperado="$2" metodo="$3" rota="$4" corpo="${5:-}"
  local codigo
  if [[ -n "$corpo" ]]; then
    codigo="$(curl -sS -o /tmp/smoke-resposta.json -w '%{http_code}' -X "$metodo" \
      "${BASE_URL}${rota}" -H 'Content-Type: application/json' -d "$corpo")"
  else
    codigo="$(curl -sS -o /tmp/smoke-resposta.json -w '%{http_code}' -X "$metodo" "${BASE_URL}${rota}")"
  fi

  if [[ "$codigo" == "$esperado" ]]; then
    echo "  ok    ${descricao} (HTTP ${codigo})"
  else
    echo "  FALHA ${descricao}: esperado HTTP ${esperado}, recebido ${codigo}" >&2
    cat /tmp/smoke-resposta.json >&2 || true
    echo >&2
    falhas=$((falhas + 1))
  fi
}

comum="\"titulo\":\"Smoke\",\"genero\":\"drama\",\"duracaoEstimadaMinutos\":30,\"orcamentoTotal\":50000,\"dataEntrega\":\"${ENTREGA}\",\"tipoCaptacao\":\"FICCAO\",\"localizacao\":{\"latitude\":-23.55,\"longitude\":-46.63,\"cidade\":\"São Paulo\"},\"produtorId\":\"smoke\""
papeis_diretor_editor='"papeisRequeridos":[{"papel":"DIRETOR","pesoImportancia":0.5},{"papel":"EDITOR","pesoImportancia":0.5}]'
papeis_vfx='"papeisRequeridos":[{"papel":"ESPECIALISTA_VFX","pesoImportancia":1}]'

aguardar_servico

echo "Verificações:"
verificar "GET /health" 200 GET /health
verificar "GET /tipos-projeto" 200 GET /tipos-projeto

verificar "documentário válido" 201 POST /projetos/recomendacao \
  "{${comum},${papeis_diretor_editor},\"tipoProjeto\":\"DOCUMENTARIO\",\"tema\":\"Cultura popular\",\"entrevistados\":[\"Mestre Zé\"]}"

verificar "animação válida" 201 POST /projetos/recomendacao \
  "{${comum},${papeis_vfx},\"tipoProjeto\":\"ANIMACAO\",\"tecnicaAnimacao\":\"3D\",\"softwarePrincipal\":\"Blender\"}"

verificar "publicitário válido" 201 POST /projetos/recomendacao \
  "{${comum},${papeis_diretor_editor},\"tipoProjeto\":\"PUBLICITARIO\",\"marcaAnunciante\":\"Marca X\",\"dataVeiculacao\":\"${VEICULACAO}\"}"

verificar "documentário sem tema é rejeitado" 422 POST /projetos/recomendacao \
  "{${comum},${papeis_diretor_editor},\"tipoProjeto\":\"DOCUMENTARIO\"}"

verificar "requisição sem tipoProjeto é rejeitada" 400 POST /projetos/recomendacao \
  "{${comum},${papeis_diretor_editor}}"

if ((falhas > 0)); then
  echo "${falhas} verificação(ões) falharam." >&2
  exit 1
fi
echo "Todas as verificações passaram."
