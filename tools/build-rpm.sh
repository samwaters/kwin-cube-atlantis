#!/bin/sh
# Builds dist/kwin-effect-cube-atlantis-<version>-1.noarch.rpm, which installs
# the effect for every user under /usr/share/kwin/effects. The one package is
# for both Fedora and openSUSE.
#
#   tools/build-rpm.sh [--stage-only] [version]
#
# The version comes from the argument (a leading "v" is dropped), or else from
# the latest "v*" git tag.
#
# --stage-only lays the files out under dist/rpm/ without calling rpmbuild, for
# machines that do not have it.
set -eu

cd "$(dirname "$0")/.."
. tools/packaging-common.sh
read_arguments "$@"

umask 022
work=dist/rpm
stage=$work/stage
rm -rf "$work"
mkdir -p "$stage/usr/share/licenses/$package"

stage_effect "$stage"
cp COPYING packaging/debian/copyright "$stage/usr/share/licenses/$package/"
finish_stage "$stage"

if [ "$stage_only" = yes ]; then
    echo "staged in $stage (version $version, effect $effect_id)"
    exit 0
fi

if ! command -v rpmbuild > /dev/null; then
    echo "rpmbuild not found; use --stage-only to lay the files out without it" >&2
    exit 1
fi

rpm=dist/${package}-${version}-1.noarch.rpm
rm -f "$rpm"
mkdir -p "$work/build/BUILD" "$work/build/BUILDROOT"
rpmbuild -bb \
    --define "_topdir $PWD/$work/build" \
    --define "_rpmdir $PWD/dist" \
    --define "_build_name_fmt %%{NAME}-%%{VERSION}-%%{RELEASE}.%%{ARCH}.rpm" \
    --define "pkg_version $version" \
    --define "effect_id $effect_id" \
    --define "staged $PWD/$stage" \
    packaging/rpm/$package.spec

rpm --query --package --info --requires --list "$rpm"
