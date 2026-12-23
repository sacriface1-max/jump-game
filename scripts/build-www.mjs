// 게임 파일만 www/로 복사한다. 앱에는 www/ 안의 파일만 들어간다.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const path of ['index.html', 'css', 'js', 'fonts']) cpSync(path, `www/${path}`, { recursive: true });
console.log('www/ 준비 완료');
