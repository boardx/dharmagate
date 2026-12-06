import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, rm} from 'node:fs/promises';
import {join} from 'node:path';

const executable = process.platform === 'win32' ? 'dg-desktop-search.exe' : 'dg-desktop-search';
const native = join(import.meta.dirname, '..', 'native');
const output = join(native, '..', 'native-bin');
execFileSync('cargo', ['build', '--release', '--locked', '--target-dir', 'target'], {
  cwd: native,
  stdio: 'inherit',
});
await rm(output, {recursive: true, force: true});
await mkdir(output);
await copyFile(join(native, 'target', 'release', executable), join(output, executable));
