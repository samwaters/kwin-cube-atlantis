#!/bin/sh
# Builds dist/kwin-effect-cube-atlantis_<version>_<architecture>.deb on a Debian
# or Ubuntu system: compiles the settings dialog and packs it with the effect.
#
#   tools/build-deb.sh [--deps] [version]
#
# The version comes from the argument (a leading "v" is dropped), or else from
# the latest "v*" git tag.
#
# --deps first installs what the build needs with apt-get, so it must then run
# as root. It is meant for a throwaway container; on your own system, run
# "sudo apt build-dep ./" once instead.
#
# A package built on one release installs on that release and newer ones (and on
# Ubuntu releases newer than it), not on older ones.
set -eu

cd "$(dirname "$0")/.."
. tools/packaging-common.sh
read_arguments "$@"

if [ "$install_deps" = yes ]; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get -qq update
    apt-get -y -qq install --no-install-recommends build-essential
    apt-get -y -qq build-dep ./
fi

if ! command -v dpkg-buildpackage > /dev/null; then
    echo "dpkg-buildpackage not found: this needs a Debian or Ubuntu system (or container)" >&2
    exit 1
fi

# The changelog is where the Debian tools read the version from.
maintainer=$(sed -n 's/^Maintainer: //p' debian/control)
cat > debian/changelog <<EOF
$package ($version) unstable; urgency=medium

  * Version $version.

 -- $maintainer  $(date -R)
EOF

# No separate package of debugging symbols, and no signing.
DEB_BUILD_OPTIONS=noautodbgsym dpkg-buildpackage --build=binary --no-sign

# dpkg-buildpackage leaves its results beside the project folder.
mkdir -p dist
rm -f dist/${package}_*.deb
mv ../${package}_${version}_*.deb dist/
rm -f ../${package}_${version}_*.buildinfo ../${package}_${version}_*.changes

for deb in dist/${package}_${version}_*.deb; do
    dpkg-deb --info "$deb"
    dpkg-deb --contents "$deb"
done
