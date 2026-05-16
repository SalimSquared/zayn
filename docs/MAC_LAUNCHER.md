# Zayn macOS Launcher Guide

This document explains how to use the temporary local developer launcher for Zayn. 

*Note: This is a temporary solution until the final production packaging (a proper `Zayn.app` with a bundled backend sidecar) is built. Do not use this method to distribute the app.*

## Using the Launcher

You can launch Zayn in Tauri dev mode (which automatically starts the Python backend) by using the `open-zayn.command` script provided in the `scripts/` folder.

### Option 1: Double-Click
You can run the launcher natively like a macOS app:
1. Navigate to the `scripts/` folder in Finder.
2. Double-click `open-zayn.command`.
3. A terminal window will open to display the logs, and the Zayn application window will follow.

### Option 2: Run via Terminal
If you prefer running it from the command line:
```bash
./scripts/open-zayn.command
```
*(You must run this from the root of the repository.)*

## Fixing macOS Permission Issues
If macOS prevents the script from executing because it isn't marked as executable, run the following command in your terminal from the repo root to fix it:
```bash
chmod +x scripts/open-zayn.command
```

## Creating a Dock Icon (Automator)
To make Zayn feel like a real application right now, you can create a wrapper using macOS Automator and place it in your Dock.

1. Open the **Automator** application on your Mac.
2. Choose **New Document** and select **Application**.
3. In the search bar at the top left, type `Run Shell Script` and double-click the action to add it to the workflow.
4. Replace the contents of the text box with the path to the script. For example:
   ```bash
   /Users/salim/kalam-reader/scripts/open-zayn.command
   ```
   *(Be sure to replace the path above with the actual absolute path to your repo if it's different.)*
5. Save the document (File > Save) as `Zayn Launcher.app`.
6. Move `Zayn Launcher.app` to your `/Applications` folder.
7. Drag the app from `/Applications` into your Dock for easy access!

*(Optional: You can paste the Zayn logo onto the app icon in Finder > Get Info to complete the illusion).*