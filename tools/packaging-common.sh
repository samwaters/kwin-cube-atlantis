# Shared by build-deb.sh and build-rpm.sh, which source it from the project
# folder. Not meant to be run on its own.

package=kwin-effect-cube-atlantis
stage_only=no
version=

# Reads "[--stage-only] [version]" into stage_only and version. Without a
# version argument, the version comes from the latest "v*" git tag.
read_arguments() {
    for argument in "$@"; do
        case "$argument" in
            --stage-only) stage_only=yes ;;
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

# stage_effect <root>: lays the effect out under <root>/usr/share/kwin/effects,
# where KWin looks for effects installed for every user, with the version
# written into its metadata.json. Sets effect_id to the name of its folder.
stage_effect() {
    effect_id=$(python3 - "$1" "$version" <<'EOF'
import json
import sys
import xml.dom.minidom
from pathlib import Path

root, version = Path(sys.argv[1]), sys.argv[2]

# The files KWin parses: a mistake in one of them breaks the effect or its
# settings dialog without any message.
for name in ("contents/config/main.xml", "contents/ui/config.ui"):
    xml.dom.minidom.parse(name)

metadata = json.loads(Path("metadata.json").read_text())
metadata["KPlugin"]["Version"] = version
effect = root / "usr/share/kwin/effects" / metadata["KPlugin"]["Id"]
effect.mkdir(parents=True)
(effect / "metadata.json").write_text(json.dumps(metadata, indent=4, ensure_ascii=False) + "\n")

print(metadata["KPlugin"]["Id"])
EOF
    )
    cp -R contents "$1/usr/share/kwin/effects/$effect_id/"
}

# finish_stage <root>: drops the files macOS scatters about and makes
# everything readable by all users.
finish_stage() {
    find "$1" \( -name .DS_Store -o -name '._*' \) -delete
    chmod -R u=rwX,go=rX "$1"
}
