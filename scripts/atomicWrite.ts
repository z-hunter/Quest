import { randomUUID } from 'node:crypto';
import { open, rename, unlink, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function atomicWrite(targetPath: string, content: string | Buffer): Promise<void> {
  const dir = path.dirname(targetPath);
  await mkdir(dir, { recursive: true });
  const tempPath = path.join(dir, `.${path.basename(targetPath)}.${randomUUID()}.tmp`);
  let file;

  try {
    file = await open(tempPath, 'wx');
    await file.writeFile(content);
    await file.sync();
    await file.close();
    file = undefined;
    // Windows readers can briefly hold the destination without delete sharing.
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tempPath, targetPath);
        break;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (
          process.platform !== 'win32' ||
          attempt === 5 ||
          !['EPERM', 'EACCES', 'EBUSY'].includes(code ?? '')
        ) {
          throw error;
        }
        await delay(50 * 2 ** attempt);
      }
    }
  } catch (error) {
    await file?.close().catch(() => undefined);
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}
