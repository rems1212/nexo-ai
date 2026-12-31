import { execFile } from "node:child_process"
import path from "node:path"

const explorer = path.join(process.env.WINDIR || process.env.SystemRoot || "C:\\Windows", "explorer.exe")

const launch = (command, args) => new Promise((resolve, reject) => {
  execFile(command, args, { shell: false, windowsHide: true }, (error) => {
    if (error && !(command === explorer && error.code === 1)) {
      reject(error)
      return
    }
    resolve()
  })
})

export const openSystemLocation = async (kind, target) => {
  if (kind === "recycle_bin") {
    await launch(explorer, ["shell:RecycleBinFolder"])
    return
  }
  await launch(explorer, [target])
}

export const openFileLocation = async (target) => {
  await launch(explorer, ["/select,", target])
}
