#!/usr/bin/env python3
"""Refreshes the copy of Capacitor's iPhone code that the Xcode project builds.

Capacitor (the shell the app's web pages run in) comes as the npm package @capacitor/ios. Xcode can't
fetch npm packages, so a copy of that package lives in this repository, at
app/ios/App/CapApp-SPM/vendor/capacitor-ios. With it, opening the project in Xcode and pressing Run
is all it takes: no Node, no npm, no Terminal.

Only needed after changing the Capacitor version in app/package.json:

    cd app && npm install && python3 scripts/vendor_ios.py

It also writes the app's settings (app/capacitor.config.json) into the Xcode project.
"""
import json
import os
import shutil
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(APP, "node_modules", "@capacitor", "ios")
SPM = os.path.join(APP, "ios", "App", "CapApp-SPM")
VENDOR = os.path.join(SPM, "vendor", "capacitor-ios")
KEEP = ["Package.swift", "Sources", "LICENSE"]  # All Xcode needs, and the licence the code comes with.


def main():
    if not os.path.isfile(os.path.join(SOURCE, "Package.swift")):
        print("error: app/node_modules/@capacitor/ios is not there. Run `npm install` in app/ first.")
        return 1
    with open(os.path.join(SOURCE, "package.json"), encoding="utf-8") as f:
        version = json.load(f)["version"]
    if os.path.isdir(VENDOR):
        shutil.rmtree(VENDOR)
    os.makedirs(VENDOR)
    for name in KEEP:
        src, dst = os.path.join(SOURCE, name), os.path.join(VENDOR, name)
        if os.path.isdir(src):
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".DS_Store"))
        else:
            shutil.copyfile(src, dst)
    with open(os.path.join(VENDOR, "VENDORED.md"), "w", encoding="utf-8") as f:
        f.write("# Capacitor for iOS, version %s\n\n"
                "A copy of the npm package `@capacitor/ios` %s (MIT licence, see LICENSE), from\n"
                "https://github.com/ionic-team/capacitor. Do not edit it here.\n"
                "`app/scripts/vendor_ios.py` makes this copy again from `app/node_modules`.\n" % (version, version))

    # The package Xcode opens. The Capacitor tools write the same file, but pointing into node_modules.
    with open(os.path.join(SPM, "Package.swift"), "w", encoding="utf-8") as f:
        f.write("""// swift-tools-version: 5.9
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
""")
    stale = os.path.join(SPM, "symlinks")  # Where the Capacitor tools point into node_modules.
    if os.path.lexists(stale):
        shutil.rmtree(stale)

    # The app's settings, as the app reads them when it starts.
    with open(os.path.join(APP, "capacitor.config.json"), encoding="utf-8") as f:
        config = json.load(f)
    config["packageClassList"] = []  # The native plugins the app loads. None yet.
    with open(os.path.join(APP, "ios", "App", "App", "capacitor.config.json"), "w", encoding="utf-8") as f:
        json.dump(config, f, indent="\t")
        f.write("\n")
    print("Capacitor for iOS %s is in %s" % (version, os.path.relpath(VENDOR, APP)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
