# Built by tools/build-rpm.sh from the project folder as it is, without a source
# archive (rpmbuild --build-in-place). It passes:
#   pkg_version  the version of the package
#
# The same file serves Fedora and openSUSE, which name their packages
# differently; each builds its own package from it.

# Without a source archive there is nothing to make a debugsource package from.
%global debug_package %{nil}

Name:           kwin-effect-cube-atlantis
Version:        %{pkg_version}
%if 0%{?suse_version}
Release:        1.opensuse
%else
Release:        1%{?dist}
%endif
Summary:        KWin desktop cube with an aquarium inside
License:        GPL-2.0-only OR GPL-3.0-only

BuildRequires:  cmake
BuildRequires:  gcc-c++
BuildRequires:  make
%if 0%{?suse_version}
BuildRequires:  kf6-extra-cmake-modules
%else
BuildRequires:  extra-cmake-modules
%endif
BuildRequires:  cmake(KF6Config)
BuildRequires:  cmake(KF6CoreAddons)
BuildRequires:  cmake(KF6GlobalAccel)
BuildRequires:  cmake(KF6KCMUtils)
BuildRequires:  cmake(KF6KIO)
BuildRequires:  cmake(KF6WidgetsAddons)
BuildRequires:  cmake(KF6XmlGui)
BuildRequires:  cmake(Qt6DBus)
BuildRequires:  cmake(Qt6UiTools)
BuildRequires:  cmake(Qt6Widgets)

# The libraries the settings dialog links to are found by rpm itself. These are
# the QML modules the effect imports, which it cannot see.
%if 0%{?suse_version}
Requires:       (kwin6 or kwin6-x11)
Requires:       kf6-kirigami-imports
Requires:       qt6-declarative-imports
Requires:       qt6-quick3d-imports
%else
Requires:       (kwin or kwin-x11)
Requires:       kf6-kirigami
Requires:       qt6-qtdeclarative
Requires:       qt6-qtquick3d
%endif

%description
Shows the virtual desktops as the sides of a cube, like the desktop cube
effect of KWin, with a fish tank inside it: fish, sharks, dolphins, a whale,
crabs, coral, bubbles, sand and water. The tank is a port of the "atlantis"
plugin of Compiz.

Restart KWin (or log out and in again) after installing or upgrading, then
enable "Cube Atlantis" under System Settings > Window Management > Desktop
Effects.

%build
%cmake -DCUBE_ATLANTIS_VERSION=%{version} -DKDE_INSTALL_USE_QT_SYS_PATHS=ON
%cmake_build

%install
%cmake_install

%files
%license COPYING debian/copyright
%{_datadir}/kwin/effects/cubeatlantis
%{_libdir}/qt6/plugins/kwin/effects/configs/kwin_cubeatlantis_config.so
