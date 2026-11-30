# Shared by build-deb.sh and build-rpm.sh, which source it from the project
# folder. Not meant to be run on its own.

package=kwin-effect-cube-atlantis
install_deps=no
version=

# Reads "[--deps] [version]" into install_deps and version. Without a version
# argument, the version comes from the latest "v*" git tag.
read_arguments() {
    for argument in "$@"; do
        case "$argument" in
            --deps) install_deps=yes ;;
            -*) echo "unknown option: $argument" >&2; exit 2 ;;
            *) version=$argument ;;
        esac
    done

    if [ -z "$version" ]; then
        if described=$(git describe --tags --match 'v[0-9]*' 2>/dev/null); then
            # v1.2.0 stays 1.2.0; v1.2.0-3-gabc1234 (3 commits later) becomes 1.2.0+3.gabc1234
            version=$(printf '%s' "$described" | sed -e 's/-\([0-9][0-9]*\)-g\([0-9a-f]*\)$/+\1.g\2/')
        elif commit=$(git rev-parse --short HEAD 2>/dev/null); then
            version=0.0.0+git.$commit
        else
            version=0.0.0
        fi
    fi
    version=${version#v}

    # These characters are the ones both dpkg and rpm accept in a version.
    if ! printf '%s' "$version" | grep -Eq '^[0-9][A-Za-z0-9.+~]*$'; then
        echo "not a usable package version: $version (use digits, letters, '.', '+' and '~')" >&2
        exit 2
    fi
}
