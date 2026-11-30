#!/bin/sh
# Checks that the package in dist/ could be installed on each of the given
# systems, named as Docker images. Nothing is installed: the system's package
# manager only works out whether it could install the package together with
# everything it depends on.
#
#   tools/check-install.sh debian:stable ubuntu:latest
#   tools/check-install.sh fedora:latest
set -eu

cd "$(dirname "$0")/.."

for image in "$@"; do
    echo "=== $image"
    case "$image" in
        debian:* | ubuntu:*)
            docker run --rm -v "$PWD/dist:/dist:ro" "$image" \
                sh -c 'apt-get -qq update && apt-get install --simulate /dist/*.deb'
            ;;
        fedora:*)
            # dnf has no dry run. Declining the transaction it proposes ends in
            # "Operation aborted", which it only reaches once everything resolved.
            log=$(docker run --rm -v "$PWD/dist:/dist:ro" "$image" \
                sh -c 'dnf install --assumeno /dist/*.rpm' 2>&1) || true
            printf '%s\n' "$log"
            printf '%s\n' "$log" | grep -q 'Operation aborted'
            ;;
        opensuse/*)
            docker run --rm -v "$PWD/dist:/dist:ro" "$image" \
                sh -c 'zypper --non-interactive install --dry-run --allow-unsigned-rpm /dist/*.rpm'
            ;;
        *)
            echo "do not know how to check $image" >&2
            exit 2
            ;;
    esac
done
