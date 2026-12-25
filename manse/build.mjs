// src/ui → dist/index.html 한 파일로 묶는다 (오프라인에서도 열리도록 JS·CSS·글꼴을 모두 안에 넣음)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const out = await build({
  entryPoints: ['src/ui/app.js'], bundle: true, format: 'iife', minify: true, target: ['es2020'],
  write: false, legalComments: 'none', charset: 'utf8',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/ui/style.css', 'utf8');
// 픽셀 글꼴도 파일 안에 넣는다. 굵은 Galmuri11 에는 한자가 없어서, 굵게 쓴 한자는 보통 굵기 파일이 대신 그리게 한다.
const font = (f) => `url(data:font/woff2;base64,${readFileSync(`fonts/${f}.subset.woff2`).toString('base64')}) format("woff2")`;
const HANJA = 'U+2E80-2FDF,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF';
const fontCss = [
  `@font-face{font-family:"Galmuri14";src:${font('Galmuri14')}}`,
  `@font-face{font-family:"Galmuri11";font-weight:400;src:${font('Galmuri11')}}`,
  `@font-face{font-family:"Galmuri11";font-weight:700;src:${font('Galmuri11-Bold')};unicode-range:U+0-2E7F,U+2FE0-33FF,U+A000-F8FF,U+FB00-FFFF}`,
  `@font-face{font-family:"Galmuri11";font-weight:700;src:${font('Galmuri11')};unicode-range:${HANJA}}`,
].join('');
const html = readFileSync('src/ui/index.html', 'utf8')
  .replace('/*__FONT__*/', () => fontCss)
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => js);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
