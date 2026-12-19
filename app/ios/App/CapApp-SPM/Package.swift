// swift-tools-version: 5.9
import PackageDescription

// Written by app/scripts/vendor_ios.py. Capacitor is built from vendor/capacitor-ios, a copy of the
// @capacitor/ios npm package kept in this repository, so Xcode needs nothing else installed.
let package = Package(
    name: "CapApp-SPM",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "CapApp-SPM",
            targets: ["CapApp-SPM"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "vendor/capacitor-ios")
    ],
    targets: [
        .target(
            name: "CapApp-SPM",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ]
        )
    ]
)
