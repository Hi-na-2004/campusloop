#!/usr/bin/env bash
# Fires 20 rapid login requests and prints the HTTP status of each.
# Expected: five 401 (wrong password, but allowed through), then 429 once loginLimiter trips.
# Usage: ./rate-limit-test.sh [base-url] [email]
BASE_URL="${1:-http://localhost}"
EMAIL="${2:-ratelimit-test@example.edu}"

echo "POST $BASE_URL/api/auth/login x20 as $EMAIL"
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}")
  printf "request %2d -> %s\n" "$i" "$code"
done

echo
echo "Headers of the last response:"
curl -s -i -X POST "$BASE_URL/api/auth/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}" | grep -iE "^HTTP|ratelimit|retry-after|x-instance"
