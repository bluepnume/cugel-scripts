import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { binPath, findBin, nativeTscBin, packageDir } from '../../src';
import { CUGEL_ROOT } from '../helpers';

describe('findBin', () => {
    it('finds a binary under the root node_modules', () => {
        expect(findBin({ root: CUGEL_ROOT, relativePath: path.join('.bin', 'eslint') }))
            .toBe(path.join(CUGEL_ROOT, 'node_modules', '.bin', 'eslint'));
    });

    it('falls back to this package install when the root has no node_modules', async () => {
        const root = await mkdtemp(path.join(os.tmpdir(), 'cugel-bins-'));

        try {
            expect(findBin({ root, relativePath: path.join('.bin', 'eslint') }))
                .toBe(path.join(CUGEL_ROOT, 'node_modules', '.bin', 'eslint'));
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });

    it('throws when nothing provides the binary', () => {
        expect(() => findBin({ root: CUGEL_ROOT, relativePath: path.join('.bin', 'no-such-tool-xyz') }))
            .toThrow(/Could not find/);
    });
});

describe('nativeTscBin', () => {
    it('points at the native compiler, not the JS one', () => {
        expect(nativeTscBin({ root: CUGEL_ROOT })).toBe(path.join(CUGEL_ROOT, `node_modules`, `@typescript`, `native`, `bin`, `tsc`));
    });
});

describe('binPath', () => {
    let root : string;

    type InstallOptions = {
        readonly name : string,
        readonly manifest : Readonly<Record<string, unknown>>,
    };

    const install = async ({ name, manifest } : InstallOptions) : Promise<string> => {
        const dir = path.join(root, 'node_modules', name);

        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, 'package.json'), JSON.stringify(manifest));

        return dir;
    };

    beforeEach(async () => {
        root = await mkdtemp(path.join(os.tmpdir(), 'cugel-binpath-'));
    });

    afterEach(async () => {
        await rm(root, { recursive: true, force: true });
    });

    it('resolves the script behind a bin the package declares by name', async () => {
        const dir = await install({
            name:     'some-tool',
            manifest: { bin: { 'some-tool': './bin/cli.js', 'other': './bin/other.js' } }
        });

        expect(binPath({ root, name: 'some-tool' })).toBe(path.join(dir, 'bin', 'cli.js'));
    });

    it('resolves the script when the package declares its one bin as a string', async () => {
        const dir = await install({ name: 'some-tool', manifest: { bin: 'dist/main.js' } });

        expect(binPath({ root, name: 'some-tool' })).toBe(path.join(dir, 'dist', 'main.js'));
    });

    it('resolves the script itself, not the wrapper npm puts in node_modules/.bin', () => {
        expect(binPath({ root: CUGEL_ROOT, name: 'eslint' }))
            .toBe(path.join(CUGEL_ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js'));
    });

    it('throws when the package declares no bin of its own name', async () => {
        await install({ name: 'some-tool', manifest: { bin: { other: './bin/other.js' } } });
        await install({ name: 'no-bins', manifest: {} });

        expect(() => binPath({ root, name: 'some-tool' })).toThrow(/declares no "some-tool" bin/);
        expect(() => binPath({ root, name: 'no-bins' })).toThrow(/declares no "no-bins" bin/);
    });

    it('throws when the package is not installed', () => {
        expect(() => binPath({ root, name: 'no-such-tool-xyz' })).toThrow(/Could not find/);
    });
});

describe('packageDir', () => {
    it('resolves a dependency directory', () => {
        expect(packageDir('esbuild')).toBe(path.join(CUGEL_ROOT, 'node_modules', 'esbuild'));
    });
});
