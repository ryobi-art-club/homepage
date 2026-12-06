// 手元の画像の控えを読み、公開用の処理で変わる画像を報告する。画像は書き換えない。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const mimeTypes = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif'
};
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'MediaMetadata.js'), 'utf8'), context);

function check(target) {
  const entry = fs.lstatSync(target);
  if (entry.isDirectory()) {
    for (const child of fs.readdirSync(target)) check(path.join(target, child));
    return;
  }
  if (!entry.isFile()) return;
  const extension = path.extname(target).toLowerCase();
  if (extension === '.heic' || extension === '.heif') {
    console.log('変換が必要　' + target);
    return;
  }
  const mimeType = mimeTypes[extension];
  if (!mimeType) return;
  const original = fs.readFileSync(target);
  try {
    const result = context.stripUploadImageMetadata_(original, mimeType);
    console.log((original === result ? '除去対象なし　' : '差し替えの候補　') + target);
  } catch (error) {
    console.log('形式を確認できない　' + target);
  }
}

const targets = process.argv.slice(2);
if (!targets.length) {
  console.error('点検する画像ファイルか、画像を控えたフォルダを指定してください。');
  process.exitCode = 1;
} else {
  for (const target of targets) check(target);
}
