# The settings dialog of the effect. The name of the plugin is what
# "X-KDE-ConfigModule" in metadata.json refers to, and KWin looks for it under
# kwin/effects/configs in Qt's plugin folder.
kcoreaddons_add_plugin(kwin_cubeatlantis_config INSTALL_NAMESPACE "kwin/effects/configs" SOURCES cubeatlantiskcm.cpp)

target_link_libraries(kwin_cubeatlantis_config PRIVATE
    Qt6::DBus
    Qt6::UiTools
    Qt6::Widgets
    KF6::ConfigCore
    KF6::ConfigGui
    KF6::CoreAddons
    KF6::GlobalAccel
    KF6::KCMUtils
    KF6::KIOWidgets
    KF6::WidgetsAddons
    KF6::XmlGui
)
