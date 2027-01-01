#!/usr/bin/env bash
set -euo pipefail

: "${API_ORIGIN:?Set the API origin}" "${BACKUP_DIR:?Set the checked dump directory}"
namespace=${SERAPH_NAMESPACE:-}
case "$namespace" in
  ""|seraph-staging|seraph-prod) ;;
  *) echo "Invalid namespace" >&2; exit 2 ;;
esac
if [[ ! $API_ORIGIN =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?$ && ! $API_ORIGIN =~ ^http://127\.0\.0\.1:[0-9]+$ ]]; then
  echo "Use an HTTPS origin or a loopback HTTP port" >&2
  exit 2
fi

result=0
alert() {
  printf '%s %s\n' "$1" "$2" >&2
  if [[ $1 == CRITICAL ]]; then result=2; elif [[ $result == 0 ]]; then result=1; fi
}

for path in live health; do
  if ! curl -qfsS --max-time 4 "$API_ORIGIN/$path" | jq -e '.ok == true' >/dev/null; then
    alert CRITICAL "API /$path"
  fi
done

disk() {
  local percent
  if ! percent=$("$@" | awk 'NR == 2 { sub(/%$/, "", $5); print $5 }') || [[ ! $percent =~ ^[0-9]+$ ]]; then
    alert CRITICAL "Disk check unavailable"
  elif (( percent >= 90 )); then
    alert CRITICAL "Disk used $percent%"
  elif (( percent >= 80 )); then
    alert WARN "Disk used $percent%"
  fi
}
disk df -Pk "$BACKUP_DIR"

latest=0
for dump in "$BACKUP_DIR"/seraph-*.dump; do
  [[ -f $dump && -s $dump ]] || continue
  modified=$(date -r "$dump" +%s 2>/dev/null || stat -c %Y "$dump")
  if (( modified > latest )); then latest=$modified; fi
done
now=$(date +%s)
if (( latest == 0 || latest > now || now - latest > 86400 )); then
  alert CRITICAL "No recent nonempty DB dump"
fi

if [[ $API_ORIGIN == https://* ]]; then
  endpoint=${API_ORIGIN#https://}
  host=${endpoint%%:*}
  if [[ $endpoint == "$host" ]]; then endpoint="$host:443"; fi
  if ! timeout 5 openssl s_client -connect "$endpoint" -servername "$host" -showcerts </dev/null 2>/dev/null |
    openssl x509 -noout -checkend 2592000 >/dev/null; then
    alert WARN "TLS certificate expires within 30 days or could not be checked"
  fi
fi

if [[ -n $namespace ]]; then
  kube=(kubectl -n "$namespace" --request-timeout=5s)
  for app in seraph-api seraph-postgres; do
    if ! states=$("${kube[@]}" get pods -l "app=$app" -o json | jq -er '
      if (.items | length) == 0 then error("No pods") else
      .items[] | .metadata.name as $pod | (.status.containerStatuses // []) as $containers |
      if any($containers[]; .lastState.terminated.reason == "OOMKilled") then "CRITICAL \($pod) OOMKilled"
      elif ($containers | length) == 0 or any($containers[]; .ready != true) then "CRITICAL \($pod) not ready"
      elif any($containers[]; .restartCount > 0) then "WARN \($pod) restarted"
      else "OK \($pod)" end end'); then
      alert CRITICAL "Pod check unavailable for $app"
      continue
    fi
    while read -r level message; do
      if [[ $level != OK ]]; then alert "$level" "$message"; fi
    done <<< "$states"
  done
  disk "${kube[@]}" exec seraph-postgres-0 -- df -Pk /var/lib/postgresql/data
fi

if (( result == 0 )); then echo "OK"; fi
exit "$result"
