#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${1:-}"
ENV_FILE="${2:-.env.example}"

if [[ -z "$COMPOSE_FILE" ]]; then
  echo "Usage: $0 <compose-file.yml> [env-file]"
  exit 1
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Compose file $COMPOSE_FILE not found."
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Env file $ENV_FILE not found."
  exit 1
fi

# A unique project name keeps CI cleanup separate from other runs and the
# default Compose project in the same checkout.
if [[ "$(basename "$COMPOSE_FILE")" == docker-compose.api.yml && "$ENV_FILE" == .env.example ]]; then
  # Only the public half of this disposable test issuer is consumed by the API.
  API_JWT_PUBLIC_KEY=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null | openssl pkey -pubout)
  export API_JWT_PUBLIC_KEY API_JWT_ISSUER='https://identity.example.test' API_JWT_AUDIENCE='compose-health'
fi
project_name="ci-health-$$-${RANDOM}-${RANDOM}"
compose=(docker compose --project-name "$project_name" -f "$COMPOSE_FILE" --env-file "$ENV_FILE")

cleanup() {
  local result=$?
  trap - EXIT
  if ! "${compose[@]}" down --volumes; then
    echo "Could not clean up Compose project $project_name." >&2
    if [[ $result -eq 0 ]]; then
      result=1
    fi
  fi
  if [[ $result -eq 0 ]]; then
    echo "Integration health checks succeeded."
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Building services and waiting for readiness in $COMPOSE_FILE"
"${compose[@]}" up --detach --build --wait --wait-timeout 120

# Probe health endpoints (hard-coded based on detected ports in compose file)
probe() {
  local url="$1"
  echo "Probing $url ..."
  for i in {1..24}; do
    if curl -fsS --connect-timeout 2 --max-time 5 "$url" >/dev/null 2>&1; then
      echo "Healthcheck passed: $url"
      return 0
    fi
    sleep 5
  done
  echo "Healthcheck FAILED: $url"
  exit 3
}

if grep -q '3000:3000' "$COMPOSE_FILE"; then
  probe "http://localhost:3000/health"
fi
if grep -q '5005:5005' "$COMPOSE_FILE"; then
  probe "http://localhost:5005/health"
fi
if grep -q '5000:5000' "$COMPOSE_FILE"; then
  probe "http://localhost:5000/api/health"
fi
