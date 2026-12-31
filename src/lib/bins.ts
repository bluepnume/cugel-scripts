import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// Walks up from `from` looking for `node_modules/<relativePath>`.
type FindUpOptions = {
    readonly from : string,
    readonly relativePath : string,
};

const findUp = ({ from, relativePath } : FindUpOptions) : string | undefined => {
    let dir = from;

    for (;;) {
        const candidate = path.join(dir, 'node_modules', relativePath);

        // eslint-disable-next-line n/no-sync -- startup path resolution
        if (existsSync(candidate)) {
            return candidate;
        }

        const parent = path.dirname(dir);

        if (parent === dir) {
            return undefined;
        }

        dir = parent;
    }
};

// Locates an executable installed under node_modules, searching from the
// consumer's root first and then from this package's own install location, so
// the CLI works whether cugel-scripts is a dependency or run from its own repo.
export type FindBinOptions = {
    readonly root : string,
    readonly relativePath : string,
};

export const findBin = ({ root, relativePath } : FindBinOptions) : string => {
    const found = findUp({ from: root, relativePath }) ?? findUp({ from: import.meta.dirname, relativePath });

    if (!found) {
        throw new Error(`Could not find ${ relativePath } under any node_modules from ${ root }`);
    }

    return found;
};

// The native (Go) TypeScript compiler. Resolved explicitly rather than via
// node_modules/.bin, because both the native and the JS compiler install a
// `tsc` bin and which one wins the symlink depends on install order.
export type RootOptions = {
    readonly root : string,
};

export const nativeTscBin = ({ root } : RootOptions) : string =>
    findBin({ root, relativePath: path.join('@typescript', 'native', 'bin', 'tsc') });

export type BinPathOptions = {
    readonly root : string,
    readonly name : string,
};

// The script behind the bin a package installs under its own name, for running
// with Node. Read from the package's manifest rather than node_modules/.bin:
// an entry there is a symlink to this script on Linux and macOS, but on Windows
// it is a shell wrapper (beside .cmd and .ps1 ones), which Node cannot run.
export const binPath = ({ root, name } : BinPathOptions) : string => {
    const manifestPath = findBin({ root, relativePath: path.join(name, 'package.json') });

    // eslint-disable-next-line n/no-sync -- startup path resolution
    const { bin } = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        readonly bin ?: string | Readonly<Record<string, string>>,
    };

    const script = typeof bin === 'string'
        ? bin
        : bin?.[name];

    if (script === undefined) {
        throw new Error(`${ name } declares no "${ name }" bin in ${ manifestPath }`);
    }

    return path.join(path.dirname(manifestPath), script);
};

// Resolves a module's package directory from this package's own location.
export const packageDir = (name : string) : string => {
    const require = createRequire(import.meta.url);

    return path.dirname(require.resolve(`${ name }/package.json`));
};
