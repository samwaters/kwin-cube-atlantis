# Cube Atlantis

Cube Atlantis is a desktop effect for KWin, the window manager of KDE Plasma 6. It shows your virtual desktops as the sides of a cube that you can spin, with an aquarium inside it: fish, dolphins, sharks, a whale, crabs, coral and bubbles, over a sandy floor and under rippling water.

The aquarium is a port of the [atlantis plugin](https://github.com/compiz-reloaded/compiz-plugins-experimental/tree/master/src/atlantis) for Compiz, which put the same tank inside the Compiz desktop cube.

Cube Atlantis is free software under the GNU General Public License; see [COPYING](COPYING).

## Installation

Cube Atlantis needs Plasma 6 and at least three virtual desktops.

1. Download the package for your system from the [latest release](https://github.com/samwaters/kwin-cube-atlantis/releases/latest):

   | System | File |
   | --- | --- |
   | Debian 13 and newer, Ubuntu 26.04 and newer | `kwin-effect-cube-atlantis_<version>_amd64.deb` |
   | Fedora (current release) | `kwin-effect-cube-atlantis-<version>-1.fc<release>.x86_64.rpm` |
   | openSUSE Tumbleweed | `kwin-effect-cube-atlantis-<version>-1.opensuse.x86_64.rpm` |

2. Install it from the folder you downloaded it to. The package manager also installs the Qt modules the effect needs.

   Debian and Ubuntu:

   ```bash
   sudo apt install ./kwin-effect-cube-atlantis_*.deb
   ```

   Fedora:

   ```bash
   sudo dnf install ./kwin-effect-cube-atlantis-*.fc*.rpm
   ```

   openSUSE Tumbleweed:

   ```bash
   sudo zypper install --allow-unsigned-rpm ./kwin-effect-cube-atlantis-*.opensuse.*.rpm
   ```

3. **Restart KWin.** KWin only notices a new or upgraded effect when it starts, so do this after every install and upgrade. Logging out and back in always works. Without logging out, run `kwin_wayland --replace &` on Wayland or `kwin_x11 --replace &` on X11.

4. Open System Settings > Window Management > Desktop Effects and tick **Cube Atlantis**.

## Configuration

Press **Meta+Shift+C** to show the cube, and again to leave it. While it is shown:

- Drag with the mouse to turn the cube, and scroll to move closer or further away.
- Press Left or Right to turn to the next desktop.
- Click a desktop, or press Enter, Return or Space, to switch to it.
- Press Esc to leave without switching.

To change the settings, open System Settings > Window Management > Desktop Effects and click the settings button beside Cube Atlantis. The dialog has five tabs:

| Tab | What it sets |
| --- | --- |
| Cube | The cube itself: how see-through the desktops are while the cube is shown, the gap between them, how far away the camera sits, mouse direction, and what is behind the cube (a plain colour or a skybox image). |
| Aquarium | The tank: whether it is shown at all, how fast everything moves, the water level, colour and opacity, the colour of the sand, and the size of the waves and ripples. |
| Inhabitants | How many of each creature and decoration live in the tank (fish, dolphins, sharks, whales, crabs, coral and bubble streams), and whether the three kinds of chromis swim as one school. |
| Lighting | The angle the light shines from, and how bright the sides facing away from it are. |
| Shortcuts | The keyboard shortcut that shows the cube, with room for an alternate. |

The shortcut is also listed as "Toggle Cube Atlantis" under System Settings > Keyboard > Shortcuts, and the cube can be given a screen edge under System Settings > Screen Edges.

## Building from source

The effect itself is QML and JavaScript, which is only copied into place. The one compiled part is the settings dialog in [kcm/](kcm), a small C++ plugin.

### What you need

CMake, a C++20 compiler, Extra CMake Modules, and the development files of Qt 6.6 or newer (Base and Tools) and of KDE Frameworks 6 (Config, CoreAddons, GlobalAccel, KCMUtils, KIO, WidgetsAddons and XmlGui).

On Debian and Ubuntu, this installs all of them, run from the project folder:

```bash
sudo apt install build-essential
```

```bash
sudo apt build-dep ./
```

On Fedora and openSUSE, install the packages on the `BuildRequires` lines of [packaging/rpm/kwin-effect-cube-atlantis.spec](packaging/rpm/kwin-effect-cube-atlantis.spec).

To run the effect you also need the Qt Quick 3D QML modules, including its Helpers module (`qml6-module-qtquick3d` and `qml6-module-qtquick3d-helpers` on Debian and Ubuntu). The packages below pull these in by themselves.

### Build and install

```bash
cmake -B build -DCMAKE_INSTALL_PREFIX=/usr -DCMAKE_BUILD_TYPE=Release -DKDE_INSTALL_USE_QT_SYS_PATHS=ON
```

```bash
cmake --build build
```

```bash
sudo cmake --install build
```

Then restart KWin, as after installing a package.

### Build a package

Each script builds a package for the system it runs on and leaves it in `dist/`. The version is optional; without it, the script takes the version from the latest `v*` git tag.

Debian and Ubuntu:

```bash
tools/build-deb.sh 0.1.0
```

Fedora and openSUSE:

```bash
tools/build-rpm.sh 0.1.0
```

A package built on one release of a system installs on that release and newer ones, not on older ones.

The workflow in [.github/workflows/packages.yml](.github/workflows/packages.yml) runs the tests on every push and pull request. When a tag such as `v0.1.0` is pushed, it also builds all three packages and publishes them as a release.

### Try a change without building

`tools/package.sh` packs the effect without the settings dialog into `dist/cube-atlantis.zip`, which installs for your user only:

```bash
kpackagetool6 --type=KWin/Effect --install dist/cube-atlantis.zip
```

Use `--upgrade` in place of `--install` when a copy is already there. This copy takes precedence over an installed package, so remove it when you are done.

### Tests

The simulation, the tank geometry and the creature models have tests that run with Node.js:

```bash
node tools/tests/tank_test.js contents/ui/tank.js
```

```bash
node tools/tests/models_test.js contents/ui/models.js
```

```bash
node tools/tests/swing_test.js contents/ui/models.js
```

```bash
node tools/tests/sim_test.js contents/ui
```
