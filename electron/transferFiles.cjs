const fs = require('node:fs/promises')
const path = require('node:path')

async function saveUniqueImage(directory, bytes, name) {
  await fs.mkdir(directory, { recursive: true })
  const { name: stem, ext } = path.parse(name)
  for (let index = 0; index < 10_000; index++) {
    const filename = index === 0 ? name : `${stem} (${index})${ext}`
    try {
      await fs.writeFile(path.join(directory, filename), bytes, { flag: 'wx' })
      return filename
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
  throw new Error('下载文件夹中同名图片过多')
}

module.exports = { saveUniqueImage }
