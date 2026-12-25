// src/ui → dist/index.html 한 파일로 묶는다 (오프라인에서도 열리도록 JS·CSS를 모두 안에 넣음)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const out = await build({
  entryPoints: ['src/ui/app.js'], bundle: true, format: 'iife', minify: true, target: ['es2020'],
  write: false, legalComments: 'none', charset: 'utf8',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/ui/style.css', 'utf8');
const html = readFileSync('src/ui/index.html', 'utf8')
  .replace('/*__FONT__*/', () => process.env.FONT_CSS || '') // APK 빌드는 앱에 넣은 글꼴 파일을 가리키는 @font-face 를 넣는다
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => js);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
