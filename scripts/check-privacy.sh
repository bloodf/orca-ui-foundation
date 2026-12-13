#!/bin/sh
# Keep matched text out of CI logs.
set -eu

cd "$(git rev-parse --show-toplevel)"

pattern='(^|[^0-9.])10[.]25[.]([0-9]{1,3}[.][0-9]{1,3}([^0-9.]|$)|[^0-9]|$)|/[U]sers/[[:alnum:]_.-]+|/[h]ome/[[:alnum:]_][[:alnum:]_.-]*/|(^|[^[:alnum:]])[c]ortexos([^[:alnum:]]|$)|[[:alnum:]_.%+-]*([h]eitor|[m]orsch|[i]ngrid)[[:alnum:]_.%+-]*@[[:alnum:].-]+[.][[:alpha:]]{2,}'
# Any other private network address (use the RFC 5737 examples, 192.0.2.x, 198.51.100.x, 203.0.113.x) and .local names.
pattern="$pattern"'|(^|[^0-9.])(19[2][.]168|17[2][.](1[6-9]|2[0-9]|3[01]))[.][0-9]{1,3}[.][0-9]{1,3}([^0-9]|$)|[[:alnum:]-]+[.][l]ocal([^[:alnum:]_(]|$)'
status=0
git grep -IqEi -e "$pattern" -- . || status=$?
case "$status" in
  0) echo 'Privacy check failed. Replace owner-specific details with placeholders.' >&2; exit 1 ;;
  1) exit 0 ;;
  *) exit "$status" ;;
esac
