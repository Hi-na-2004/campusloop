#!/usr/bin/env bash
# Prints Redis keyspace hits/misses and the hit ratio.
# Usage: ./cache-stats.sh [base-url]
BASE_URL="${1:-http://localhost}"
json=$(curl -s "$BASE_URL/api/health/cache-stats") || { echo "request failed"; exit 1; }
echo "$json"

hits=$(echo "$json" | sed -n 's/.*"keyspaceHits":\([0-9]*\).*/\1/p')
misses=$(echo "$json" | sed -n 's/.*"keyspaceMisses":\([0-9]*\).*/\1/p')
if [ -z "$hits" ] || [ -z "$misses" ]; then echo "could not parse response"; exit 1; fi

total=$((hits + misses))
if [ "$total" -eq 0 ]; then echo "no keyspace lookups yet"; exit 0; fi
ratio=$(awk -v h="$hits" -v t="$total" 'BEGIN { printf "%.2f", h * 100 / t }')
echo "hits=$hits misses=$misses hit ratio=${ratio}%"
