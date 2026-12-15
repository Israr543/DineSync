import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
mkdirSync('public/food', { recursive: true })
for (let i = 0; i < 9; i++)
  await sharp(process.argv[2])
    .extract({ left: (i % 3) * 512 + 3, top: Math.floor(i / 3) * 341 + 3, width: 506, height: 335 })
    .webp({ quality: 88 })
    .toFile('public/food/' + i + '.webp')
await sharp(process.argv[3]).resize(1060).webp({ quality: 87 }).toFile('public/service.webp')
