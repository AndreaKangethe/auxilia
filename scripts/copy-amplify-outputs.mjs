import { copyFileSync, existsSync } from 'node:fs';

const source = 'amplify_outputs.json';
if (existsSync(source)) {
  copyFileSync(source, 'public/amplify_outputs.json');
}
