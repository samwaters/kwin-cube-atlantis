# Builds the settings dialog (kcm/) and installs it with the effect.
#
#   cmake -B build -DCMAKE_INSTALL_PREFIX=/usr -DCMAKE_BUILD_TYPE=Release
#   cmake --build build
#   sudo cmake --install build
#
# The effect itself (metadata.json and contents/) is not compiled, only copied.

cmake_minimum_required(VERSION 3.19)
project(cube-atlantis LANGUAGES CXX)

set(CUBE_ATLANTIS_VERSION "0.0.0" CACHE STRING "The version written into the installed metadata.json")

set(QT_MIN_VERSION "6.6.0")
set(KF6_MIN_VERSION "6.0.0")

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(ECM ${KF6_MIN_VERSION} REQUIRED NO_MODULE)
set(CMAKE_MODULE_PATH ${ECM_MODULE_PATH})

include(KDEInstallDirs6)
include(KDECMakeSettings)

find_package(Qt6 ${QT_MIN_VERSION} REQUIRED COMPONENTS DBus UiTools Widgets)
find_package(KF6 ${KF6_MIN_VERSION} REQUIRED COMPONENTS
    Config
    CoreAddons
    GlobalAccel
    KCMUtils
    KIO
    WidgetsAddons
    XmlGui
)

add_subdirectory(kcm)

# The effect, where KWin looks for effects installed for every user. The folder
# is named after "Id" in metadata.json, as is effectId() in the settings dialog.
set(EFFECT_DIR "${KDE_INSTALL_DATADIR}/kwin/effects/cubeatlantis")

file(READ metadata.json METADATA)
string(JSON METADATA SET "${METADATA}" KPlugin Version "\"${CUBE_ATLANTIS_VERSION}\"")
file(WRITE "${CMAKE_CURRENT_BINARY_DIR}/metadata.json" "${METADATA}\n")

install(FILES "${CMAKE_CURRENT_BINARY_DIR}/metadata.json" DESTINATION "${EFFECT_DIR}")
install(DIRECTORY contents DESTINATION "${EFFECT_DIR}" PATTERN ".DS_Store" EXCLUDE)
