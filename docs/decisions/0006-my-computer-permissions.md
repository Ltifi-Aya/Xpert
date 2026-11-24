# ADR 0006 — Mon ordinateur: bounded, user-approved Windows actions

- **Date:** November 24, 2026
- **Status:** accepted

## Context

The “Mon ordinateur” space must provide useful Windows guidance without turning
Xpert into a general-purpose system administration tool. The renderer is not a trusted boundary: it must not choose commands,
arguments, paths, or system targets. The feature must also remain useful
without administrator rights and must never delete user files.

## Decision

All system access is implemented in the Electron main process. The preload
exposes only narrow operations; clipboard actions accept only fixed enum IDs
which the main process validates. Windows commands are fixed PowerShell
scripts invoked without a shell, with a ten-second timeout. No
renderer-provided text is interpolated into a command or passed as a command
argument. PowerShell failures, timeouts, unsupported platforms, and invalid
output are reported as clear French errors; no administrator privileges are
requested.

| Capability          | What Xpert may do                                                                                           | How and under what consent                                                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accented letters    | Write one selected character to the system clipboard                                                        | Main-process clipboard API; the user pastes it themselves                                                                                                                                             |
| Keyboard layouts    | Read the current Windows user's language list and input-method identifiers                                  | Fixed `Get-WinUserLanguageList` query; no system-wide inventory or changes                                                                                                                            |
| Add French keyboard | Add the standard French (France) input method to the current user's language list, preserving other entries | Only if missing, and only after a native confirmation dialog in the main process. The user can reverse this in Windows Settings → Time & language → Language & region by removing the French keyboard |
| Disk space          | Read drive letters, capacity, and available bytes for local fixed disks                                     | Fixed `Get-CimInstance Win32_LogicalDisk` query; no file names or contents are read                                                                                                                   |
| Storage settings    | Open the Windows Storage settings page                                                                      | Main-process `shell.openExternal` with the fixed `ms-settings:storagesense` URI                                                                                                                       |
| Useful shortcuts    | Copy a displayed shortcut to the clipboard                                                                  | Main-process clipboard API; Xpert does not synthesize keystrokes or control other applications                                                                                                        |

Xpert may not read file contents, enumerate user files, delete or move files,
change other Windows settings, install language packs, run arbitrary shell
commands, or send system information off the computer. The disk guidance
explains how the user can inspect and remove large files themselves; Xpert
never performs that cleanup.

## Consequences

- Keyboard changes are limited to the current user's language preferences and
  do not install a language pack or require administrator rights.
- If adding the French input method fails or is denied, the existing language
  list remains the source of truth and the user receives a French error.
- The French keyboard is removable in Windows Settings; Xpert does not silently
  undo a user-approved preference change.
- A “Fais-le pour moi” shortcut action copies the key combination; it does not
  execute it in another application. The UI states this explicitly.
- This feature is Windows-only. It does not claim that Windows settings,
  keyboard layouts, or disk information are available on other platforms.
