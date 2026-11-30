#!/bin/sh
# Builds dist/kwin-effect-cube-atlantis-<version>-1.<system>.<architecture>.rpm
# on a Fedora or openSUSE system: compiles the settings dialog and packs it with
# the effect. Each of the two needs its own package, built on it.
#
#   tools/build-rpm.sh [--deps] [version]
#
# The version comes from the argument (a leading "v" is dropped), or else from
# the latest "v*" git tag.
#
# --deps first installs what the build needs with dnf or zypper, so it must then
# run as root. It is meant for a throwaway container.
set -eu

cd "$(dirname "$0")/.."
. tools/packaging-common.sh
read_arguments "$@"

spec=packaging/rpm/$package.spec

if [ "$install_deps" = yes ]; then
    if command -v dnf > /dev/null; then
        install="dnf -y --setopt=install_weak_deps=False install"
    else
        install="zypper --non-interactive install --no-recommends"
    fi
    $install rpm-build findutils
    # The BuildRequires lines of the spec, as this system reads them.
    rpmspec --query --buildrequires --define "pkg_version $version" "$spec" | tr '\n' '\0' | xargs -0 $install
fi

if ! command -v rpmbuild > /dev/null; then
    echo "rpmbuild not found: this needs a Fedora or openSUSE system (or container)" >&2
    exit 1
fi

work=$PWD/dist/rpm
rm -rf "$work"
mkdir -p "$work"
rm -f dist/${package}-*.rpm

rpmbuild -bb --build-in-place \
    --define "_topdir $work" \
    --define "_rpmdir $PWD/dist" \
    --define "_build_name_fmt %%{NAME}-%%{VERSION}-%%{RELEASE}.%%{ARCH}.rpm" \
    --define "pkg_version $version" \
    "$spec"

for rpm in dist/${package}-${version}-*.rpm; do
    rpm --query --package --info --requires --list "$rpm"
done
