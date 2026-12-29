import { access } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

export async function noticeMap(root, sources) {
  const notices = { 'Orca-UI-Foundation.txt': 'LICENSE' };
  await access(resolve(root, 'LICENSE'));
  for (const source of sources) {
    const name = basename(source);
    if (Object.keys(notices).some(key => key.toLowerCase() === name.toLowerCase())) throw new Error('Duplicate notice: ' + name);
    await access(resolve(root, source));
    notices[name] = source;
  }
  return notices;
}
