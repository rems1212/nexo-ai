import { platform } from "node:os"
import * as windowsAdapter from "./windows.js"
import * as macosAdapter from "./macos.js"
import * as linuxAdapter from "./linux.js"

export const getPlatformAdapter = () => {
  const currentPlatform = platform()
  if (currentPlatform === "win32") return { name: "windows", adapter: windowsAdapter }
  if (currentPlatform === "darwin") return { name: "macos", adapter: macosAdapter }
  if (currentPlatform === "linux") return { name: "linux", adapter: linuxAdapter }
  throw new Error(`Unsupported platform: ${currentPlatform}`)
}
