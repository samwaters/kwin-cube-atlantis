#!/bin/sh
# Builds dist/kwin-effect-cube-atlantis_<version>_all.deb, which installs the
# effect for every user under /usr/share/kwin/effects.
#
#   tools/build-deb.sh [--stage-only] [version]
#
# The version comes from the argument (a leading "v" is dropped), or else from
# the latest "v*" git tag. The maintainer comes from DEB_MAINTAINER
# ("Name <email>"), or else from the git user.
#
# --stage-only lays the files out under dist/deb/ without calling dpkg-deb, for
# machines that do not have it.
set -eu

cd "$(dirname "$0")/.."
. tools/packaging-common.sh
read_arguments "$@"

maintainer=${DEB_MAINTAINER:-}
if [ -z "$maintainer" ]; then
    name=$(git config user.name 2>/dev/null || true)
    email=$(git config user.email 2>/dev/null || true)
    if [ -z "$name" ] || [ -z "$email" ]; then
        echo 'set DEB_MAINTAINER="Name <email>"' >&2
        exit 2
    fi
    maintainer="$name <$email>"
fi

umask 022
stage=dist/deb/${package}_${version}_all
rm -rf "$stage"
mkdir -p "$stage/DEBIAN" "$stage/usr/share/doc/$package"

stage_effect "$stage"
cp packaging/debian/copyright "$stage/usr/share/doc/$package/copyright"
finish_stage "$stage"

installed=$(du -sk "$stage/usr" | cut -f1)
python3 - "$stage/DEBIAN/control" "$version" "$maintainer" "$installed" <<'EOF'
import sys
from pathlib import Path

target, version, maintainer, installed = sys.argv[1:]
control = Path("packaging/debian/control.in").read_text()
for name, value in (("VERSION", version), ("MAINTAINER", maintainer), ("INSTALLED_SIZE", installed)):
    control = control.replace("@%s@" % name, value)
Path(target).write_text(control)
EOF

if [ "$stage_only" = yes ]; then
    echo "staged in $stage"
    cat "$stage/DEBIAN/control"
    exit 0
fi

if ! command -v dpkg-deb > /dev/null; then
    echo "dpkg-deb not found; use --stage-only to lay the files out without it" >&2
    exit 1
fi

deb=dist/${package}_${version}_all.deb
rm -f "$deb"
# xz rather than the zstd that Ubuntu's dpkg-deb defaults to, so any dpkg can unpack it.
dpkg-deb --root-owner-group -Zxz --build "$stage" "$deb"
dpkg-deb --info "$deb"
dpkg-deb --contents "$deb"
