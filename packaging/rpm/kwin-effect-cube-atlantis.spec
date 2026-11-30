# Built by tools/build-rpm.sh, which lays the files out first and passes:
#   pkg_version  the version of the package
#   effect_id    the name of the effect's folder
#   staged       the folder holding the laid-out usr/ tree
#
# One package serves Fedora and openSUSE alike, so nothing here may depend on
# the system it is built on.

%global debug_package %{nil}
%global __os_install_post %{nil}
# xz, which every rpm can unpack whatever the building system defaults to.
%global _binary_payload w6.xzdio

Name:           kwin-effect-cube-atlantis
Version:        %{pkg_version}
Release:        1
Summary:        KWin desktop cube with an aquarium inside
License:        (GPL-2.0-only OR GPL-3.0-only) AND GPL-2.0-or-later
BuildArch:      noarch
AutoReqProv:    no

# Each line names the Fedora package first and the openSUSE one after it.
# Kirigami and Qt Quick itself are not listed: KWin needs them for its own
# effects, and their packages share names across the two with different contents.
Requires:       (kwin or kwin-x11 or kwin6 or kwin6-x11)
Requires:       (qt6-qtquick3d or qt6-quick3d-imports)

%description
Shows the virtual desktops as the sides of a cube, like the desktop cube
effect of KWin, with a fish tank inside it: fish, sharks, dolphins, a whale,
crabs, coral, bubbles, sand and water. The tank is a port of the "atlantis"
plugin of Compiz.

Restart KWin (or log out and in again) after installing or upgrading, then
enable "Cube Atlantis" under System Settings > Window Management > Desktop
Effects.

%install
mkdir -p "%{buildroot}"
cp -R "%{staged}/usr" "%{buildroot}/"

%files
%license /usr/share/licenses/%{name}
/usr/share/kwin/effects/%{effect_id}
