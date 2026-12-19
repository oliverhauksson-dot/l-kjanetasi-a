# CapApp-SPM

The Swift package the Xcode project builds Capacitor from.

- `Package.swift` is written by `app/scripts/vendor_ios.py`.
- `vendor/capacitor-ios` is a copy of the npm package `@capacitor/ios` (see `VENDORED.md` in it).
  It is kept in this repository so that opening the project in Xcode and pressing Run needs
  nothing else installed. Do not edit it here.
