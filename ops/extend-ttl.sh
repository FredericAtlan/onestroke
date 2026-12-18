#!/usr/bin/env bash
# Extends the lifetime of the contracts of deployments/testnet.json: instances, code and
# persistent entries. Harmless to the state: any funded account can do it, and it pays the
# rent.
#
# Usage: SOURCE=<stellar identity> ops/extend-ttl.sh [transaction hash ...]
#   DRY_RUN=1  prints the extensions without sending them (still reads the chain)
#   LEDGERS    target lifetime in ledgers (default: 2073600, about 120 days)
#
# The keys of orders, escrows and locks cannot be enumerated on the chain: they are collected
# from the hashes of the transactions listed in `proofs`, plus those given as arguments
# (orders created since, by the application for instance).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOYMENT="${DEPLOYMENT:-$ROOT/deployments/testnet.json}"
NETWORK="${NETWORK:-testnet}"
HORIZON="${HORIZON:-https://horizon-testnet.stellar.org}"
LEDGERS="${LEDGERS:-2073600}"
STEP=518400 # about 30 days: code rent is paid in slices
DRY_RUN="${DRY_RUN:-}"
SOURCE="${SOURCE:-}"
[ -n "$SOURCE" ] || [ -n "$DRY_RUN" ] || { echo "SOURCE is missing: name of a 'stellar keys' identity." >&2; exit 2; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILED=0

field() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$DEPLOYMENT" "$1"; }
CORE="$(field core)"
COMMERCE="$(field commerce)"
TOKEN="$(field token)"

# extend <label> <lifetime> <options of `stellar contract extend`...>
extend() {
  local label="$1" ledgers="$2"
  shift 2
  if [ -n "$DRY_RUN" ]; then
    echo "  [dry run] $label -> $ledgers"
  elif stellar contract extend --network "$NETWORK" --source-account "$SOURCE" \
    --ledgers-to-extend "$ledgers" "$@" >/dev/null 2>"$TMP/err"; then
    echo "  ok     $label -> $ledgers"
  else
    echo "  FAILED $label: $(tail -n 1 "$TMP/err")" >&2
    FAILED=$((FAILED + 1))
    return 1
  fi
}

# Climbs in steps up to LEDGERS. A refused step does not prevent trying the next one.
climb() {
  local label="$1" at=$STEP
  shift
  while [ "$at" -lt "$LEDGERS" ]; do
    extend "$label" "$at" "$@" || true
    at=$((at + STEP))
  done
  extend "$label" "$LEDGERS" "$@" || true
}

echo "Instances and code"
for name in core commerce; do
  id="$CORE"
  [ "$name" = commerce ] && id="$COMMERCE"
  climb "instance $name" --id "$id"
  if stellar contract fetch --network "$NETWORK" --id "$id" --out-file "$TMP/$name.wasm" 2>"$TMP/err"; then
    climb "code $name" --wasm "$TMP/$name.wasm"
  else
    echo "  FAILED code $name: $(tail -n 1 "$TMP/err")" >&2
    FAILED=$((FAILED + 1))
  fi
done
extend "token instance" "$LEDGERS" --id "$TOKEN" || true

echo "Collecting keys"
# One line per key: <contract> <ScVal key as JSON>
: >"$TMP/keys"
# Fixed core keys; some do not always exist.
for k in Members Debts Lines Round Last NextId LastEnd Fund Recoveries; do
  printf '%s {"vec":[{"symbol":"%s"}]}\n' "$CORE" "$k" >>"$TMP/keys"
done

hashes="$(python3 -c 'import json,sys
for p in json.load(open(sys.argv[1])).get("proofs", []):
    if p.get("tx"): print(p["tx"])' "$DEPLOYMENT")"
for hash in $hashes "$@"; do
  if ! curl -fsS --retry 3 "$HORIZON/transactions/$hash" -o "$TMP/tx.json"; then
    echo "  transaction not found: $hash" >&2
    FAILED=$((FAILED + 1))
    continue
  fi
  python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["envelope_xdr"])' "$TMP/tx.json" |
    stellar xdr decode --type TransactionEnvelope --input single-base64 --output json >"$TMP/envelope.json"
  python3 - "$TMP/envelope.json" "$CORE" "$COMMERCE" "$TOKEN" >>"$TMP/keys" <<'PY'
import json, sys

wanted = set(sys.argv[2:])

def walk(node):
    if isinstance(node, dict):
        data = node.get("contract_data")
        if (isinstance(data, dict) and data.get("contract") in wanted
                and data.get("durability") == "persistent"
                and data.get("key") != "ledger_key_contract_instance"):
            print(data["contract"], json.dumps(data["key"], separators=(",", ":")))
        for child in node.values():
            walk(child)
    elif isinstance(node, list):
        for child in node:
            walk(child)

walk(json.load(open(sys.argv[1])))
PY
done

sort -u "$TMP/keys" >"$TMP/unique"
echo "Persistent entries"
while read -r id key; do
  xdr="$(printf '%s' "$key" | stellar xdr encode --type ScVal --input json)"
  # Missing: never created, deleted since, or archived.
  if ! stellar contract read --network "$NETWORK" --id "$id" --key-xdr "$xdr" \
    --durability persistent >/dev/null 2>&1 </dev/null; then
    echo "  missing $key"
    continue
  fi
  extend "${id:0:5} $key" "$LEDGERS" --id "$id" --key-xdr "$xdr" --durability persistent </dev/null || true
done <"$TMP/unique"

if [ "$FAILED" -gt 0 ]; then
  echo "$FAILED failure(s). An archived entry is restored with 'stellar contract restore'." >&2
  exit 1
fi
